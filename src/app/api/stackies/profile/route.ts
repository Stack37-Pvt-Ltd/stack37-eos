import { NextResponse } from 'next/server';
import {
  getStackiesAdminClient,
  getStackiesSession,
  setStackiesSessionCookie,
} from '../../../../lib/stackies/auth';

export async function PATCH(req: Request) {
  const session = await getStackiesSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as { firstName?: string; lastName?: string };
  const firstName = (body.firstName || '').trim();
  const lastName = (body.lastName || '').trim();
  if (!firstName || !lastName) {
    return NextResponse.json(
      { error: 'First name and last name are required.' },
      { status: 400 }
    );
  }

  const supabase = getStackiesAdminClient();
  const { error } = await supabase
    .from('stackies_customers')
    .update({
      first_name: firstName,
      last_name: lastName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', session.id);

  if (error) {
    return NextResponse.json({ error: 'Could not update name.' }, { status: 500 });
  }

  await setStackiesSessionCookie({
    id: session.id,
    phone: session.phone,
    firstName,
    lastName,
  });

  return NextResponse.json({
    user: {
      id: session.id,
      phone: session.phone,
      firstName,
      lastName,
    },
  });
}
