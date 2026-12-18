import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, BadgeCheck, Building2, ChevronLeft, ChevronRight, CircleCheck, ExternalLink, FileSpreadsheet, History, ListChecks, Lock, PencilLine, Rows3, Search, Table2, TriangleAlert, Wallet, X } from "lucide-react";
import { ClickableRow } from "@/components/clickable-row";
import { ClientCheck } from "@/components/client-check";
import { ClientSections } from "@/components/client-sections";
import { IdChips, TableCell, fillStyle, isRed, redIdTest } from "@/components/client-bits";
import { CloseOnEscape } from "@/components/close-on-escape";
import { LaciBadges, LaciPanel } from "@/components/laci-bits";
import { LogRow } from "@/components/log-row";
import { Empty, Input, Label, Pill, Select, Stat, buttonClass } from "@/components/ui";
import { CLIENT_CHECKS, LONG_COLS, type CheckKey } from "@/lib/client-fields";
import { CLIENT_LISTS, CLIENT_SORTS, clientName, clientSource, clientStats, getClient, laciCounts, laciFilterValue, listClientRows, type ClientDocument, type ClientList, type ClientQuery, type ClientSort } from "@/lib/clients";
import { formatAgo, formatStamp } from "@/lib/dates";
import { LACI_TAGS } from "@/lib/laci";
import { listLog } from "@/lib/log";
import { requireUser } from "@/lib/session";
import { nameMap } from "@/lib/workspace";

const PAGE_SIZE = 50;
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

/** A táblázat oszlopai az Excel sorrendjében; a név (C) és a vevőkód (B) a rögzített első oszlopban van. */
const TABLE_COLS = ["A", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "AA"];
/** Melyik oszlop szerint lehet rendezni. */
const SORT_BY_COL: Record<string, ClientSort> = { A: "statusz", F: "telepules", I: "szamlazas", K: "dij", S: "tartozas", AA: "szerzodes" };
const ft = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 0 });
/** Pipa-szűrő értékei az URL-ben: `p1-igen`, `p1-nem`, … */
const CHECK_FILTERS = CLIENT_CHECKS.flatMap((check) => [
  { value: `${check.key}-igen`, label: `${check.label}: bepipálva`, key: check.key as CheckKey, on: true },
  { value: `${check.key}-nem`, label: `${check.label}: üres`, key: check.key as CheckKey, on: false },
]);

/** A jelölés-sáv színes pöttyei – ugyanazok a színek, mint a sorok címkéin. */
const LACI_DOTS = { ok: "bg-emerald-400", error: "bg-red-400", warning: "bg-amber-400", info: "bg-mist", muted: "bg-white/40" } as const;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Az ügyféllista (szűrők, táblázat, előnézet); az „Ügyfelek” és a „Nem rendben ügyfelek” oldal is ezt mutatja, a saját listájával. */
export async function ClientListView({ searchParams, list = "" }: { searchParams: SearchParams; list?: ClientList | "" }) {
  await requireUser();
  const params = await searchParams;
  const { path: basePath, locked } = CLIENT_LISTS[list];
  const sortParam = one(params.rendezes);
  const full = one(params.nezet) === "excel";
  const checkFilter = CHECK_FILTERS.find((item) => item.value === one(params.pipa));
  const query: ClientQuery = {
    list,
    q: one(params.q).slice(0, 80),
    freq: one(params.szamlazas),
    contract: one(params.szerzodes),
    status: one(params.statusz),
    marked: one(params.kiemelt) === "igen",
    check: checkFilter && { key: checkFilter.key, on: checkFilter.on },
    laci: laciFilterValue(one(params.laci)),
    sort: sortParam in CLIENT_SORTS ? (sortParam as ClientSort) : "sor",
    desc: one(params.irany) === "le",
  };
  const page = Math.max(1, Math.min(1000, Number(one(params.oldal)) || 1));
  const previewId = one(params.elonezet);
  const [{ rows, total, options }, latest, stats, names, laci] = await Promise.all([
    listClientRows(query, { limit: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    clientSource(list),
    clientStats(list),
    nameMap(),
    laciCounts(list),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(query.q || query.freq || query.contract || query.status || query.marked || query.check || query.laci);
  const labels = new Map((rows[0]?.cols ?? []).map((column) => [column.col, column.label]));
  // Hány legördülő szűrő van a keresőmező mellett (a rács oszlopaihoz): számlázás, szerződés, státusz + pipák + Laci lista.
  const selects = 3 + (locked ? 0 : 1) + (laci.any > 0 ? 1 : 0);

  const link = (overrides: Record<string, string>) => {
    const search = new URLSearchParams();
    const merged: Record<string, string> = {
      q: query.q ?? "",
      szamlazas: query.freq ?? "",
      szerzodes: query.contract ?? "",
      statusz: query.status ?? "",
      kiemelt: query.marked ? "igen" : "",
      pipa: checkFilter?.value ?? "",
      laci: query.laci ?? "",
      nezet: full ? "excel" : "",
      rendezes: query.sort === "sor" ? "" : (query.sort ?? ""),
      irany: query.desc ? "le" : "",
      oldal: page > 1 ? String(page) : "",
      ...overrides,
    };
    for (const [key, value] of Object.entries(merged)) if (value) search.set(key, value);
    return `${basePath}${search.size ? `?${search}` : ""}`;
  };

  const header = ({ label, sort, className = "" }: { label: string; sort?: ClientSort; className?: string }, key?: string) => {
    if (!sort) {
      return (
        <th key={key} scope="col" className={`px-3 py-3 font-semibold whitespace-nowrap ${className}`}>
          {label}
        </th>
      );
    }
    const active = query.sort === sort;
    const Icon = active ? (query.desc ? ArrowDown : ArrowUp) : ArrowUpDown;
    return (
      <th key={key} scope="col" className={`px-3 py-3 font-semibold ${className}`} aria-sort={active ? (query.desc ? "descending" : "ascending") : undefined}>
        <Link
          href={link({ rendezes: sort === "sor" ? "" : sort, irany: active && !query.desc ? "le" : "", oldal: "", elonezet: "" })}
          className={`inline-flex items-center gap-1 whitespace-nowrap transition hover:text-white ${active ? "text-gold" : ""}`}
        >
          {label}
          <Icon size={13} aria-hidden className={active ? "" : "opacity-40"} />
        </Link>
      </th>
    );
  };

  return (
    <div className="space-y-5">
      {latest && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-white/50">
          <FileSpreadsheet size={16} aria-hidden className="text-gold" />
          Forrás: <span className="text-white/75">{latest.source.file}</span> · „{latest.source.sheet}” munkalap · utolsó import {formatStamp(latest.source.importedAt)}
        </p>
      )}

      {locked && (
        <p className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/65">
          <Lock size={16} aria-hidden className="shrink-0 text-gold" />
          Zárolt lista: minden sor csak megtekinthető – nem szerkeszthető és nem pipálható. A színek és a piros betűk úgy látszanak, ahogy az Excelben.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="ügyfél a listán" value={stats.total.toLocaleString("hu-HU")} icon={Building2} hint={`${stats.ok} rendben · ${stats.total - stats.ok} nem rendben`} />
        <Stat label="éves díj összesen (bruttó)" value={`${ft.format(stats.fee / 1000)} e Ft`} icon={Wallet} tone="text-gold" hint={`${ft.format(stats.fee)} Ft`} />
        <Stat
          label="ügyfélnek van 30 napnál régebbi tartozása"
          value={stats.debtors}
          icon={TriangleAlert}
          tone={stats.debtors ? "text-red-300" : "text-white"}
          hint={stats.debt ? `összesen ${ft.format(stats.debt)} Ft` : "nincs lejárt tartozás"}
        />
        {locked ? (
          <Stat label="zárolva – csak megtekinthető" value={stats.total.toLocaleString("hu-HU")} icon={Lock} tone="text-gold" hint="nem szerkeszthető, nem pipálható" />
        ) : (
          <Stat label="bepipálva" value={`${stats.p1} / ${stats.p2}`} icon={ListChecks} tone="text-emerald-200" hint={CLIENT_CHECKS.map((check) => check.label).join(" / ")} />
        )}
      </div>

      {laci.any > 0 && (
        <section className="pg-panel rounded-3xl p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <BadgeCheck size={16} aria-hidden className="text-gold" /> Laci lista – fizetési jelölések
            </h2>
            <p className="text-sm text-white/50">{laci.any} ügyfélnél van jelölés; kattints egy jelölésre a szűréshez.</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {[{ value: "barmi", label: "Bármilyen jelölés", count: laci.any, dot: "" }, ...laci.tags.map(({ tag, count }) => ({ value: tag as string, label: LACI_TAGS[tag].label, count, dot: LACI_DOTS[LACI_TAGS[tag].tone] }))].map(({ value, label, count, dot }) => {
              const current = query.laci === value;
              return (
                <Link
                  key={value}
                  href={link({ laci: current ? "" : value, oldal: "", elonezet: "" })}
                  scroll={false}
                  aria-current={current ? "true" : undefined}
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition ring-inset ${
                    current ? "bg-gold text-ink-950 ring-gold" : "bg-white/5 text-white/75 ring-white/10 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {dot && <span aria-hidden className={`size-2 rounded-full ${dot}`} />}
                  {label}
                  <span className={`tabular-nums ${current ? "text-ink-950/70" : "text-white/45"}`}>{count}</span>
                </Link>
              );
            })}
          </div>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-white/55 transition hover:text-white">Mit jelentenek a jelölések?</summary>
            <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[12rem_1fr]">
              {laci.tags.map(({ tag }) => (
                <div key={tag} className="contents">
                  <dt className="font-semibold text-white/85">{LACI_TAGS[tag].label}</dt>
                  <dd className="text-white/60">{LACI_TAGS[tag].meaning || "Így áll az Excelben – ehhez a jelöléshez nem kaptunk külön magyarázatot."}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-white/40">
              A jelölések a Laci lista (Havi, Negyedéves, Féléves, Éves munkalap) sorai elé kézzel írt megjegyzések; szerződésszám alapján kerültek az ügyfelekhez. A részletek az ügyfél előnézetében és adatlapján látszanak.
            </p>
          </details>
        </section>
      )}

      <form method="get" className={`pg-panel grid gap-4 rounded-3xl p-5 sm:grid-cols-2 lg:items-end ${selects === 5 ? "lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr_1fr_auto]" : "lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr_auto]"}`}>
        <Label label="Keresés">
          <Input name="q" defaultValue={query.q} placeholder="Név, vevőkód, cím, azonosító, telefon…" />
        </Label>
        <Label label="Számlázás">
          <Select name="szamlazas" defaultValue={query.freq}>
            <option value="">Mind</option>
            {options.freqs.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </Label>
        <Label label="Van-e szerződés?">
          <Select name="szerzodes" defaultValue={query.contract}>
            <option value="">Mind</option>
            {options.contracts.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </Label>
        <Label label="Státusz">
          <Select name="statusz" defaultValue={query.status}>
            <option value="">Mind</option>
            {options.statuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </Label>
        {!locked && (
        <Label label="Pipák">
          <Select name="pipa" defaultValue={checkFilter?.value ?? ""}>
            <option value="">Mind</option>
            {CHECK_FILTERS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        </Label>
        )}
        {laci.any > 0 && (
          <Label label="Laci lista">
            <Select name="laci" defaultValue={query.laci ?? ""}>
              <option value="">Mind</option>
              <option value="barmi">Bármelyik</option>
              {laci.tags.map(({ tag }) => (
                <option key={tag} value={tag}>
                  {LACI_TAGS[tag].label}
                </option>
              ))}
            </Select>
          </Label>
        )}
        <div className={`flex flex-wrap items-center gap-2 sm:col-span-2 ${selects === 3 ? "lg:col-span-2" : "lg:col-span-1"}`}>
          {full && <input type="hidden" name="nezet" value="excel" />}
          {query.sort !== "sor" && <input type="hidden" name="rendezes" value={query.sort} />}
          {query.desc && <input type="hidden" name="irany" value="le" />}
          <button type="submit" className={buttonClass("primary")}>
            <Search size={16} aria-hidden /> Szűrés
          </button>
          {filtered && (
            <Link href={full ? `${basePath}?nezet=excel` : basePath} className={buttonClass("ghost")}>
              Törlés
            </Link>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-white/65 sm:col-span-2 lg:col-span-full">
          <input type="checkbox" name="kiemelt" value="igen" defaultChecked={query.marked} className="size-4 accent-gold" />
          Csak azok, akiknél az Excelben van kiemelt (piros vagy sárga) cella
        </label>
      </form>

      {rows.length === 0 ? (
        <Empty icon={Building2} title={filtered ? "Nincs találat" : "Még nincs ügyfél"} text={filtered ? "Próbálj más keresést vagy szűrést." : "Az ügyfelek az Excel-listából kerülnek ide."} />
      ) : (
        <section className="pg-panel overflow-hidden rounded-3xl">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/8 px-5 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-semibold">
                {total.toLocaleString("hu-HU")} ügyfél
                {filtered && <span className="font-normal text-white/50"> a szűrésnek megfelelően</span>}
              </p>
              <nav aria-label="Nézet" className="inline-flex rounded-xl bg-white/5 p-0.5 text-xs ring-1 ring-white/10 ring-inset">
                {[
                  { href: link({ nezet: "", elonezet: "" }), label: "Áttekintő", icon: Rows3, current: !full },
                  { href: link({ nezet: "excel", elonezet: "" }), label: "Minden oszlop", icon: Table2, current: full },
                ].map(({ href, label, icon: Icon, current }) => (
                  <Link
                    key={label}
                    href={href}
                    scroll={false}
                    aria-current={current ? "page" : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-[0.6rem] px-2.5 py-1.5 font-semibold transition ${current ? "bg-gold text-ink-950" : "text-white/60 hover:text-white"}`}
                  >
                    <Icon size={14} aria-hidden /> {label}
                  </Link>
                ))}
              </nav>
            </div>
            <p className="flex flex-wrap items-center gap-4 text-xs text-white/50">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-yellow-300/25 ring-1 ring-yellow-300/40" /> sárga az Excelben
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-red-300">Aa</span> piros az Excelben
              </span>
              <span>
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)}. sor{full && " · görgesd oldalra a többi oszlophoz"}
              </span>
            </p>
          </div>
          {!full ? (
            <CompactTable rows={rows} previewId={previewId} names={names} header={header} rowHref={(id) => link({ elonezet: id })} locked={locked} />
          ) : (
          <div className="max-h-[75vh] overflow-auto [scrollbar-width:thin]">
            <table className="w-max min-w-full border-separate border-spacing-0 text-left text-sm">
              <thead className="sticky top-0 z-20 bg-ink-900 text-xs text-white/55 [&_th]:border-b [&_th]:border-white/10">
                <tr>
                  {header({ label: "Sor", sort: "sor", className: "sticky left-0 z-30 w-14 bg-ink-900" })}
                  {header({ label: "Ügyfél", sort: "nev", className: "sticky left-14 z-30 min-w-64 bg-ink-900 shadow-[1px_0_0_rgb(255_255_255/0.08)]" })}
                  {laci.any > 0 && header({ label: "Laci lista" }, "laci")}
                  {TABLE_COLS.map((col) => header({ label: labels.get(col) ?? col, sort: SORT_BY_COL[col] }, col))}
                  {!locked && CLIENT_CHECKS.map((check) => header({ label: check.label, className: "text-center" }, check.key))}
                </tr>
              </thead>
              <tbody className="[&_td]:border-b [&_td]:border-white/6">
                {rows.map((row) => {
                  const byCol = new Map(row.cols.map((column) => [column.col, column]));
                  const id = String(row._id);
                  const active = previewId === id;
                  return (
                    <ClickableRow key={id} href={link({ elonezet: id })} active={active}>
                      <td className={`sticky left-0 z-10 px-3 py-2.5 align-top text-xs text-white/40 tabular-nums ${active ? "bg-[#1a1d26]" : "bg-ink-900 group-hover:bg-[#15171f]"}`}>{row.seq}.</td>
                      <td
                        style={fillStyle(byCol.get("B")) ?? fillStyle(byCol.get("C"))}
                        className={`sticky left-14 z-10 min-w-64 px-3 py-2.5 align-top shadow-[1px_0_0_rgb(255_255_255/0.08)] ${active ? "bg-[#1a1d26]" : "bg-ink-900 group-hover:bg-[#15171f]"}`}
                      >
                        <Link
                          href={link({ elonezet: id })}
                          scroll={false}
                          className={`block max-w-64 font-semibold [overflow-wrap:anywhere] group-hover:text-gold ${isRed(byCol.get("B")) || isRed(byCol.get("C")) ? "text-red-300" : ""}`}
                        >
                          {row.summary.name}
                        </Link>
                        <span className="mt-0.5 block text-xs text-white/45">{row.key}</span>
                      </td>
                      {laci.any > 0 && (
                        <td className="px-3 py-2.5 align-top">
                          {row.laci ? (
                            <span className="flex flex-col items-start gap-1">
                              <LaciBadges laci={row.laci} max={3} />
                              {row.laci.notes.map((note) => (
                                <span key={`${note.sheet}-${note.row}`} className="text-xs whitespace-nowrap text-white/45">
                                  {[note.note, note.extra].filter(Boolean).join(" · ")}
                                </span>
                              ))}
                            </span>
                          ) : (
                            <span className="text-white/20">—</span>
                          )}
                        </td>
                      )}
                      {TABLE_COLS.map((col) => (
                        <TableCell key={col} column={byCol.get(col)} wide={LONG_COLS.has(col)} />
                      ))}
                      {!locked && <CheckCells row={row} names={names} />}
                    </ClickableRow>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
          {pages > 1 && (
            <nav aria-label="Lapozás" className="flex items-center justify-between gap-3 border-t border-white/8 px-5 py-3 text-sm">
              {page > 1 ? (
                <Link href={link({ oldal: String(page - 1), elonezet: "" })} className={buttonClass("ghost", "sm")}>
                  <ChevronLeft size={15} aria-hidden /> Előző
                </Link>
              ) : (
                <span />
              )}
              {/* Ugrás oldalra: a szám beírása után Enter (vagy az „Ugrás” gomb); a szűrők és a rendezés megmaradnak. */}
              <form action={basePath} method="get" className="flex items-center gap-2 text-white/50">
                {[...new URL(link({ oldal: "", elonezet: "" }), "http://x").searchParams].map(([key, value]) => (
                  <input key={key} type="hidden" name={key} value={value} />
                ))}
                <label htmlFor="ugras-oldalra" className="sr-only">
                  Ugrás oldalra
                </label>
                <input
                  id="ugras-oldalra"
                  name="oldal"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={pages}
                  defaultValue={page}
                  key={page}
                  title="Írd be az oldalszámot, majd nyomj Entert"
                  className="h-8 w-16 rounded-lg border border-white/15 bg-white/5 px-2 text-center text-white outline-none [appearance:textfield] focus:border-gold-bright/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span>/ {pages} oldal</span>
                <button type="submit" className={buttonClass("ghost", "sm")}>
                  Ugrás
                </button>
              </form>
              {page < pages ? (
                <Link href={link({ oldal: String(page + 1), elonezet: "" })} className={buttonClass("ghost", "sm")}>
                  Következő <ChevronRight size={15} aria-hidden />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      )}

      {previewId && <Preview id={previewId} closeHref={link({ elonezet: "" })} />}
    </div>
  );
}

type Row = Awaited<ReturnType<typeof listClientRows>>["rows"][number];
type HeaderFn = (options: { label: string; sort?: ClientSort; className?: string }, key?: string) => React.ReactNode;

/** A sor végén a két jelölőnégyzet (alapból üres); az egér alatt látszik, ki pipálta utoljára. */
function CheckCells({ row, names }: { row: Pick<ClientDocument, "_id" | "checks" | "summary">; names: Map<string, string> }) {
  return CLIENT_CHECKS.map((check) => {
    const state = row.checks?.[check.key];
    return (
      <td key={check.key} className="px-1 py-1 text-center align-middle">
        <span className="inline-grid">
          <ClientCheck id={String(row._id)} which={check.key} label={check.label} name={row.summary.name} checked={Boolean(state?.on)} by={state ? names.get(String(state.by)) : undefined} />
        </span>
      </td>
    );
  });
}

/** Áttekintő nézet: ügyfelenként egyetlen sor a legfontosabb adatokkal, a végén a két jelölőnégyzettel. */
function CompactTable({ rows, previewId, names, header, rowHref, locked }: { rows: Row[]; previewId: string; names: Map<string, string>; header: HeaderFn; rowHref: (id: string) => string; locked: boolean }) {
  return (
    <div className="overflow-x-auto [scrollbar-width:thin]">
      <table className="w-full min-w-[64rem] table-fixed border-separate border-spacing-0 text-left text-sm">
        <thead className="bg-ink-900 text-xs text-white/55 [&_th]:border-b [&_th]:border-white/10">
          <tr>
            {header({ label: "#", sort: "sor", className: "w-11" })}
            {header({ label: "Ügyfél", sort: "nev" })}
            {header({ label: "Státusz", sort: "statusz", className: "w-[6.75rem]" })}
            {header({ label: "Település", sort: "telepules", className: "w-28" })}
            {header({ label: "Számlázás", sort: "szamlazas", className: "w-[6.5rem]" })}
            {header({ label: "Éves díj", sort: "dij", className: "w-[6.5rem] text-right" })}
            {header({ label: "Objektum", className: "w-28" })}
            {header({ label: "Tartozás", sort: "tartozas", className: "w-24 text-right" })}
            {header({ label: "Kiem.", className: "w-16 text-center" })}
            {!locked && CLIENT_CHECKS.map((check) => header({ label: check.label, className: "w-[3.75rem] px-1 text-center" }, check.key))}
          </tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-white/6 [&>tr:nth-child(even):not([aria-selected=true])]:bg-white/[0.025]">
          {rows.map((row) => {
            const id = String(row._id);
            const s = row.summary;
            const yellow = row.cols.filter((column) => column.mark === "sarga").length;
            const red = row.cols.filter((column) => column.mark === "piros").length;
            // Az Excel-színek (háttér, piros betű) a megfelelő oszlopból: név ← vevőkód (B) / név (C), státusz ← A, …
            const byCol = new Map(row.cols.map((column) => [column.col, column]));
            const cell = (col: string) => ({ style: fillStyle(byCol.get(col)), red: isRed(byCol.get(col)) });
            const nameCell = { style: fillStyle(byCol.get("B")) ?? fillStyle(byCol.get("C")), red: isRed(byCol.get("B")) || isRed(byCol.get("C")) };
            const redText = (on: boolean) => (on ? "font-medium text-red-300" : "text-white/80");
            return (
              <ClickableRow key={id} href={rowHref(id)} active={previewId === id}>
                <td className="px-3 py-1.5 text-xs whitespace-nowrap text-white/40 tabular-nums">{row.seq}.</td>
                <td className="px-3 py-1.5" style={nameCell.style}>
                  <span className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
                    <Link href={rowHref(id)} scroll={false} title={s.name} className={`min-w-[45%] truncate font-semibold group-hover:text-gold ${nameCell.red ? "text-red-300" : ""}`}>
                      {s.name}
                    </Link>
                    <span title={row.key} className="min-w-0 shrink-[4] truncate text-xs text-white/40">
                      {row.key}
                    </span>
                    {row.laci && (
                      <span className="ml-auto max-w-[55%] shrink-0 self-center overflow-hidden">
                        <LaciBadges laci={row.laci} />
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-3 py-1.5" style={cell("A").style}>{s.status ? <Pill tone={s.status === "RENDBEN" ? "ok" : "error"}>{s.status === "RENDBEN" ? "Rendben" : "Nem rendben"}</Pill> : <span className="text-white/20">—</span>}</td>
                <td className={`truncate px-3 py-1.5 whitespace-nowrap ${redText(cell("F").red)}`} style={cell("F").style} title={[s.zip, s.city, s.street].filter(Boolean).join(" ")}>
                  {s.city || <span className="text-white/20">—</span>}
                </td>
                <td className={`truncate px-3 py-1.5 whitespace-nowrap ${redText(cell("I").red)}`} style={cell("I").style} title={s.freq}>{s.freq || <span className="text-white/20">—</span>}</td>
                <td className={`px-3 py-1.5 text-right whitespace-nowrap tabular-nums ${redText(cell("K").red)}`} style={cell("K").style}>{s.fee !== null ? `${ft.format(s.fee)} Ft` : <span className="text-white/20">—</span>}</td>
                <td className="overflow-hidden px-3 py-1.5 whitespace-nowrap [&_span.flex-wrap]:flex-nowrap" style={cell("N").style} title={s.ids.join(", ")}>
                  <IdChips ids={s.ids} max={2} isRedId={redIdTest(byCol.get("N"))} />
                </td>
                <td className={`px-3 py-1.5 text-right whitespace-nowrap tabular-nums ${s.debt > 0 ? "font-semibold text-red-300" : "text-white/20"}`} style={cell("S").style}>
                  {s.debt > 0 ? `${ft.format(s.debt)} Ft` : "—"}
                </td>
                <td className="px-3 py-1.5 text-center whitespace-nowrap" title={yellow || red ? `${yellow} sárga, ${red} piros cella az Excelben` : "Nincs kiemelés"}>
                  {yellow || red ? (
                    <span className="inline-flex items-center gap-1.5 text-xs tabular-nums">
                      {yellow > 0 && (
                        <span className="inline-flex items-center gap-1 text-yellow-200">
                          <span className="size-2 rounded-full bg-yellow-300" aria-hidden />
                          {yellow}
                        </span>
                      )}
                      {red > 0 && (
                        <span className="inline-flex items-center gap-1 text-red-300">
                          <span className="size-2 rounded-full bg-red-400" aria-hidden />
                          {red}
                        </span>
                      )}
                    </span>
                  ) : (
                    <CircleCheck size={14} aria-label="Nincs kiemelés" className="inline text-white/20" />
                  )}
                </td>
                {!locked && <CheckCells row={row} names={names} />}
              </ClickableRow>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Előnézet jobb oldali panelben: az ügyfél minden adata, gyors szerkesztés- és adatlap-gombbal, a legutóbbi eseményekkel. */
async function Preview({ id, closeHref }: { id: string; closeHref: string }) {
  const client = await getClient(id);
  if (!client) return null;
  const [names, history] = await Promise.all([nameMap(), listLog({ targetId: id }, { limit: 6 })]);
  const now = new Date();
  const name = clientName(client);
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={`${name} – előnézet`}>
      <CloseOnEscape href={closeHref} />
      <Link href={closeHref} scroll={false} aria-label="Előnézet bezárása" className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm" />
      <aside className="pg-rise absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col border-l border-white/10 bg-ink-900 shadow-2xl [animation-duration:0.35s]">
        <header className="border-b border-white/8 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-[0.2em] text-gold uppercase">Előnézet · {client.seq}. ügyfél</p>
              <h2 className="mt-1 font-display text-2xl leading-tight font-semibold [overflow-wrap:anywhere]">{name}</h2>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-white/50">
                {client.key}
                {client.status && <Pill tone={client.status === "RENDBEN" ? "ok" : "error"}>{client.status}</Pill>}
              </p>
            </div>
            <Link href={closeHref} scroll={false} aria-label="Bezárás" className="grid size-10 shrink-0 place-items-center rounded-xl text-white/60 transition hover:bg-white/8 hover:text-white">
              <X size={20} aria-hidden />
            </Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {client.list ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-white/55 ring-1 ring-white/10 ring-inset">
                <Lock size={15} aria-hidden className="text-gold" /> Zárolva – nem szerkeszthető
              </span>
            ) : (
              <Link href={`/ugyfelek/${id}/szerkesztes`} className={buttonClass("primary", "sm")}>
                <PencilLine size={15} aria-hidden /> Szerkesztés
              </Link>
            )}
            <Link href={`/ugyfelek/${id}`} className={buttonClass("secondary", "sm")}>
              <ExternalLink size={15} aria-hidden /> Teljes adatlap
            </Link>
          </div>
          {client.updatedAt && (
            <p className="mt-3 text-xs text-white/45">
              Utoljára szerkesztette {names.get(String(client.updatedBy)) ?? "?"}, {formatAgo(client.updatedAt, now)}
            </p>
          )}
        </header>
        <div className="flex-1 overflow-y-auto p-5 [scrollbar-width:thin] sm:p-6">
          {client.laci && (
            <div className="mb-6">
              <LaciPanel laci={client.laci} compact />
            </div>
          )}
          <ClientSections cols={client.cols} compact />
          {history.rows.length > 0 && (
            <section className="mt-8">
              <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-gold uppercase">
                <History size={14} aria-hidden /> Legutóbbi események
              </h3>
              <ul className="divide-y divide-white/6">
                {history.rows.map((entry) => (
                  <LogRow key={String(entry._id)} entry={entry} now={now} />
                ))}
              </ul>
              <Link href={`/ugyfelek/${id}`} className="mt-2 inline-block text-sm text-gold underline-offset-4 hover:underline">
                Összes esemény az adatlapon →
              </Link>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
