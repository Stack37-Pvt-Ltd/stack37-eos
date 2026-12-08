import { NextResponse } from 'next/server';
import { clearStackiesSessionCookie, getStackiesSession } from '../../../../lib/stackies/auth';

export async function GET() {
  const session = await getStackiesSession();
  if (!session) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({
    user: {
      id: session.id,
      phone: session.phone,
      firstName: session.firstName,
      lastName: session.lastName,
    },
  });
}

export async function DELETE() {
  await clearStackiesSessionCookie();
  return NextResponse.json({ ok: true });
}
