import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import ProductQuickViewModal from '../components/ProductQuickViewModal';
import Seo from '../components/Seo';
import { ProductCardSkeleton } from '../components/ui/Skeleton';
import { productAPI, wishlistAPI } from '../services/api';
import { useToast } from '../context/toastStore';

const PAGE_SIZE = 12;

export default function ProductList({ onAddToCart, cartItems = [], onUpdateQuantity = null }) {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(['all']);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState('popular');
  const [priceRange, setPriceRange] = useState([0, 10000]);
  const [searchTerm, setSearchTerm] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [minRatingFour, setMinRatingFour] = useState(false);

  const [searchParams] = useSearchParams();
  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) {
      setSearchTerm(q);
      setPage(0);
    }
  }, [searchParams]);

  useEffect(() => {
    productAPI.getCategories()
      .then((cats) => {
        if (Array.isArray(cats) && cats.length > 0) {
          setCategories(['all', ...cats]);
        }
      })
      .catch(() => { /* keep default */ });
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await productAPI.getPage({
        page,
        size: PAGE_SIZE,
        q: searchTerm,
        category: selectedCategory,
        minPrice: priceRange[0],
        maxPrice: priceRange[1],
        inStock: inStockOnly,
        onSale: onSaleOnly,
        sortBy,
      });
      const items = Array.isArray(result?.items) ? result.items : [];
      setProducts(items);
      setTotalPages(Math.max(1, Number(result?.totalPages) || 1));
      setTotalCount(Number.isFinite(Number(result?.totalCount)) ? Number(result.totalCount) : items.length);
    } catch (err) {
      setError(err?.message || 'Failed to load products.');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [page, searchTerm, selectedCategory, priceRange, inStockOnly, onSaleOnly, sortBy]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    const loadWishlist = async () => {
      if (!localStorage.getItem('authToken')) {
        setWishlistIds([]);
        return;
      }
      try {
        const items = await wishlistAPI.getMine();
        const productIds = (items || []).map((item) => item.productId);
        setWishlistIds(productIds);
        localStorage.setItem('wishlistIds', JSON.stringify(productIds));
      } catch {
        try {
          const cached = JSON.parse(localStorage.getItem('wishlistIds') || '[]');
          setWishlistIds(Array.isArray(cached) ? cached : []);
        } catch {
          setWishlistIds([]);
        }
      }
    };
    loadWishlist();

    const syncHandler = (event) => {
      const productIds = event?.detail?.productIds;
      if (Array.isArray(productIds)) setWishlistIds(productIds);
    };
    window.addEventListener('wishlistUpdated', syncHandler);
    return () => window.removeEventListener('wishlistUpdated', syncHandler);
  }, []);

  const cartQuantityMap = useMemo(() => {
    const map = new Map();
    for (const item of cartItems || []) {
      map.set(item.id, item.quantity || 0);
    }
    return map;
  }, [cartItems]);

  const displayedProducts = useMemo(() => {
    if (!minRatingFour) return products;
    return products.filter((p) => Number(p.rating ?? 4.5) >= 4);
  }, [products, minRatingFour]);

  const handleToggleWishlist = async (product) => {
    if (!localStorage.getItem('authToken')) {
      window.dispatchEvent(new CustomEvent('openAuthModal'));
      return;
    }
    try {
      const updated = wishlistIds.includes(product.id)
        ? await wishlistAPI.remove(product.id)
        : await wishlistAPI.add(product.id);
      const productIds = (updated || []).map((item) => item.productId);
      setWishlistIds(productIds);
      localStorage.setItem('wishlistIds', JSON.stringify(productIds));
      window.dispatchEvent(new CustomEvent('wishlistUpdated', { detail: { productIds } }));
    } catch (err) {
      toast.error(err.message || 'Failed to update wishlist');
    }
  };

  const resetFilters = () => {
    setSelectedCategory('all');
    setSearchTerm('');
    setPriceRange([0, 10000]);
    setInStockOnly(false);
    setOnSaleOnly(false);
    setMinRatingFour(false);
    setSortBy('popular');
    setPage(0);
  };

  const filterSidebar = (
    <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          Filter Catalog
        </span>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs font-semibold text-primary hover:underline"
        >
          Reset
        </button>
      </div>

      <div>
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">Categories</h3>
        <div className="space-y-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setPage(0);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium capitalize transition ${
                selectedCategory.toLowerCase() === cat.toLowerCase()
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{cat === 'all' ? 'All Categories' : cat}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Price Limit</h3>
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs text-slate-600 tabular-nums">
              <span>Min: ₹{priceRange[0]}</span>
              <span>Max: ₹{priceRange[1]}</span>
            </div>
            <input
              type="range"
              min="0"
              max="5000"
              step="50"
              value={Math.min(5000, priceRange[1])}
              onChange={(e) => {
                setPriceRange([priceRange[0], Number(e.target.value)]);
                setPage(0);
              }}
              className="mt-2 w-full accent-primary"
              aria-label="Maximum product price"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-100 pt-4">
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Availability & Deals</h3>
        <button
          type="button"
          onClick={() => { setInStockOnly((v) => !v); setPage(0); }}
          className={`block w-full rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
            inStockOnly ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {inStockOnly ? '✓ In Stock Only' : 'In Stock Only'}
        </button>
        <button
          type="button"
          onClick={() => { setOnSaleOnly((v) => !v); setPage(0); }}
          className={`block w-full rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
            onSaleOnly ? 'border-primary/30 bg-primary/10 text-primary' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {onSaleOnly ? '✓ Discounted / On Sale' : 'Discounted / On Sale'}
        </button>
        <button
          type="button"
          onClick={() => setMinRatingFour((v) => !v)}
          className={`block w-full rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
            minRatingFour ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {minRatingFour ? '✓ Top Rated (4★+)' : 'Top Rated (4★+)'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <Seo
        title="Products - OrionCart"
        description="Browse local store products with server-side filtering by category, price, deals, and real-time stock."
      />

      <div className="border-b border-slate-200 bg-white">
        <div className="container mx-auto px-4 py-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">Local Catalog</h1>
              <p className="mt-1 text-sm text-slate-500">
                Browse live inventory across neighborhood stores
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <div className="relative w-full sm:w-72 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search products or category..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-8 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => { setSearchTerm(''); setPage(0); }}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                <Filter className="h-4 w-4" />
                Filters
              </button>

              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value); setPage(0); }}
                aria-label="Sort products"
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-primary"
              >
                <option value="popular">Featured</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="newest">Newest Arrivals</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
          <aside className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:sticky lg:top-24 lg:block`}>
            {filterSidebar}
          </aside>

          <section className="min-w-0">
            {loading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <ProductCardSkeleton key={n} />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-10 text-center">
                <p className="text-base font-semibold text-rose-800">{error}</p>
                <button
                  type="button"
                  onClick={loadProducts}
                  className="mt-4 inline-flex items-center rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 transition"
                >
                  Retry
                </button>
              </div>
            ) : displayedProducts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
                <p className="text-lg font-semibold text-slate-800">No matching products found</p>
                <p className="mt-1 text-sm text-slate-500">Try clearing filters or searching a broader term.</p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-5 inline-flex items-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 transition"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-bold text-slate-900 capitalize">
                    {selectedCategory === 'all' ? 'All Products' : selectedCategory}
                  </h2>
                  <p className="text-sm text-slate-600 tabular-nums">
                    Showing {displayedProducts.length} product{displayedProducts.length !== 1 ? 's' : ''}
                    {totalCount > displayedProducts.length ? ` of ${totalCount}` : ''}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {displayedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAddToCart={onAddToCart}
                      onUpdateQuantity={onUpdateQuantity}
                      cartQuantity={cartQuantityMap.get(product.id) || 0}
                      isWishlisted={wishlistIds.includes(product.id)}
                      onToggleWishlist={handleToggleWishlist}
                      onQuickView={setQuickViewProduct}
                    />
                  ))}
                </div>

                {totalPages > 1 && (
                  <nav aria-label="Product pages" className="mt-10 flex items-center justify-center gap-4">
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <span className="text-sm font-medium text-slate-700 tabular-nums">
                      Page {page + 1} of {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      disabled={page + 1 >= totalPages}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Next
                    </button>
                  </nav>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      <ProductQuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
        onAddToCart={onAddToCart}
        onUpdateQuantity={onUpdateQuantity}
        cartItems={cartItems}
      />
    </div>
  );
}
