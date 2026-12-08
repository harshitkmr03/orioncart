import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Store, X } from 'lucide-react';
import { shopAPI } from '../../services/api';
import { searchPlaces } from '../../services/placesService';
import { useToast } from '../../context/toastStore';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

const LocationPickerMap = lazy(() => import('../../components/LocationPickerMap'));

const useLocationSearch = () => {
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const timerRef = useRef(null);

    const runSearch = useCallback(async (q) => {
        if (q.trim().length < 3) {
            setSearchResults([]);
            setSearchOpen(false);
            return;
        }
        setSearching(true);
        try {
            const results = await searchPlaces(q);
            setSearchResults((results || []).map((item) => ({
                lat: item.lat,
                lon: item.lon,
                display_name: item.displayName,
            })));
            setSearchOpen(true);
        } catch {
            setSearchResults([]);
        } finally {
            setSearching(false);
        }
    }, []);

    const handleQueryChange = (value) => {
        setSearchQuery(value);
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => runSearch(value), 500);
    };

    const clearSearch = () => {
        setSearchQuery('');
        setSearchResults([]);
        setSearchOpen(false);
    };

    return { searchQuery, searchResults, searching, searchOpen, setSearchOpen, handleQueryChange, clearSearch };
};

const ShopForm = ({ userId, shop, onSaved, onClose }) => {
    const toast = useToast();
    const isEdit = Boolean(shop);
    const [form, setForm] = useState({
        name: shop?.name || '',
        category: shop?.category || 'Grocery',
        address: shop?.address || '',
        description: shop?.description || '',
        latitude: shop?.latitude || null,
        longitude: shop?.longitude || null,
        openTime: shop?.openTime || '09:00',
        closeTime: shop?.closeTime || '21:00',
        isOpen: shop?.isOpen !== false,
    });
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [locating, setLocating] = useState(false);
    const [locationMode, setLocationMode] = useState('map');
    const searchWrapRef = useRef(null);
    const locationSearch = useLocationSearch();

    useModalAccessibility(true, onClose);

    useEffect(() => {
        const handler = (e) => {
            if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
                locationSearch.setSearchOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [locationSearch]);

    const detectLocation = () => {
        if (!navigator.geolocation) {
            toast.error('Geolocation not supported. Please pick on the map or enter coordinates manually.');
            return;
        }
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = parseFloat(pos.coords.latitude.toFixed(6));
                const lng = parseFloat(pos.coords.longitude.toFixed(6));
                setForm((p) => ({ ...p, latitude: lat, longitude: lng }));
                setLocating(false);
            },
            () => {
                toast.error('Could not detect location. Please click on the map or enter coordinates manually.');
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 8000 }
        );
    };

    const handleMapChange = (lat, lng) => {
        if (lat == null) {
            setForm((p) => ({ ...p, latitude: null, longitude: null }));
        } else {
            setForm((p) => ({ ...p, latitude: lat, longitude: lng }));
        }
    };

    const handleSearchSelect = (result) => {
        const lat = parseFloat(parseFloat(result.lat).toFixed(6));
        const lng = parseFloat(parseFloat(result.lon).toFixed(6));
        const label = result.display_name.split(', ').slice(0, 3).join(', ');
        setForm((p) => ({
            ...p,
            latitude: lat,
            longitude: lng,
            address: p.address || label,
        }));
        locationSearch.setSearchOpen(false);
        locationSearch.clearSearch();
    };

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setSaveError('');

        const payload = {
            name: form.name.trim(),
            category: form.category,
            address: form.address.trim(),
            description: form.description.trim(),
            latitude: form.latitude,
            longitude: form.longitude,
            openTime: form.openTime || '09:00',
            closeTime: form.closeTime || '21:00',
            isOpen: Boolean(form.isOpen),
        };

        try {
            if (isEdit) {
                const updatedShop = await shopAPI.updateShop(shop.id, payload);
                onSaved(updatedShop);
            } else {
                const newShop = await shopAPI.createShopForOwner(userId, payload);
                onSaved(newShop);
            }
        } catch (error) {
            setSaveError(error.message || `Failed to ${isEdit ? 'update' : 'create'} shop. Please try again.`);
        } finally {
            setSaving(false);
        }
    };

    const hasLocation = form.latitude != null && form.longitude != null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shop-form-modal-title"
            className="fixed inset-0 z-[200] flex"
        >
            <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={onClose} />
            <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl">
                <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                            <Store size={20} className="text-primary" />
                        </div>
                        <div>
                            <h2 id="shop-form-modal-title" className="text-lg font-bold text-gray-900">
                                {isEdit ? 'Edit Shop' : 'Add New Shop'}
                            </h2>
                            <p className="text-xs text-gray-500">Fill in details and pin your location on the map</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close shop form"
                        className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
                    >
                        <X size={20} />
                    </button>
                </div>
                <div className="flex-1 px-6 py-5">
                    <form onSubmit={submit} className="space-y-5">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-sm font-semibold text-gray-700">Shop Name *</label>
                                <input
                                    required
                                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                    placeholder="e.g. Sharma General Store"
                                    value={form.name}
                                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-semibold text-gray-700">Category *</label>
                                <select
                                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                    value={form.category}
                                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                                >
                                    {['Grocery', 'Dairy', 'Pharmacy', 'Fashion', 'Electronics', 'Bakery', 'General'].map((c) => (
                                        <option key={c}>{c}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="mb-1 block text-sm font-semibold text-gray-700">Address *</label>
                            <input
                                required
                                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                placeholder="123 Market Street, City"
                                value={form.address}
                                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-sm font-semibold text-gray-700">Description</label>
                            <textarea
                                rows={2}
                                className="w-full resize-none rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                placeholder="Brief description of what you sell..."
                                value={form.description}
                                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                            <div>
                                <label className="mb-1 block text-sm font-semibold text-gray-700">Opens at</label>
                                <input
                                    type="time"
                                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                    value={form.openTime}
                                    onChange={(e) => setForm((p) => ({ ...p, openTime: e.target.value }))}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-semibold text-gray-700">Closes at</label>
                                <input
                                    type="time"
                                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                    value={form.closeTime}
                                    onChange={(e) => setForm((p) => ({ ...p, closeTime: e.target.value }))}
                                />
                            </div>
                            <div className="flex items-end pb-2">
                                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-700">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(form.isOpen)}
                                        onChange={(e) => setForm((p) => ({ ...p, isOpen: e.target.checked }))}
                                        className="h-4 w-4 rounded border-gray-300 text-primary"
                                    />
                                    Shop Open
                                </label>
                            </div>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <MapPin size={16} className="text-primary" />
                                    <span className="text-sm font-semibold text-gray-800">
                                        Shop Location
                                        <span className="ml-1 text-xs font-normal text-gray-400">(shown on Discover page)</span>
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={detectLocation}
                                    disabled={locating}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary/90 disabled:opacity-60"
                                >
                                    {locating
                                        ? <><Loader2 size={12} className="animate-spin" /> Detecting…</>
                                        : <><MapPin size={12} /> Use my GPS</>}
                                </button>
                            </div>

                            <div className="flex rounded-xl border border-slate-200 bg-white p-1">
                                {[
                                    { key: 'map', label: '🗺  Pick on map' },
                                    { key: 'search', label: '🔍  Search location' },
                                ].map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setLocationMode(tab.key)}
                                        className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                                            locationMode === tab.key
                                                ? 'bg-primary text-white shadow'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            {locationMode === 'map' && (
                                <div>
                                    <p className="mb-2 text-xs text-slate-500">
                                        Click anywhere on the map to drop a pin. Drag the pin to fine-tune the position.
                                    </p>
                                    <Suspense fallback={
                                        <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-100 text-sm text-slate-500">
                                            Loading map…
                                        </div>
                                    }>
                                        <LocationPickerMap
                                            lat={form.latitude}
                                            lng={form.longitude}
                                            onChange={handleMapChange}
                                        />
                                    </Suspense>
                                </div>
                            )}

                            {locationMode === 'search' && (
                                <div ref={searchWrapRef} className="relative">
                                    <p className="mb-2 text-xs text-slate-500">
                                        Type your shop&apos;s area, street, or landmark — pick from the results to pin the location.
                                    </p>
                                    <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
                                        <svg className="h-4 w-4 flex-shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                                        </svg>
                                        <input
                                            type="text"
                                            className="flex-1 border-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                                            placeholder="e.g. Vijay Nagar, Indore"
                                            value={locationSearch.searchQuery}
                                            onChange={(e) => locationSearch.handleQueryChange(e.target.value)}
                                            onFocus={() => locationSearch.searchResults.length > 0 && locationSearch.setSearchOpen(true)}
                                        />
                                        {locationSearch.searching && (
                                            <svg className="h-4 w-4 animate-spin flex-shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                                            </svg>
                                        )}
                                        {locationSearch.searchQuery && !locationSearch.searching && (
                                            <button type="button" onClick={locationSearch.clearSearch} aria-label="Clear search" className="flex-shrink-0 rounded-full p-0.5 text-slate-400 hover:text-slate-600">
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>

                                    {locationSearch.searchOpen && locationSearch.searchResults.length > 0 && (
                                        <ul className="absolute z-50 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                                            {locationSearch.searchResults.map((result, idx) => {
                                                const parts = result.display_name.split(', ');
                                                const main = parts.slice(0, 2).join(', ');
                                                const sub = parts.slice(2, 5).join(', ');
                                                return (
                                                    <li key={result.place_id || idx}>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSearchSelect(result)}
                                                            className="flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 hover:bg-primary/5"
                                                        >
                                                            <MapPin size={14} className="mt-0.5 flex-shrink-0 text-primary" />
                                                            <div className="min-w-0">
                                                                <p className="truncate text-sm font-semibold text-slate-800">{main}</p>
                                                                {sub && <p className="mt-0.5 truncate text-xs text-slate-500">{sub}</p>}
                                                            </div>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                    {locationSearch.searchOpen && locationSearch.searchResults.length === 0 && !locationSearch.searching && locationSearch.searchQuery.length >= 3 && (
                                        <div className="absolute z-50 mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-lg">
                                            No results found. Try a different search term.
                                        </div>
                                    )}

                                    {form.latitude != null && (
                                        <div className="mt-2 flex items-center justify-between rounded-xl bg-primary/5 px-3 py-2">
                                            <p className="text-xs font-medium text-primary">📍 Location selected: {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}</p>
                                            <button type="button" onClick={() => setForm((p) => ({ ...p, latitude: null, longitude: null }))} className="ml-2 text-xs font-semibold text-red-500 hover:text-red-700">Clear</button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {hasLocation ? (
                                <div className="flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-xs font-medium text-green-800">
                                    <span className="h-2 w-2 flex-shrink-0 rounded-full bg-green-500" />
                                    Location pinned: {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}
                                </div>
                            ) : (
                                <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                                    <span className="h-2 w-2 flex-shrink-0 rounded-full bg-amber-400" />
                                    No location set — shop will appear in &quot;All shops&quot; but not in nearby distance searches.
                                </div>
                            )}
                        </div>

                        {saveError && (
                            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                                <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                    <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                                </svg>
                                <p className="text-sm text-red-700">{saveError}</p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={saving}
                            className="w-full rounded-2xl bg-primary py-3.5 font-semibold text-white shadow-md transition hover:bg-primary/90 disabled:opacity-60"
                        >
                            {saving ? (isEdit ? 'Saving changes…' : 'Creating your shop…') : (isEdit ? 'Save Changes' : 'Create My Shop →')}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default ShopForm;
