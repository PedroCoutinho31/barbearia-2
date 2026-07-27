// Integração WhatsApp preparada. No-op se credenciais não estiverem configuradas.
// Provider suportado: "meta" (WhatsApp Business Cloud API).
// Variáveis de ambiente (opcionais):
//   WHATSAPP_PROVIDER=meta
//   WHATSAPP_TOKEN=<permanent token>
//   WHATSAPP_PHONE_ID=<phone number id>

export type WhatsAppResult =
  | { sent: true; providerId?: string }
  | { sent: false; reason: string };

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  // Assume Brasil se não vier com código do país
  return digits.startsWith("55") ? digits : `55${digits}`;
}

export async function sendWhatsApp(input: {
  to: string;
  message: string;
}): Promise<WhatsAppResult> {
  const provider = process.env.WHATSAPP_PROVIDER;
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;

  if (!provider || !token || !phoneId) {
    return { sent: false, reason: "not_configured" };
  }
  const to = normalizePhone(input.to);
  if (!to) return { sent: false, reason: "invalid_phone" };

  if (provider === "meta") {
    try {
      const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { body: input.message.slice(0, 3900) },
        }),
      });
      if (!res.ok) {
        const t = await res.text();
        console.error("[whatsapp] send failed", res.status, t);
        return { sent: false, reason: `http_${res.status}` };
      }
      const j = (await res.json()) as { messages?: { id: string }[] };
      return { sent: true, providerId: j.messages?.[0]?.id };
    } catch (e: any) {
      console.error("[whatsapp] error", e?.message);
      return { sent: false, reason: "exception" };
    }
  }
  return { sent: false, reason: "unknown_provider" };
}
