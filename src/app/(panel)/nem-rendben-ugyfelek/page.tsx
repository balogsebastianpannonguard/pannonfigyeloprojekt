import type { Metadata } from "next";
import { Suspense } from "react";
import { Hourglass } from "lucide-react";
import { PageTitle } from "@/components/page-title";
import { Empty, Skeleton } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Nem rendben ügyfelek" };

export default function NotOkClientsPage() {
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Nem rendben ügyfelek" title="Nem rendben" accent="ügyfelek." />
      <Suspense fallback={<Skeleton className="h-64" />}>
        <ComingSoon />
      </Suspense>
    </div>
  );
}

async function ComingSoon() {
  await requireUser();
  return <Empty icon={Hourglass} title="Hamarosan…" text="Ez az oldal még készül." />;
}
