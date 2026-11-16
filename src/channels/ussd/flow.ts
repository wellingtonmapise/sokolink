import type { Catalog, SearchInput, WhatsAppServices } from "../whatsapp/flow.js";

// The shared backend is still pending; these types describe its approved boundary.
export interface UssdServices {
  getCatalog(): Promise<Catalog>;
  createListing(input: SearchInput & { sourceChannel: "ussd" }): Promise<{ id: string }>;
  findBuyerRequests: WhatsAppServices["findBuyerRequests"];
}
const invalid = "END Invalid input. Please redial to start again.";
const failure = "END Something went wrong. Please try again.";
const ttl = 15 * 60 * 1000;
type RecordState = { text: string; listingId?: string; reply?: string; updated: number };

/** Process-local retry protection only; it does not survive a restart. */
export class UssdFlow {
  private sessions = new Map<string, RecordState>();
  private pending = new Map<string, Promise<string>>();
  constructor(private services: UssdServices, private now: () => number = Date.now) {}

  async handle(sessionId: string, text: string): Promise<string> {
    const ongoing = this.pending.get(sessionId);
    if (ongoing) { await ongoing; return this.handle(sessionId, text); }
    const work = this.process(sessionId, text);
    this.pending.set(sessionId, work);
    try { return await work; } finally { this.pending.delete(sessionId); }
  }

  private async process(sessionId: string, text: string): Promise<string> {
    const now = this.now();
    for (const [key, value] of this.sessions) if (now - value.updated >= ttl) this.sessions.delete(key);
    const previous = this.sessions.get(sessionId);
    if (previous && previous.text !== text) return invalid;
    if (previous?.reply) return previous.reply;
    try {
      const parts = text === "" ? [] : text.split("*");
      if (parts.length > 3) return invalid;
      const catalog = await this.services.getCatalog();
      if (parts.length === 0) return `CON SokoLink SYNTHETIC DEMO\nCrop:\n${catalog.crops.map((c, i) => `${i + 1}. ${c.label}`).join("\n")}`;
      const select = (value: string, length: number) => /^[1-9]\d*$/.test(value) && Number(value) <= length ? Number(value) - 1 : -1;
      const crop = catalog.crops[select(parts[0], catalog.crops.length)];
      if (!crop) return invalid;
      if (parts.length === 1) return `CON County:\n${catalog.counties.map((c, i) => `${i + 1}. ${c.label}`).join("\n")}`;
      const county = catalog.counties[select(parts[1], catalog.counties.length)];
      if (!county) return invalid;
      if (parts.length === 2) return "CON Quantity in kg (whole number, 1-10000)?";
      const quantityKg = Number(parts[2]);
      if (!/^\d+$/.test(parts[2]) || !Number.isSafeInteger(quantityKg) || quantityKg < 1 || quantityKg > 10000) return invalid;
      const input: SearchInput = { cropId: crop.id, countyId: county.id, quantityKg };
      const state = previous ?? { text, updated: now };
      this.sessions.set(sessionId, state);
      state.updated = now;
      if (!state.listingId) state.listingId = (await this.services.createListing({ ...input, sourceChannel: "ussd" })).id;
      const buyers = await this.services.findBuyerRequests(input);
      state.reply = buyers.length ? `END SYNTHETIC DEMO: ${buyers.map(b => `${b.id}, min ${b.minQuantityKg} kg`).join("; ")}. Not a real buyer.` : "END SYNTHETIC DEMO: No matching buyer requests for this quantity.";
      return state.reply;
    } catch { return failure; }
  }
}
