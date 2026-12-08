import React, { Suspense, lazy, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ShoppingCart, User, Search, ArrowRight, MapPin, Menu, X, Sparkles } from 'lucide-react';
import AuthModal from './AuthModal';
import { notificationAPI, realtimeAPI } from '../services/api';
import { isDemoModeEnabled } from '../utils/demoAccounts';

const LocationModal = lazy(() => import('./LocationModal'));

const formatNotificationTime = (value) => {
    if (!value) {
        return 'Just now';
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return 'Recently';
    }

    return parsed.toLocaleString();
};


const Navbar = ({ onCartClick, cartCount }) => {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isAuthOpen, setIsAuthOpen] = useState(false);
    const [authInitialMode, setAuthInitialMode] = useState('login');
    const [isLocationOpen, setIsLocationOpen] = useState(false);
    const [location, setLocation] = useState('Select Location');
    const [currentUser, setCurrentUser] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loadingNotifications, setLoadingNotifications] = useState(false);

    const navigate = useNavigate();

    useEffect(() => {
        try {
            const raw = localStorage.getItem('user');
            if (raw) setCurrentUser(JSON.parse(raw));
        } catch (e) {
            console.warn('Failed to parse user from localStorage', e);
        }
        // listen for global requests to open auth modal (e.g., from CartDrawer or /login route)
        const handler = (event) => {
            const requestedMode = event?.detail?.mode;
            setAuthInitialMode(requestedMode === 'register' ? 'register' : 'login');
            setIsAuthOpen(true);
        };
        window.addEventListener('openAuthModal', handler);
        // listen for auth changes (login/register)
        const authHandler = (e) => {
            try {
                const u = e?.detail?.user || JSON.parse(localStorage.getItem('user'));
                setCurrentUser(u || null);
            } catch {
                setCurrentUser(null);
            }
        };
        window.addEventListener('authChanged', authHandler);
        return () => {
            window.removeEventListener('openAuthModal', handler);
            window.removeEventListener('authChanged', authHandler);
        };
    }, []);

    useEffect(() => {
        const readStoredLocation = () => {
            try {
                const raw = localStorage.getItem('selectedLocation');
                if (raw) {
                    const s = JSON.parse(raw);
                    if (s && s.displayName) setLocation(s.displayName);
                }
            } catch { /* ignore invalid stored location */ }
        };

        readStoredLocation();
        const locationHandler = (event) => {
            const nextDisplay = event?.detail?.displayName;
            if (nextDisplay) {
                setLocation(nextDisplay);
            } else {
                readStoredLocation();
            }
        };
        window.addEventListener('locationChanged', locationHandler);
        return () => window.removeEventListener('locationChanged', locationHandler);
    }, []);

    useEffect(() => {
        if (!currentUser || !localStorage.getItem('authToken')) {
            setNotifications([]);
            setUnreadCount(0);
            return;
        }

        let cancelled = false;
        const loadNotifications = async () => {
            try {
                setLoadingNotifications(true);
                const data = await notificationAPI.getMine();
                if (!cancelled) {
                    setNotifications(Array.isArray(data?.items) ? data.items : []);
                    setUnreadCount(Number(data?.unreadCount || 0));
                }
            } catch {
                if (!cancelled) {
                    setNotifications([]);
                    setUnreadCount(0);
                }
            } finally {
                if (!cancelled) {
                    setLoadingNotifications(false);
                }
            }
        };

        loadNotifications();
        const unsubscribeRealtime = realtimeAPI.subscribe((eventType, payload) => {
            if (cancelled) return;
            if (eventType === 'notification' && payload && payload.id) {
                setNotifications((prev) => {
                    if (prev.some((n) => n.id === payload.id)) return prev;
                    return [payload, ...prev];
                });
                setUnreadCount((prev) => prev + 1);
            } else if (
                eventType === 'order_status' ||
                eventType === 'order_dispatched' ||
                eventType === 'driver_location'
            ) {
                try {
                    window.dispatchEvent(new CustomEvent('orderUpdated', { detail: { type: eventType, ...payload } }));
                } catch { /* ignore */ }
            }
        });

        return () => {
            cancelled = true;
            unsubscribeRealtime();
        };
    }, [currentUser]);

    const handleLogout = () => {
        localStorage.removeItem('user');
        localStorage.removeItem('authToken');
        setCurrentUser(null);
        setNotifications([]);
        setUnreadCount(0);
        try {
            window.dispatchEvent(new CustomEvent('authChanged', { detail: { user: null, token: null } }));
        } catch { /* ignore event dispatch failure */ }
        navigate('/');
    };

    const handleSearch = (e) => {
        e?.preventDefault?.();
        const q = searchQuery.trim();
        if (q) navigate(`/discover?q=${encodeURIComponent(q)}`);
    };

    const handleOpenNotification = async (notification) => {
        try {
            if (!notification.read) {
                await notificationAPI.markAsRead(notification.id);
                setNotifications((prev) => prev.map((item) => (
                    item.id === notification.id ? { ...item, read: true } : item
                )));
                setUnreadCount((prev) => Math.max(0, prev - 1));
            }
        } catch { /* ignore notification read failure */ }

        setIsNotificationsOpen(false);
        if (notification.link) {
            navigate(notification.link);
        }
    };

    const handleMarkAllNotificationsRead = async () => {
        try {
            await notificationAPI.markAllAsRead();
            setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
            setUnreadCount(0);
        } catch { /* ignore mark-all failure */ }
    };


    return (
        <>
            <nav className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100">
                <div className="container mx-auto px-4 h-20 flex items-center justify-between gap-3">
                    {/* Logo */}
                    <Link to="/" className="shrink-0 text-2xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                        OrionCart
                    </Link>

                    {/* Location Selector */}
                    <button
                        onClick={() => setIsLocationOpen(true)}
                        className="hidden lg:flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-50 hover:bg-gray-100 text-sm font-medium text-gray-700 transition-colors border border-gray-200"
                    >
                        <MapPin size={15} className="text-primary shrink-0" />
                        <span className="max-w-[105px] xl:max-w-[130px] truncate">{location}</span>
                    </button>



                    {/* Search Bar */}
                    <div className="hidden lg:flex flex-1 min-w-[170px] max-w-xs xl:max-w-sm mx-1 relative group">
                        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                            <Search className="h-5 w-5 text-gray-400 group-focus-within:text-primary transition-colors" />
                        </div>
                        <input
                            type="text"
                            placeholder="Search for shops, items..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                            className="w-full pl-10 pr-20 py-2.5 bg-gray-50 border border-gray-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                        />
                        {searchQuery && (
                            <button type="button" aria-label="Clear search" onClick={() => setSearchQuery('')} className="absolute right-10 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 transition-colors">
                                <X size={16} />
                            </button>
                        )}
                        <button type="button" aria-label="Search marketplace" onClick={handleSearch} className="absolute right-1.5 top-1.5 p-1.5 bg-primary text-white rounded-full hover:bg-primary/90 transition-colors shadow-sm">
                            <ArrowRight size={16} />
                        </button>
                    </div>

                    {/* Desktop Actions */}
                    <div className="hidden lg:flex shrink-0 items-center gap-3 xl:gap-3.5">
                        <Link to="/discover" className="whitespace-nowrap text-sm font-medium text-gray-600 hover:text-primary transition-colors">
                            Discover
                        </Link>

                        {currentUser && (
                            <Link to="/account" className="whitespace-nowrap text-sm font-medium text-gray-600 hover:text-primary transition-colors">
                                Account
                            </Link>
                        )}

                        {(currentUser?.role === 'DRIVER' || currentUser?.role === 'ADMIN') && (
                            <Link to="/driver" className="whitespace-nowrap text-sm font-medium text-indigo-600 hover:text-indigo-700 transition-colors">
                                Fleet
                            </Link>
                        )}

                        {currentUser?.role === 'ADMIN' && (
                            <Link to="/admin" className="whitespace-nowrap text-sm font-medium text-emerald-700 hover:text-emerald-800 transition-colors">
                                Admin
                            </Link>
                        )}

                        {isDemoModeEnabled() && (
                            <button
                                type="button"
                                onClick={() => window.dispatchEvent(new CustomEvent('openDemoGuide'))}
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
                            >
                                <Sparkles size={13} />
                                Demo Tour
                            </button>
                        )}

                        {(!currentUser || currentUser.role === 'CUSTOMER' || currentUser.role === 'SHOPKEEPER') && (
                            <Link to="/seller" className="whitespace-nowrap text-sm font-medium text-gray-600 hover:text-primary transition-colors">
                                {currentUser?.role === 'SHOPKEEPER' ? 'Seller Hub' : 'Become a Seller'}
                            </Link>
                        )}

                        <div className="flex items-center gap-2">
                            {currentUser && (
                                <div className="relative">
                                    <button
                                        onClick={() => setIsNotificationsOpen((prev) => !prev)}
                                        className="relative p-2 text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                                        aria-label="View notifications"
                                    >
                                        <Bell size={22} />
                                        {unreadCount > 0 && (
                                            <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 bg-red-500 text-white text-[11px] font-bold flex items-center justify-center rounded-full shadow-sm">
                                                {unreadCount > 9 ? '9+' : unreadCount}
                                            </span>
                                        )}
                                    </button>

                                    {isNotificationsOpen && (
                                        <div className="absolute right-0 top-12 z-50 w-96 overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl">
                                            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                                                <div>
                                                    <p className="font-semibold text-gray-900">Notifications</p>
                                                    <p className="text-xs text-gray-500">{unreadCount} unread</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={handleMarkAllNotificationsRead}
                                                    className="text-xs font-semibold text-primary hover:text-primary/80"
                                                >
                                                    Mark all read
                                                </button>
                                            </div>

                                            <div className="max-h-[420px] overflow-y-auto">
                                                {loadingNotifications ? (
                                                    <div className="px-5 py-10 text-center text-sm text-gray-500">Loading notifications...</div>
                                                ) : notifications.length === 0 ? (
                                                    <div className="px-5 py-10 text-center text-sm text-gray-500">You’re all caught up.</div>
                                                ) : (
                                                    notifications.map((notification) => (
                                                        <button
                                                            key={notification.id}
                                                            type="button"
                                                            onClick={() => handleOpenNotification(notification)}
                                                            className={`block w-full border-b border-gray-100 px-5 py-4 text-left transition hover:bg-gray-50 ${
                                                                notification.read ? 'bg-white' : 'bg-blue-50/40'
                                                            }`}
                                                        >
                                                            <div className="flex items-start justify-between gap-3">
                                                                <div>
                                                                    <p className="font-medium text-gray-900">{notification.title}</p>
                                                                    <p className="mt-1 text-sm text-gray-600">{notification.message}</p>
                                                                    <p className="mt-2 text-xs text-gray-400">{formatNotificationTime(notification.createdAt)}</p>
                                                                </div>
                                                                {!notification.read && <span className="mt-1 h-2.5 w-2.5 rounded-full bg-primary" />}
                                                            </div>
                                                        </button>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            <button
                                type="button"
                                aria-label="Open cart"
                                onClick={() => onCartClick ? onCartClick() : navigate('/cart')}
                                className="relative p-2 text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                            >
                                <ShoppingCart size={22} />
                                {cartCount > 0 && (
                                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary text-white text-xs font-bold flex items-center justify-center rounded-full shadow-sm animate-scale-in">
                                        {cartCount}
                                    </span>
                                )}
                            </button>

                            {currentUser ? (
                                <div className="flex items-center gap-2">
                                    <span className="max-w-[115px] xl:max-w-[175px] truncate text-sm font-medium text-gray-700">{currentUser.name || currentUser.username || currentUser.email}</span>
                                    <button type="button" onClick={handleLogout} className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors">Logout</button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    aria-label="Sign in"
                                    onClick={() => setIsAuthOpen(true)}
                                    className="p-2 text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                                >
                                    <User size={22} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Mobile Actions */}
                    <div className="flex items-center gap-2 lg:hidden">
                        <button
                            type="button"
                            aria-label="Open cart"
                            onClick={() => onCartClick ? onCartClick() : navigate('/cart')}
                            className="relative p-2 text-gray-600"
                        >
                            <ShoppingCart size={22} />
                            {cartCount > 0 && (
                                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                                    {cartCount}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                            className="p-2 text-gray-600"
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                        >
                            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
                        </button>
                    </div>
                </div>

                {/* Mobile Menu */}
                {isMenuOpen && (
                    <div className="lg:hidden absolute top-full left-0 right-0 bg-white border-b border-gray-100 p-4 shadow-lg animate-slide-down">
                        <div className="flex flex-col gap-4">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Search..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                                    className="w-full pl-10 py-3 bg-gray-50 rounded-xl"
                                />
                            </div>
                            <button
                                onClick={() => {
                                    setIsLocationOpen(true);
                                    setIsMenuOpen(false);
                                }}
                                className="flex items-center gap-3 p-3 rounded-xl hover:bg-gray-50"
                            >
                                <MapPin size={20} className="text-primary" />
                                <span className="font-medium">{location}</span>
                            </button>
                            <Link to="/seller" className="font-medium p-2 hover:text-primary">Become a Seller</Link>
                            {isDemoModeEnabled() && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        window.dispatchEvent(new CustomEvent('openDemoGuide'));
                                        setIsMenuOpen(false);
                                    }}
                                    className="flex items-center gap-2 rounded-xl bg-indigo-50 p-2.5 text-left font-semibold text-indigo-700"
                                >
                                    <Sparkles size={18} />
                                    Recruiter Demo Tour
                                </button>
                            )}
                            <Link to="/discover" className="font-medium p-2 hover:text-primary">Discover</Link>
                            {currentUser && <Link to="/account" className="font-medium p-2 hover:text-primary">My Account</Link>}
                            {(currentUser?.role === 'DRIVER' || currentUser?.role === 'ADMIN') && (
                                <Link to="/driver" className="font-medium p-2 text-indigo-600 hover:text-indigo-700">Driver Fleet</Link>
                            )}
                            {currentUser?.role === 'ADMIN' && (
                                <Link to="/admin" className="font-medium p-2 text-emerald-700 hover:text-emerald-800">Admin</Link>
                            )}
                            {currentUser && (
                                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-2">
                                    <button
                                        type="button"
                                        onClick={() => setIsNotificationsOpen((prev) => !prev)}
                                        className="flex w-full items-center justify-between rounded-lg p-1.5 text-left font-medium text-gray-700 hover:bg-white transition-colors"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Bell size={18} className="text-primary" />
                                            Notifications
                                        </span>
                                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${unreadCount > 0 ? 'bg-red-500 text-white' : 'bg-gray-200 text-gray-700'}`}>
                                            {unreadCount}
                                        </span>
                                    </button>
                                    {isNotificationsOpen && (
                                        <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white divide-y divide-gray-100">
                                            <div className="flex items-center justify-between px-3 py-2 text-xs text-gray-500">
                                                <span>{unreadCount} unread</span>
                                                <button
                                                    type="button"
                                                    onClick={handleMarkAllNotificationsRead}
                                                    className="font-semibold text-primary"
                                                >
                                                    Mark all read
                                                </button>
                                            </div>
                                            {loadingNotifications ? (
                                                <div className="px-3 py-4 text-center text-xs text-gray-500">Loading...</div>
                                            ) : notifications.length === 0 ? (
                                                <div className="px-3 py-4 text-center text-xs text-gray-500">You’re all caught up.</div>
                                            ) : (
                                                notifications.slice(0, 6).map((notification) => (
                                                    <button
                                                        key={notification.id}
                                                        type="button"
                                                        onClick={() => {
                                                            handleOpenNotification(notification);
                                                            setIsMenuOpen(false);
                                                        }}
                                                        className={`block w-full px-3 py-2.5 text-left text-xs transition hover:bg-gray-50 ${notification.read ? 'bg-white' : 'bg-blue-50/40'}`}
                                                    >
                                                        <p className="font-semibold text-gray-900">{notification.title}</p>
                                                        <p className="mt-0.5 text-gray-600 line-clamp-2">{notification.message}</p>
                                                    </button>
                                                ))
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                            {currentUser ? (
                                <button onClick={() => { handleLogout(); setIsMenuOpen(false); }} className="flex items-center gap-2 font-medium p-2 hover:text-primary">Logout</button>
                            ) : (
                                <button
                                    onClick={() => {
                                        setIsAuthOpen(true);
                                        setIsMenuOpen(false);
                                    }}
                                    className="flex items-center gap-2 font-medium p-2 hover:text-primary"
                                >
                                    <User size={20} />
                                    Sign In / Register
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </nav>

            <AuthModal isOpen={isAuthOpen} initialMode={authInitialMode} onClose={() => setIsAuthOpen(false)} onNavigate={(path) => navigate(path)} />
            {isLocationOpen && (
                <Suspense fallback={null}>
                    <LocationModal
                        isOpen={isLocationOpen}
                        onClose={() => setIsLocationOpen(false)}
                        onSelect={(loc) => {
                            try {
                                setLocation(loc.displayName);
                                window.dispatchEvent(new CustomEvent('locationChanged', { detail: loc }));
                            } catch { /* ignore */ }
                        }}
                    />
                </Suspense>
            )}
        </>
    );
};

export default Navbar;
