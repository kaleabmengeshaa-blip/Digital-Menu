import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { DEFAULT_HOTEL_SLUG, prisma } from '@/lib/prisma';
import { verifyWaiterPassword } from '@/lib/waiter-password';

export const WAITER_SESSION_COOKIE = 'hotel-waiter-session';

const SESSION_TTL_SECONDS = 12 * 60 * 60; // one shift

export type WaiterSession = { id: string; name: string };

function getSessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

function safeStringEqual(left: string, right: string) {
  const leftHash = createHash('sha256').update(left).digest();
  const rightHash = createHash('sha256').update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

// The "waiter-session:" prefix separates these signatures from admin ones, so a token
// from one role can never validate as the other even though they share a secret.
function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(`waiter-session:${payload}`).digest('base64url');
}

export function isWaiterAuthConfigured() {
  return Boolean(getSessionSecret());
}

export type WaiterPortalIdentity =
  | { role: 'admin'; name: 'Admin' }
  | { role: 'waiter'; id: string; name: string };

export async function getWaiterPortalIdentity(): Promise<WaiterPortalIdentity | null> {
  // Prefer the admin identity when both admin and waiter sessions exist in one browser.
  if (await isAdminAuthenticated()) return { role: 'admin', name: 'Admin' };

  const waiter = await getWaiterSession();
  return waiter ? { role: 'waiter', ...waiter } : null;
}

export async function authenticateWaiterCredentials(
  username: string,
  password: string
): Promise<WaiterSession | null> {
  if (!getSessionSecret()) return null;

  const hotel = await prisma.hotel.findUnique({
    where: { slug: DEFAULT_HOTEL_SLUG },
    select: { id: true, waiterAccountsEverCreated: true },
  });
  if (!hotel) return null;

  const accountCount = await prisma.waiterAccount.count({
    where: { hotelId: hotel.id },
  });
  if (accountCount > 0) {
    const account = await prisma.waiterAccount.findUnique({
      where: {
        hotelId_username: {
          hotelId: hotel.id,
          username: username.trim().toLowerCase(),
        },
      },
      select: { id: true, name: true, passwordHash: true, isActive: true },
    });
    if (!account || !account.isActive) return null;
    return (await verifyWaiterPassword(password, account.passwordHash))
      ? { id: account.id, name: account.name }
      : null;
  }
  if (hotel.waiterAccountsEverCreated) return null;

  const expectedUsername = process.env.WAITER_USERNAME;
  const expectedPassword = process.env.WAITER_PASSWORD;
  if (!expectedUsername || !expectedPassword) return null;

  const usernameMatches = safeStringEqual(username, expectedUsername);
  const passwordMatches = safeStringEqual(password, expectedPassword);
  return usernameMatches && passwordMatches
    ? { id: 'legacy', name: expectedUsername }
    : null;
}

export async function createWaiterSession(id: string, name: string) {
  const secret = getSessionSecret();
  if (!secret) throw new Error('ADMIN_SESSION_SECRET must contain at least 32 characters.');

  const issuedAt = Math.floor(Date.now() / 1000);
  const encodedId = Buffer.from(id, 'utf8').toString('base64url');
  const encodedName = Buffer.from(name, 'utf8').toString('base64url');
  const payload = `${encodedId}.${encodedName}.${issuedAt}.${issuedAt + SESSION_TTL_SECONDS}`;
  const token = `${payload}.${sign(payload, secret)}`;

  (await cookies()).set(WAITER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearWaiterSession() {
  (await cookies()).delete(WAITER_SESSION_COOKIE);
}

export async function getWaiterSession(): Promise<WaiterSession | null> {
  const secret = getSessionSecret();
  if (!secret) return null;

  const token = (await cookies()).get(WAITER_SESSION_COOKIE)?.value;
  if (!token) return null;

  const [encodedId, encodedName, issuedAtText, expiresAtText, signature, extra] = token.split('.');
  if (!encodedId || !encodedName || !issuedAtText || !expiresAtText || !signature || extra !== undefined) {
    return null;
  }

  const payload = `${encodedId}.${encodedName}.${issuedAtText}.${expiresAtText}`;
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(sign(payload, secret));
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return null;
  }

  const issuedAt = Number(issuedAtText);
  const expiresAt = Number(expiresAtText);
  const now = Math.floor(Date.now() / 1000);
  const valid =
    Number.isInteger(issuedAt) &&
    Number.isInteger(expiresAt) &&
    issuedAt <= now &&
    expiresAt > now &&
    expiresAt - issuedAt <= SESSION_TTL_SECONDS;
  if (!valid) return null;

  const id = Buffer.from(encodedId, 'base64url').toString('utf8');
  const name = Buffer.from(encodedName, 'base64url').toString('utf8');
  const hotel = await prisma.hotel.findUnique({
    where: { slug: DEFAULT_HOTEL_SLUG },
    select: { id: true, waiterAccountsEverCreated: true },
  });
  if (!hotel) return null;

  if (id === 'legacy') {
    return !hotel.waiterAccountsEverCreated &&
      process.env.WAITER_USERNAME === name &&
      Boolean(process.env.WAITER_PASSWORD)
      ? { id, name }
      : null;
  }

  const account = await prisma.waiterAccount.findFirst({
    where: { id, hotelId: hotel.id, isActive: true },
    select: { id: true, name: true },
  });
  return account;
}
