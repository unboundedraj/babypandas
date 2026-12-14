import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/account/auth-card";
import { ImportHistory } from "@/components/account/import-history";
import { UsernameForm } from "@/components/account/username-form";
import { getSession } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { suggestUsername } from "@/lib/username";

export const metadata: Metadata = { title: "Choose a username", robots: { index: false } };

async function Welcome({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null, "/me");
  const editing = params.edit === "1";
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const { user } = session;
  if (user.username && !editing) redirect(next);

  return (
    <div className="space-y-6">
      <UsernameForm suggestion={suggestUsername(user.name || user.email)} current={user.displayUsername ?? user.username} next={next} />
      {!editing && <ImportHistory />}
    </div>
  );
}

export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <AuthCard title="Pick a username" lead="This is the name other players see next to your stats. You can change it later.">
      <Suspense fallback={<div className="h-48" aria-busy="true" />}>
        <Welcome searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
