import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { DEFAULT_HOTEL_SLUG, prisma } from '@/lib/prisma';
import { hashWaiterPassword } from '@/lib/waiter-password';

const waiterSelect = {
  id: true,
  name: true,
  username: true,
  isActive: true,
  createdAt: true,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getString(value: unknown, minLength: number, maxLength: number) {
  return typeof value === 'string' && value.trim().length >= minLength && value.trim().length <= maxLength
    ? value.trim()
    : null;
}

function getPassword(value: unknown) {
  return typeof value === 'string' &&
    value.length === 6 &&
    /[A-Za-z]/.test(value) &&
    /[0-9]/.test(value)
    ? value
    : null;
}

async function getHotel() {
  return prisma.hotel.findUnique({
    where: { slug: DEFAULT_HOTEL_SLUG },
    select: { id: true },
  });
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  try {
    const hotel = await getHotel();
    if (!hotel) return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });

    const waiters = await prisma.waiterAccount.findMany({
      where: { hotelId: hotel.id },
      orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
      select: waiterSelect,
    });
    return NextResponse.json({ waiters });
  } catch (error) {
    console.error('Could not load waiter accounts:', error);
    return NextResponse.json({ error: 'Could not load waiter accounts.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (!isRecord(body)) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const name = getString(body.name, 1, 80);
  const username = getString(body.username, 3, 32)?.toLowerCase() ?? null;
  const password = getPassword(body.password);
  if (!name || !username || !/^[a-z0-9._-]+$/.test(username) || !password) {
    return NextResponse.json(
      { error: 'Enter a name, a valid 3-32 character username, and a 6-character password containing a letter and a number.' },
      { status: 400 }
    );
  }

  try {
    const hotel = await getHotel();
    if (!hotel) return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });

    const waiter = await prisma.waiterAccount.create({
      data: {
        hotelId: hotel.id,
        name,
        username,
        passwordHash: await hashWaiterPassword(password),
      },
      select: waiterSelect,
    });
    return NextResponse.json({ waiter }, { status: 201 });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      return NextResponse.json({ error: 'That username is already in use.' }, { status: 409 });
    }
    console.error('Could not create waiter account:', error);
    return NextResponse.json({ error: 'Could not create waiter account.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (!isRecord(body)) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const id = getString(body.id, 1, 64);
  if (!id) return NextResponse.json({ error: 'Waiter account ID is required.' }, { status: 400 });

  const data: { name?: string; isActive?: boolean; passwordHash?: string } = {};
  let passwordToHash: string | null = null;
  if ('name' in body) {
    const name = getString(body.name, 1, 80);
    if (!name) return NextResponse.json({ error: 'Name must be between 1 and 80 characters.' }, { status: 400 });
    data.name = name;
  }
  if ('isActive' in body) {
    if (typeof body.isActive !== 'boolean') {
      return NextResponse.json({ error: 'Account status must be enabled or disabled.' }, { status: 400 });
    }
    data.isActive = body.isActive;
  }
  if ('password' in body) {
    const password = getPassword(body.password);
    if (!password) {
      return NextResponse.json(
        { error: 'Password must be exactly 6 characters and contain a letter and a number.' },
        { status: 400 }
      );
    }
    passwordToHash = password;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Provide a name, password, or account status to update.' }, { status: 400 });
  }

  try {
    const hotel = await getHotel();
    if (!hotel) return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });

    const existing = await prisma.waiterAccount.findFirst({
      where: { id, hotelId: hotel.id },
      select: { id: true },
    });
    if (!existing) return NextResponse.json({ error: 'Waiter account not found.' }, { status: 404 });

    if (passwordToHash) data.passwordHash = await hashWaiterPassword(passwordToHash);
    const waiter = await prisma.waiterAccount.update({
      where: { id: existing.id },
      data,
      select: waiterSelect,
    });
    return NextResponse.json({ waiter });
  } catch (error) {
    console.error('Could not update waiter account:', error);
    return NextResponse.json({ error: 'Could not update waiter account.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (!isRecord(body)) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const id = getString(body.id, 1, 64);
  if (!id) return NextResponse.json({ error: 'Waiter account ID is required.' }, { status: 400 });

  try {
    const hotel = await getHotel();
    if (!hotel) return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });

    const result = await prisma.$transaction(async (transaction) => {
      const existing = await transaction.waiterAccount.findFirst({
        where: { id, hotelId: hotel.id },
        select: { id: true },
      });
      if (!existing) return 'not-found' as const;

      const accountCount = await transaction.waiterAccount.count({
        where: { hotelId: hotel.id },
      });
      if (accountCount <= 1) return 'last-account' as const;

      await transaction.waiterAccount.delete({ where: { id: existing.id } });
      return 'deleted' as const;
    }, { isolationLevel: 'Serializable' });

    if (result === 'not-found') {
      return NextResponse.json({ error: 'Waiter account not found.' }, { status: 404 });
    }
    if (result === 'last-account') {
      return NextResponse.json(
        { error: 'The last waiter account cannot be deleted because that could re-enable the shared login. Disable it instead.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isRecord(error) && error.code === 'P2034') {
      return NextResponse.json(
        { error: 'Waiter accounts changed during deletion. Refresh and try again.' },
        { status: 409 }
      );
    }
    console.error('Could not delete waiter account:', error);
    return NextResponse.json({ error: 'Could not delete waiter account.' }, { status: 500 });
  }
}
