import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestStats } from "@/components/account/guest-stats";
import { ImportHistory } from "@/components/account/import-history";
import { StatsView } from "@/components/account/stats-view";
import { getSession } from "@/lib/auth";
import { listGameRecords } from "@/lib/stats/server";

export const metadata: Metadata = { title: "Your stats", robots: { index: false } };

async function Stats() {
  const session = await getSession();
  if (!session) {
    return (
      <>
        <Header title="Your stats" lead="Wins, losses and past games from this device." />
        <GuestStats />
      </>
    );
  }
  const name = session.user.displayUsername || session.user.username || session.user.name;
  const records = await listGameRecords(session.user.id);
  return (
    <>
      <Header title={`@${name}`} lead="Your wins, losses and past games, saved to your account." />
      <ImportHistory />
      <StatsView records={records} />
    </>
  );
}

function Header({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="space-y-2">
      <h1 className="font-heading text-4xl font-black tracking-tight break-words sm:text-5xl">{title}</h1>
      <p className="text-lg text-muted-foreground">{lead}</p>
    </div>
  );
}

function StatsFallback() {
  return (
    <div className="space-y-8" aria-busy="true">
      <div className="h-20 w-64 rounded-2xl bg-muted/60" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-24 rounded-3xl bg-muted/60" />
        ))}
      </div>
    </div>
  );
}

export default function MePage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
      <Suspense fallback={<StatsFallback />}>
        <Stats />
      </Suspense>
    </div>
  );
}
