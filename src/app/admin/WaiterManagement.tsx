'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Trash2, UserPlus, Users } from 'lucide-react';

type WaiterAccount = {
  id: string;
  name: string;
  username: string;
  isActive: boolean;
  createdAt: string;
};

type WaiterUpdate = {
  name?: string;
  isActive?: boolean;
  password?: string;
};

function WaiterCard({
  waiter,
  saving,
  canDelete,
  onUpdate,
  onDelete,
}: {
  waiter: WaiterAccount;
  saving: boolean;
  canDelete: boolean;
  onUpdate: (id: string, update: WaiterUpdate) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [name, setName] = useState(waiter.name);
  const [password, setPassword] = useState('');

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await onUpdate(waiter.id, { name })) setName(name.trim());
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await onUpdate(waiter.id, { password })) setPassword('');
  }

  async function toggleActive() {
    const nextStatus = !waiter.isActive;
    if (!nextStatus && !window.confirm(`Disable ${waiter.name}'s account? They will lose access immediately.`)) {
      return;
    }
    await onUpdate(waiter.id, { isActive: nextStatus });
  }

  async function deleteAccount() {
    if (!window.confirm(
      `Permanently delete ${waiter.name}'s account? Existing order history will be kept.`
    )) {
      return;
    }
    await onDelete(waiter.id);
  }

  return (
    <article className="space-y-4 rounded-xl border border-white/10 bg-stone-900/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{waiter.username}</p>
          <span className={`text-xs ${waiter.isActive ? 'text-emerald-300' : 'text-stone-500'}`}>
            {waiter.isActive ? 'Active' : 'Disabled'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void toggleActive()}
            className="rounded-lg border border-white/20 px-3 py-2 text-xs disabled:opacity-50"
          >
            {waiter.isActive ? 'Disable account' : 'Enable account'}
          </button>
          <button
            type="button"
            disabled={saving || !canDelete}
            onClick={() => void deleteAccount()}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 px-3 py-2 text-xs text-rose-300 disabled:opacity-50"
            title={!canDelete ? 'The last waiter account cannot be deleted.' : undefined}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete account
          </button>
        </div>
      </div>
      {!canDelete && (
        <p className="text-xs text-stone-500">
          The last waiter account can’t be deleted because that could re-enable the shared login. Disable it instead.
        </p>
      )}

      <form onSubmit={saveName} className="flex flex-wrap items-end gap-2">
        <label className="min-w-48 flex-1 text-xs text-stone-400">
          Waiter name
          <input
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 block w-full rounded-lg border border-white/15 bg-stone-950 px-3 py-2 text-sm text-white"
          />
        </label>
        <button disabled={saving || name.trim() === waiter.name} className="rounded-lg border border-white/20 px-3 py-2 text-xs disabled:opacity-50">
          Save name
        </button>
      </form>

      <form onSubmit={resetPassword} className="flex flex-wrap items-end gap-2 border-t border-white/10 pt-3">
        <label className="min-w-48 flex-1 text-xs text-stone-400">
          Set a new password
          <input
            required
            minLength={6}
            maxLength={6}
            pattern="(?=.*[A-Za-z])(?=.*[0-9]).{6}"
            title="Use exactly 6 characters, including at least one letter and one number."
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 block w-full rounded-lg border border-white/15 bg-stone-950 px-3 py-2 text-sm text-white"
          />
        </label>
        <button disabled={saving} className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-3 py-2 text-xs disabled:opacity-50">
          <KeyRound className="h-3.5 w-3.5" />
          Reset password
        </button>
      </form>
    </article>
  );
}

export default function WaiterManagement() {
  const [waiters, setWaiters] = useState<WaiterAccount[]>([]);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingWaiter, setSavingWaiter] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void fetch('/api/waiters', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load waiter accounts.');
        if (active) setWaiters(result.waiters as WaiterAccount[]);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load waiter accounts.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function createWaiter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSavingNew(true);
    try {
      const response = await fetch('/api/waiters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, username, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not create waiter account.');
      setWaiters((current) => [...current, result.waiter as WaiterAccount].sort((a, b) => a.name.localeCompare(b.name)));
      setName('');
      setUsername('');
      setPassword('');
      setNotice('Waiter account created. Give the waiter their username and password securely.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create waiter account.');
    } finally {
      setSavingNew(false);
    }
  }

  async function updateWaiter(id: string, update: WaiterUpdate) {
    setError('');
    setNotice('');
    setSavingWaiter(true);
    try {
      const response = await fetch('/api/waiters', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...update }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update waiter account.');
      setWaiters((current) => current
        .map((waiter) => waiter.id === id ? result.waiter as WaiterAccount : waiter)
        .sort((a, b) => a.name.localeCompare(b.name)));
      setNotice('Waiter account updated.');
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update waiter account.');
      return false;
    } finally {
      setSavingWaiter(false);
    }
  }

  async function deleteWaiter(id: string) {
    setError('');
    setNotice('');
    setSavingWaiter(true);
    try {
      const response = await fetch('/api/waiters', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not delete waiter account.');
      setWaiters((current) => current.filter((waiter) => waiter.id !== id));
      setNotice('Waiter account deleted. Existing order history was kept.');
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete waiter account.');
      return false;
    } finally {
      setSavingWaiter(false);
    }
  }

  return (
    <section className="space-y-5 border-t border-white/10 pt-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
          <Users className="mr-1 inline h-4 w-4" />
          Staff access
        </p>
        <h2 className="mt-1 text-2xl font-bold">Manage waiter accounts</h2>
        <p className="mt-1 text-sm text-stone-400">
          Give each waiter a separate login. Their name will be saved with every order they place.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}

      <form onSubmit={createWaiter} className="grid gap-3 rounded-xl border border-white/10 bg-stone-950 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs text-stone-400">
          Waiter name
          <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/15 bg-stone-900 px-3 py-2 text-sm text-white" />
        </label>
        <label className="text-xs text-stone-400">
          Username
          <input required minLength={3} maxLength={32} pattern="[A-Za-z0-9._-]+" autoComplete="off" value={username} onChange={(event) => setUsername(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/15 bg-stone-900 px-3 py-2 text-sm text-white" />
        </label>
        <label className="text-xs text-stone-400">
          Password (6 characters, letter + number)
          <input required minLength={6} maxLength={6} pattern="(?=.*[A-Za-z])(?=.*[0-9]).{6}" title="Use exactly 6 characters, including at least one letter and one number." type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/15 bg-stone-900 px-3 py-2 text-sm text-white" />
        </label>
        <button disabled={savingNew} className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-stone-950 disabled:opacity-50">
          <UserPlus className="h-4 w-4" />
          {savingNew ? 'Creating...' : 'Add waiter'}
        </button>
        <p className="text-xs text-stone-500 sm:col-span-2 lg:col-span-4">
          Usernames can use letters, numbers, dots, underscores, and hyphens. Passwords are never shown again after saving.
        </p>
      </form>

      {loading ? (
        <p role="status" className="text-sm text-stone-400">Loading waiter accounts...</p>
      ) : waiters.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-stone-950 p-4 text-sm text-stone-400">
          No individual waiter accounts yet. The configured shared login remains available until the first account is added.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {waiters.map((waiter) => (
            <WaiterCard
              key={waiter.id}
              waiter={waiter}
              saving={savingWaiter}
              canDelete={waiters.length > 1}
              onUpdate={updateWaiter}
              onDelete={deleteWaiter}
            />
          ))}
        </div>
      )}
    </section>
  );
}
