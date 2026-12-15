import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CircleAlert, Download, MailCheck, MailWarning, Plus, ReceiptText, Search, X } from "lucide-react";
import { BillingForm } from "@/components/billing-form";
import { PageTitle } from "@/components/page-title";
import { Empty, Panel, Skeleton, buttonClass, fieldClass } from "@/components/ui";
import { listBilling } from "@/lib/billing";
import { formatBillingDay, formatFee } from "@/lib/billing-fields";
import { billingNotifyNames } from "@/lib/billing-mail";
import { formatAgo, formatStamp } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import { nameMap } from "@/lib/workspace";

export const metadata: Metadata = { title: "Számlázás" };

const names = (list: string[]) => (list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} és ${list[list.length - 1]}`);

export default function BillingPage({ searchParams }: PageProps<"/szamlazas">) {
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Számlázás" title="Új ügyfelek" accent="számlázási adatai.">
        Itt rögzíthetők az új ügyfelek számlázáshoz szükséges adatai. Minden felvételről és módosításról e-mail-értesítés megy a számlázásnak, és a
        teljes előzmény a naplóban marad.
      </PageTitle>
      <Suspense fallback={<Skeleton className="h-[36rem]" />}>
        <Billing searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Billing({ searchParams }: Pick<PageProps<"/szamlazas">, "searchParams">) {
  await requireUser();
  const [rows, people, params] = await Promise.all([listBilling(), nameMap(), searchParams]);
  const q = (typeof params.q === "string" ? params.q : "").trim().slice(0, 80);
  const needle = q.toLocaleLowerCase("hu");
  const visible = needle
    ? rows.filter((row) =>
        [row.objectCode, row.billingName, row.billingAddress, row.taxNumber, row.contractNumber].some((value) => value?.toLocaleLowerCase("hu").includes(needle)),
      )
    : rows;
  const recipients = billingNotifyNames();
  const now = new Date();

  return (
    <div className="space-y-8">
      <div
        className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${
          recipients.length ? "border-emerald-300/15 bg-emerald-400/6 text-emerald-100/80" : "border-amber-300/20 bg-amber-400/8 text-amber-100/85"
        }`}
      >
        {recipients.length ? (
          <MailCheck size={18} aria-hidden className="mt-0.5 shrink-0 text-emerald-300" />
        ) : (
          <MailWarning size={18} aria-hidden className="mt-0.5 shrink-0 text-amber-300" />
        )}
        <p>
          {recipients.length ? (
            <>
              Mentéskor automatikus e-mail-értesítést kap: <strong className="font-semibold text-white">{names(recipients)}</strong>.
            </>
          ) : (
            "Az e-mail-értesítés címzettje még nincs beállítva, ezért most nem megy ki levél. Az adatok ettől függetlenül mentődnek."
          )}
        </p>
      </div>

      <Panel title="Új ügyfél felvétele" icon={Plus}>
        <BillingForm />
      </Panel>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">Felvett ügyfelek</h2>
            <p className="text-sm text-white/45">
              {q ? `${visible.length} találat a(z) ${rows.length} ügyfélből` : `${rows.length} ügyfél`} · a legújabb felül
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form action="/szamlazas" className="relative">
              <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-white/35" />
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Keresés: név, azonosító, adószám…"
                aria-label="Keresés a számlázási listában"
                className={`${fieldClass} h-10 w-72 max-w-full pl-9 text-sm`}
              />
            </form>
            {q && (
              <Link href="/szamlazas" className={buttonClass("ghost", "sm")}>
                <X size={15} aria-hidden /> Szűrés törlése
              </Link>
            )}
            {rows.length > 0 && (
              <a href={`/szamlazas/export${q ? `?q=${encodeURIComponent(q)}` : ""}`} className={buttonClass("secondary", "sm")}>
                <Download size={15} aria-hidden /> Letöltés (Excel/CSV)
              </a>
            )}
          </div>
        </div>

        {visible.length === 0 ? (
          <Empty
            icon={ReceiptText}
            title={q ? "Nincs találat" : "Még nincs felvett ügyfél"}
            text={q ? "Próbálj más keresőszót." : "Az első ügyfelet a fenti „Új ügyfél felvétele” résznél rögzítheted."}
          />
        ) : (
          <div className="pg-panel overflow-hidden rounded-3xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[60rem] text-left text-sm">
                <thead className="border-b border-white/8 text-[0.68rem] tracking-[0.14em] text-white/40 uppercase">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Objektum</th>
                    <th className="px-3 py-3 font-semibold">Számlázási név és cím</th>
                    <th className="px-3 py-3 font-semibold">Adószám</th>
                    <th className="px-3 py-3 text-right font-semibold">Díj</th>
                    <th className="px-3 py-3 font-semibold">Kezdés</th>
                    <th className="px-3 py-3 font-semibold">Gyakoriság</th>
                    <th className="px-5 py-3 font-semibold">Felvette</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {visible.map((row) => {
                    const href = `/szamlazas/${row._id}`;
                    const failed = row.notification?.failed.length;
                    return (
                      <tr key={String(row._id)} className="group transition hover:bg-white/3">
                        <td className="px-5 py-3.5 align-top">
                          <span className="inline-flex rounded-lg bg-white/6 px-2 py-1 font-mono text-xs text-white/80 ring-1 ring-white/8 ring-inset">{row.objectCode}</span>
                        </td>
                        <td className="max-w-[22rem] px-3 py-3.5 align-top">
                          <Link href={href} className="font-semibold text-white underline-offset-4 group-hover:text-gold hover:underline">
                            {row.billingName}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-white/45" title={row.billingAddress}>
                            {row.billingAddress}
                          </p>
                          {row.contractNumber && <p className="mt-0.5 text-xs text-white/35">Szerződés: {row.contractNumber}</p>}
                        </td>
                        <td className="px-3 py-3.5 align-top font-mono text-xs whitespace-nowrap text-white/70">{row.taxNumber || <span className="text-white/25">–</span>}</td>
                        <td className="px-3 py-3.5 text-right align-top whitespace-nowrap">
                          <span className="font-semibold tabular-nums">{formatFee(row.fee)}</span>
                          {row.discount && <p className="mt-0.5 text-xs text-emerald-300/80">kedv.: {row.discount}</p>}
                        </td>
                        <td className="px-3 py-3.5 align-top whitespace-nowrap text-white/75">{formatBillingDay(row.billingStart)}</td>
                        <td className="px-3 py-3.5 align-top text-white/70">
                          {row.paymentFrequency || <span className="text-white/25">–</span>}
                          {row.billingMethod && <p className="mt-0.5 text-xs text-white/40">{row.billingMethod}</p>}
                        </td>
                        <td className="px-5 py-3.5 align-top whitespace-nowrap">
                          <p className="text-white/75">{people.get(String(row.createdBy)) ?? "?"}</p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-white/40" title={formatStamp(row.createdAt)}>
                            {formatAgo(row.createdAt, now)}
                            {failed ? <CircleAlert size={12} aria-label="Az értesítő levél nem ment el" className="text-amber-300" /> : null}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
