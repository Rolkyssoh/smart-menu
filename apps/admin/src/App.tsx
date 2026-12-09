import { useEffect, useState, type FormEvent } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import type { User } from '@resto-qr/types';
import { PasswordInput, Spinner } from '@resto-qr/ui';
import { loginFormSchema } from '@resto-qr/validation';
import { api } from './api';
import { Restaurants } from './pages/Restaurants';
import { Subscriptions } from './pages/Subscriptions';

function SignIn({
  initialError,
  onAuthenticated,
}: {
  initialError?: string;
  onAuthenticated: (user: User) => void;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError ?? '');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const validation = loginFormSchema.safeParse({ email, password });
    if (!validation.success) {
      setError(t(validation.error.issues[0]?.message ?? 'validation.invalid'));
      return;
    }
    setSubmitting(true);
    try {
      const session = await api.login(validation.data);
      if (session.user.role !== 'platform_admin') {
        await api.logout();
        throw new Error(t('auth.forbidden'));
      }
      onAuthenticated(session.user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('auth.loginError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <form noValidate onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow">
        <h1 className="mb-6 text-xl font-bold">resto-qr · {t('app.admin')}</h1>
        <label className="mb-4 block text-sm font-medium">
          {t('auth.email')}
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <div className="mb-4 text-sm font-medium">
          <label htmlFor="admin-password" className="block">
            {t('auth.password')}
          </label>
          <PasswordInput
            id="admin-password"
            showLabel={t('auth.showPassword')}
            hideLabel={t('auth.hidePassword')}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            inputClassName="rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-forest px-4 py-2 font-semibold text-white disabled:opacity-60"
        >
          {submitting ? t('common.loading') : t('auth.login')}
        </button>
      </form>
    </main>
  );
}

function AdminSession() {
  const { t } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getCurrentUser()
      .then((current) => {
        if (!active) return;
        if (current && current.role !== 'platform_admin') {
          setSessionError(t('auth.forbidden'));
          return;
        }
        setUser(current ?? null);
      })
      .catch((error: unknown) => {
        if (active) setSessionError(error instanceof Error ? error.message : t('common.error'));
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (!user) return <SignIn initialError={sessionError} onAuthenticated={setUser} />;

  const logout = async () => {
    try {
      await api.logout();
    } catch (reason) {
      setSessionError(reason instanceof Error ? reason.message : t('common.error'));
    } finally {
      setUser(null);
    }
  };

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white p-4 md:block">
        <h1 className="mb-6 text-lg font-bold">resto-qr · {t('app.admin')}</h1>
        <nav className="space-y-1">
          <Link to="/restaurants" className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            {t('admin.restaurants')}
          </Link>
          <Link to="/subscriptions" className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            {t('admin.subscriptions')}
          </Link>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-6">
        <div className="mb-5 flex items-center justify-end gap-3">
          <span className="text-sm text-slate-600">{user.email}</span>
          <button type="button" onClick={logout} className="text-sm font-semibold text-forest">
            {t('auth.logout')}
          </button>
        </div>
        <Routes>
          <Route path="/restaurants" element={<Restaurants />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="*" element={<Navigate to="/restaurants" />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AdminSession />
    </BrowserRouter>
  );
}
