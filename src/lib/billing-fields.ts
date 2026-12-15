/**
 * A Számlázás menüpont mezői – kliensen (űrlap) és szerveren (mentés, napló, levél, CSV) egyaránt használva.
 * A sorrend a kérés sorrendje: így jelennek meg az űrlapon, az adatlapon, a levélben és az exportban is.
 */
export const BILLING_FIELDS = [
  { key: "objectCode", label: "Objektum azonosító" },
  { key: "billingName", label: "Számlázási név" },
  { key: "billingAddress", label: "Számlázási cím" },
  { key: "taxNumber", label: "Adószám" },
  { key: "contractNumber", label: "Szerződésszám" },
  { key: "fee", label: "Díj" },
  { key: "discount", label: "Kedvezmény" },
  { key: "billingStart", label: "Számlázás kezdete" },
  { key: "billingMethod", label: "Számlázás módja" },
  { key: "paymentFrequency", label: "Fizetési gyakoriság" },
  { key: "note", label: "Megjegyzés" },
] as const;

export type BillingKey = (typeof BILLING_FIELDS)[number]["key"];

/** Az űrlap (és a mentett adat) szöveges alakja: a díj forintban, a kezdés ÉÉÉÉ-HH-NN. */
export type BillingValues = Record<BillingKey, string>;

export const BILLING_LABEL = Object.fromEntries(BILLING_FIELDS.map((field) => [field.key, field.label])) as Record<BillingKey, string>;

/** Javaslatok a legördülő listákhoz – szabadon felülírhatók. */
export const BILLING_METHODS = ["Átutalás", "Csoportos beszedési megbízás", "Készpénz", "Bankkártya"];
export const PAYMENT_FREQUENCIES = ["Havonta", "Negyedévente", "Félévente", "Évente", "Egyszeri"];

const huf = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 2 });

/** 25000 → „25 000 Ft”. */
export function formatFee(fee: number | string) {
  const value = typeof fee === "number" ? fee : Number(fee);
  return Number.isFinite(value) ? `${huf.format(value)} Ft` : String(fee);
}

const longDay = new Intl.DateTimeFormat("hu-HU", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });

/** 2026-12-15 → „2026. december 15.”. */
export function formatBillingDay(key: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? longDay.format(new Date(`${key}T12:00:00Z`)) : key;
}

/** Megjelenítéshez: a mező olvasható értéke (üresen „–”). */
export function displayValue(key: BillingKey, value: string) {
  if (!value) return "–";
  if (key === "fee") return formatFee(value);
  if (key === "billingStart") return formatBillingDay(value);
  return value;
}

/**
 * Adószám normalizálása: magyar adószám (11 számjegy) → 12345678-1-23; közösségi adószám (pl. HU12345678) nagybetűvel.
 * Érvénytelennél `null`.
 */
export function normalizeTaxNumber(raw: string) {
  const value = raw.trim();
  if (!value) return "";
  const digits = value.replace(/[\s-]/g, "");
  if (/^\d{11}$/.test(digits)) return `${digits.slice(0, 8)}-${digits.slice(8, 9)}-${digits.slice(9)}`;
  const eu = value.replace(/\s/g, "").toUpperCase();
  if (/^[A-Z]{2}[0-9A-Z]{2,12}$/.test(eu)) return eu;
  return null;
}
