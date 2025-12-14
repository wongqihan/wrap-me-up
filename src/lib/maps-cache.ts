import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { MapsCache } from '@/types';

// Cache file path - stored in project .cache directory
const CACHE_DIR = join(process.cwd(), '.cache');
const CACHE_FILE = join(CACHE_DIR, 'maps-cache.json');

/**
 * Read the Maps API cache from disk
 * Used to avoid redundant API calls and save money
 */
export function readMapsCache(): MapsCache {
    try {
        if (existsSync(CACHE_FILE)) {
            const data = readFileSync(CACHE_FILE, 'utf-8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.warn('Failed to read maps cache:', error);
    }
    return {};
}

/**
 * Write the Maps API cache to disk
 */
export function writeMapsCache(cache: MapsCache): void {
    try {
        // Ensure cache directory exists
        if (!existsSync(CACHE_DIR)) {
            mkdirSync(CACHE_DIR, { recursive: true });
        }

        // Clean up old cache entries (older than 30 days)
        const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
        const cleanedCache: MapsCache = {};

        Object.entries(cache).forEach(([key, entry]) => {
            if (entry.cachedAt > thirtyDaysAgo) {
                cleanedCache[key] = entry;
            }
        });

        writeFileSync(CACHE_FILE, JSON.stringify(cleanedCache, null, 2));
    } catch (error) {
        console.warn('Failed to write maps cache:', error);
    }
}

/**
 * Get a cached place or return null
 */
export function getCachedPlace(placeId: string): MapsCache[string] | null {
    const cache = readMapsCache();
    return cache[placeId] || null;
}

/**
 * Add a place to the cache
 */
export function cachePlace(
    placeId: string,
    data: { name: string; types: string[]; formattedAddress: string }
): void {
    const cache = readMapsCache();
    cache[placeId] = {
        placeId,
        data,
        cachedAt: Date.now(),
    };
    writeMapsCache(cache);
}
