import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-4 py-24 text-center">
      <p className="font-heading text-7xl font-black text-primary tabular-nums">404</p>
      <h1 className="font-heading text-3xl font-black tracking-tight">This page is not here</h1>
      <p className="text-muted-foreground">The link may be old, or the game may not be built yet.</p>
      <Link href="/games" className={buttonVariants({ size: "lg" })}>
        See All Games
      </Link>
    </div>
  );
}
