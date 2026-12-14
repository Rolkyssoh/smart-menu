import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { OfflineBanner } from './components/OfflineBanner';
import { Menu } from './pages/Menu';
import { AppProvider } from './store';

// Le menu (écran d'accueil) est chargé immédiatement ; les autres écrans sont
// découpés par route pour réduire le JS initial (client-lightweight-web-app).
const DishPage = lazy(() => import('./pages/Dish').then((m) => ({ default: m.DishPage })));
const CartPage = lazy(() => import('./pages/Cart').then((m) => ({ default: m.CartPage })));
const OrdersPage = lazy(() => import('./pages/Orders').then((m) => ({ default: m.OrdersPage })));
const OrderPage = lazy(() => import('./pages/Order').then((m) => ({ default: m.OrderPage })));
const PaymentPage = lazy(() => import('./pages/Payment').then((m) => ({ default: m.PaymentPage })));
const ConfirmationPage = lazy(() =>
  import('./pages/Confirmation').then((m) => ({ default: m.ConfirmationPage }))
);
const MorePage = lazy(() => import('./pages/More').then((m) => ({ default: m.MorePage })));

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <OfflineBanner />
        <Suspense fallback={<div className="min-h-screen bg-cream" />}>
          <Routes>
            <Route path="/" element={<Menu />} />
            <Route path="/menu" element={<Menu />} />
            {/* URL publique canonique d'un restaurant : /r/<slug> (lue par api.ts). */}
            <Route path="/r/:slug" element={<Menu />} />
            <Route path="/dish/:dishId" element={<DishPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/order/:orderId" element={<OrderPage />} />
            <Route path="/order/:orderId/payment" element={<PaymentPage />} />
            <Route path="/order/:orderId/confirmation" element={<ConfirmationPage />} />
            <Route path="/more" element={<MorePage />} />
            <Route path="*" element={<Menu />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProvider>
  );
}
