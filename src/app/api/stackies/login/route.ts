import { NextResponse } from 'next/server';
import {
  getStackiesAdminClient,
  normalizePhone,
  setStackiesSessionCookie,
  verifySecret,
} from '../../../../lib/stackies/auth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { phone?: string; pin?: string };
    const phone = normalizePhone(body.phone || '');
    const pin = (body.pin || '').trim();

    if (phone.length < 9 || !/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: 'Enter your registered phone number and 4-digit PIN.' },
        { status: 400 }
      );
    }

    const supabase = getStackiesAdminClient();
    const { data: user, error } = await supabase
      .from('stackies_customers')
      .select('id, phone, first_name, last_name, pin_hash')
      .eq('phone', phone)
      .maybeSingle();

    if (error || !user) {
      return NextResponse.json(
        { error: 'Invalid phone number or 4-digit PIN.' },
        { status: 401 }
      );
    }

    // Only verify against permanent pin_hash (temporary reset codes cannot log in)
    const valid = verifySecret(pin, user.pin_hash);
    if (!valid) {
      return NextResponse.json(
        { error: 'Invalid phone number or 4-digit PIN.' },
        { status: 401 }
      );
    }

    await setStackiesSessionCookie({
      id: user.id,
      phone: user.phone,
      firstName: user.first_name,
      lastName: user.last_name,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        phone: user.phone,
        firstName: user.first_name,
        lastName: user.last_name,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error.' },
      { status: 500 }
    );
  }
}
