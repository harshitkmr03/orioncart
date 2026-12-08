import { useCallback, useEffect, useRef, useState } from 'react';

const cacheStore = new Map();
const inFlightRequests = new Map();

export const getCachedQueryData = (key, maxAgeMs = Infinity) => {
    const entry = cacheStore.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.updatedAt > maxAgeMs) {
        return undefined;
    }
    return entry.data;
};

export const setCachedQueryData = (key, data) => {
    cacheStore.set(key, { data, updatedAt: Date.now() });
    return data;
};

export const invalidateQueryCache = (keyOrPrefix = '') => {
    if (!keyOrPrefix) {
        cacheStore.clear();
        return;
    }
    for (const key of cacheStore.keys()) {
        if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
            cacheStore.delete(key);
        }
    }
};

export const fetchWithQueryCache = async (key, fetcher, staleTimeMs = 15_000, force = false) => {
    if (!force) {
        const cached = getCachedQueryData(key, staleTimeMs);
        if (cached !== undefined) {
            return cached;
        }
    }
    if (inFlightRequests.has(key)) {
        return inFlightRequests.get(key);
    }
    const promise = Promise.resolve()
        .then(() => fetcher())
        .then((result) => setCachedQueryData(key, result))
        .finally(() => {
            inFlightRequests.delete(key);
        });
    inFlightRequests.set(key, promise);
    return promise;
};

export const useQueryCache = (
    key,
    fetcher,
    { enabled = true, staleTimeMs = 15_000, refetchIntervalMs = 0, initialData = null } = {}
) => {
    const cachedInitial = key ? getCachedQueryData(key, staleTimeMs) : undefined;
    const [data, setData] = useState(cachedInitial !== undefined ? cachedInitial : initialData);
    const [loading, setLoading] = useState(Boolean(enabled && key && cachedInitial === undefined));
    const [error, setError] = useState(null);
    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;

    const refetch = useCallback(async (force = true) => {
        if (!key || !enabled) return undefined;
        setLoading(true);
        setError(null);
        try {
            const result = await fetchWithQueryCache(key, () => fetcherRef.current(), staleTimeMs, force);
            setData(result);
            return result;
        } catch (err) {
            setError(err);
            return undefined;
        } finally {
            setLoading(false);
        }
    }, [key, enabled, staleTimeMs]);

    useEffect(() => {
        if (!key || !enabled) {
            setLoading(false);
            return undefined;
        }
        let cancelled = false;
        const fresh = getCachedQueryData(key, staleTimeMs);
        if (fresh !== undefined) {
            setData(fresh);
            setLoading(false);
        } else {
            setLoading(true);
            fetchWithQueryCache(key, () => fetcherRef.current(), staleTimeMs, false)
                .then((result) => {
                    if (!cancelled) {
                        setData(result);
                        setError(null);
                    }
                })
                .catch((err) => {
                    if (!cancelled) {
                        setError(err);
                    }
                })
                .finally(() => {
                    if (!cancelled) {
                        setLoading(false);
                    }
                });
        }

        let intervalId = null;
        if (refetchIntervalMs > 0) {
            intervalId = setInterval(() => {
                fetchWithQueryCache(key, () => fetcherRef.current(), 0, true)
                    .then((result) => {
                        if (!cancelled) {
                            setData(result);
                        }
                    })
                    .catch(() => { /* keep previous stale data during background poll */ });
            }, refetchIntervalMs);
        }

        return () => {
            cancelled = true;
            if (intervalId) clearInterval(intervalId);
        };
    }, [key, enabled, staleTimeMs, refetchIntervalMs]);

    return { data, setData, loading, error, refetch };
};
