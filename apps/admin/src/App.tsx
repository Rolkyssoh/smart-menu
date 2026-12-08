import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { Restaurants } from './pages/Restaurants';
import { Subscriptions } from './pages/Subscriptions';

export default function App() {
  const { t } = useTranslation();

  return (
    <BrowserRouter>
      <div className="flex min-h-full">
        <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white p-4 md:block">
          <h1 className="mb-6 text-lg font-bold">resto-qr · {t('app.admin')}</h1>
          <nav className="space-y-1">
            <a href="/restaurants" className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
              {t('admin.restaurants')}
            </a>
            <a href="/subscriptions" className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
              {t('admin.subscriptions')}
            </a>
          </nav>
        </aside>

        <main className="flex-1 p-6">
          <Routes>
            <Route path="/restaurants" element={<Restaurants />} />
            <Route path="/subscriptions" element={<Subscriptions />} />
            <Route path="*" element={<Navigate to="/restaurants" />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
