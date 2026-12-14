import Link from "next/link";
import { cn } from "@/lib/utils";

/** Placeholder logo: the name in type, with two panda ears on the "b". */
export function Wordmark({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      translate="no"
      aria-label="babypandas home"
      className={cn(
        "group/wordmark inline-flex min-h-11 items-center rounded-lg pt-[0.35em] pl-[0.12em] font-heading text-xl leading-none font-black tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <span className="relative">
        <span aria-hidden="true" className="absolute -top-[0.3em] -left-[0.12em] size-[0.46em] rounded-full bg-foreground transition-transform duration-200 group-hover/wordmark:-translate-y-px motion-reduce:transition-none" />
        <span aria-hidden="true" className="absolute -top-[0.3em] -right-[0.1em] size-[0.46em] rounded-full bg-foreground transition-transform duration-200 group-hover/wordmark:-translate-y-px motion-reduce:transition-none" />
        baby
      </span>
      <span className="text-primary">pandas</span>
    </Link>
  );
}
