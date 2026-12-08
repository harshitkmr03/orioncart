import React, { Suspense, lazy, useEffect, useCallback, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import CartDrawer from './components/CartDrawer';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import RecruiterDemoModal from './components/RecruiterDemoModal';
import { cartAPI } from './services/api';

// Route-level code splitting to keep the initial bundle lightweight
const DiscoveryPage = lazy(() => import('./pages/DiscoveryPage'));
const ProductListPage = lazy(() => import('./pages/ProductListPage'));
const ShopDetails = lazy(() => import('./pages/ShopDetails'));
const SellerDashboard = lazy(() => import('./pages/SellerDashboard'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const PaymentPage = lazy(() => import('./pages/PaymentPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const DriverDashboard = lazy(() => import('./pages/DriverDashboard'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const PageLoader = () => (
  <div className="flex min-h-[45vh] items-center justify-center" role="status" aria-label="Loading page">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
  </div>
);

const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname, hash]);
  return null;
};

const AuthRouteLanding = ({ initialMode = 'login' }) => {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('openAuthModal', { detail: { mode: initialMode } }));
  }, [initialMode]);
  return <LandingPage />;
};

const isLoggedIn = () => Boolean(localStorage.getItem('authToken'));

const readLocalCart = () => {
  try {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    return Array.isArray(cart) ? cart : [];
  } catch {
    return [];
  }
};

const writeLocalCart = (items) => {
  try {
    localStorage.setItem('cart', JSON.stringify(items));
  } catch (error) {
    console.warn('[Cart] Unable to cache cart locally:', error);
  }
};

const serverItemToLocal = (dto) => ({
  id: dto.productId,
  cartItemId: dto.id,
  name: dto.name,
  description: dto.description,
  imageUrl: dto.imageUrl,
  shopId: dto.shopId,
  shopName: dto.shopName,
  price: dto.price,
  quantity: dto.quantity,
  availableStock: dto.availableStock,
  priceChanged: dto.priceChanged,
});

function App() {
  const [isCartOpen, setIsCartOpen] = React.useState(false);
  const [cartItems, setCartItems] = React.useState(readLocalCart);
  const [cartError, setCartError] = React.useState('');
  const [serverCartReady, setServerCartReady] = React.useState(!isLoggedIn());
  const [serverCartMode, setServerCartMode] = React.useState(isLoggedIn());
  const cartReady = !serverCartMode || !isLoggedIn() || serverCartReady;
  const pendingRef = useRef(false);

  const broadcast = useCallback((items) => {
    writeLocalCart(items);
    window.dispatchEvent(new CustomEvent('cartUpdated', { detail: { cart: items } }));
  }, []);

  const loadServerCart = useCallback(async () => {
    try {
      const response = await cartAPI.getCart();
      if (response && Array.isArray(response.items)) {
        const localised = response.items.map(serverItemToLocal);
        setCartItems(localised);
        broadcast(localised);
        setCartError('');
        setServerCartReady(true);
        return true;
      }
      throw new Error('The server returned an invalid cart.');
    } catch (err) {
      console.warn('[Cart] Server cart load failed:', err);
      setCartError(err.message || 'Could not sync your cart. Please try again.');
      setServerCartReady(false);
      return false;
    }
  }, [broadcast]);

  const syncServerCart = useCallback(async () => {
    setServerCartReady(false);
    setCartError('');
    const guestItems = readLocalCart();
    if (guestItems.length === 0) {
      return loadServerCart();
    }

    const requests = guestItems.map((item) => ({
      productId: item.id ?? item.productId,
      shopId: item.shopId ?? null,
      quantity: item.quantity ?? 1,
      price: item.price ?? 0,
    }));
    try {
      const merged = await cartAPI.mergeGuestCart(requests);
      if (!merged || !Array.isArray(merged.items)) {
        throw new Error('The server returned an invalid cart after merging.');
      }
      const localised = merged.items.map(serverItemToLocal);
      setCartItems(localised);
      broadcast(localised);
      setServerCartReady(true);
      return true;
    } catch (err) {
      console.warn('[Cart] Merge failed:', err);
      setCartError(err.message || 'Could not merge your cart. Your guest cart is still saved.');
      setServerCartReady(false);
      return false;
    }
  }, [loadServerCart, broadcast]);

  useEffect(() => {
    if (isLoggedIn()) {
      setServerCartMode(true);
      loadServerCart();
    } else {
      setCartItems(readLocalCart());
    }

    const onStorage = () => {
      if (!isLoggedIn()) setCartItems(readLocalCart());
    };
    const onCartUpdated = (e) => {
      const incoming = e?.detail?.cart;
      if (Array.isArray(incoming)) setCartItems(incoming);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('cartUpdated', onCartUpdated);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('cartUpdated', onCartUpdated);
    };
  }, [loadServerCart]);

  useEffect(() => {
    const onAuthChanged = async (e) => {
      const { token } = e?.detail || {};

      if (token) {
        setServerCartMode(true);
        await syncServerCart();
      } else {
        setServerCartMode(false);
        setServerCartReady(true);
        setCartItems([]);
        setCartError('');
        writeLocalCart([]);
        broadcast([]);
      }
    };

    window.addEventListener('authChanged', onAuthChanged);
    return () => window.removeEventListener('authChanged', onAuthChanged);
  }, [syncServerCart, broadcast]);

  const mutateLocalCart = useCallback((updater) => {
    setCartItems((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      broadcast(next);
      return next;
    });
  }, [broadcast]);

  const addToCart = useCallback(async (product) => {
    setIsCartOpen(true);

    if (serverCartMode && isLoggedIn() && serverCartReady) {
      if (pendingRef.current) return;
      pendingRef.current = true;
      try {
        const response = await cartAPI.addItem({
          productId: product.id,
          quantity: 1,
        });
        if (response && Array.isArray(response.items)) {
          const localised = response.items.map(serverItemToLocal);
          setCartItems(localised);
          broadcast(localised);
          setCartError('');
        }
      } catch (err) {
        console.warn('[Cart] Server addItem failed:', err);
        setCartError(err.message || 'Could not update your cart. Please try again.');
      } finally {
        pendingRef.current = false;
      }
    } else {
      mutateLocalCart((prev) => {
        const ex = prev.find(i => i.id === product.id);
        if (ex) return prev.map(i => i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
        return [...prev, { ...product, quantity: 1 }];
      });
    }
  }, [serverCartMode, serverCartReady, mutateLocalCart, broadcast]);

  const updateQuantity = useCallback(async (productId, delta) => {
    if (serverCartMode && isLoggedIn() && serverCartReady) {
      const current = cartItems.find(i => i.id === productId);
      const newQty = Math.max(0, (current?.quantity ?? 1) + delta);
      try {
        const response = await cartAPI.updateQuantity(productId, newQty);
        if (response && Array.isArray(response.items)) {
          const localised = response.items.map(serverItemToLocal);
          setCartItems(localised);
          broadcast(localised);
          setCartError('');
        }
      } catch (err) {
        console.warn('[Cart] Server updateQuantity failed:', err);
        setCartError(err.message || 'Could not update your cart. Please try again.');
      }
    } else {
      mutateLocalCart((prev) =>
        prev.map(i => i.id === productId ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i)
            .filter(i => i.quantity > 0)
      );
    }
  }, [serverCartMode, serverCartReady, cartItems, mutateLocalCart, broadcast]);

  const removeFromCart = useCallback(async (productId) => {
    if (serverCartMode && isLoggedIn() && serverCartReady) {
      try {
        const response = await cartAPI.removeItem(productId);
        if (response && Array.isArray(response.items)) {
          const localised = response.items.map(serverItemToLocal);
          setCartItems(localised);
          broadcast(localised);
          setCartError('');
        }
      } catch (err) {
        console.warn('[Cart] Server removeItem failed:', err);
        setCartError(err.message || 'Could not remove that item. Please try again.');
      }
    } else {
      mutateLocalCart((prev) => prev.filter(i => i.id !== productId));
    }
  }, [serverCartMode, serverCartReady, mutateLocalCart, broadcast]);

  const clearCart = useCallback(async () => {
    if (serverCartMode && isLoggedIn() && serverCartReady) {
      try {
        await cartAPI.clearCart();
        setCartItems([]);
        broadcast([]);
        setCartError('');
      } catch (err) {
        console.warn('[Cart] Server clearCart failed:', err);
        setCartError(err.message || 'Could not clear your cart. Please try again.');
      }
      return;
    }
    setCartItems([]);
    broadcast([]);
  }, [serverCartMode, serverCartReady, broadcast]);

  return (
    <Router>
      <ScrollToTop />
      <div className="min-h-screen bg-gray-50">
        <Navbar onCartClick={() => setIsCartOpen(true)} cartCount={cartItems.reduce((a, b) => a + b.quantity, 0)} />
        <main className="container mx-auto px-4 py-8">
          {cartError && (
            <div role="alert" className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span>{cartError}</span>
              <div className="flex shrink-0 items-center gap-3">
                {serverCartMode && !serverCartReady && (
                  <button type="button" onClick={syncServerCart} className="font-semibold underline">Retry sync</button>
                )}
                <button type="button" onClick={() => setCartError('')} className="font-semibold underline">Dismiss</button>
              </div>
            </div>
          )}
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<AuthRouteLanding initialMode="login" />} />
              <Route path="/register" element={<AuthRouteLanding initialMode="register" />} />
              <Route path="/discover" element={<DiscoveryPage />} />
              <Route
                path="/products"
                element={
                  <ProductListPage
                    onAddToCart={addToCart}
                    cartItems={cartItems}
                    onUpdateQuantity={updateQuantity}
                  />
                }
              />
              <Route
                path="/shop/:id"
                element={
                  <ShopDetails
                    onAddToCart={addToCart}
                    cartItems={cartItems}
                    onUpdateQuantity={updateQuantity}
                  />
                }
              />
              <Route
                path="/cart"
                element={
                  <CartPage
                    items={cartItems}
                    onUpdateQuantity={updateQuantity}
                    onRemove={removeFromCart}
                    onClear={clearCart}
                    serverSynced={serverCartMode && isLoggedIn() && serverCartReady}
                    cartReady={cartReady}
                  />
                }
              />
              <Route path="/checkout" element={<CheckoutPage items={cartItems} cartReady={cartReady} />} />
              <Route path="/payment" element={<PaymentPage items={cartItems} clearCart={clearCart} cartReady={cartReady} />} />
              <Route path="/order-success" element={<OrderSuccessPage />} />
              <Route
                path="/account"
                element={
                  <ProtectedRoute title="Sign in to view your account">
                    <AccountPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/seller"
                element={
                  <ProtectedRoute title="Sign in to access Seller Dashboard">
                    <SellerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/driver"
                element={
                  <ProtectedRoute allowedRoles={['DRIVER', 'ADMIN']} title="Driver Fleet Sign In">
                    <DriverDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']} title="Admin Governance Sign In">
                    <AdminPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          items={cartItems}
          onUpdateQuantity={updateQuantity}
          onClear={clearCart}
        />
        <Footer />
        <RecruiterDemoModal />
      </div>
    </Router>
  );
}

export default App;
