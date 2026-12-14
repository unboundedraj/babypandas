// Temporary placeholder: the real landing page is built in Phase 2.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="font-heading text-4xl font-extrabold tracking-tight">babypandas</h1>
      <p className="text-muted-foreground">Play with friends in seconds. No signup. Coming soon.</p>
      <div className="flex gap-3" aria-label="Player colours">
        {["bg-player-1", "bg-player-2", "bg-player-3", "bg-player-4"].map((c) => (
          <span key={c} className={`size-8 rounded-full ${c}`} />
        ))}
      </div>
    </main>
  );
}
