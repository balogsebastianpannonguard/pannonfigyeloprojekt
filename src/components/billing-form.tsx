"use client";

import { useActionState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, LoaderCircle, Plus, Save } from "lucide-react";
import { Input, Textarea, buttonClass } from "@/components/ui";
import { useKeepForm } from "@/components/use-keep-form";
import { createBilling, updateBilling } from "@/lib/billing-actions";
import { BILLING_METHODS, PAYMENT_FREQUENCIES, type BillingValues } from "@/lib/billing-fields";
import type { FormState } from "@/lib/form";

/** 25000 → „25 000” (a szerkesztőben is jól olvasható legyen; a mentés a szóközt figyelmen kívül hagyja). */
function groupDigits(value: string) {
  const [whole, fraction] = value.split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${fraction ? `,${fraction}` : ""}`;
}

function Field({ label, required, hint, children, className = "" }: { label: string; required?: boolean; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1.5 flex items-baseline gap-1 text-sm font-medium text-white/70">
        {label}
        {required ? (
          <span aria-hidden className="text-gold">
            *
          </span>
        ) : (
          <span className="text-xs font-normal text-white/30">(nem kötelező)</span>
        )}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-white/40">{hint}</span>}
    </label>
  );
}

function Group({ no, title, children }: { no: string; title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-4 flex items-center gap-2.5 text-xs font-semibold tracking-[0.18em] text-white/45 uppercase">
        <span className="grid size-6 place-items-center rounded-md bg-gold/12 font-display text-[0.7rem] tracking-normal text-gold">{no}</span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/** Új ügyfél felvétele (`id` nélkül) vagy egy meglévő számlázási adatlap szerkesztése. */
export function BillingForm({ id, version, values }: { id?: string; version?: string; values?: BillingValues }) {
  const editing = Boolean(id);
  const [state, action, pending] = useActionState<FormState, FormData>(editing ? updateBilling : createBilling, {});
  const { ref, onSubmit } = useKeepForm(action, state, { resetOnOk: !editing });
  const v = values;

  return (
    <form ref={ref} onSubmit={onSubmit} className="@container space-y-8">
      {id && <input type="hidden" name="id" value={id} />}
      {version && <input type="hidden" name="version" value={version} />}

      <Group no="1" title="Ügyfél és objektum">
        <div className="grid gap-4 @xl:grid-cols-[14rem_minmax(0,1fr)]">
          <Field label="Objektum azonosító" required>
            <Input name="objectCode" required maxLength={60} defaultValue={v?.objectCode} placeholder="pl. PG-01234" autoComplete="off" />
          </Field>
          <Field label="Számlázási név" required>
            <Input name="billingName" required minLength={2} maxLength={200} defaultValue={v?.billingName} placeholder="pl. Minta Kereskedelmi Kft." autoComplete="off" />
          </Field>
          <Field label="Számlázási cím" required className="@xl:col-start-2">
            <Input name="billingAddress" required minLength={5} maxLength={300} defaultValue={v?.billingAddress} placeholder="pl. 4025 Debrecen, Piac utca 1." autoComplete="off" />
          </Field>
          <Field label="Adószám" hint="Magánszemélynél üresen hagyható." className="@xl:col-start-1 @xl:row-start-2">
            <Input name="taxNumber" maxLength={40} defaultValue={v?.taxNumber} placeholder="12345678-1-23" inputMode="numeric" autoComplete="off" className="tabular-nums" />
          </Field>
        </div>
      </Group>

      <Group no="2" title="Szerződés és díj">
        <div className="grid gap-4 @lg:grid-cols-2 @4xl:grid-cols-4">
          <Field label="Szerződésszám">
            <Input name="contractNumber" maxLength={80} defaultValue={v?.contractNumber} placeholder="pl. SZ-2026/118" autoComplete="off" />
          </Field>
          <Field label="Díj" required>
            <div className="relative">
              <Input name="fee" required inputMode="decimal" maxLength={20} defaultValue={v?.fee ? groupDigits(v.fee) : undefined} placeholder="25 000" autoComplete="off" className="pr-12 tabular-nums" />
              <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center text-sm text-white/40">
                Ft
              </span>
            </div>
          </Field>
          <Field label="Kedvezmény" hint="pl. 10% vagy 5 000 Ft">
            <Input name="discount" maxLength={120} defaultValue={v?.discount} autoComplete="off" />
          </Field>
          <Field label="Számlázás kezdete" required>
            <Input name="billingStart" type="date" required defaultValue={v?.billingStart} className="[color-scheme:dark]" />
          </Field>
        </div>
      </Group>

      <Group no="3" title="Számlázás és fizetés">
        <div className="grid gap-4 @lg:grid-cols-2">
          <Field label="Számlázás módja" hint="Válassz a listából, vagy írd be.">
            <Input name="billingMethod" list="billing-methods" maxLength={80} defaultValue={v?.billingMethod} autoComplete="off" />
          </Field>
          <Field label="Fizetési gyakoriság" hint="Válassz a listából, vagy írd be.">
            <Input name="paymentFrequency" list="payment-frequencies" maxLength={80} defaultValue={v?.paymentFrequency} autoComplete="off" />
          </Field>
          <Field label="Megjegyzés" className="@lg:col-span-2">
            <Textarea name="note" maxLength={4000} rows={3} defaultValue={v?.note} placeholder="Bármi, amit a számlázásnak tudnia kell (pl. nettó/bruttó díj, eltérő postázási cím, kapcsolattartó)." />
          </Field>
        </div>
        <datalist id="billing-methods">
          {BILLING_METHODS.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
        <datalist id="payment-frequencies">
          {PAYMENT_FREQUENCIES.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </Group>

      <div className="flex flex-wrap items-center gap-3 border-t border-white/8 pt-5">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <LoaderCircle size={17} aria-hidden className="animate-spin" /> : editing ? <Save size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
          {editing ? "Mentés" : "Ügyfél felvétele"}
        </button>
        <p role="status" className={`min-w-0 flex-1 text-sm ${state.error ? "text-red-300" : "text-emerald-300"}`}>
          {state.error ?? state.message}
          {state.ok && state.id && !editing && (
            <>
              {" "}
              <Link href={`/szamlazas/${state.id}`} className="inline-flex items-center gap-1 font-semibold text-gold underline-offset-4 hover:underline">
                Adatlap <ArrowRight size={14} aria-hidden />
              </Link>
            </>
          )}
        </p>
        <span className="text-xs text-white/35">
          <span className="text-gold">*</span> kötelező mező
        </span>
      </div>
    </form>
  );
}
