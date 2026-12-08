import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { AuthProvider, useAuth, type StaffRole } from './store';
import { BottomNav, RestaurantHeader } from './components/Layout';
import {
  ArrowRightIcon,
  FlameIcon,
  LogoMark,
  SettingsIcon,
  UserIcon,
} from './components/Icons';
import { Orders } from './pages/Orders';
import { Alerts } from './pages/Alerts';
import { Manage } from './pages/Manage';
import { Stats } from './pages/Stats';

const ROLE_ICON: Record<StaffRole, typeof UserIcon> = {
  server: UserIcon,
  kitchen: FlameIcon,
  manager: SettingsIcon,
};

function Login() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const roles: StaffRole[] = ['server', 'kitchen', 'manager'];

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center bg-cream px-6 py-10">
      <div className="flex flex-col items-center text-center">
        <LogoMark className="h-16 w-20" />
        <h1 className="mt-3 text-2xl font-bold text-ink">Dar Zitoun</h1>
        <p className="text-sm text-muted">{t('restaurant.terminal')}</p>
      </div>

      <p className="mb-3 mt-10 text-sm font-semibold text-ink">{t('restaurant.loginAs')}</p>
      <div className="space-y-2">
        {roles.map((r) => {
          const Icon = ROLE_ICON[r];
          return (
            <button
              key={r}
              type="button"
              onClick={() => login(r)}
              className="flex w-full items-center gap-3 rounded-2xl border border-tan bg-white px-4 py-4 text-left shadow-sm transition-colors hover:bg-cream"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-forest/10 text-forest">
                <Icon className="h-6 w-6" />
              </span>
              <span className="flex-1 text-[15px] font-bold text-ink">{t(`roles.${r}`)}</span>
              <ArrowRightIcon className="h-5 w-5 text-muted" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Layout() {
  const { role } = useAuth();
  if (!role) return null;
  const manager = role === 'manager';

  return (
    <div className="mx-auto min-h-full max-w-md bg-cream pb-24">
      <RestaurantHeader role={role} />
      <main className="pt-3">
        <Routes>
          <Route path="/orders" element={<Orders />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/manage" element={manager ? <Manage /> : <Navigate to="/orders" />} />
          <Route path="/stats" element={manager ? <Stats /> : <Navigate to="/orders" />} />
          <Route path="*" element={<Navigate to="/orders" />} />
        </Routes>
      </main>
      <BottomNav />
    </div>
  );
}

function Shell() {
  const { role } = useAuth();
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
