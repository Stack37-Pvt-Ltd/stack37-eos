import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function PublicDigitalInvoicePage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const supabase = await createClient();

  const { data: invoice } = await supabase
    .from('digital_invoices')
    .select('public_slug, total_amount, currency, fiscal_qr_tlv, payload, created_at')
    .eq('public_slug', slug)
    .maybeSingle();

  if (!invoice) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[#F9FAFB] px-4 py-10">
      <div className="mx-auto max-w-md rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Digital Invoice</p>
            <h1 className="font-mono text-base font-bold text-[#0F172A]">{invoice.public_slug}</h1>
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
            Verified
          </span>
        </div>

        <div className="flex items-baseline justify-between">
          <span className="text-sm text-slate-600">Total Payable</span>
          <span className="font-mono text-2xl font-bold text-[#0F172A]">
            {invoice.currency} {Number(invoice.total_amount).toFixed(2)}
          </span>
        </div>

        <p className="text-xs text-slate-500">
          Issued: {new Date(invoice.created_at).toLocaleString()}
        </p>

        {invoice.fiscal_qr_tlv && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase text-slate-500">Fiscal TLV Payload</p>
            <p className="mt-1 break-all font-mono text-[10px] text-slate-600">{invoice.fiscal_qr_tlv}</p>
          </div>
        )}
      </div>
    </main>
  );
}
