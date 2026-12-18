import "server-only";
import type { Filter, ObjectId, Sort } from "mongodb";
import type { CheckKey, ColumnLike } from "@/lib/client-fields";
import { LACI_TAG_KEYS, isLaciTag, type LaciInfo, type LaciTag } from "@/lib/laci";
import { getDb } from "@/lib/mongodb";
import { oid } from "@/lib/workspace";

/**
 * Az ügyféllistából (Excel) importált ügyfél. Az oszlopok szó szerint, a fejlécükkel és az Excel-beli
 * kiemelésükkel (piros betű / sárga háttér) együtt tárolódnak, így a felület a teljes sort meg tudja mutatni.
 * Ha az import javított egy értéket (pl. összeragadt objektumazonosítók), az eredeti a `raw` mezőben marad.
 */
export type ClientColumn = ColumnLike;

/** A táblázathoz előre kiszámolt mezők (az importszkript tölti ki). */
export type ClientSummary = {
  name: string;
  status: string;
  zip: string;
  city: string;
  street: string;
  freq: string;
  fee: number | null;
  ids: string[];
  phone: string;
  contract: string;
  debt: number;
  marks: number;
  note: string;
};

/** Melyik listán van az ügyfél: nincs megadva = az „Ügyfelek” (rendben) lista; `nemrendben` = a „Nem rendben ügyfelek”. */
export type ClientList = "nemrendben";
export const CLIENT_LISTS = {
  "": { path: "/ugyfelek", label: "Ügyfelek", locked: false },
  /** Zárolt: csak megtekinthető (nem szerkeszthető, nem pipálható), és nem kerül az ügyfél-dokumentumokhoz. */
  nemrendben: { path: "/nem-rendben-ugyfelek", label: "Nem rendben ügyfelek", locked: true },
} as const;
/** A lista szűrője: a fő listán azok, akiknek nincs `list` mezőjük. */
export const listScope = (list?: ClientList | "") => (list ? { list } : { list: { $exists: false } });
export const clientListPath = (client: { list?: ClientList }) => CLIENT_LISTS[client.list ?? ""].path;

export type ClientDocument = {
  _id: ObjectId;
  /** Melyik listán van (lásd `ClientList`); a fő listán nincs ilyen mező. */
  list?: ClientList;
  /** Vevőkód (Laci listája) – az import egyedi kulcsa. */
  key: string;
  status: string;
  order: number;
  /** Saját sorszám (1, 2, 3…), az Excel-sortól független; a szerkesztőben átírható. */
  seq: number;
  cols: ClientColumn[];
  summary: ClientSummary;
  /** Kisbetűs keresőszöveg (név, vevőkód, cím, azonosítók, telefon, megjegyzés). */
  search: string;
  source: { file: string; sheet: string; row: number; importedAt: Date };
  /** Iktatószám sorszáma (a kiírt alak: `2026-19/<n>`). Egyszer kiadva nem változik, akkor sem, ha a sorszám igen. */
  filingNo?: number;
  /** A távfelügyeleti szolgáltatási szerződés (T.SZ.SZ.) iktatószámának sorszáma (kiírva: `2027/1/<n>`). Egyszer kiadva nem változik. */
  contractFilingNo?: number;
  /** Mikor és ki nyomtatta ki az ügyfél kitöltött dokumentumait (ha bármelyik ki van nyomtatva, a sor zöld). */
  printed?: Partial<Record<"ertesito-level" | "szerzodes", { at: Date; by: ObjectId; byName: string }>>;
  /** A lista végén lévő jelölőnégyzetek; ami nincs itt, az üres. Nem számít szerkesztésnek (az import nem nyúl hozzá). */
  checks?: Partial<Record<CheckKey, { on: boolean; at: Date; by: ObjectId }>>;
  /** A Laci lista kézi jelölései (fizetve, lezárni, elvezetni…) – a scripts/import-laci-notes.mjs tölti ki, a felületen nem szerkeszthető. */
  laci?: LaciInfo;
  /** Utolsó szerkesztés a felületen. */
  updatedAt?: Date;
  updatedBy?: ObjectId;
};

export const clientsCol = async () => (await getDb()).collection<ClientDocument>("clients");

export async function getClient(id: string) {
  const key = oid(id);
  return key ? (await clientsCol()).findOne({ _id: key }) : null;
}

/** A táblázat rendezhető oszlopai → adatbázismező. */
export const CLIENT_SORTS = {
  sor: "seq",
  nev: "summary.name",
  statusz: "status",
  telepules: "summary.city",
  szamlazas: "summary.freq",
  dij: "summary.fee",
  szerzodes: "summary.contract",
  tartozas: "summary.debt",
} as const;
export type ClientSort = keyof typeof CLIENT_SORTS;

export type ClientQuery = {
  list?: ClientList | "";
  q?: string;
  freq?: string;
  contract?: string;
  status?: string;
  marked?: boolean;
  /** Jelölőnégyzet-szűrő, pl. `{ key: "p1", on: true }`. */
  check?: { key: CheckKey; on: boolean };
  /** Laci lista jelölés: egy jelölésfajta, vagy `barmi` = akinél bármilyen jelölés van. */
  laci?: LaciTag | "barmi";
  sort?: ClientSort;
  desc?: boolean;
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listClientRows(query: ClientQuery, { limit = 50, skip = 0 } = {}) {
  const collection = await clientsCol();
  const filter: Filter<ClientDocument> = { ...listScope(query.list) };
  if (query.q) {
    // Minden szónak szerepelnie kell (sorrendtől függetlenül).
    const words = query.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    if (words.length) filter.$and = words.map((word) => ({ search: { $regex: escape(word) } }));
  }
  if (query.freq) filter["summary.freq"] = query.freq;
  if (query.contract) filter["summary.contract"] = query.contract;
  if (query.status) filter.status = query.status;
  if (query.marked) filter["summary.marks"] = { $gt: 0 };
  if (query.check) filter[`checks.${query.check.key}.on`] = query.check.on ? true : { $ne: true };
  if (query.laci) filter["laci.tags"] = query.laci === "barmi" ? { $exists: true } : query.laci;
  const field = CLIENT_SORTS[query.sort ?? "sor"] ?? "order";
  const sort: Sort = { [field]: query.desc ? -1 : 1, seq: 1 };

  const [rows, total, freqs, contracts, statuses] = await Promise.all([
    collection
      .find(filter, { projection: { key: 1, order: 1, seq: 1, summary: 1, cols: 1, checks: 1, laci: 1, "source.row": 1 } })
      .collation({ locale: "hu", numericOrdering: true })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .toArray(),
    collection.countDocuments(filter),
    collection.distinct("summary.freq", listScope(query.list)),
    collection.distinct("summary.contract", listScope(query.list)),
    collection.distinct("status", listScope(query.list)),
  ]);
  const clean = (values: unknown[]) => values.filter((value): value is string => typeof value === "string" && value !== "").sort((a, b) => a.localeCompare(b, "hu"));
  return { rows, total, options: { freqs: clean(freqs), contracts: clean(contracts), statuses: clean(statuses) } };
}

/** Összesítő a lista fölé (a teljes listára, szűrés nélkül). */
export async function clientStats(list?: ClientList | "") {
  const [stats] = await (await clientsCol())
    .aggregate<{ total: number; ok: number; fee: number; debtors: number; debt: number; marked: number; p1: number; p2: number }>([
      { $match: listScope(list) },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          ok: { $sum: { $cond: [{ $eq: ["$status", "RENDBEN"] }, 1, 0] } },
          fee: { $sum: { $ifNull: ["$summary.fee", 0] } },
          debtors: { $sum: { $cond: [{ $gt: ["$summary.debt", 0] }, 1, 0] } },
          debt: { $sum: { $ifNull: ["$summary.debt", 0] } },
          marked: { $sum: { $cond: [{ $gt: ["$summary.marks", 0] }, 1, 0] } },
          p1: { $sum: { $cond: [{ $eq: ["$checks.p1.on", true] }, 1, 0] } },
          p2: { $sum: { $cond: [{ $eq: ["$checks.p2.on", true] }, 1, 0] } },
        },
      },
    ])
    .toArray();
  return stats ?? { total: 0, ok: 0, fee: 0, debtors: 0, debt: 0, marked: 0, p1: 0, p2: 0 };
}

/** Hány ügyfélnél áll az egyes Laci lista jelölés a listán (a jelmagyarázat sorrendjében), és hánynál van bármilyen. */
export async function laciCounts(list?: ClientList | "") {
  const collection = await clientsCol();
  const [byTag, any] = await Promise.all([
    collection
      .aggregate<{ _id: string; count: number }>([{ $match: { ...listScope(list), "laci.tags": { $exists: true } } }, { $unwind: "$laci.tags" }, { $group: { _id: "$laci.tags", count: { $sum: 1 } } }])
      .toArray(),
    collection.countDocuments({ ...listScope(list), "laci.tags": { $exists: true } }),
  ]);
  const counts = new Map(byTag.map((row) => [row._id, row.count]));
  const tags = LACI_TAG_KEYS.filter((tag) => counts.has(tag)).map((tag) => ({ tag, count: counts.get(tag) ?? 0 }));
  return { any, tags };
}
export const laciFilterValue = (value: string): LaciTag | "barmi" | undefined => (value === "barmi" || isLaciTag(value) ? value : undefined);

/** Az ügyfél-dokumentumok táblázatához: minden ügyfél a saját sorszám szerint, csak a szükséges mezőkkel. */
export async function listClientBasics() {
  await assignFilingNumbers();
  return (await clientsCol())
    .find(listScope(), { projection: { key: 1, seq: 1, filingNo: 1, contractFilingNo: 1, printed: 1, summary: 1, "cols.col": 1, "cols.value": 1 } })
    .sort({ seq: 1 })
    .limit(5000)
    .toArray();
}

/** Az iktatószám kiírt alakja. */
export const FILING_PREFIX = "2026-19/";
export const filingNumber = (n?: number) => (n ? `${FILING_PREFIX}${n}` : "");
/** A szerződés (T.SZ.SZ.) iktatószámának kiírt alakja. */
export const CONTRACT_FILING_PREFIX = "2027/1/";
export const contractFilingNumber = (n?: number) => (n ? `${CONTRACT_FILING_PREFIX}${n}` : "");

const FILING_FIELDS = ["filingNo", "contractFilingNo"] as const;

/** Egyedi index mindkét iktatószámra: ugyanaz a szám két ügyfélnél az adatbázis szintjén sem fordulhat elő. */
let filingIndexes: Promise<unknown> | undefined;
const ensureFilingIndexes = (collection: Awaited<ReturnType<typeof clientsCol>>) =>
  (filingIndexes ??= Promise.all(
    FILING_FIELDS.map((field) =>
      collection.createIndex({ [field]: 1 }, { unique: true, partialFilterExpression: { [field]: { $exists: true } } }),
    ),
  ).catch((error) => {
    filingIndexes = undefined;
    throw error;
  }));

/**
 * Akinek még nincs iktatószáma, a saját sorszám sorrendjében megkapja a következő szabadot (az első ügyfél 2026-19/1).
 * Feltételes írás: ha két kérés egyszerre futna, egy ügyfél akkor sem kap két számot; az egyedi index miatt
 * pedig egy szám sem kerülhet két ügyfélhez – ütközéskor a legnagyobb kiadott szám utánról folytatja.
 */
export async function assignFilingNumbers() {
  const collection = await clientsCol();
  await ensureFilingIndexes(collection);
  // Két külön számsor: az értesítő levélé (2026-19/…) és a szerződésé (2027/1/…), mindkettő a saját sorszám sorrendjében.
  for (const field of FILING_FIELDS) {
    // Iktatószámot csak a fő („Ügyfelek”) lista ügyfelei kapnak.
    const missing = await collection.find({ [field]: { $exists: false }, ...listScope() }, { projection: { _id: 1 } }).sort({ seq: 1 }).toArray();
    if (!missing.length) continue;
    const nextFree = async () => {
      const last = await collection.find({ [field]: { $exists: true } }, { projection: { [field]: 1 } }).sort({ [field]: -1 }).limit(1).next();
      return (last?.[field] ?? 0) + 1;
    };
    let next = await nextFree();
    for (const { _id } of missing) {
      for (let attempt = 0; ; attempt += 1) {
        try {
          const result = await collection.updateOne({ _id, [field]: { $exists: false } }, { $set: { [field]: next } });
          if (result.modifiedCount) next += 1;
          break;
        } catch (error) {
          // Egy párhuzamos kérés már kiadta ezt a számot: a legnagyobb kiadott után folytatjuk.
          if ((error as { code?: number }).code !== 11000 || attempt >= 20) throw error;
          next = await nextFree();
        }
      }
    }
  }
}

/** Szerződésszámok a „Szerződések” (J) oszlopból: „SZE2604/1 – Féléves – …; PG24/000169 – …” → ["SZE2604/1", "PG24/000169"]. */
export function contractNumbers(cols: Pick<ClientColumn, "col" | "value">[]) {
  const value = cols.find((column) => column.col === "J")?.value;
  if (value === null || value === undefined || value === "") return [];
  return String(value)
    .split(";")
    .map((part) => part.split(/\s+[–-]\s+/)[0].trim())
    .filter(Boolean);
}

/** Az értesítő levél fejlécének adatai egy ügyfélhez (a táblázat oszlopaival egyezően). */
export function clientLetterFields(client: Pick<ClientDocument, "summary" | "cols" | "key" | "filingNo" | "contractFilingNo">) {
  const s = client.summary;
  // A levélre csak az azonosítók kerülnek, a belső megjegyzéseik nélkül (pl. „0827 (tűzjelző)” → „0827”).
  const ids = s.ids
    .map((id) => id.replace(/\s*\([^)]*\)/g, "").trim())
    .filter(Boolean)
    .join(", ");
  const contracts = contractNumbers(client.cols).join(", ");
  return {
    filing: filingNumber(client.filingNo),
    contractFiling: contractFilingNumber(client.contractFilingNo),
    idLine: [ids, contracts].filter(Boolean).join(" / "),
    name: s.name || client.key,
    addressLines: [[s.zip, s.city].filter(Boolean).join(" "), s.street].filter(Boolean),
  };
}

export async function clientSource(list?: ClientList | "") {
  return (await clientsCol()).findOne(listScope(list), { projection: { source: 1 }, sort: { "source.importedAt": -1 } });
}

/** A megjelenítendő név: hivatalos név, ha nincs, a vevőkód. */
export const clientName = (client: Pick<ClientDocument, "cols" | "key">) => {
  const value = client.cols.find((column) => column.col === "C")?.value;
  return value ? String(value) : client.key;
};
