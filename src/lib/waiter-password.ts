import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const SALT_LENGTH = 16;
const HASH_LENGTH = 64;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, HASH_LENGTH, (error, key) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(Buffer.from(key));
    });
  });
}

export async function hashWaiterPassword(password: string) {
  const salt = randomBytes(SALT_LENGTH);
  const hash = await deriveKey(password, salt);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyWaiterPassword(password: string, storedHash: string) {
  const [algorithm, encodedSalt, encodedHash, extra] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !encodedSalt || !encodedHash || extra !== undefined) {
    return false;
  }

  const salt = Buffer.from(encodedSalt, 'base64url');
  const expectedHash = Buffer.from(encodedHash, 'base64url');
  if (salt.length !== SALT_LENGTH || expectedHash.length !== HASH_LENGTH) return false;

  const actualHash = await deriveKey(password, salt);
  return timingSafeEqual(actualHash, expectedHash);
}
