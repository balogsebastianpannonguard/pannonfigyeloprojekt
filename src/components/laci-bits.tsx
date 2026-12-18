import { BadgeCheck, FileSpreadsheet } from "lucide-react";
import { Pill } from "@/components/ui";
import { formatStamp } from "@/lib/dates";
import { LACI_TAGS, laciBadges, laciTitle, type LaciInfo, type LaciTag, type LaciTone } from "@/lib/laci";

const ft = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 0 });
const money = (value: number | null) => (typeof value === "number" ? `${ft.format(value)} Ft` : "—");

export function LaciPill({ tag, short = false }: { tag: LaciTag; short?: boolean }) {
  const info: { label: string; short?: string; tone: LaciTone } = LACI_TAGS[tag];
  return <Pill tone={info.tone}>{(short && info.short) || info.label}</Pill>;
}

/** A lista sorában: a Laci lista jelölése(i) címkeként; a részletek az egér alatt (és az előnézetben). */
export function LaciBadges({ laci, max = 2 }: { laci?: LaciInfo; max?: number }) {
  const badges = laciBadges(laci);
  if (!badges.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1" title={`Laci lista\n${laciTitle(laci)}`}>
      {badges.slice(0, max).map((tag) => (
        <LaciPill key={tag} tag={tag} short />
      ))}
      {badges.length > max && <span className="text-xs text-white/45">+{badges.length - max}</span>}
    </span>
  );
}

/** Az adatlapon és az előnézetben: a Laci lista minden jelölt sora az ügyfélhez, magyarázattal és az Excel adataival. */
export function LaciPanel({ laci, compact = false }: { laci?: LaciInfo; compact?: boolean }) {
  if (!laci?.notes.length) return null;
  return (
    <section className={compact ? "rounded-2xl border border-gold/25 bg-gold/[0.04] p-4" : "pg-panel rounded-3xl border border-gold/25 p-5 sm:p-6"}>
      <h2 className={compact ? "mb-3 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-gold uppercase" : "mb-4 flex items-center gap-2.5 font-display text-lg font-semibold"}>
        {compact ? (
          <BadgeCheck size={14} aria-hidden />
        ) : (
          <span className="grid size-8 place-items-center rounded-lg bg-gold/15 text-gold">
            <BadgeCheck size={16} aria-hidden />
          </span>
        )}
        Laci lista – fizetési jelölés
      </h2>
      <ul className="space-y-4">
        {laci.notes.map((note) => {
          const meaning = note.tag ? LACI_TAGS[note.tag].meaning : "";
          return (
            <li key={`${note.sheet}-${note.row}`} className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {note.tag && <LaciPill tag={note.tag} />}
                {note.extra && note.tag !== "sztornozni" && <Pill tone="muted">{note.extra}</Pill>}
                {meaning && <span className="text-sm font-medium text-white/90">{meaning}</span>}
              </div>
              <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[13rem_1fr]">
                <dt className="text-white/50">Megjegyzés az Excelben</dt>
                <dd className="text-white/90">
                  {[note.note, note.extra].filter(Boolean).map((text, index) => (
                    <span key={index}>
                      {index > 0 && <span className="text-white/35"> · </span>}„{text}”
                    </span>
                  ))}
                </dd>
                <dt className="text-white/50">Szerződés</dt>
                <dd className="text-white/90">
                  <span className="font-mono text-[0.8rem]">{note.contract}</span> · {note.freq} számlázás
                </dd>
                <dt className="text-white/50">Státusz az Excelben</dt>
                <dd className="text-white/90">
                  {note.status}
                  {note.detail && <span className="text-white/50"> – {note.detail}</span>}
                </dd>
                <dt className="text-white/50">Lejárt távfelügyeleti díj</dt>
                <dd className="text-white/90 tabular-nums">
                  {money(note.debt)}
                  {(note.debt26 || note.debtOld) ? (
                    <span className="text-white/50">
                      {" "}
                      (2026-os: {money(note.debt26)} · 2025-ös és korábbi: {money(note.debtOld)})
                    </span>
                  ) : null}
                </dd>
                {note.invoices && (
                  <>
                    <dt className="text-white/50">Lejárt díjszámlák az Excelben</dt>
                    <dd className="text-white/80">
                      <ul className="space-y-0.5">
                        {note.invoices.split("\n").map((line, index) => (
                          <li key={index} className="flex gap-2">
                            <span className="text-gold/60">•</span>
                            {line.trim()}
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </>
                )}
              </dl>
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-white/40">
                <FileSpreadsheet size={13} aria-hidden className="text-gold/70" />„{note.sheet}” munkalap, {note.row}. sor
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-white/8 pt-3 text-xs text-white/40">
        Forrás: {laci.file} · beolvasva {formatStamp(laci.importedAt)}. A fenti összegek és a státusz az Excel állapotát mutatják; a kézi jelölés ezt egészíti ki.
      </p>
    </section>
  );
}
