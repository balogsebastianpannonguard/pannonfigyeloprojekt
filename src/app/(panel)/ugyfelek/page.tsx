import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientListView } from "@/components/client-list";
import { PageTitle } from "@/components/page-title";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Ügyfelek" };

export default function ClientsPage({ searchParams }: PageProps<"/ugyfelek">) {
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Ügyfelek" title="Átnézett" accent="ügyfelek.">
        Minden ügyfél egy sorban, a legfontosabb adatokkal és a sor végén két jelölőnégyzettel. Az Excel összes oszlopa a „Minden oszlop” nézetben látszik,
        ugyanazokkal a kiemelésekkel. Kattints egy sorra az előnézethez; onnan szerkesztheted is. Minden megnyitás, pipálás és módosítás naplózva van.
      </PageTitle>
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <ClientListView searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
