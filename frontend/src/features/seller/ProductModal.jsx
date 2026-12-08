import React, { useState } from 'react';
import { Package, X } from 'lucide-react';
import { productAPI } from '../../services/api';
import { EMPTY_PRODUCT_FORM } from './sellerUtils';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

const ProductModal = ({ isOpen, onClose, onSave, shopId, initialData, isSaving }) => {
    const isEdit = Boolean(initialData);
    const [form, setForm] = useState(initialData || EMPTY_PRODUCT_FORM);
    const [suggestions, setSuggestions] = useState([]);
    const [showSuggestions, setShowSuggestions] = useState(false);

    useModalAccessibility(isOpen, onClose);

    const handleNameChange = async (event) => {
        const value = event.target.value;
        setForm((prev) => ({ ...prev, name: value }));

        if (!isEdit && value.trim().length > 1) {
            try {
                const results = await productAPI.searchLibraryProducts(value);
                setSuggestions(results);
                setShowSuggestions(true);
            } catch {
                setSuggestions([]);
                setShowSuggestions(false);
            }
        } else {
            setSuggestions([]);
            setShowSuggestions(false);
        }
    };

    const selectSuggestion = (product) => {
        setForm((prev) => ({
            ...prev,
            name: product.name || '',
            category: product.category || prev.category,
            price: product.price ? String(product.price) : prev.price,
            imageUrl: product.imageUrl || prev.imageUrl,
        }));
        setShowSuggestions(false);
    };

    if (!isOpen) {
        return null;
    }

    const submit = async (event) => {
        event.preventDefault();
        const payload = {
            name: form.name.trim(),
            sku: form.sku.trim(),
            category: form.category.trim(),
            description: form.category.trim(),
            price: Number(form.price || 0),
            mrp: form.mrp !== '' && form.mrp != null ? Number(form.mrp) : null,
            unitLabel: form.unitLabel ? form.unitLabel.trim() : '',
            stockQuantity: Number(form.stock || 0),
            lowStockThreshold: Number(form.lowStockThreshold || 5),
            imageUrl: form.imageUrl.trim(),
            shopId,
        };

        await onSave(payload);
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm"
        >
            <div className="relative w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h3 id="product-modal-title" className="text-xl font-bold text-gray-900">
                            {isEdit ? 'Edit Product' : 'Add Product'}
                        </h3>
                        <p className="mt-1 text-sm text-gray-500">Keep inventory fast to update with the fields sellers use every day.</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close product modal"
                        className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={submit} className="space-y-5">
                    <div className="relative">
                        <label className="mb-1 block text-sm font-medium text-gray-700">Product Name</label>
                        <input
                            className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-primary focus:ring-2 focus:ring-primary/20"
                            placeholder="e.g. Parle-G"
                            value={form.name}
                            onChange={handleNameChange}
                            required
                        />

                        {showSuggestions && suggestions.length > 0 && (
                            <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                                {suggestions.map((suggestion, index) => (
                                    <li key={`${suggestion.name}-${index}`} className="border-b border-gray-100 last:border-b-0">
                                        <button
                                            type="button"
                                            onClick={() => selectSuggestion(suggestion)}
                                            className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-blue-50"
                                        >
                                            {suggestion.imageUrl ? (
                                                <img src={suggestion.imageUrl} alt="" className="h-9 w-9 rounded-lg bg-gray-100 object-cover" />
                                            ) : (
                                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-primary">
                                                    <Package size={16} />
                                                </div>
                                            )}
                                            <div>
                                                <p className="text-sm font-medium text-gray-900">{suggestion.name}</p>
                                                <p className="text-xs text-gray-500">{suggestion.category || 'Catalog suggestion'}</p>
                                            </div>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">SKU</label>
                            <input
                                className="w-full rounded-lg border border-gray-300 px-4 py-2"
                                placeholder="e.g. GRC-1001"
                                value={form.sku}
                                onChange={(event) => setForm((prev) => ({ ...prev, sku: event.target.value }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Category</label>
                            <input
                                className="w-full rounded-lg border border-gray-300 px-4 py-2"
                                placeholder="e.g. Grocery"
                                value={form.category}
                                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                            />
                        </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Price (Rs.)</label>
                            <input
                                className="w-full rounded-lg border border-gray-300 px-4 py-2"
                                type="number"
                                min="0"
                                step="0.01"
                                value={form.price}
                                onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))}
                                required
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Quantity</label>
                            <input
                                className="w-full rounded-lg border border-gray-300 px-4 py-2"
                                type="number"
                                min="0"
                                value={form.stock}
                                onChange={(event) => setForm((prev) => ({ ...prev, stock: event.target.value }))}
                                required
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Low Stock Alert</label>
                            <input
                                className="w-full rounded-lg border border-gray-300 px-4 py-2"
                                type="number"
                                min="0"
                                value={form.lowStockThreshold}
                                onChange={(event) => setForm((prev) => ({ ...prev, lowStockThreshold: event.target.value }))}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">MRP (Rs., optional)</label>
                            <input
                                className="w-full rounded-lg border border-gray-300 px-4 py-2"
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="Shows % OFF when > Price"
                                value={form.mrp}
                                onChange={(event) => setForm((prev) => ({ ...prev, mrp: event.target.value }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Unit Label (optional)</label>
                            <input
                                className="w-full rounded-lg border border-gray-300 px-4 py-2"
                                placeholder="e.g. 1 kg, 500 ml, Pack of 6"
                                value={form.unitLabel}
                                onChange={(event) => setForm((prev) => ({ ...prev, unitLabel: event.target.value }))}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Image URL</label>
                        <input
                            className="w-full rounded-lg border border-gray-300 px-4 py-2"
                            placeholder="https://..."
                            value={form.imageUrl}
                            onChange={(event) => setForm((prev) => ({ ...prev, imageUrl: event.target.value }))}
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-gray-300 px-5 py-2 font-medium text-gray-700 hover:bg-gray-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="rounded-lg bg-primary px-5 py-2 font-medium text-white hover:bg-primary/90 disabled:opacity-60"
                        >
                            {isSaving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Product'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ProductModal;
