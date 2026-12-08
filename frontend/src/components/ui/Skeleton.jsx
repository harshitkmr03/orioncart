import React from 'react';

export const ShopCardSkeleton = () => (
    <div
        className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm"
        aria-hidden="true"
    >
        <div className="h-44 w-full animate-pulse bg-gray-200" />
        <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
                <div className="h-5 w-2/3 animate-pulse rounded bg-gray-200" />
                <div className="h-5 w-12 animate-pulse rounded-full bg-gray-200" />
            </div>
            <div className="h-4 w-1/2 animate-pulse rounded bg-gray-100" />
            <div className="flex items-center justify-between pt-2">
                <div className="h-4 w-20 animate-pulse rounded bg-gray-100" />
                <div className="h-4 w-16 animate-pulse rounded bg-gray-100" />
            </div>
        </div>
    </div>
);

export const ProductCardSkeleton = () => (
    <div
        className="overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm"
        aria-hidden="true"
    >
        <div className="h-56 w-full animate-pulse bg-gray-200" />
        <div className="space-y-3 p-4">
            <div className="h-5 w-3/4 animate-pulse rounded bg-gray-200" />
            <div className="h-4 w-full animate-pulse rounded bg-gray-100" />
            <div className="flex items-center justify-between pt-2">
                <div className="h-6 w-20 animate-pulse rounded bg-gray-200" />
                <div className="h-9 w-24 animate-pulse rounded-lg bg-gray-200" />
            </div>
        </div>
    </div>
);

export const TableSkeleton = ({ rows = 5, columns = 4 }) => (
    <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4" aria-hidden="true">
        {Array.from({ length: rows }).map((_, rowIdx) => (
            <div key={rowIdx} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                {Array.from({ length: columns }).map((__, colIdx) => (
                    <div key={colIdx} className="h-4 animate-pulse rounded bg-gray-100" />
                ))}
            </div>
        ))}
    </div>
);
