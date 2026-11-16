export interface WhatsAppSender { sendText(to: string, body: string): Promise<void> }
export class CloudApiClient implements WhatsAppSender {
  constructor(private config: { accessToken: string; phoneNumberId: string; apiVersion: string }, private fetcher: typeof fetch = fetch) {}
  async sendText(to: string, body: string): Promise<void> {
    const response = await this.fetcher(`https://graph.facebook.com/${encodeURIComponent(this.config.apiVersion)}/${encodeURIComponent(this.config.phoneNumberId)}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${this.config.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { body } })
    });
    if (!response.ok) throw new Error(`WhatsApp Cloud API returned HTTP ${response.status}`);
  }
}
