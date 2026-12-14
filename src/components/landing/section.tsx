import { cn } from "@/lib/utils";

export function Section({
  id,
  title,
  lead,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  lead?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("py-16 sm:py-24", className)}>
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl space-y-3">
            <h2 id={`${id}-title`} className="font-heading text-3xl font-black tracking-tight sm:text-4xl">
              {title}
            </h2>
            {lead && <p className="text-base text-muted-foreground sm:text-lg">{lead}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    </section>
  );
}
