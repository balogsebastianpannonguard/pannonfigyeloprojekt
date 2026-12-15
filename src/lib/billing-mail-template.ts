/**
 * Értesítő levél új számlázási ügyfélről, a feladat-értesítők arculatával (sötét fejléc, arany kiemelés, fehér
 * törzs, magázó hangnem). Függőség nélküli tiszta függvény, hogy szkriptből is kipróbálható legyen.
 */
export type BillingMail = {
  kind: "created" | "updated";
  /** A megszólítás („Kedves Orosz László!”); üresen „Tisztelt Címzett!”. */
  recipientName?: string;
  actorName: string;
  /** A mezők sorrendben, már olvasható értékkel. */
  rows: { label: string; value: string; changed?: boolean }[];
  billingName: string;
  objectCode: string;
  link: string;
  senderName: string;
  logoCid: string;
};

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function buildBillingMail(mail: BillingMail) {
  const greeting = mail.recipientName ? `Kedves ${mail.recipientName}!` : "Tisztelt Címzett!";
  const created = mail.kind === "created";
  const headline = created ? "Új ügyfél a számlázáshoz" : "Módosult egy számlázási adat";
  const lead = created
    ? `Tájékoztatjuk, hogy <strong>${esc(mail.actorName)}</strong> új ügyfelet vett fel a Pannon Figyelő projekt <strong>Számlázás</strong> menüpontjában. Az ügyfél számlázási adatai az alábbiak.`
    : `Tájékoztatjuk, hogy <strong>${esc(mail.actorName)}</strong> módosította az alábbi ügyfél számlázási adatait a Pannon Figyelő projekt <strong>Számlázás</strong> menüpontjában. A megváltozott mezőket kiemeltük.`;
  const subject = `${created ? "Új ügyfél a számlázáshoz" : "Módosult számlázási adat"}: ${mail.billingName} (${mail.objectCode}) – ${mail.actorName}`;
  const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

  const text = [
    greeting,
    "",
    plain(lead),
    "",
    ...mail.rows.map((row) => `${row.changed ? "* " : ""}${row.label}: ${row.value}`),
    "",
    `Az adatlap megnyitása: ${mail.link}`,
    "",
    "Köszönjük együttműködését!",
    "",
    "Tisztelettel:",
    mail.senderName,
    "PannonGuard · Pannon Figyelő projekt",
  ].join("\n");

  const rows = mail.rows
    .map(
      (row, index) => `<tr>
<td valign="top" style="padding:11px 16px;width:42%;${index ? "border-top:1px solid #efe8d6;" : ""}font:600 13px/1.5 Arial,Helvetica,sans-serif;color:${row.changed ? "#8a6414" : "#5a6274"};background:${row.changed ? "#fbf1d6" : "transparent"};">${esc(row.label)}${row.changed ? " ●" : ""}</td>
<td valign="top" style="padding:11px 16px;${index ? "border-top:1px solid #efe8d6;" : ""}font:${row.changed ? 700 : 400} 14px/1.5 Arial,Helvetica,sans-serif;color:#0b1120;background:${row.changed ? "#fbf1d6" : "transparent"};word-break:break-word;">${esc(row.value).replace(/\n/g, "<br>")}</td></tr>`,
    )
    .join("");

  const html = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef0f4;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(mail.billingName)} · ${esc(mail.objectCode)} – ${esc(mail.actorName)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef0f4;"><tr><td align="center" style="padding:32px 14px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="background:#0b1120;background-image:linear-gradient(160deg,#1c1a14 0%,#0b1120 55%,#060912 100%);border-radius:22px 22px 0 0;padding:36px 34px 28px;text-align:center;">
<img src="cid:${mail.logoCid}" width="64" alt="PannonGuard" style="display:block;margin:0 auto 16px;width:64px;height:auto;border:0;">
<div style="font:700 11px/1 Arial,Helvetica,sans-serif;letter-spacing:4px;text-transform:uppercase;color:#e8b84e;">PannonGuard · Számlázás</div>
<div style="height:16px;line-height:16px;font-size:0;">&nbsp;</div>
<div style="font:400 27px/1.25 Georgia,'Times New Roman',serif;color:#ffffff;">${esc(headline)}</div></td></tr>
<tr><td height="4" style="height:4px;line-height:4px;font-size:0;background-color:#e8b84e;background-image:linear-gradient(90deg,#fbe7b0,#e8b84e 45%,#a8b8e0);">&nbsp;</td></tr>
<tr><td style="background:#ffffff;padding:32px 34px 8px;font:400 15px/1.7 Arial,Helvetica,sans-serif;color:#1b2232;">
<p style="margin:0 0 16px;">${mail.recipientName ? `Kedves <strong>${esc(mail.recipientName)}</strong>!` : "Tisztelt Címzett!"}</p>
<p style="margin:0 0 22px;">${lead}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #ece3cc;background:#fbf8f0;border-radius:16px;margin:0 0 22px;"><tr><td style="padding:18px 20px 16px;">
<div style="font:700 11px/1 Arial,Helvetica,sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:#a07a24;">Ügyfél</div>
<div style="margin-top:8px;font:600 20px/1.35 Georgia,'Times New Roman',serif;color:#0b1120;">${esc(mail.billingName)}</div>
<div style="margin-top:6px;font:400 13px/1.6 Arial,Helvetica,sans-serif;color:#5a6274;">Objektum azonosító: <strong style="color:#2a3142;">${esc(mail.objectCode)}</strong></div>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #ece3cc;border-radius:14px;border-collapse:separate;overflow:hidden;margin:0 0 24px;">${rows}</table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;"><tr><td style="background-color:#e8b84e;background-image:linear-gradient(135deg,#fbe7b0,#e8b84e);border-radius:12px;"><a href="${esc(mail.link)}" style="display:inline-block;padding:15px 30px;font:700 15px/1 Arial,Helvetica,sans-serif;color:#060912;text-decoration:none;">Adatlap megnyitása</a></td></tr></table>
<p style="margin:0 0 6px;font-size:13px;color:#5a6274;">Ha a gomb nem működik, másolja be ezt a címet a böngészőbe:</p>
<p style="margin:0 0 26px;font:400 12px/1.5 Menlo,Consolas,monospace;color:#5a6274;word-break:break-all;">${esc(mail.link)}</p>
<p style="margin:0 0 4px;">Köszönjük együttműködését!</p>
<p style="margin:0 0 26px;">Tisztelettel:<br><strong>${esc(mail.senderName)}</strong><br><span style="color:#5a6274;">PannonGuard · Pannon Figyelő projekt</span></p>
</td></tr>
<tr><td style="background:#f7f5ef;border-radius:0 0 22px 22px;padding:18px 34px;border-top:1px solid #ece3cc;font:400 12px/1.6 Arial,Helvetica,sans-serif;color:#6b7180;">PannonGuard Biztonsági Szolgáltató Zrt. · Értesítés a PannonGuard Komplex rendszer Pannon Figyelő projekt moduljából (Számlázás). Az adatokat ${esc(mail.actorName)} rögzítette.</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, text, html };
}
