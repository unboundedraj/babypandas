import Link from "next/link";
import { Bot, Trophy } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { catalogEntries } from "@/games/catalog";
import { modeLabels } from "@/games/labels";
import { opponents, outcomeFor, summarize, winRate, type GameRecord, type Outcome, type Tally } from "@/lib/stats/types";
import { cn } from "@/lib/utils";

const outcomeStyle: Record<Outcome, { label: string; className: string }> = {
  won: { label: "Won", className: "bg-highlight text-highlight-foreground" },
  lost: { label: "Lost", className: "bg-muted text-muted-foreground" },
  drawn: { label: "Draw", className: "bg-secondary text-secondary-foreground" },
  played: { label: "Played", className: "bg-secondary text-secondary-foreground" },
};

const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

function gameName(slug: string) {
  return catalogEntries().find((e) => e.meta.slug === slug)?.meta.name ?? slug;
}

export function formatDuration(ms: number) {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function versus(record: GameRecord) {
  if (record.mode === "solo") {
    return [record.variant, record.durationMs !== undefined ? `solved in ${formatDuration(record.durationMs)}` : null].filter(Boolean).join(" · ");
  }
  const others = opponents(record);
  if (others.length === 0) return "Solo";
  return others.map((p) => (p.bot ? `Bot (${p.bot.charAt(0).toUpperCase()}${p.bot.slice(1)})` : p.name)).join(", ");
}

function TallyTiles({ tally }: { tally: Tally }) {
  const rate = winRate(tally);
  const tiles = [
    { label: "Played", value: tally.played },
    { label: "Won", value: tally.won },
    { label: "Lost", value: tally.lost },
    { label: "Drawn", value: tally.drawn },
    { label: "Win rate", value: rate === null ? "–" : `${rate}%` },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {tiles.map(({ label, value }, i) => (
        <div
          key={label}
          className={cn("rounded-3xl border border-border bg-card p-4 shadow-clay", i === 4 && "col-span-2 sm:col-span-1", i === 1 && "bg-highlight-soft/60")}
        >
          <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
          <dd className="font-heading text-3xl font-black tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Stats for a list of finished games. Pure: renders on the server or the client. */
export function StatsView({ records, emptyAction = true }: { records: GameRecord[]; emptyAction?: boolean }) {
  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed border-border px-6 py-14 text-center">
        <Trophy className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="font-heading text-xl font-extrabold">No finished games yet</p>
        <p className="max-w-sm text-muted-foreground">Finish a game and your result shows up here, with who you played and when.</p>
        {emptyAction && (
          <Link href="/games" className={buttonVariants({ size: "lg" })}>
            Play Now
          </Link>
        )}
      </div>
    );
  }

  const summary = summarize(records);
  const slugs = Object.keys(summary.bySlug).sort((a, b) => summary.bySlug[b].played - summary.bySlug[a].played);
  const recent = records.slice(0, 25);

  return (
    <div className="space-y-10">
      <TallyTiles tally={summary.total} />

      {slugs.length > 1 && (
        <section aria-labelledby="by-game" className="space-y-3">
          <h2 id="by-game" className="font-heading text-xl font-extrabold">
            By game
          </h2>
          <div className="overflow-x-auto rounded-3xl border border-border bg-card shadow-clay">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="text-muted-foreground">
                <tr>
                  {["Game", "Played", "Won", "Lost", "Drawn"].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slugs.map((slug) => {
                  const t = summary.bySlug[slug];
                  return (
                    <tr key={slug} className="border-t border-border">
                      <th scope="row" className="px-4 py-3 font-bold">
                        {gameName(slug)}
                      </th>
                      <td className="px-4 py-3">{t.played}</td>
                      <td className="px-4 py-3">{t.won}</td>
                      <td className="px-4 py-3">{t.lost}</td>
                      <td className="px-4 py-3">{t.drawn}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-labelledby="recent-games" className="space-y-3">
        <h2 id="recent-games" className="font-heading text-xl font-extrabold">
          Recent games
        </h2>
        <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card shadow-clay">
          {recent.map((record) => {
            const outcome = record.mode === "solo" ? { label: "Solved", className: outcomeStyle.won.className } : outcomeStyle[outcomeFor(record)];
            return (
              <li key={record.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:flex-nowrap">
                <span className={cn("w-16 shrink-0 rounded-full px-2.5 py-1 text-center text-xs font-bold", outcome.className)}>{outcome.label}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{gameName(record.slug)}</span>
                  <span className="flex items-center gap-1 truncate text-sm text-muted-foreground">
                    {record.mode === "bot" && <Bot className="size-3.5 shrink-0" aria-hidden="true" />}
                    {record.mode === "solo" ? versus(record) : `vs ${versus(record)}`}
                    {record.mode !== "bot" && record.mode !== "solo" && ` · ${modeLabels[record.mode]}`}
                  </span>
                </span>
                <time dateTime={new Date(record.playedAt).toISOString()} className="text-sm text-muted-foreground tabular-nums">
                  {dateFormat.format(record.playedAt)}
                </time>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
