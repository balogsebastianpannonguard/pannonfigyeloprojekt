import "server-only";
import { BILLING_FIELDS, displayValue, type BillingKey, type BillingValues } from "@/lib/billing-fields";
import { buildBillingMail } from "@/lib/billing-mail-template";
import { EMAIL } from "@/lib/form";
import { MAIL_LOGO_BASE64 } from "@/lib/mail-logo";
import { mailAvailable, sendMail } from "@/lib/mail";
import { appBaseUrl } from "@/lib/task-mail";

type Recipient = { name?: string; email: string };

/**
 * A számlázási értesítések címzettjei a `BILLING_NOTIFY_TO` beállításból, vesszővel vagy pontosvesszővel elválasztva,
 * „Név <cím>” vagy csak „cím” alakban, pl. `Orosz László <orosz.laszlo@pannonguard.hu>`.
 */
export function billingRecipients(): Recipient[] {
  return (process.env.BILLING_NOTIFY_TO ?? "")
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(.*?)\s*<([^>]+)>$/);
      return match ? { name: match[1].replace(/^"|"$/g, "").trim() || undefined, email: match[2].trim().toLowerCase() } : { email: part.toLowerCase() };
    })
    .filter((recipient) => EMAIL.test(recipient.email));
}

/** Kinek megy majd értesítés – a felületen megjelenítéshez. */
export function billingNotifyNames() {
  return mailAvailable() ? billingRecipients().map((recipient) => recipient.name ?? recipient.email) : [];
}

const senderName = () => process.env.EMAIL_SIGNATURE_NAME || "Balog Sebastian Máté";

/** Értesítés új ügyfélről vagy módosításról. Visszaadja, kinek ment el és kinek nem (a naplóhoz). */
export async function notifyBilling({
  kind,
  id,
  values,
  changed = [],
  actorName,
}: {
  kind: "created" | "updated";
  id: string;
  values: BillingValues;
  changed?: BillingKey[];
  actorName: string;
}) {
  const sent: string[] = [];
  const failed: string[] = [];
  if (!mailAvailable()) return { sent, failed };
  const rows = BILLING_FIELDS.map(({ key, label }) => ({ label, value: displayValue(key, values[key]), changed: changed.includes(key) }));
  for (const recipient of billingRecipients()) {
    const { subject, text, html } = buildBillingMail({
      kind,
      recipientName: recipient.name,
      actorName,
      rows,
      billingName: values.billingName,
      objectCode: values.objectCode,
      link: `${appBaseUrl()}/szamlazas/${id}`,
      senderName: senderName(),
      logoCid: "pannonguard-logo",
    });
    const error = await sendMail({
      to: [recipient.email],
      subject,
      text,
      html,
      attachments: [{ filename: "pannonguard.png", content: Buffer.from(MAIL_LOGO_BASE64, "base64"), contentType: "image/png", cid: "pannonguard-logo" }],
    });
    (error ? failed : sent).push(recipient.name ?? recipient.email);
  }
  return { sent, failed };
}
