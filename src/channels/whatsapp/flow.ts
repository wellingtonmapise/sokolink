// These local types mirror the approved service boundary until shared domain types exist.
type CropId = "maize";
export interface Catalog { crops: { id: CropId; label: string }[]; counties: { id: "kisumu"; label: string }[] }
export interface SearchInput { cropId: CropId; countyId: "kisumu"; quantityKg: number }
export interface WhatsAppServices {
  getCatalog(): Promise<Catalog>;
  createListing(input: SearchInput & { sourceChannel: "whatsapp" }): Promise<SearchInput & { sourceChannel: "whatsapp"; id: string; createdAt: string }>;
  findBuyerRequests(input: SearchInput): Promise<{ id: string; cropId: CropId; countyId: "kisumu"; minQuantityKg: number; displayName: string; status: "active" | "inactive"; sourceType: "synthetic_demo" }[]>;
}
const TTL = 15 * 60 * 1000;
const failure = "Something went wrong. Please try again.";
type Session = { updated: number; step: "crop" | "county" | "quantity" | "search" | "done"; cropId?: CropId; countyId?: "kisumu"; quantityKg?: number; listingId?: string };

/** Process-local prototype; inject a different implementation when storage is agreed. */
export class WhatsAppFlow {
  private sessions = new Map<string, Session>();
  private outcomes = new Map<string, { reply: string; time: number }>();
  private pending = new Map<string, Promise<string>>();
  private queue: Promise<void> = Promise.resolve();
  constructor(private services: WhatsAppServices, private now: () => number = Date.now) {}

  handle(sender: string, messageId: string, text: string): Promise<string> {
    const inFlight = this.pending.get(messageId);
    if (inFlight) return inFlight;
    // Serialize updates, including different message IDs for the same sender.
    const work = this.queue.then(() => this.process(sender, messageId, text));
    this.queue = work.then(() => undefined, () => undefined);
    this.pending.set(messageId, work);
    void work.finally(() => this.pending.delete(messageId));
    return work;
  }

  private async process(sender: string, id: string, text: string): Promise<string> {
    const now = this.now();
    for (const [key, value] of this.outcomes) if (now - value.time >= TTL) this.outcomes.delete(key);
    const old = this.outcomes.get(id);
    if (old) return old.reply;
    let session = this.sessions.get(sender);
    const expired = !!session && now - session.updated >= TTL;
    const command = text.trim().toLowerCase();
    if (!session || expired || command === "reset" || command === "start" || session.step === "done") {
      session = { updated: now, step: "crop" };
      this.sessions.set(sender, session);
      try {
        const reply = `${expired ? "Your session expired. " : ""}${await this.prompt(session)}`;
        this.outcomes.set(id, { reply, time: now });
        return reply;
      } catch {
        const reply = `${failure} Send start to retry.`;
        this.outcomes.set(id, { reply, time: now });
        return reply;
      }
    }
    session.updated = now;
    let reply: string;
    try {
      if (session.step === "crop" || session.step === "county") {
        const catalog = await this.services.getCatalog();
        const options = session.step === "crop" ? catalog.crops : catalog.counties;
        const value = text.trim();
        const index = /^[1-9]\d*$/.test(value) ? Number(value) - 1 : -1;
        const choice = options[index];
        if (!choice) reply = `Invalid selection. ${await this.prompt(session)}`;
        else {
          if (session.step === "crop") { session.cropId = choice.id as CropId; session.step = "county"; }
          else { session.countyId = choice.id as "kisumu"; session.step = "quantity"; }
          reply = await this.prompt(session);
        }
      } else {
        if (session.step === "quantity") {
          const value = text.trim();
          const quantity = Number(value);
          if (!/^\d+$/.test(value) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10000) {
            reply = `Invalid quantity. ${await this.prompt(session)}`;
            this.outcomes.set(id, { reply, time: now });
            return reply;
          }
          session.quantityKg = quantity;
          session.step = "search";
        }
        const input: SearchInput = { cropId: session.cropId!, countyId: session.countyId!, quantityKg: session.quantityKg! };
        if (!session.listingId) {
          const listing = await this.services.createListing({ ...input, sourceChannel: "whatsapp" });
          session.listingId = listing.id;
        }
        const buyers = await this.services.findBuyerRequests(input);
        reply = buyers.length ? `SYNTHETIC DEMO — not a real buyer: ${buyers.map(b => `${b.id}, minimum ${b.minQuantityKg} kg`).join("; ")}.` : "SYNTHETIC DEMO: No matching buyer requests for this quantity.";
        session.step = "done";
      }
    } catch (error) {
      // A shared validation rejection should let the user correct the input.
      if (typeof error === "object" && error !== null && "code" in error && error.code === "VALIDATION_ERROR") {
        if (session.listingId) {
          reply = `${failure} Send any message to retry.`;
        } else {
          session.step = "crop"; session.cropId = undefined; session.countyId = undefined; session.quantityKg = undefined;
          reply = "Invalid input. Send start to try again.";
        }
      } else reply = `${failure} Send any message to retry.`;
    }
    this.outcomes.set(id, { reply, time: now });
    return reply;
  }
  private async prompt(session: Session): Promise<string> {
    if (session.step === "quantity") return "Quantity in kg (whole number, 1-10000)?";
    const catalog = await this.services.getCatalog();
    const options = session.step === "crop" ? catalog.crops : catalog.counties;
    return `${session.step === "crop" ? "SokoLink SYNTHETIC DEMO. Choose crop:" : "Choose county:"} ${options.map((item, i) => `${i + 1}. ${item.label}`).join(" ")}`;
  }
}
