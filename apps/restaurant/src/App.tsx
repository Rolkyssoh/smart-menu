import { useState, type FormEvent } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { PasswordInput, Spinner } from '@resto-qr/ui';
import { loginFormSchema } from '@resto-qr/validation';
import { AuthProvider, useAuth } from './store';
import { BottomNav, RestaurantHeader } from './components/Layout';
import { useNavUnread } from './components/useNavUnread';
import { LogoMark } from './components/Icons';
import { Orders } from './pages/Orders';
import { Alerts } from './pages/Alerts';
import { MenuAdmin } from './pages/MenuAdmin';
import { Manage } from './pages/Manage';
import { Stats } from './pages/Stats';

function Login() {
  const { t } = useTranslation();
  const { login, error: sessionError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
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
      await login(validation.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('auth.loginError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center bg-cream px-6 py-10">
      <div className="flex flex-col items-center text-center">
        <LogoMark className="h-16 w-20" />
        <h1 className="mt-3 text-2xl font-bold text-ink">Dar Zitoun</h1>
        <p className="text-sm text-muted">{t('restaurant.terminal')}</p>
      </div>
      <form noValidate onSubmit={submit} className="mt-10 space-y-4">
        <label className="block text-sm font-semibold text-ink">
          {t('auth.email')}
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-xl border border-tan bg-white px-3 py-3"
          />
        </label>
        <div className="text-sm font-semibold text-ink">
          <label htmlFor="restaurant-password" className="block">
            {t('auth.password')}
          </label>
          <PasswordInput
            id="restaurant-password"
            showLabel={t('auth.showPassword')}
            hideLabel={t('auth.hidePassword')}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            inputClassName="rounded-xl border border-tan bg-white px-3 py-3"
          />
        </div>
        {(error || sessionError) && (
          <p role="alert" className="text-sm text-red-700">{error || sessionError}</p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-2xl bg-forest px-4 py-3 font-bold text-cream disabled:opacity-60"
        >
          {submitting ? t('common.loading') : t('auth.login')}
        </button>
      </form>
    </div>
  );
}

function Layout() {
  const { role } = useAuth();
  const unread = useNavUnread();
  if (!role) return null;
  const manager = role === 'manager';

  return (
    <div className="mx-auto min-h-full max-w-md bg-cream pb-24">
      <RestaurantHeader role={role} />
      <main className="pt-3">
        <Routes>
          <Route path="/orders" element={<Orders />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/menu" element={manager ? <MenuAdmin /> : <Navigate to="/orders" />} />
          <Route path="/manage" element={manager ? <Manage /> : <Navigate to="/orders" />} />
          <Route path="/stats" element={manager ? <Stats /> : <Navigate to="/orders" />} />
          <Route path="*" element={<Navigate to="/orders" />} />
        </Routes>
      </main>
      <BottomNav unread={unread} />
    </div>
  );
}

function Shell() {
  const { role, loading } = useAuth();
  if (loading) {
    return <div className="flex min-h-full items-center justify-center"><Spinner /></div>;
  }
  return role ? <Layout /> : <Login />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </AuthProvider>
  );
}
