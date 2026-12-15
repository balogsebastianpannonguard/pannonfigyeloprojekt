import { listBilling } from "@/lib/billing";
import { BILLING_FIELDS } from "@/lib/billing-fields";
import { formatStamp } from "@/lib/dates";
import { writeLog } from "@/lib/log";
import { requireUser } from "@/lib/session";
import { nameMap } from "@/lib/workspace";

const cell = (value: string) => `"${value.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
const fee = (value: number) => String(value).replace(".", ",");

/** A számlázási lista letöltése CSV-ben (Excelben is megnyitható; a díj szám, magyar tizedesvesszővel). A letöltés naplózódik. */
export async function GET(request: Request) {
  const user = await requireUser();
  const needle = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80).toLocaleLowerCase("hu");
  const [all, people] = await Promise.all([listBilling(), nameMap()]);
  const rows = needle
    ? all.filter((row) => [row.objectCode, row.billingName, row.billingAddress, row.taxNumber, row.contractNumber].some((value) => value?.toLocaleLowerCase("hu").includes(needle)))
    : all;
  const header = [...BILLING_FIELDS.map((field) => (field.key === "fee" ? "Díj (Ft)" : field.label)), "Felvette", "Felvétel ideje"];
  const lines = rows.map((row) =>
    [
      ...BILLING_FIELDS.map(({ key }) => (key === "fee" ? fee(row.fee) : (row[key] ?? ""))),
      people.get(String(row.createdBy)) ?? "",
      formatStamp(row.createdAt),
    ]
      .map(cell)
      .join(";"),
  );
  await writeLog(user, { kind: "export", action: "billing.export", text: `letöltötte a számlázási listát (${rows.length} ügyfél)` });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${[header.map(cell).join(";"), ...lines].join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pannon-figyelo-szamlazas-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
