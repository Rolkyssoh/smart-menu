import { Suspense, lazy } from 'react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { OfflineBanner } from './components/OfflineBanner';
import { Menu } from './pages/Menu';
import { LandingPage } from './pages/Landing';
import { AppProvider } from './store';
import { restaurantPath } from './services/paths';
import { parseQrTarget } from './services/qr';

// Le menu (écran d'accueil d'un restaurant) est chargé immédiatement ; les autres écrans
// sont découpés par route pour réduire le JS initial (client-lightweight-web-app).
const DishPage = lazy(() => import('./pages/Dish').then((m) => ({ default: m.DishPage })));
const CartPage = lazy(() => import('./pages/Cart').then((m) => ({ default: m.CartPage })));
const OrdersPage = lazy(() => import('./pages/Orders').then((m) => ({ default: m.OrdersPage })));
const OrderPage = lazy(() => import('./pages/Order').then((m) => ({ default: m.OrderPage })));
const PaymentPage = lazy(() => import('./pages/Payment').then((m) => ({ default: m.PaymentPage })));
const ConfirmationPage = lazy(() =>
  import('./pages/Confirmation').then((m) => ({ default: m.ConfirmationPage }))
);
const MorePage = lazy(() => import('./pages/More').then((m) => ({ default: m.MorePage })));

/**
 * `/` : aucun restaurant dans l'URL.
 * - QR historique `?resto=<id>[&table=<id>]` → redirigé vers l'URL canonique `/r/<ref>?table=…` ;
 * - sinon écran neutre « Scannez le QR code » — jamais le menu d'un restaurant.
 */
function Entry() {
  const location = useLocation();
  const target = parseQrTarget(location.search);

  if (target) {
    return <Navigate replace to={restaurantPath(target.restaurant, '/', target.tableId)} />;
  }
  return <LandingPage />;
}

/**
 * Toutes les pages d'un restaurant vivent sous `/r/:slug` : **une adresse = un seul
 * restaurant**. Le provider est remonté quand le slug change (`key`) : session, panier,
 * commande et profil repartent de zéro, sans fuite d'un restaurant vers l'autre.
 * La table du QR (`?table=<id>`) est lue ici et reportée dans les liens par les pages.
 */
function RestaurantScope() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const tableId = searchParams.get('table') ?? undefined;

  if (!slug) return <Navigate replace to="/" />;

  return (
    <AppProvider key={slug} restaurantRef={slug} tableId={tableId}>
      <OfflineBanner />
      <Outlet />
    </AppProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="min-h-screen bg-cream" />}>
        <Routes>
          <Route path="/" element={<Entry />} />
          {/* URL publique canonique d'un restaurant : /r/<slug> (et ses écrans). */}
          <Route path="/r/:slug" element={<RestaurantScope />}>
            <Route index element={<Menu />} />
            <Route path="dish/:dishId" element={<DishPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="order/:orderId" element={<OrderPage />} />
            <Route path="order/:orderId/payment" element={<PaymentPage />} />
            <Route path="order/:orderId/confirmation" element={<ConfirmationPage />} />
            <Route path="more" element={<MorePage />} />
          </Route>
          {/* Toute autre adresse (sans restaurant) ne montre pas de restaurant. */}
          <Route path="*" element={<Navigate replace to="/" />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
