'use server';

import { redirect } from 'next/navigation';
import { isWaiterEnabled } from '@/lib/features';
import {
  clearWaiterSession,
  createWaiterSession,
  isWaiterAuthConfigured,
  authenticateWaiterCredentials,
} from '@/lib/waiter-auth';
import { clearLoginFailures, getLoginLockMinutes, recordLoginFailure } from '@/lib/login-rate-limit';

type LoginState = { message: string };

function lockedMessage(minutes: number) {
  return `Too many failed attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

export async function loginWaiter(_previousState: LoginState, formData: FormData): Promise<LoginState> {
  if (!isWaiterEnabled()) return { message: 'Waiter access is not available.' };
  if (!isWaiterAuthConfigured()) {
    return { message: 'Waiter sign-in is unavailable. Ask the administrator to configure access.' };
  }

  const username = formData.get('username');
  const password = formData.get('password');
  if (typeof username !== 'string' || typeof password !== 'string') {
    return { message: 'Enter your username and password.' };
  }

  const lockMinutes = await getLoginLockMinutes('waiter');
  if (lockMinutes > 0) return { message: lockedMessage(lockMinutes) };

  const waiter = await authenticateWaiterCredentials(username.trim(), password);
  if (!waiter) {
    const newLockMinutes = await recordLoginFailure('waiter');
    await new Promise((resolve) => setTimeout(resolve, 500));
    return {
      message: newLockMinutes > 0 ? lockedMessage(newLockMinutes) : 'Invalid username or password.',
    };
  }

  await clearLoginFailures('waiter');
  await createWaiterSession(waiter.id, waiter.name);
  redirect('/waiter');
}

export async function logoutWaiter() {
  await clearWaiterSession();
  redirect('/waiter/login');
}
