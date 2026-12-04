import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientListView } from "@/components/client-list";
import { PageTitle } from "@/components/page-title";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Nem rendben ügyfelek" };

export default function NotOkClientsPage({ searchParams }: PageProps<"/nem-rendben-ugyfelek">) {
  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
        <SidebarToggle />
        <PageTitle eyebrow="Nem rendben ügyfelek" title="Nem rendben" accent="ügyfelek.">
          Az Excel „NEM RENDBEN” státuszú ügyfelei, külön listán – ugyanúgy szűrhetők, pipálhatók és szerkeszthetők, mint az Ügyfelek.
          A bal felső gombbal a menü elrejthető, így a táblázat a teljes képernyőt kapja.
        </PageTitle>
      </div>
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <ClientListView searchParams={searchParams} list="nemrendben" />
      </Suspense>
    </div>
  );
}
