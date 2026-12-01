export default function TenantLoading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-8 w-56 rounded-lg bg-slate-200/70" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="h-20 rounded-xl bg-slate-200/60" />
        <div className="h-20 rounded-xl bg-slate-200/60" />
        <div className="h-20 rounded-xl bg-slate-200/60" />
      </div>
      <div className="h-96 rounded-xl bg-slate-200/50" />
    </div>
  );
}
