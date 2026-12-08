const CATEGORY_IMAGE_MAP = [
    [/cake|chocolate|bakery|pastry/i, 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80'],
    [/bread|loaf/i, 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80'],
    [/milk|dairy/i, 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80'],
    [/butter|cheese/i, 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?auto=format&fit=crop&w=800&q=80'],
    [/paracetamol|tablet|syrup|medicine|pharmacy|medical/i, 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80'],
    [/t-shirt|shirt|top/i, 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80'],
    [/jeans|denim|fashion|clothing/i, 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=800&q=80'],
    [/mouse/i, 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80'],
    [/earbud|headphone|electronics/i, 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80'],
    [/notebook|book|diary/i, 'https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=800&q=80'],
    [/pen|stationery/i, 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80'],
    [/rice|grocery/i, 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80'],
];

export const PRODUCT_FALLBACK_SVG =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
          <defs>
            <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#eff6ff"/>
              <stop offset="100%" stop-color="#e2e8f0"/>
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#bg)"/>
          <rect x="155" y="92" width="90" height="90" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="4"/>
          <path d="M180 124h40l-5 36h-30z" fill="#3b82f6" opacity="0.85"/>
          <path d="M188 124a12 12 0 0 1 24 0" fill="none" stroke="#1e293b" stroke-width="4" stroke-linecap="round"/>
          <text x="200" y="218" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#475569">OrionCart Product</text>
        </svg>`
    );

export const resolveProductImage = (product = {}) => {
    const direct = product.imageUrl || product.image || '';
    if (typeof direct === 'string' && direct.trim() && !direct.includes('via.placeholder.com')) {
        return direct;
    }

    const text = `${product.name || product.productName || ''} ${product.category || ''} ${product.description || ''}`;
    for (const [pattern, url] of CATEGORY_IMAGE_MAP) {
        if (pattern.test(text)) {
            return url;
        }
    }

    return PRODUCT_FALLBACK_SVG;
};

export const handleProductImageError = (event) => {
    const img = event?.currentTarget;
    if (!img || img.dataset.fallbackApplied === 'true') return;
    img.dataset.fallbackApplied = 'true';
    img.src = PRODUCT_FALLBACK_SVG;
};
