import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    AlertTriangle,
    CheckCircle2,
    DollarSign,
    Edit,
    FileText,
    Loader2,
    MapPin,
    Package,
    Plus,
    RefreshCw,
    ShieldCheck,
    ShoppingBag,
    Star,
    Store,
    Trash2,
    Truck,
    Wifi,
    WifiOff,
    XCircle,
} from 'lucide-react';
import { holdsAPI, orderAPI, productAPI, shopAPI } from '../services/api';
import { useToast } from '../context/toastStore';
import QuickStockControl from '../components/QuickStockControl';
import BulkUpload from '../components/BulkUpload';
import SellerOperationsPanels from '../components/SellerOperationsPanels';
import OrderSlipModal from '../features/seller/OrderSlipModal';
import ProductModal from '../features/seller/ProductModal';
import ShopForm from '../features/seller/ShopForm';
import PortalShell from '../components/ui/PortalShell';
import {
    EMPTY_PRODUCT_FORM,
    formatCurrency,
    formatFulfillmentLabel,
    formatInventoryTimestamp,
    formatOrderDate,
    formatStatusLabel,
    getInventoryStatus,
    getOrderItemSummary,
    normalizeProductRecord,
    ORDER_STATUS_OPTIONS,
    ORDER_STATUS_TONES,
} from '../features/seller/sellerUtils';




const SellerDashboard = () => {
    // ── All shops owned by this seller ──────────────────────────────────────
    const [allShops, setAllShops] = useState([]);
    const [shop, setShop] = useState(null);          // currently selected shop
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [showEditForm, setShowEditForm] = useState(false);
    const [shopDropdownOpen, setShopDropdownOpen] = useState(false);
    const shopDropdownRef = useRef(null);

    // Close shop dropdown on click outside
    useEffect(() => {
        const handler = (e) => {
            if (shopDropdownRef.current && !shopDropdownRef.current.contains(e.target)) {
                setShopDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const [products, setProducts] = useState([]);
    const toast = useToast();
    const [orders, setOrders] = useState([]);
    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [ordersLoading, setOrdersLoading] = useState(true);
    const [overviewLoading, setOverviewLoading] = useState(true);
    const [shopLoading, setShopLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState(null);
    const [saving, setSaving] = useState(false);
    const [updatingOrderId, setUpdatingOrderId] = useState(null);
    const [dispatchingOrderId, setDispatchingOrderId] = useState(null);
    const [loadingSlipId, setLoadingSlipId] = useState(null);
    const [activeSlip, setActiveSlip] = useState(null);
    const [activeTab, setActiveTab] = useState('operations');
    const [shopHolds, setShopHolds] = useState([]);
    const [offlineMode, setOfflineMode] = useState(false);
    const [syncingPosQueue, setSyncingPosQueue] = useState(false);
    const [offlinePosQueue, setOfflinePosQueue] = useState(() => {
        try {
            const raw = localStorage.getItem('orioncart_offline_pos_queue');
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    const currentUser = (() => {
        try {
            return JSON.parse(localStorage.getItem('user') || '{}');
        } catch {
            return {};
        }
    })();
    const userId = currentUser?.id;

    // ── Data loaders for the active shop ────────────────────────────────────
    const fetchProducts = useCallback(async () => {
        if (!shop?.id) return;
        try {
            setLoading(true);
            const data = await productAPI.getProductsByShop(shop.id);
            setProducts((data || []).map(normalizeProductRecord));
        } catch (error) {
            console.error('Failed to fetch products:', error);
        } finally {
            setLoading(false);
        }
    }, [shop?.id]);

    const fetchOrders = useCallback(async () => {
        if (!shop?.id) return;
        try {
            setOrdersLoading(true);
            const data = await orderAPI.getOrdersBySeller(shop.id);
            setOrders(data || []);
        } catch (error) {
            console.error('Failed to fetch orders:', error);
        } finally {
            setOrdersLoading(false);
        }
    }, [shop?.id]);

    const fetchOverview = useCallback(async () => {
        if (!shop?.id) return;
        try {
            setOverviewLoading(true);
            const data = await shopAPI.getAnalyticsOverview(shop.id);
            setOverview(data);
        } catch (error) {
            console.error('Failed to fetch seller overview:', error);
        } finally {
            setOverviewLoading(false);
        }
    }, [shop?.id]);

    // ── Load all shops for this seller on mount ──────────────────────────────
    useEffect(() => {
        if (!userId) {
            setShopLoading(false);
            return;
        }

        (async () => {
            try {
                const shops = await shopAPI.getShopByOwner(userId); // returns array
                const list = Array.isArray(shops) ? shops : [];
                setAllShops(list);
                if (list.length > 0) {
                    setShop(list[0]); // default to first shop
                }
            } catch (error) {
                console.warn('Could not load seller shops', error);
            } finally {
                setShopLoading(false);
            }
        })();
    }, [userId]);

    const fetchHolds = useCallback(async () => {
        if (!shop?.id) return;
        try {
            const list = await holdsAPI.getShopHolds(shop.id);
            setShopHolds(Array.isArray(list) ? list : []);
        } catch {
            setShopHolds([]);
        }
    }, [shop?.id]);

    // ── Reload shop data whenever the active shop changes ────────────────────
    useEffect(() => {
        if (!shop?.id) return;
        setProducts([]);
        setOrders([]);
        setOverview(null);
        fetchProducts();
        fetchOrders();
        fetchOverview();
        fetchHolds();
    }, [shop?.id, fetchProducts, fetchOrders, fetchOverview, fetchHolds]);

    useEffect(() => {
        try {
            localStorage.setItem('orioncart_offline_pos_queue', JSON.stringify(offlinePosQueue));
        } catch { /* ignore storage failure */ }
    }, [offlinePosQueue]);

    const flushOfflinePosQueue = useCallback(async () => {
        if (offlineMode || offlinePosQueue.length === 0 || syncingPosQueue) return;
        setSyncingPosQueue(true);
        const remaining = [];
        for (const entry of offlinePosQueue) {
            try {
                await productAPI.walkInSale(entry.productId, {
                    delta: entry.delta,
                    eventId: entry.eventId,
                    reason: 'OFFLINE_WALK_IN_SYNC',
                });
            } catch {
                remaining.push(entry);
            }
        }
        const syncedCount = offlinePosQueue.length - remaining.length;
        setOfflinePosQueue(remaining);
        if (syncedCount > 0) {
            toast.success(`Synced ${syncedCount} offline counter ${syncedCount === 1 ? 'sale' : 'sales'} to server.`);
            await Promise.all([fetchProducts(), fetchOverview()]);
        }
        setSyncingPosQueue(false);
    }, [offlineMode, offlinePosQueue, syncingPosQueue, fetchProducts, fetchOverview, toast]);

    useEffect(() => {
        if (!offlineMode && offlinePosQueue.length > 0 && navigator.onLine) {
            flushOfflinePosQueue();
        }
    }, [offlineMode, offlinePosQueue.length, flushOfflinePosQueue]);

    // ── Handlers ─────────────────────────────────────────────────────────────
    const handleShopSwitch = (selectedShop) => {
        setShop(selectedShop);
    };

    const handleShopSaved = (savedShop) => {
        setShop(savedShop);
        setShowCreateForm(false);
        setShowEditForm(false);
        // Re-fetch to make sure allShops is up to date
        if (userId) {
            shopAPI.getShopByOwner(userId).then((shops) => {
                const list = Array.isArray(shops) ? shops : [];
                setAllShops(list);
            }).catch(() => {});
        }
    };

    const handleShopDelete = async () => {
        if (allShops.length <= 1) {
            toast.warning('You cannot delete your only shop.');
            return;
        }
        const confirmed = await toast.confirm({
            title: `Delete ${shop.name}?`,
            message: 'All products and history for this store will be removed. This action cannot be undone.',
            confirmLabel: 'Delete Shop',
            tone: 'danger',
        });
        if (!confirmed) {
            return;
        }
        try {
            await shopAPI.deleteShop(shop.id);
            const shops = await shopAPI.getShopByOwner(userId);
            const list = Array.isArray(shops) ? shops : [];
            setAllShops(list);
            if (list.length > 0) {
                setShop(list[0]);
            } else {
                setShop(null);
            }
            toast.success('Shop deleted.');
        } catch (error) {
            toast.error(error.message || 'Failed to delete shop');
        }
    };

    const handleSave = async (payload) => {
        try {
            setSaving(true);
            if (editingProduct) {
                await productAPI.updateProduct(editingProduct.id, payload);
            } else {
                await productAPI.addProduct({ ...payload, shopId: shop.id });
            }
            setModalOpen(false);
            setEditingProduct(null);
            await Promise.all([fetchProducts(), fetchOverview()]);
            toast.success(editingProduct ? 'Product updated.' : 'Product added.');
        } catch (error) {
            toast.error(error.message || 'Failed to save product');
        } finally {
            setSaving(false);
        }
    };

    const handleUpdateStock = async (productId, newStock) => {
        setProducts((prev) => prev.map((product) => (
            product.id === productId
                ? { ...product, stock: newStock, lastStockUpdateAt: new Date().toISOString() }
                : product
        )));
        try {
            const updated = await productAPI.quickStockUpdate(productId, newStock);
            setProducts((prev) => prev.map((product) => (
                product.id === productId ? normalizeProductRecord(updated) : product
            )));
            await fetchOverview();
        } catch (error) {
            await fetchProducts();
            await fetchOverview();
            throw error;
        }
    };

    const handleDeleteProduct = async (productId) => {
        const confirmed = await toast.confirm({
            title: 'Delete product?',
            message: 'This product will be removed from your store catalog.',
            confirmLabel: 'Delete',
            tone: 'danger',
        });
        if (!confirmed) return;
        try {
            await productAPI.deleteProduct(productId);
            setProducts((prev) => prev.filter((product) => product.id !== productId));
            await fetchOverview();
            toast.success('Product deleted.');
        } catch (error) {
            toast.error(error.message || 'Failed to delete product');
        }
    };

    const handleOrderStatusChange = async (orderId, nextStatus) => {
        try {
            setUpdatingOrderId(orderId);
            const updatedOrder = await orderAPI.updateStatus(orderId, nextStatus);
            setOrders((prev) => prev.map((order) => (order.id === orderId ? updatedOrder : order)));
            if (activeSlip?.orderId === orderId) {
                const refreshedSlip = await orderAPI.getOrderSlip(orderId);
                setActiveSlip(refreshedSlip);
            }
            await fetchOverview();
        } catch (error) {
            toast.error(error.message || 'Failed to update order status');
            await fetchOrders();
        } finally {
            setUpdatingOrderId(null);
        }
    };

    const handleOpenSlip = async (orderId) => {
        try {
            setLoadingSlipId(orderId);
            const slip = await orderAPI.getOrderSlip(orderId);
            setActiveSlip(slip);
        } catch (error) {
            toast.error(error.message || 'Failed to load order slip');
        } finally {
            setLoadingSlipId(null);
        }
    };

    const handleDispatchOrder = async (orderId) => {
        try {
            setDispatchingOrderId(orderId);
            const updatedOrder = await orderAPI.dispatchOrder(orderId, { courierPartner: 'Orion Express' });
            setOrders((prev) => prev.map((order) => (order.id === orderId ? updatedOrder : order)));
            await fetchOverview();
            toast.success(`Order #${orderId} dispatched.`);
        } catch (error) {
            toast.error(error.message || 'Failed to dispatch courier');
        } finally {
            setDispatchingOrderId(null);
        }
    };

    const handleUnavailableOffline = async (orderId) => {
        const ok = await toast.confirm({
            title: `Mark Order #${orderId} Unavailable Offline?`,
            message: 'This zeros the item stock online, cancels and refunds the order, and alerts the buyer with nearby alternatives.',
            confirmLabel: 'Confirm Out of Stock',
            tone: 'danger',
        });
        if (!ok) return;
        try {
            setUpdatingOrderId(orderId);
            const updatedOrder = await orderAPI.markUnavailableOffline(orderId);
            setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
            await Promise.all([fetchProducts(), fetchOverview()]);
            toast.success(`Order #${orderId} cancelled & refunded; online stock set to 0.`);
        } catch (err) {
            toast.error(err?.message || 'Unable to mark order unavailable offline');
        } finally {
            setUpdatingOrderId(null);
        }
    };

    const handleWalkInSale = async (product) => {
        if (product.stock <= 0) return;
        const eventId = `walkin-${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setProducts((prev) => prev.map((p) => (
            p.id === product.id
                ? {
                    ...p,
                    stock: Math.max(0, p.stock - 1),
                    onlineAvailableStock: Math.max(0, p.stock - 1 - (p.offlineReserve || 0)),
                    lastStockUpdateAt: new Date().toISOString(),
                }
                : p
        )));

        if (offlineMode || !navigator.onLine) {
            setOfflinePosQueue((prev) => [
                ...prev,
                { eventId, productId: product.id, productName: product.name, delta: -1, createdAt: new Date().toISOString() },
            ]);
            toast.info(`Offline mode: queued -1 walk-in sale for ${product.name}.`);
            return;
        }

        try {
            const updated = await productAPI.walkInSale(product.id, { delta: -1, eventId, reason: 'WALK_IN_SALE' });
            setProducts((prev) => prev.map((p) => (p.id === product.id ? normalizeProductRecord(updated) : p)));
            await fetchOverview();
        } catch {
            setOfflinePosQueue((prev) => [
                ...prev,
                { eventId, productId: product.id, productName: product.name, delta: -1, createdAt: new Date().toISOString() },
            ]);
            toast.warning(`Network unavailable: queued -1 walk-in sale for ${product.name} for auto-sync.`);
        }
    };

    const handleReserveUpdate = async (productId, nextReserveRaw) => {
        const nextReserve = Math.max(0, Number(nextReserveRaw) || 0);
        try {
            const updated = await productAPI.updateReserve(productId, nextReserve);
            setProducts((prev) => prev.map((p) => (p.id === productId ? normalizeProductRecord(updated) : p)));
            toast.success(`Offline reserve updated to ${nextReserve}.`);
        } catch (err) {
            toast.error(err?.message || 'Failed to update reserve buffer');
        }
    };

    const handleResolveHold = async (holdId, approve) => {
        try {
            const updated = approve ? await holdsAPI.confirmHold(holdId) : await holdsAPI.rejectHold(holdId);
            setShopHolds((prev) => prev.map((h) => (h.id === holdId ? updated : h)));
            await Promise.all([fetchProducts(), fetchOverview()]);
            toast.success(approve ? '15-min shelf hold confirmed & buyer notified.' : 'Marked empty on shelf & online stock zeroed.');
        } catch (err) {
            toast.error(err?.message || 'Failed to resolve shelf check');
        }
    };

    useEffect(() => {
        const handler = () => {
            fetchOrders();
            fetchOverview();
        };
        window.addEventListener('orderUpdated', handler);
        return () => window.removeEventListener('orderUpdated', handler);
    }, [fetchOrders, fetchOverview]);

    const openAddModal = () => { setEditingProduct(null); setModalOpen(true); };
    const openEditModal = (product) => {
        setEditingProduct({
            id: product.id,
            name: product.name,
            sku: product.sku,
            category: product.category,
            price: String(product.price),
            mrp: product.mrp != null ? String(product.mrp) : '',
            unitLabel: product.unitLabel || '',
            stock: String(product.stock),
            lowStockThreshold: String(product.lowStockThreshold),
            imageUrl: product.imageUrl || '',
        });
        setModalOpen(true);
    };

    // ── Guards ───────────────────────────────────────────────────────────────
    if (!userId) {
        return (
            <div className="mt-20 text-center">
                <h2 className="mb-4 text-xl font-semibold text-gray-700">Please sign in to access the Seller Dashboard</h2>
                <button
                    onClick={() => window.dispatchEvent(new CustomEvent('openAuthModal'))}
                    className="rounded-lg bg-primary px-6 py-3 font-semibold text-white hover:bg-primary/90"
                >
                    Sign In
                </button>
            </div>
        );
    }

    if (shopLoading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        );
    }

    // No shops yet — show empty state; CreateShopForm opens as overlay when triggered
    if (allShops.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
                <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/10">
                    <Store size={36} className="text-primary" />
                </div>
                <h2 className="text-2xl font-bold text-gray-900">You have no shops yet</h2>
                <p className="mt-2 max-w-sm text-sm text-gray-500">
                    Create your first shop to start listing products and receiving orders from local customers.
                </p>
                <button
                    type="button"
                    onClick={() => setShowCreateForm(true)}
                    className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-primary px-8 py-3.5 font-semibold text-white shadow-lg hover:bg-primary/90 transition"
                >
                    <Plus size={18} /> Create My First Shop
                </button>

                {/* ShopForm renders as slide-over overlay */}
                {showCreateForm && (
                    <ShopForm
                        userId={userId}
                        onSaved={handleShopSaved}
                        onClose={() => setShowCreateForm(false)}
                    />
                )}
            </div>
        );
    }

    const lowStockProducts = products.filter((product) => product.stock <= product.lowStockThreshold);
    const fallbackPendingOrders = orders.filter((order) => order.status === 'PENDING' || order.status === 'CONFIRMED').length;
    const fallbackTodaysSales = orders
        .filter((order) => {
            if (!order?.createdAt) {
                return false;
            }

            const createdAt = new Date(order.createdAt);
            if (Number.isNaN(createdAt.getTime())) {
                return false;
            }

            return createdAt.toDateString() === new Date().toDateString();
        })
        .filter((order) => ['CONFIRMED', 'READY', 'COMPLETED'].includes(order.status))
        .reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);

    const overviewCards = [
        {
            label: "Today's Sales",
            value: formatCurrency(overview?.todaysSalesAmount ?? fallbackTodaysSales),
            icon: DollarSign,
            tone: 'bg-green-100 text-green-600',
        },
        {
            label: 'Pending Orders',
            value: String(overview?.pendingOrders ?? fallbackPendingOrders),
            icon: ShoppingBag,
            tone: 'bg-blue-100 text-blue-600',
        },
        {
            label: 'Low Stock Items',
            value: String(overview?.lowStockProducts ?? lowStockProducts.length),
            icon: AlertTriangle,
            tone: 'bg-amber-100 text-amber-700',
        },
        {
            label: 'Average Rating',
            value: `${Number(overview?.averageRating ?? shop.rating ?? 0).toFixed(1)} / 5`,
            subValue: `${overview?.reviewCount ?? shop.reviewCount ?? 0} reviews`,
            icon: Star,
            tone: 'bg-rose-100 text-rose-600',
        },
        {
            label: 'Total Products',
            value: String(products.length),
            icon: Package,
            tone: 'bg-violet-100 text-violet-600',
        },
    ];

    const sellerTabs = [
        { id: 'operations', label: 'Orders & Inventory', icon: Package, badge: products.length },
        { id: 'analytics', label: 'Analytics & Restock', icon: DollarSign },
        { id: 'coupons', label: 'Coupons', icon: Star },
        { id: 'disputes', label: 'Disputes', icon: AlertTriangle },
    ];

    return (
        <PortalShell
            badge="Seller Portal"
            title={shop.name}
            subtitle={`${shop.category || 'Local Shop'} · ${shop.address || 'Location not specified'}`}
            tabs={sellerTabs}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            headerActions={
                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative" ref={shopDropdownRef}>
                        <button
                            type="button"
                            onClick={() => setShopDropdownOpen((p) => !p)}
                            className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition shadow-sm"
                        >
                            <Store size={16} className="text-primary" />
                            <span>Switch Shop ({allShops.length})</span>
                        </button>

                        {shopDropdownOpen && (
                            <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                                <div className="mb-2 px-3 pt-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    Your Shops
                                </div>
                                <div className="max-h-60 overflow-y-auto">
                                    {allShops.map((s) => (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={() => { handleShopSwitch(s); setShopDropdownOpen(false); }}
                                            className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${
                                                shop.id === s.id ? 'bg-primary/10' : 'hover:bg-slate-50'
                                            }`}
                                        >
                                            <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${shop.id === s.id ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'}`}>
                                                <Store size={14} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className={`truncate text-sm font-semibold ${shop.id === s.id ? 'text-primary' : 'text-slate-900'}`}>
                                                    {s.name}
                                                </p>
                                                <p className="truncate text-xs text-slate-500">{s.address || 'No address'}</p>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-2 border-t border-slate-100 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => { setShowCreateForm(true); setShopDropdownOpen(false); }}
                                        className="flex w-full items-center gap-2 rounded-xl p-3 text-left text-sm font-semibold text-primary hover:bg-primary/5 transition"
                                    >
                                        <Plus size={16} /> Add Another Shop
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowEditForm(true)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-primary transition"
                        title="Edit Shop Details"
                        aria-label="Edit shop details"
                    >
                        <Edit size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={handleShopDelete}
                        disabled={allShops.length <= 1}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 transition"
                        title={allShops.length <= 1 ? 'Cannot delete your only shop' : 'Delete Shop'}
                        aria-label="Delete shop"
                    >
                        <Trash2 size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowCreateForm(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2 text-sm font-semibold text-primary hover:bg-primary/10 transition"
                    >
                        <Plus className="h-4 w-4" />
                        Add Shop
                    </button>
                    <BulkUpload
                        shopId={shop.id}
                        onSuccess={async () => {
                            await Promise.all([fetchProducts(), fetchOverview()]);
                        }}
                    />
                    <button type="button" onClick={openAddModal} className="btn-primary flex items-center gap-2">
                        <Plus className="h-4 w-4" />
                        Add Product
                    </button>
                </div>
            }
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {overviewCards.map((card) => {
                    const Icon = card.icon;
                    return (
                        <div key={card.label} className="card flex items-center gap-4">
                            <div className={`rounded-full p-3 ${card.tone}`}>
                                <Icon className="h-6 w-6" />
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
                                <p className="text-xl font-bold text-slate-900 tabular-nums">
                                    {overviewLoading ? '...' : card.value}
                                </p>
                                {card.subValue && <p className="mt-0.5 text-xs text-slate-500">{card.subValue}</p>}
                            </div>
                        </div>
                    );
                })}
            </div>

            {shop.latitude != null && shop.longitude != null && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                    <MapPin size={14} className="text-slate-400" />
                    <span>Pinned store coordinates: {shop.latitude.toFixed(4)}, {shop.longitude.toFixed(4)}</span>
                </div>
            )}

            <SellerOperationsPanels
                shopId={shop.id}
                activeTab={activeTab}
                onInventoryChanged={async () => {
                    await Promise.all([fetchProducts(), fetchOverview()]);
                }}
            />

            {activeTab === 'operations' && (
                <>
                    <div className="card border-indigo-100 bg-gradient-to-r from-slate-50 via-white to-indigo-50/40">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    {offlineMode ? <WifiOff className="h-5 w-5 text-amber-600" /> : <Wifi className="h-5 w-5 text-emerald-600" />}
                                    <h2 className="text-lg font-bold text-slate-900">Omnichannel Counter & Offline Sync</h2>
                                    {offlinePosQueue.length > 0 && (
                                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 tabular-nums">
                                            {offlinePosQueue.length} queued
                                        </span>
                                    )}
                                </div>
                                <p className="mt-1 text-xs text-slate-600">
                                    Deduct walk-in counter sales (<code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] font-semibold text-slate-800">-1 Walk-In</code>) safely even during store Wi-Fi drops, set per-item offline reserve buffers, and confirm 15-min customer shelf holds.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setOfflineMode((v) => !v)}
                                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                                        offlineMode
                                            ? 'border-amber-300 bg-amber-100 text-amber-900'
                                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                    {offlineMode ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                                    {offlineMode ? 'Offline Simulator: ON' : 'Simulate Store Offline'}
                                </button>
                                {offlinePosQueue.length > 0 && (
                                    <button
                                        type="button"
                                        disabled={offlineMode || syncingPosQueue}
                                        onClick={flushOfflinePosQueue}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
                                    >
                                        <RefreshCw className={`h-3.5 w-3.5 ${syncingPosQueue ? 'animate-spin' : ''}`} />
                                        Sync Queued Sales
                                    </button>
                                )}
                            </div>
                        </div>

                        {shopHolds.filter((h) => h.status === 'PENDING_CHECK').length > 0 && (
                            <div className="mt-4 space-y-2 border-t border-slate-200 pt-4">
                                <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                                    Pending 15-Min Customer Shelf Checks
                                </p>
                                <div className="grid gap-2.5 md:grid-cols-2">
                                    {shopHolds
                                        .filter((h) => h.status === 'PENDING_CHECK')
                                        .map((hold) => (
                                            <div key={hold.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-white px-4 py-3 text-xs">
                                                <div>
                                                    <p className="font-bold text-slate-900">{hold.productName} (x{hold.quantity})</p>
                                                    <p className="text-slate-500">Requested by {hold.customerName}</p>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleResolveHold(hold.id, true)}
                                                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
                                                    >
                                                        <ShieldCheck className="h-3.5 w-3.5" />
                                                        Hold 15m
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleResolveHold(hold.id, false)}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                        Empty
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {lowStockProducts.length > 0 && (
                <div className="card">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">Low Stock Watchlist</h2>
                        <p className="mt-1 text-sm text-gray-500">Products at or below their refill threshold.</p>
                    </div>

                    <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {lowStockProducts.slice(0, 6).map((product) => (
                            <div key={product.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="font-semibold text-gray-900">{product.name}</p>
                                        <p className="text-sm text-gray-600">{product.category || 'Uncategorized'}</p>
                                    </div>
                                    <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-amber-700">
                                        {product.stock}/{product.lowStockThreshold}
                                    </span>
                                </div>
                                <p className="mt-3 text-sm text-gray-600">Last updated: {formatInventoryTimestamp(product.lastStockUpdateAt)}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="card overflow-hidden">
                <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">Order Management</h2>
                        <p className="mt-1 text-sm text-gray-500">Review new orders, update status, and open printable order slips.</p>
                    </div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                        <ShoppingBag className="h-4 w-4" />
                        {orders.length} {orders.length === 1 ? 'order' : 'orders'}
                    </div>
                </div>

                {ordersLoading ? (
                    <div className="flex justify-center py-12">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="border-b bg-gray-50">
                                <tr>
                                    {['Order', 'Customer', 'Fulfillment', 'Items', 'Total', 'Status', 'Actions'].map((heading) => (
                                        <th key={heading} className="px-6 py-3 text-xs font-medium uppercase tracking-wider text-gray-500">
                                            {heading}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {orders.map((order) => (
                                    <tr key={order.id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4">
                                            <p className="font-semibold text-gray-900">#{order.id}</p>
                                            <p className="text-sm text-gray-500">{formatOrderDate(order.createdAt)}</p>
                                        </td>
                                        <td className="px-6 py-4">
                                            <p className="font-medium text-gray-900">{order.contactName || 'Customer'}</p>
                                            <p className="text-sm text-gray-500">{order.contactPhone || order.deliveryAddress || 'Contact details unavailable'}</p>
                                        </td>
                                        <td className="px-6 py-4">
                                            <p className="font-medium text-gray-900">{formatFulfillmentLabel(order.fulfillmentType)}</p>
                                            <p className="text-sm text-gray-500">{order.scheduledSlot || order.scheduleTime || 'As soon as possible'}</p>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-600">
                                            {getOrderItemSummary(order)}
                                        </td>
                                        <td className="px-6 py-4 font-semibold text-gray-900">{formatCurrency(order.totalAmount)}</td>
                                        <td className="px-6 py-4">
                                            <div className="space-y-2">
                                                <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${ORDER_STATUS_TONES[order.status] || 'bg-slate-100 text-slate-700'}`}>
                                                    {formatStatusLabel(order.status)}
                                                </span>
                                                <select
                                                    value={order.status || 'PENDING'}
                                                    onChange={(event) => handleOrderStatusChange(order.id, event.target.value)}
                                                    disabled={updatingOrderId === order.id}
                                                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700"
                                                >
                                                    {ORDER_STATUS_OPTIONS.map((status) => (
                                                        <option key={status} value={status}>
                                                            {formatStatusLabel(status)}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenSlip(order.id)}
                                                    disabled={loadingSlipId === order.id}
                                                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                                                >
                                                    {loadingSlipId === order.id ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                    ) : (
                                                        <FileText className="h-4 w-4" />
                                                    )}
                                                    View slip
                                                </button>
                                                {!order.awbNumber && ['PENDING', 'CONFIRMED', 'READY'].includes(order.status) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDispatchOrder(order.id)}
                                                        disabled={dispatchingOrderId === order.id}
                                                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                                                    >
                                                        <Truck className="h-4 w-4" />
                                                        {dispatchingOrderId === order.id ? 'Dispatching...' : 'Dispatch'}
                                                    </button>
                                                )}
                                                {['PENDING', 'CONFIRMED'].includes(order.status) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleUnavailableOffline(order.id)}
                                                        disabled={updatingOrderId === order.id}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                                                    >
                                                        Out Offline
                                                    </button>
                                                )}
                                                {order.awbNumber && (
                                                    <span className="inline-flex items-center rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                                                        {order.awbNumber}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}

                                {orders.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="py-12 text-center text-gray-400">
                                            No orders yet. New customer orders will start showing up here.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <div className="card overflow-hidden">
                <div className="mb-4">
                    <h2 className="text-xl font-bold text-gray-900">Inventory Management</h2>
                    <p className="mt-1 text-sm text-gray-500">Quick updates, SKU tracking, and server-side CSV imports.</p>
                </div>

                {loading ? (
                    <div className="flex justify-center py-12">
                        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="border-b bg-gray-50">
                                <tr>
                                    {['Product', 'SKU', 'Price', 'Current Qty', 'Counter / Reserve', 'Low Stock Alert', 'Last Updated', 'Status', 'Actions'].map((heading) => (
                                        <th key={heading} className="px-6 py-3 text-xs font-medium uppercase tracking-wider text-gray-500">
                                            {heading}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {products.map((product) => {
                                    const status = getInventoryStatus(product);
                                    return (
                                        <tr
                                            key={product.id}
                                            className={`hover:bg-gray-50 ${product.stock <= product.lowStockThreshold ? 'bg-amber-50/40' : ''}`}
                                        >
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    {product.imageUrl ? (
                                                        <img src={product.imageUrl} alt="" className="h-10 w-10 rounded-lg bg-gray-100 object-cover" />
                                                    ) : (
                                                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-primary">
                                                            <Package size={18} />
                                                        </div>
                                                    )}
                                                    <div>
                                                        <p className="font-medium text-gray-900">{product.name}</p>
                                                        <p className="text-sm text-gray-500">{product.category || 'Uncategorized'}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600">{product.sku || 'Not set'}</td>
                                            <td className="px-6 py-4 font-medium text-gray-900">{formatCurrency(product.price)}</td>
                                            <td className="px-6 py-4 text-gray-500">
                                                <QuickStockControl
                                                    productId={product.id}
                                                    initialStock={product.stock}
                                                    onUpdate={handleUpdateStock}
                                                />
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={product.stock <= 0}
                                                        onClick={() => handleWalkInSale(product)}
                                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                                                        title="Deduct 1 walk-in counter sale"
                                                    >
                                                        -1 Walk-In
                                                    </button>
                                                    <label className="flex items-center gap-1 text-[11px] text-slate-500">
                                                        Res:
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={99}
                                                            defaultValue={product.offlineReserve ?? 0}
                                                            onBlur={(e) => {
                                                                const val = Number(e.target.value || 0);
                                                                if (val !== (product.offlineReserve ?? 0)) {
                                                                    handleReserveUpdate(product.id, val);
                                                                }
                                                            }}
                                                            aria-label={`Offline reserve for ${product.name}`}
                                                            className="w-12 rounded-md border border-slate-200 px-1.5 py-0.5 text-center text-xs font-semibold text-slate-700"
                                                        />
                                                    </label>
                                                </div>
                                                <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                                                    Online: {Math.max(0, product.stock - (product.offlineReserve ?? 0))}
                                                </p>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600">
                                                Alert at {product.lowStockThreshold} units
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600">
                                                {formatInventoryTimestamp(product.lastStockUpdateAt)}
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${status.tone}`}>
                                                    {status.label}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => openEditModal(product)}
                                                        className="rounded p-1 text-blue-600 hover:bg-blue-50"
                                                        title="Edit product"
                                                    >
                                                        <Edit className="h-5 w-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteProduct(product.id)}
                                                        className="rounded p-1 text-red-600 hover:bg-red-50"
                                                        title="Delete product"
                                                    >
                                                        <Trash2 className="h-5 w-5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}

                                {products.length === 0 && (
                                    <tr>
                                        <td colSpan={9} className="py-12 text-center text-gray-400">
                                            No products yet. Add your first product or import a CSV to get started.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
                </>
            )}

            <OrderSlipModal slip={activeSlip} onClose={() => setActiveSlip(null)} />

            <ProductModal
                key={`${modalOpen}-${editingProduct?.id || 'new'}`}
                isOpen={modalOpen}
                onClose={() => {
                    setModalOpen(false);
                    setEditingProduct(null);
                }}
                onSave={handleSave}
                shopId={shop.id}
                initialData={editingProduct}
                isSaving={saving}
            />

            {/* ── Add New Shop slide-over (rendered when seller already has shops) ── */}
            {showCreateForm && (
                <ShopForm
                    userId={userId}
                    onSaved={handleShopSaved}
                    onClose={() => setShowCreateForm(false)}
                />
            )}

            {/* ── Edit Shop slide-over ── */}
            {showEditForm && (
                <ShopForm
                    userId={userId}
                    shop={shop}
                    onSaved={handleShopSaved}
                    onClose={() => setShowEditForm(false)}
                />
            )}
        </PortalShell>
    );
};

export default SellerDashboard;
