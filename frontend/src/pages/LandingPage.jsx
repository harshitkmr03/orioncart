import React, { useState, useEffect } from 'react';
import { Filter, ArrowRight, X, LayoutGrid, ShoppingBasket, Milk, Pill, Croissant, Shirt, Headphones } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ShopCard from '../components/ShopCard';
import HeroAnimation from '../components/HeroAnimation';
import Seo from '../components/Seo';
import { ShopCardSkeleton } from '../components/ui/Skeleton';
import { shopAPI } from '../services/api';

const CATEGORY_ITEMS = [
    {
        name: 'All',
        tagline: 'Every store',
        icon: LayoutGrid,
        iconBg: 'bg-gradient-to-br from-slate-100 to-indigo-100 text-indigo-700 ring-1 ring-indigo-200/70',
    },
    {
        name: 'Grocery',
        tagline: 'Daily staples',
        icon: ShoppingBasket,
        iconBg: 'bg-gradient-to-br from-emerald-50 to-teal-100 text-emerald-700 ring-1 ring-emerald-200/70',
    },
    {
        name: 'Dairy',
        tagline: 'Milk & fresh',
        icon: Milk,
        iconBg: 'bg-gradient-to-br from-sky-50 to-cyan-100 text-sky-700 ring-1 ring-sky-200/70',
    },
    {
        name: 'Pharmacy',
        tagline: 'Health & care',
        icon: Pill,
        iconBg: 'bg-gradient-to-br from-rose-50 to-pink-100 text-rose-600 ring-1 ring-rose-200/70',
    },
    {
        name: 'Bakery',
        tagline: 'Cakes & bread',
        icon: Croissant,
        iconBg: 'bg-gradient-to-br from-amber-50 to-orange-100 text-amber-700 ring-1 ring-amber-200/70',
    },
    {
        name: 'Fashion',
        tagline: 'Apparel & style',
        icon: Shirt,
        iconBg: 'bg-gradient-to-br from-violet-50 to-fuchsia-100 text-violet-700 ring-1 ring-violet-200/70',
    },
    {
        name: 'Electronics',
        tagline: 'Gadgets & tech',
        icon: Headphones,
        iconBg: 'bg-gradient-to-br from-blue-50 to-indigo-100 text-blue-700 ring-1 ring-blue-200/70',
    },
];

const LandingPage = () => {
    const navigate = useNavigate();
    const shopsRef = React.useRef(null);
    const filterRef = React.useRef(null);
    const [shops, setShops] = useState([]);
    const [categoryCounts, setCategoryCounts] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [showFilter, setShowFilter] = useState(false);

    useEffect(() => {
        fetchShops();
    }, []);

    useEffect(() => {
        if (!showFilter) return undefined;
        const handleOutside = (event) => {
            if (filterRef.current && !filterRef.current.contains(event.target)) {
                setShowFilter(false);
            }
        };
        const handleKey = (event) => {
            if (event.key === 'Escape') {
                setShowFilter(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        window.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            window.removeEventListener('keydown', handleKey);
        };
    }, [showFilter]);

    const fetchShops = async (category = 'All') => {
        setLoading(true);
        setError(null);
        try {
            let data;
            if (category === 'All') {
                data = await shopAPI.getAllShops();
            } else {
                data = await shopAPI.getShopsByCategory(category);
            }

            if (Array.isArray(data) && data.length > 0) {
                setShops(data);
                if (category === 'All') {
                    const counts = { All: data.length };
                    data.forEach((shop) => {
                        const key = shop?.category || 'Other';
                        counts[key] = (counts[key] || 0) + 1;
                    });
                    setCategoryCounts(counts);
                }
            } else {
                setShops([]);
            }
        } catch (err) {
            setShops([]);
            setError(err?.message || 'Unable to load nearby shops right now.');
        } finally {
            setLoading(false);
        }
    };

    const handleCategoryClick = (category) => {
        setSelectedCategory(category);
        fetchShops(category);
    };

    return (
        <div className="space-y-16 pb-20">
            <Seo
                title="OrionCart - Shop Smarter, Delivered Faster"
                description="Discover nearby local shops, compare ratings and delivery options, and order from trusted neighborhood sellers."
            />
            {/* Hero Section */}
            <section className="relative min-h-[500px] md:h-[600px] flex items-center justify-center overflow-hidden">
                <HeroAnimation />

                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/65 via-slate-950/45 to-slate-950/80 z-0"></div>

                <div className="relative z-10 container mx-auto px-4 text-center space-y-6 animate-fade-in">
                    <div className="inline-flex items-center gap-2 mb-1 px-4 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white text-xs font-semibold tracking-wider uppercase">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                        Hyperlocal Marketplace
                    </div>
                    <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-tight leading-tight text-white drop-shadow-lg">
                        Shop Smarter, <br />
                        <span className="text-white drop-shadow-md">Delivered Faster</span>
                    </h1>
                    <p className="text-lg md:text-xl text-white/90 max-w-2xl mx-auto font-normal drop-shadow-md leading-relaxed">
                        Fresh groceries, pharmacy essentials, bakery favorites &amp; local deals delivered from neighborhood stores.
                    </p>

                    <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                        <button
                            type="button"
                            onClick={() => shopsRef.current?.scrollIntoView({ behavior: 'smooth' })}
                            className="px-7 py-3.5 bg-white text-slate-900 rounded-full font-bold text-base hover:bg-slate-100 transition-all shadow-xl"
                        >
                            Start Shopping
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/products')}
                            className="px-7 py-3.5 bg-white/15 text-white border border-white/30 backdrop-blur-md rounded-full font-semibold text-base hover:bg-white/25 transition-all"
                        >
                            Browse Catalog
                        </button>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-white/90">
                        <span className="rounded-full bg-black/35 px-3 py-1 backdrop-blur">15–30 min Express Delivery</span>
                        <span className="rounded-full bg-black/35 px-3 py-1 backdrop-blur">Self-Collect Store Pickup</span>
                        <span className="rounded-full bg-black/35 px-3 py-1 backdrop-blur">Multi-Shop Split Checkout</span>
                    </div>
                </div>
            </section>

            <div className="container mx-auto px-4 space-y-14">
                {/* Categories */}
                <section className="animate-slide-up" style={{ animationDelay: '0.2s' }}>
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-2xl md:text-3xl font-bold text-slate-900">Shop by Category</h2>
                            <p className="mt-1 text-sm text-slate-500">Tap a category to filter nearby neighborhood stores</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/discover')}
                            className="text-primary font-semibold hover:underline flex items-center gap-1 text-sm"
                        >
                            Explore Map <ArrowRight className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="flex overflow-x-auto pb-3 sm:pb-0 sm:grid sm:grid-cols-4 lg:grid-cols-7 gap-3 scrollbar-hide snap-x snap-mandatory">
                        {CATEGORY_ITEMS.map((cat) => {
                            const Icon = cat.icon;
                            const isSelected = selectedCategory === cat.name;
                            const count = categoryCounts[cat.name];
                            return (
                                <button
                                    key={cat.name}
                                    type="button"
                                    onClick={() => handleCategoryClick(cat.name)}
                                    aria-label={`Category: ${cat.name}`}
                                    aria-pressed={isSelected}
                                    className={`group min-w-[132px] sm:min-w-0 p-4 rounded-2xl border transition-all duration-200 flex flex-col items-center text-center gap-2.5 snap-center ${
                                        isSelected
                                            ? 'bg-gradient-to-br from-primary to-indigo-600 text-white border-primary shadow-lg shadow-primary/20'
                                            : 'bg-white border-slate-200/90 hover:border-primary/40 hover:shadow-md hover:shadow-slate-200/50'
                                    }`}
                                >
                                    <div
                                        className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
                                            isSelected ? 'bg-white/20 text-white ring-1 ring-white/30' : cat.iconBg
                                        }`}
                                    >
                                        <Icon size={22} strokeWidth={2.1} aria-hidden="true" />
                                    </div>
                                    <div>
                                        <div className={`text-sm font-bold leading-tight ${isSelected ? 'text-white' : 'text-slate-800'}`}>
                                            {cat.name}
                                        </div>
                                        <div className={`mt-0.5 text-[11px] font-medium ${isSelected ? 'text-white/80' : 'text-slate-400'}`}>
                                            {typeof count === 'number'
                                                ? `${count} ${count === 1 ? 'store' : 'stores'}`
                                                : cat.tagline}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* Shops Grid */}
                <section className="animate-slide-up" style={{ animationDelay: '0.4s' }}>
                    <div ref={shopsRef} className="relative z-30 flex items-center justify-between mb-8">
                        <h2 className="text-3xl font-bold text-gray-900">Nearby Shops</h2>
                        <div ref={filterRef} className="relative">
                            <button
                                type="button"
                                aria-expanded={showFilter}
                                onClick={() => setShowFilter(f => !f)}
                                className="flex items-center space-x-2 px-4 py-2 rounded-full border border-gray-200 bg-white hover:border-primary hover:text-primary transition-colors"
                            >
                                <Filter className="h-4 w-4" />
                                <span>{selectedCategory !== 'All' ? `Filter: ${selectedCategory}` : 'Filter'}</span>
                            </button>
                            {showFilter && (
                                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white py-2 shadow-2xl ring-1 ring-slate-900/5 z-50">
                                    <button
                                        type="button"
                                        onClick={() => { handleCategoryClick('All'); setShowFilter(false); }}
                                        className="w-full text-left px-4 py-2 hover:bg-slate-50 text-sm font-medium text-slate-700 flex items-center gap-2 border-b border-slate-100 mb-1"
                                    >
                                        <X size={14} /> Clear filter
                                    </button>
                                    {CATEGORY_ITEMS.filter((c) => c.name !== 'All').map((cat) => (
                                        <button
                                            key={cat.name}
                                            type="button"
                                            onClick={() => { handleCategoryClick(cat.name); setShowFilter(false); }}
                                            className={`w-full text-left px-4 py-2 hover:bg-slate-50 text-sm transition-colors ${selectedCategory === cat.name ? 'text-primary font-semibold bg-indigo-50/50' : 'text-slate-700'}`}
                                        >
                                            {cat.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                            {[1, 2, 3, 4].map((n) => (
                                <ShopCardSkeleton key={n} />
                            ))}
                        </div>
                    ) : error ? (
                        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
                            <p className="text-base font-semibold text-red-800">{error}</p>
                            <button
                                type="button"
                                onClick={() => fetchShops(selectedCategory)}
                                className="mt-4 inline-flex items-center rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition"
                            >
                                Retry
                            </button>
                        </div>
                    ) : shops.length === 0 ? (
                        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center">
                            <p className="text-gray-700 font-medium">No shops found for this category yet.</p>
                            <button
                                type="button"
                                onClick={() => handleCategoryClick('All')}
                                className="mt-4 inline-flex items-center rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition"
                            >
                                View all shops
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                            {shops.map(shop => (
                                <ShopCard key={shop.id} shop={shop} />
                            ))}
                        </div>
                    )}
                </section>


            </div>
        </div>
    );
};

export default LandingPage;
