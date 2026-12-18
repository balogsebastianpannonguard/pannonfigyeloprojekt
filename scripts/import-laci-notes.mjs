// A „Laci lista” (Havi / Negyedéves / Féléves / Éves munkalap) kézi jelöléseinek beolvasása az ügyfelekhez:
// a sor elé írt megjegyzés („fizetve”, „lezárni”, „elvezetni”…) és a mellette álló „fsz kiment”.
// A bemenet egy előre kinyert JSON ({ file, rows: [{ sheet, freq, row, note, extra, status, contract, … }] });
// személyes adatokat tartalmaz: NE kerüljön a repóba.
//
//   node --env-file=.env.local scripts/import-laci-notes.mjs <laci-jelolesek.json>
//
// Éles adatbázisba csak akkor ír, ha IMPORT_CONFIRM pontosan a MONGODB_DB nevével egyezik.
// Szerződésszám alapján párosít (a „Szerződések” – J – oszlop szerint), mindkét listán (Ügyfelek, Nem rendben ügyfelek).
// Csak a `laci` mezőt írja: az ügyfél adataihoz, pipáihoz, szerkesztési idejéhez nem nyúl. Újrafuttatható – a korábbi
// jelöléseket teljesen lecseréli. Ha egy jelölt sorhoz nincs ügyfél, semmit sem ír (kivéve LACI_ALLOW_UNMATCHED=igen).
// LACI_DRY=igen: csak kiírja, mit tenne.
import { readFileSync } from "node:fs";
import { MongoClient, ObjectId } from "mongodb";

const { MONGODB_URI, MONGODB_DB, IMPORT_CONFIRM, LACI_ALLOW_UNMATCHED, LACI_DRY } = process.env;
const file = process.argv[2];
if (!file) throw new Error("Add meg a JSON fájl útvonalát.");
if (!MONGODB_DB.endsWith("_teszt") && IMPORT_CONFIRM !== MONGODB_DB) {
  console.error(`Éles adatbázis (${MONGODB_DB}): futtasd IMPORT_CONFIRM=${MONGODB_DB} beállítással.`);
  process.exit(1);
}

/** A megjegyzés fajtája – ugyanazok a kulcsok, mint a src/lib/laci.ts LACI_TAGS táblájában. */
function tagOf(note, extra) {
  const text = String(note ?? "").toLowerCase();
  if (!text) return /sztornózni/i.test(String(extra ?? "")) ? "sztornozni" : undefined;
  if (/2022/.test(text) && /elvezet/.test(text)) return "fizetve2022";
  if (/^fizetve/.test(text)) return "fizetve";
  if (/elvezet/.test(text)) return "elvezetni";
  if (/töröl/.test(text)) return "torolni";
  if (/felújít/.test(text)) return "felujitas";
  if (/sztornó/.test(text)) return "sztorno";
  if (/lemond/.test(text)) return "lemondta";
  if (/lezár/.test(text)) return "lezarni";
  if (/beszélt/.test(text)) return "beszeltunk";
  return "egyeb";
}

const norm = (value) => String(value ?? "").toLowerCase().replace(/\s+/g, "");
/** Szerződésszámok a „Szerződések” (J) oszlopból – ugyanúgy, mint a src/lib/clients.ts contractNumbers függvénye. */
const contractsOf = (client) =>
  String(client.cols.find((column) => column.col === "J")?.value ?? "")
    .split(";")
    .map((part) => part.split(/\s+[–-]\s+/)[0].trim())
    .filter(Boolean);
const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const text = (value) => (value === null || value === undefined || String(value).trim() === "" ? undefined : String(value).trim());

const data = JSON.parse(readFileSync(file, "utf8"));
const marked = data.rows.filter((row) => text(row.note) || text(row.extra));
const mongo = await new MongoClient(MONGODB_URI).connect();
const collection = mongo.db(MONGODB_DB).collection("clients");
const clients = await collection.find({}, { projection: { key: 1, list: 1, "summary.name": 1, "cols.col": 1, "cols.value": 1 } }).toArray();
const byContract = new Map();
for (const client of clients) {
  for (const contract of contractsOf(client)) {
    const key = norm(contract);
    if (!byContract.has(key)) byContract.set(key, []);
    byContract.get(key).push(client);
  }
}

const importedAt = new Date();
const perClient = new Map();
const unmatched = [];
const unknown = [];
for (const row of marked) {
  const tag = tagOf(row.note, row.extra);
  if (tag === "egyeb") unknown.push(`${row.sheet} ${row.row}. sor: „${row.note}”`);
  const note = {
    sheet: row.sheet,
    row: row.row,
    freq: row.freq,
    contract: String(row.contract).trim(),
    status: text(row.status) ?? "",
    ...(text(row.note) ? { note: text(row.note) } : {}),
    ...(tag ? { tag } : {}),
    ...(text(row.extra) ? { extra: text(row.extra) } : {}),
    debt: number(row.debt),
    debt26: number(row.debt26),
    debtOld: number(row.debtOld),
    ...(text(row.invoices) ? { invoices: text(row.invoices) } : {}),
    ...(text(row.detail) ? { detail: text(row.detail) } : {}),
  };
  const hits = byContract.get(norm(row.contract)) ?? [];
  if (!hits.length) unmatched.push(`${row.sheet} ${row.row}. sor: ${row.contract} – ${row.key}`);
  for (const client of hits) {
    const id = String(client._id);
    if (!perClient.has(id)) perClient.set(id, { client, notes: [] });
    perClient.get(id).notes.push(note);
  }
}

if (unknown.length) console.log(`Ismeretlen megjegyzés („Egyéb jelölés” lesz):\n  ${unknown.join("\n  ")}`);
if (unmatched.length) {
  console.log(`Nincs hozzá ügyfél (${unmatched.length}):\n  ${unmatched.join("\n  ")}`);
  if (LACI_ALLOW_UNMATCHED !== "igen") {
    console.error("Megállt: semmi sem került az adatbázisba. (LACI_ALLOW_UNMATCHED=igen engedi a többit.)");
    await mongo.close();
    process.exit(1);
  }
}

/** A szűréshez: a jelölésfajták, és „fsz”, ha a sor mellett „fsz kiment” áll. */
const tagsOf = (notes) => [...new Set(notes.flatMap((note) => [note.tag, /^fsz\b/i.test(note.extra ?? "") ? "fsz" : undefined]).filter(Boolean))];
const counts = {};
const lists = { fő: 0, nemrendben: 0 };
for (const { client, notes } of perClient.values()) {
  lists[client.list ?? "fő"] += 1;
  for (const tag of tagsOf(notes)) counts[tag] = (counts[tag] ?? 0) + 1;
}
console.log(`${marked.length} jelölt sor → ${perClient.size} ügyfél (Ügyfelek: ${lists.fő}, Nem rendben ügyfelek: ${lists.nemrendben})`, counts);

if (LACI_DRY === "igen") {
  console.log("Próbafutás: semmi sem került az adatbázisba.");
} else {
  const ids = [...perClient.values()].map(({ client }) => client._id);
  const cleared = await collection.updateMany({ laci: { $exists: true }, _id: { $nin: ids } }, { $unset: { laci: "" } });
  for (const { client, notes } of perClient.values()) {
    notes.sort((a, b) => a.sheet.localeCompare(b.sheet, "hu") || a.row - b.row);
    await collection.updateOne({ _id: client._id }, { $set: { laci: { file: data.file, importedAt, tags: tagsOf(notes), notes } } });
  }
  await collection.createIndex({ "laci.tags": 1 }, { sparse: true });
  await mongo.db(MONGODB_DB).collection("log").insertOne({
    _id: new ObjectId(),
    at: importedAt,
    kind: "client",
    action: "client.laci",
    text: `beolvasta a Laci lista kézi jelöléseit (fizetve, lezárni, elvezetni…) a(z) „${data.file}” fájlból: ${marked.length} jelölt sor, ${perClient.size} ügyfélnél (Ügyfelek: ${lists.fő}, Nem rendben ügyfelek: ${lists.nemrendben}).`,
    userName: "Adatimport",
    email: "",
    target: { type: "client", id: "", label: "Laci lista jelölések" },
    ip: "helyi import",
    device: "importszkript",
  });
  console.log(`Kész → ${MONGODB_DB}${cleared.modifiedCount ? ` (${cleared.modifiedCount} korábbi jelölés törölve)` : ""}`);
}
await mongo.close();
