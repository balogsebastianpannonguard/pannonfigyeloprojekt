import "server-only";
import type { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { BILLING_FIELDS, type BillingValues } from "@/lib/billing-fields";
import { oid } from "@/lib/workspace";

/** Új ügyfél számlázási adatai (Számlázás menüpont). A díj forintban, a kezdés ÉÉÉÉ-HH-NN. */
export type BillingDocument = {
  _id: ObjectId;
  objectCode: string;
  billingName: string;
  billingAddress: string;
  taxNumber: string;
  contractNumber: string;
  fee: number;
  discount: string;
  billingStart: string;
  billingMethod: string;
  paymentFrequency: string;
  note: string;
  createdBy: ObjectId;
  createdAt: Date;
  updatedBy: ObjectId;
  updatedAt: Date;
  /** Az e-mail-értesítés eredménye (kinek ment el, kinek nem). */
  notification?: { at: Date; sent: string[]; failed: string[] };
};

export const billingCol = async () => (await getDb()).collection<BillingDocument>("billing");

export async function listBilling() {
  return (await billingCol()).find({}).sort({ createdAt: -1 }).toArray();
}

export async function getBilling(id: string) {
  const key = oid(id);
  return key ? (await billingCol()).findOne({ _id: key }) : null;
}

/** A dokumentum szöveges alakja (űrlaphoz, összevetéshez, levélhez). */
export function billingValues(doc: BillingDocument): BillingValues {
  return Object.fromEntries(BILLING_FIELDS.map(({ key }) => [key, key === "fee" ? String(doc.fee) : (doc[key] ?? "")])) as BillingValues;
}
