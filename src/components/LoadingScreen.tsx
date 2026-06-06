export function LoadingScreen({ label = "Loading Faraga Fitness" }: { label?: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-slate-100">
      <div className="flex items-center gap-4 rounded-lg border border-slate-800 bg-slate-900/80 px-5 py-4 shadow-glow">
        <div className="h-3 w-3 animate-pulse rounded-full bg-emerald-400" />
        <p className="text-sm font-medium text-slate-300">{label}</p>
      </div>
    </main>
  );
}
