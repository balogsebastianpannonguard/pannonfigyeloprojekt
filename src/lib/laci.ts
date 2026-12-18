/**
 * A „Laci lista” (Orosz László szerződéslistái: Havi / Negyedéves / Féléves / Éves munkalap) kézi jelölései:
 * a sor elé írt megjegyzés („fizetve”, „lezárni”, „elvezetni”…) és a mellette álló „fsz kiment”.
 * Az importszkript (scripts/import-laci-notes.mjs) szerződésszám alapján köti az ügyfelekhez, és ugyanezeket
 * a kulcsokat számolja ki – ha itt új jelölés kerül be, ott is kell.
 * Tiszta leírás: kliensen és szerveren is használható.
 */

export type LaciTone = "ok" | "error" | "warning" | "info" | "muted";

/**
 * Jelölésfajták. A `meaning` a kollégáktól kapott jelmagyarázat; amelyik jelöléshez nem kaptunk magyarázatot,
 * annál nincs – ott csak az Excel szövege látszik, nem találgatunk. A `short` a lista keskeny sorában látszó rövid alak.
 */
export const LACI_TAGS = {
  fizetve: { label: "Fizetve", tone: "ok", meaning: "Fizetve." },
  fizetve2022: { label: "2022-es elvezetve, fizetve", short: "Fizetve · 2022", tone: "ok", meaning: "A 2023-as ki van fizetve, a 2022-est töröljük." },
  elvezetni: { label: "Elvezetni", tone: "error", meaning: "Le kell írni költségként, nem fog befolyni." },
  torolni: { label: "Törölni", tone: "error", meaning: "Le kell írni költségként, nem fog befolyni." },
  felujitas: { label: "Felújítás", tone: "warning", meaning: "Azt mondták, felújítás volt – utána kell nézni." },
  lemondta: { label: "Lemondta", tone: "info", meaning: "Lemondták, csak nem jutott el." },
  sztorno: { label: "Sztornó", tone: "info", meaning: "Lemondta, csak nem jutott el." },
  lezarni: { label: "Lezárni", tone: "warning", meaning: "" },
  beszeltunk: { label: "Beszéltünk", tone: "warning", meaning: "" },
  sztornozni: { label: "Sztornózni", tone: "info", meaning: "" },
  egyeb: { label: "Egyéb jelölés", tone: "muted", meaning: "" },
  /** A megjegyzés melletti oszlop: „fsz kiment”. */
  fsz: { label: "fsz kiment", tone: "muted", meaning: "" },
} as const satisfies Record<string, { label: string; short?: string; tone: LaciTone; meaning: string }>;

export type LaciTag = keyof typeof LACI_TAGS;
export const LACI_TAG_KEYS = Object.keys(LACI_TAGS) as LaciTag[];
export const isLaciTag = (value: string): value is LaciTag => value in LACI_TAGS;

/** Egy jelölt sor a Laci listából (egy szerződés). */
export type LaciNote = {
  /** Munkalap, pl. „Laci lista – Éves”, és a sor száma az Excelben. */
  sheet: string;
  row: number;
  /** Számlázási gyakoriság a munkalap szerint: Havi / Negyedéves / Féléves / Éves. */
  freq: string;
  contract: string;
  /** A sor státusza az Excelben: FIZET / NEM FIZET / RÉGI TARTOZÁS (a kézi jelölés ezt írja felül). */
  status: string;
  /** A kézi megjegyzés szó szerint (pl. „lemondta, 2 hónapra javítva”) és a fajtája. */
  note?: string;
  tag?: LaciTag;
  /** A megjegyzés melletti oszlop szó szerint (pl. „fsz kiment”). */
  extra?: string;
  /** Lejárt távfelügyeleti díj az Excel szerint: összesen, ebből 2026-os, ebből 2025-ös és korábbi. */
  debt: number | null;
  debt26: number | null;
  debtOld: number | null;
  /** Lejárt, kifizetetlen díjszámlák (soronként: számlaszám: összeg, határidő). */
  invoices?: string;
  /** „Részletes státusz” az Excelben. */
  detail?: string;
};

export type LaciInfo = {
  file: string;
  importedAt: Date;
  /** A szűréshez: a sorok jelölésfajtái (és `fsz`, ha „fsz kiment” áll mellette). */
  tags: LaciTag[];
  notes: LaciNote[];
};

/** A listában mutatott címkék: a megjegyzések fajtái; ha csak „fsz kiment” áll a sorban, az. */
export function laciBadges(laci?: Pick<LaciInfo, "tags">): LaciTag[] {
  const tags = (laci?.tags ?? []).filter(isLaciTag);
  const main = tags.filter((tag) => tag !== "fsz");
  return main.length ? main : tags;
}

/** Egysoros összefoglaló (az egér alatti szöveghez). */
export function laciTitle(laci?: Pick<LaciInfo, "notes">) {
  return (laci?.notes ?? [])
    .map((note) => {
      const meaning = note.tag ? LACI_TAGS[note.tag].meaning : "";
      const said = [note.note, note.extra].filter(Boolean).map((text) => `„${text}”`).join(" + ");
      return `${note.contract} (${note.freq}): ${said}${meaning ? ` – ${meaning}` : ""}`;
    })
    .join("\n");
}
