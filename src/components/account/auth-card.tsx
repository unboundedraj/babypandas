import { PandaHead } from "@/components/brand/panda";

/** Centered card used by the sign-in and welcome pages. */
export function AuthCard({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12 sm:py-16">
      <PandaHead crop className="relative z-10 mx-auto -mb-4 w-28" />
      <div className="rounded-[2rem] border border-border bg-card p-6 shadow-clay-lift sm:p-8">
        <div className="mb-6 space-y-2 text-center">
          <h1 className="font-heading text-3xl font-black tracking-tight">{title}</h1>
          <p className="text-muted-foreground">{lead}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
