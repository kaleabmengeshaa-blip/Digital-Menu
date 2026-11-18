import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const WAITER_SESSION_COOKIE = "hotel-waiter-session";

const SESSION_TTL_SECONDS = 12 * 60 * 60;
const SIGNING_PREFIX = "waiter-session:";

function getSessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

function safeStringEqual(left: string, right: string) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(`${SIGNING_PREFIX}${payload}`).digest("base64url");
}

export function isWaiterAuthConfigured() {
  return Boolean(
    process.env.WAITER_USERNAME &&
      process.env.WAITER_PASSWORD &&
      getSessionSecret()
  );
}

export function verifyWaiterCredentials(username: string, password: string) {
  const expectedUsername = process.env.WAITER_USERNAME;
  const expectedPassword = process.env.WAITER_PASSWORD;
  if (!expectedUsername || !expectedPassword || !getSessionSecret()) return false;

  const usernameMatches = safeStringEqual(username, expectedUsername);
  const passwordMatches = safeStringEqual(password, expectedPassword);
  return usernameMatches && passwordMatches;
}

export async function createWaiterSession(name: string) {
  const secret = getSessionSecret();
  if (!secret) throw new Error("ADMIN_SESSION_SECRET must contain at least 32 characters.");

  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + SESSION_TTL_SECONDS;
  const encodedName = Buffer.from(name, "utf8").toString("base64url");
  const payload = `${encodedName}.${issuedAt}.${expiresAt}`;
  const token = `${payload}.${sign(payload, secret)}`;
  const cookieStore = await cookies();

  cookieStore.set(WAITER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearWaiterSession() {
  const cookieStore = await cookies();
  cookieStore.delete(WAITER_SESSION_COOKIE);
}

export async function getWaiterSession(): Promise<{ name: string } | null> {
  const secret = getSessionSecret();
  if (!secret) return null;

  const token = (await cookies()).get(WAITER_SESSION_COOKIE)?.value;
  if (!token) return null;

  const [encodedName, issuedAtText, expiresAtText, signature, extra] = token.split(".");
  if (!encodedName || !issuedAtText || !expiresAtText || !signature || extra !== undefined) return null;

  const payload = `${encodedName}.${issuedAtText}.${expiresAtText}`;
  const expectedSignature = sign(payload, secret);
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return null;
  }

  const issuedAt = Number(issuedAtText);
  const expiresAt = Number(expiresAtText);
  const now = Math.floor(Date.now() / 1000);
  if (
    !Number.isInteger(issuedAt) ||
    !Number.isInteger(expiresAt) ||
    issuedAt > now ||
    expiresAt <= now ||
    expiresAt - issuedAt > SESSION_TTL_SECONDS
  ) {
    return null;
  }

  try {
    const nameBytes = Buffer.from(encodedName, "base64url");
    if (nameBytes.toString("base64url") !== encodedName) return null;
    const name = nameBytes.toString("utf8");
    if (!name || !Buffer.from(name, "utf8").equals(nameBytes)) return null;
    return { name };
  } catch {
    return null;
  }
}
