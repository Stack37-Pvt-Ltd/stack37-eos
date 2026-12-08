import { NextResponse } from 'next/server';
import {
  getStackiesAdminClient,
  hashSecret,
  normalizePhone,
  setStackiesSessionCookie,
  verifySecret,
} from '../../../../lib/stackies/auth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      phone?: string;
      tempCode?: string;
      newPin?: string;
    };

    const phone = normalizePhone(body.phone || '');
    const tempCode = (body.tempCode || '').trim();
    const newPin = (body.newPin || '').trim();

    if (phone.length < 9 || !tempCode) {
      return NextResponse.json(
        { error: 'Phone number and temporary reset code are required.' },
        { status: 400 }
      );
    }
    if (!/^\d{4}$/.test(newPin)) {
      return NextResponse.json(
        { error: 'New PIN must be exactly 4 digits.' },
        { status: 400 }
      );
    }

    const supabase = getStackiesAdminClient();
    const { data: user, error } = await supabase
      .from('stackies_customers')
      .select('id, phone, first_name, last_name, temp_reset_code_hash, temp_reset_expires_at')
      .eq('phone', phone)
      .maybeSingle();

    if (error || !user || !user.temp_reset_code_hash) {
      return NextResponse.json(
        { error: 'Invalid phone number or temporary reset code.' },
        { status: 401 }
      );
    }

    if (user.temp_reset_expires_at && new Date(user.temp_reset_expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: 'Temporary reset code has expired. Please request a new one.' },
        { status: 401 }
      );
    }

    const validTemp = verifySecret(tempCode, user.temp_reset_code_hash);
    if (!validTemp) {
      return NextResponse.json(
        { error: 'Invalid phone number or temporary reset code.' },
        { status: 401 }
      );
    }

    const newPinHash = hashSecret(newPin);
    const { error: updateError } = await supabase
      .from('stackies_customers')
      .update({
        pin_hash: newPinHash,
        temp_reset_code_hash: null,
        temp_reset_expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    if (updateError) {
      return NextResponse.json({ error: 'Could not update PIN.' }, { status: 500 });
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
