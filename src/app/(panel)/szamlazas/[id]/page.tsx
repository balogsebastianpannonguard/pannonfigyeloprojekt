import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CircleAlert, History, MailCheck, PencilLine, ReceiptText, Trash2 } from "lucide-react";
import { BillingForm } from "@/components/billing-form";
import { ConfirmButton } from "@/components/confirm-button";
import { LogRow } from "@/components/log-row";
import { PageTitle } from "@/components/page-title";
import { Panel, Skeleton } from "@/components/ui";
import { billingValues, getBilling } from "@/lib/billing";
import { deleteBilling } from "@/lib/billing-actions";
import { BILLING_FIELDS, displayValue } from "@/lib/billing-fields";
import { formatAgo, formatStamp } from "@/lib/dates";
import { listLog } from "@/lib/log";
import { requireUser } from "@/lib/session";
import { nameMap } from "@/lib/workspace";

export const metadata: Metadata = { title: "Számlázási adatlap" };

export default function BillingDetailPage({ params }: PageProps<"/szamlazas/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem]" />}>
      <BillingDetail params={params} />
    </Suspense>
  );
}

async function BillingDetail({ params }: Pick<PageProps<"/szamlazas/[id]">, "params">) {
  await requireUser();
  const { id } = await params;
  const doc = await getBilling(id);
  if (!doc) notFound();
  const [people, history] = await Promise.all([nameMap(), listLog({ targetId: String(doc._id) }, { limit: 50 })]);
  const values = billingValues(doc);
  const now = new Date();
  const notice = doc.notification;

  return (
    <div className="space-y-8">
      <Link href="/szamlazas" className="inline-flex items-center gap-1.5 text-sm text-white/55 transition hover:text-white">
        <ArrowLeft size={15} aria-hidden /> Vissza a számlázási listához
      </Link>
      <PageTitle eyebrow={`Számlázás · ${doc.objectCode}`} title={doc.billingName}>
        Felvette {people.get(String(doc.createdBy)) ?? "?"}, {formatStamp(doc.createdAt)}
        {doc.updatedAt.getTime() !== doc.createdAt.getTime() && (
          <>
            {" "}
            · utoljára módosította {people.get(String(doc.updatedBy)) ?? "?"}, {formatAgo(doc.updatedAt, now)}
          </>
        )}
      </PageTitle>

      {notice && (
        <p
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
            notice.failed.length ? "border-amber-300/20 bg-amber-400/8 text-amber-100/85" : "border-emerald-300/15 bg-emerald-400/6 text-emerald-100/80"
          }`}
        >
          {notice.failed.length ? (
            <CircleAlert size={17} aria-hidden className="mt-0.5 shrink-0 text-amber-300" />
          ) : (
            <MailCheck size={17} aria-hidden className="mt-0.5 shrink-0 text-emerald-300" />
          )}
          <span>
            Utolsó e-mail-értesítés: {formatStamp(notice.at)}
            {notice.sent.length > 0 && ` · elküldve: ${notice.sent.join(", ")}`}
            {notice.failed.length > 0 && ` · nem sikerült: ${notice.failed.join(", ")}`}
          </span>
        </p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <Panel title="Számlázási adatok" icon={ReceiptText}>
            <dl className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
              {BILLING_FIELDS.map(({ key, label }) => (
                <div key={key} className={`border-t border-white/6 py-3 first:border-t-0 sm:[&:nth-child(2)]:border-t-0 ${key === "note" || key === "billingAddress" ? "sm:col-span-2" : ""}`}>
                  <dt className="text-xs font-semibold tracking-[0.12em] text-white/40 uppercase">{label}</dt>
                  <dd
                    className={`mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] ${values[key] ? "text-white" : "text-white/30"} ${
                      key === "fee" ? "font-display text-lg font-semibold text-gold-bright tabular-nums" : ""
                    } ${key === "taxNumber" || key === "objectCode" ? "font-mono text-sm" : ""}`}
                  >
                    {displayValue(key, values[key])}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="Szerkesztés" icon={PencilLine}>
            <BillingForm id={String(doc._id)} version={doc.updatedAt.toISOString()} values={values} />
          </Panel>

          <form action={deleteBilling}>
            <input type="hidden" name="id" value={String(doc._id)} />
            <ConfirmButton message={`Biztosan törlöd „${doc.billingName}” számlázási adatait? Az adatok a naplóban megmaradnak.`}>
              <Trash2 size={16} aria-hidden /> Törlés a listáról
            </ConfirmButton>
          </form>
        </div>

        <Panel title="Előzmények" icon={History}>
          {history.rows.length === 0 ? (
            <p className="text-sm text-white/50">Még nincs bejegyzés.</p>
          ) : (
            <ul className="divide-y divide-white/6">
              {history.rows.map((entry) => (
                <LogRow key={String(entry._id)} entry={entry} now={now} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
