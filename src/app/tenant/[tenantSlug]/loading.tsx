export default function TenantLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-16 rounded-2xl border border-sky-100 bg-white/80" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-24 rounded-2xl border border-sky-100 bg-white/80" />
        <div className="h-24 rounded-2xl border border-sky-100 bg-white/80" />
        <div className="h-24 rounded-2xl border border-sky-100 bg-white/80" />
      </div>
      <div className="h-64 rounded-2xl border border-sky-100 bg-white/80" />
    </div>
  );
}
