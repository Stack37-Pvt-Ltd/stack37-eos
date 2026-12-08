import { NextResponse } from 'next/server';
import { getStackiesAdminClient, normalizePhone } from '../../../../lib/stackies/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const phone = normalizePhone(searchParams.get('phone') || '');
  if (phone.length < 9) {
    return NextResponse.json({ error: 'Please enter a valid phone number.' }, { status: 400 });
  }

  const supabase = getStackiesAdminClient();
  const { data } = await supabase
    .from('stackies_customers')
    .select('id')
    .eq('phone', phone)
    .maybeSingle();

  return NextResponse.json({ exists: Boolean(data) });
}
