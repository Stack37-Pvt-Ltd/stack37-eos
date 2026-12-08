import { NextResponse } from 'next/server';
import {
  getStackiesAdminClient,
  hashSecret,
  normalizePhone,
  setStackiesSessionCookie,
} from '../../../../lib/stackies/auth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      firstName?: string;
      lastName?: string;
      phone?: string;
      pin?: string;
      consent?: boolean;
      shopSlug?: string;
    };

    const firstName = (body.firstName || '').trim();
    const lastName = (body.lastName || '').trim();
    const phone = normalizePhone(body.phone || '');
    const pin = (body.pin || '').trim();

    if (!firstName || !lastName) {
      return NextResponse.json({ error: 'First name and last name are required.' }, { status: 400 });
    }
    if (phone.length < 9) {
      return NextResponse.json({ error: 'Please enter a valid phone number.' }, { status: 400 });
    }
    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json({ error: 'PIN must be exactly 4 digits.' }, { status: 400 });
    }
    if (!body.consent) {
      return NextResponse.json(
        { error: 'Please agree to the Stack37 consent to continue.' },
        { status: 400 }
      );
    }

    const supabase = getStackiesAdminClient();

    // Prevent duplicate registration for an existing phone number
    const { data: existing } = await supabase
      .from('stackies_customers')
      .select('id')
      .eq('phone', phone)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: 'This phone number is already registered. Please sign in with your 4-digit PIN.' },
        { status: 409 }
      );
    }

    const pinHash = hashSecret(pin);
    const { data: created, error: insertError } = await supabase
      .from('stackies_customers')
      .insert({
        phone,
        first_name: firstName,
        last_name: lastName,
        pin_hash: pinHash,
        marketing_consent: true,
        marketing_consent_at: new Date().toISOString(),
        registered_shop_slug: body.shopSlug || null,
      })
      .select('id, phone, first_name, last_name')
      .single();

    if (insertError || !created) {
      return NextResponse.json(
        { error: insertError?.message || 'Could not create account.' },
        { status: 500 }
      );
    }

    await setStackiesSessionCookie({
      id: created.id,
      phone: created.phone,
      firstName: created.first_name,
      lastName: created.last_name,
    });

    return NextResponse.json({
      user: {
        id: created.id,
        phone: created.phone,
        firstName: created.first_name,
        lastName: created.last_name,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error.' },
      { status: 500 }
    );
  }
}
