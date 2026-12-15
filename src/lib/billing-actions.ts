"use server";

import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { billingCol, billingValues, getBilling, type BillingDocument } from "@/lib/billing";
import { BILLING_FIELDS, BILLING_LABEL, displayValue, normalizeTaxNumber, type BillingKey, type BillingValues } from "@/lib/billing-fields";
import { notifyBilling } from "@/lib/billing-mail";
import { DAY, longText, num, text, type FormState } from "@/lib/form";
import { writeLog, type Change } from "@/lib/log";
import { requireUser } from "@/lib/session";

const quote = (value: string) => `„${value}”`;

type Parsed = { values: BillingValues; fee: number } | { error: string };

/** Az űrlap beolvasása és ellenőrzése. A kötelező mezők: azonosító, név, cím, díj, kezdés. */
function parse(formData: FormData): Parsed {
  const values = {
    objectCode: text(formData, "objectCode", 60),
    billingName: text(formData, "billingName", 200),
    billingAddress: text(formData, "billingAddress", 300),
    taxNumber: text(formData, "taxNumber", 40),
    contractNumber: text(formData, "contractNumber", 80),
    fee: "",
    discount: text(formData, "discount", 120),
    billingStart: text(formData, "billingStart", 10),
    billingMethod: text(formData, "billingMethod", 80),
    paymentFrequency: text(formData, "paymentFrequency", 80),
    note: longText(formData, "note", 4000),
  } satisfies BillingValues;

  if (!values.objectCode) return { error: "Add meg az objektum azonosítót." };
  if (values.billingName.length < 2) return { error: "Add meg a számlázási nevet." };
  if (values.billingAddress.length < 5) return { error: "Add meg a teljes számlázási címet (irányítószám, település, utca, házszám)." };
  const tax = normalizeTaxNumber(values.taxNumber);
  if (tax === null) return { error: "Az adószám formátuma nem megfelelő. Magyar adószám: 12345678-1-23 (11 számjegy); közösségi adószám: pl. HU12345678." };
  values.taxNumber = tax;
  const fee = num(formData, "fee");
  if (fee === undefined) return { error: "Add meg a díjat forintban." };
  if (Number.isNaN(fee) || fee < 0 || fee > 1_000_000_000) return { error: "A díj csak nem negatív szám lehet (pl. 25000 vagy 25 000)." };
  values.fee = String(Math.round(fee * 100) / 100);
  if (!DAY.test(values.billingStart) || Number.isNaN(Date.parse(`${values.billingStart}T12:00:00Z`))) return { error: "Add meg a számlázás kezdetét (dátum)." };
  return { values, fee: Number(values.fee) };
}

function changesOf(before: BillingValues, after: BillingValues) {
  const keys: BillingKey[] = [];
  const changes: Change[] = [];
  for (const { key } of BILLING_FIELDS) {
    if (before[key] === after[key]) continue;
    keys.push(key);
    changes.push({ field: BILLING_LABEL[key], from: before[key] ? displayValue(key, before[key]) : "", to: after[key] ? displayValue(key, after[key]) : "" });
  }
  return { keys, changes };
}

type Actor = Awaited<ReturnType<typeof requireUser>>;

/** E-mail a számlázásnak a válasz elküldése után (ne lassítsa a mentést); az eredmény a naplóba és az adatlapra kerül. */
function notifyAfter(actor: Actor, kind: "created" | "updated", id: ObjectId, values: BillingValues, changed: BillingKey[] = []) {
  after(async () => {
    const { sent, failed } = await notifyBilling({ kind, id: String(id), values, changed, actorName: actor.name });
    if (!sent.length && !failed.length) return;
    await (await billingCol()).updateOne({ _id: id }, { $set: { notification: { at: new Date(), sent, failed } } });
    await writeLog(actor, {
      kind: "billing",
      action: "billing.notify",
      text: `e-mail értesítés a(z) ${quote(values.billingName)} ügyfél ${kind === "created" ? "felvételéről" : "számlázási adatainak módosításáról"}${sent.length ? ` – elküldve: ${sent.join(", ")}` : ""}${failed.length ? ` – nem sikerült: ${failed.join(", ")}` : ""}`,
      target: { type: "billing", id: String(id), label: values.billingName },
    });
  });
}

export async function createBilling(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = parse(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { values, fee } = parsed;
  const now = new Date();
  const _id = new ObjectId();
  const doc: BillingDocument = { _id, ...values, fee, createdBy: user.oid, createdAt: now, updatedBy: user.oid, updatedAt: now };
  await (await billingCol()).insertOne(doc);
  await writeLog(user, {
    kind: "billing",
    action: "billing.create",
    text: `új ügyfelet vett fel a számlázáshoz: ${quote(values.billingName)} (objektum: ${values.objectCode}, díj: ${displayValue("fee", values.fee)}, kezdés: ${displayValue("billingStart", values.billingStart)})`,
    target: { type: "billing", id: String(_id), label: values.billingName },
    changes: BILLING_FIELDS.filter(({ key }) => values[key]).map(({ key, label }) => ({ field: label, from: "", to: displayValue(key, values[key]) })),
  });
  notifyAfter(user, "created", _id, values);
  revalidatePath("/", "layout");
  return { ok: true, id: String(_id), message: `${values.billingName} felkerült a listára.` };
}

export async function updateBilling(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const current = await getBilling(text(formData, "id"));
  if (!current) return { error: "Az ügyfél nem található (lehet, hogy közben törölték)." };
  if (text(formData, "version") !== current.updatedAt.toISOString()) {
    return { error: "Közben valaki más módosította ezt az ügyfelet. Töltsd újra az oldalt, és nézd át a friss adatokat a mentés előtt." };
  }
  const parsed = parse(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { values, fee } = parsed;
  const { keys, changes } = changesOf(billingValues(current), values);
  if (!changes.length) return { ok: true, message: "Nem volt változás." };
  await (await billingCol()).updateOne({ _id: current._id }, { $set: { ...values, fee, updatedBy: user.oid, updatedAt: new Date() } });
  await writeLog(user, {
    kind: "billing",
    action: "billing.update",
    text: `módosította a(z) ${quote(values.billingName)} ügyfél számlázási adatait: ${changes.map((change) => change.field.toLowerCase()).join(", ")}`,
    target: { type: "billing", id: String(current._id), label: values.billingName },
    changes,
  });
  notifyAfter(user, "updated", current._id, values, keys);
  revalidatePath("/", "layout");
  return { ok: true, message: "Mentve." };
}

export async function deleteBilling(formData: FormData) {
  const user = await requireUser();
  const current = await getBilling(text(formData, "id"));
  if (current) {
    const values = billingValues(current);
    await (await billingCol()).deleteOne({ _id: current._id });
    await writeLog(user, {
      kind: "billing",
      action: "billing.delete",
      text: `törölte a(z) ${quote(current.billingName)} ügyfelet a számlázási listáról (objektum: ${current.objectCode})`,
      target: { type: "billing", id: String(current._id), label: current.billingName },
      // A törölt adatok teljes egészében a naplóban maradnak.
      changes: BILLING_FIELDS.filter(({ key }) => values[key]).map(({ key, label }) => ({ field: label, from: displayValue(key, values[key]), to: "" })),
    });
    revalidatePath("/", "layout");
  }
  redirect("/szamlazas");
}
