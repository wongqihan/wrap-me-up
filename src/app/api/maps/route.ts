import { NextRequest, NextResponse } from 'next/server';
import { readMapsCache, writeMapsCache } from '@/lib/maps-cache';
import type { LocationCategory, LocationVisit } from '@/types';

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

interface PlaceDetails {
    name: string;
    types: string[];
    formattedAddress: string;
}

export async function POST(request: NextRequest) {
    try {
        const { locations } = await request.json();

        if (!locations || !Array.isArray(locations)) {
            return NextResponse.json(
                { error: 'Locations array is required' },
                { status: 400 }
            );
        }

        // Read existing cache
        const cache = readMapsCache();
        const enrichedLocations: LocationVisit[] = [];
        const categoryMinutes = new Map<string, number>();

        // Process each unique location
        const uniqueLocations = [...new Set(locations.filter(Boolean))];

        for (const location of uniqueLocations) {
            // Skip if it's a link or not a real location
            if (location.startsWith('http') || location.length < 3) {
                continue;
            }

            let placeDetails: PlaceDetails | null = null;

            // Check cache first
            const cacheKey = location.toLowerCase().trim();
            if (cache[cacheKey]) {
                placeDetails = cache[cacheKey].data;
            } else if (GOOGLE_MAPS_API_KEY) {
                // Fetch from Google Places API
                try {
                    placeDetails = await fetchPlaceDetails(location);
                    if (placeDetails) {
                        // Cache the result
                        cache[cacheKey] = {
                            placeId: cacheKey,
                            data: placeDetails,
                            cachedAt: Date.now(),
                        };
                    }
                } catch (error) {
                    console.warn('Failed to fetch place details:', error);
                }
            }

            // Use heuristics if no API data
            const category = placeDetails?.types?.[0]
                ? mapGoogleTypeToCategory(placeDetails.types)
                : guessCategory(location);

            const visitData: LocationVisit = {
                name: placeDetails?.name || location,
                address: placeDetails?.formattedAddress || location,
                category,
                visitCount: locations.filter(l => l === location).length,
                totalMinutes: locations.filter(l => l === location).length * 60, // Estimate 1hr per visit
            };

            enrichedLocations.push(visitData);

            // Aggregate by category
            const currentMinutes = categoryMinutes.get(category) || 0;
            categoryMinutes.set(category, currentMinutes + visitData.totalMinutes);
        }

        // Write updated cache
        writeMapsCache(cache);

        // Calculate category percentages
        const totalMinutes = Array.from(categoryMinutes.values()).reduce((a, b) => a + b, 0);
        const categories: LocationCategory[] = Array.from(categoryMinutes.entries())
            .map(([category, minutes]) => ({
                category,
                percentage: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0,
                totalMinutes: minutes,
                topPlaces: enrichedLocations
                    .filter(l => l.category === category)
                    .sort((a, b) => b.visitCount - a.visitCount)
                    .slice(0, 3)
                    .map(l => l.name),
            }))
            .sort((a, b) => b.percentage - a.percentage);

        // Top 3 categories
        const topCategories = categories.slice(0, 3);

        // Calculate work vs life ratio
        const workCategories = ['Office', 'Workplace', 'Business'];
        const thirdPlaceCategories = ['Cafe', 'Restaurant', 'Gym', 'Park', 'Entertainment'];

        const workMinutes = categories
            .filter(c => workCategories.includes(c.category))
            .reduce((sum, c) => sum + c.totalMinutes, 0);

        const thirdPlaceMinutes = categories
            .filter(c => thirdPlaceCategories.includes(c.category))
            .reduce((sum, c) => sum + c.totalMinutes, 0);

        const homeMinutes = totalMinutes - workMinutes - thirdPlaceMinutes;

        const summary = {
            uniquePlaces: uniqueLocations.length,
            categories: topCategories,
            topLocations: enrichedLocations
                .sort((a, b) => b.visitCount - a.visitCount)
                .slice(0, 10),
            workVsLifeRatio: {
                work: Math.round(workMinutes / 60),
                life: Math.round(homeMinutes / 60),
                thirdPlaces: Math.round(thirdPlaceMinutes / 60),
            },
        };

        return NextResponse.json({ summary });
    } catch (error) {
        console.error('Maps API error:', error);
        return NextResponse.json(
            { error: 'Failed to process locations' },
            { status: 500 }
        );
    }
}

async function fetchPlaceDetails(query: string): Promise<PlaceDetails | null> {
    if (!GOOGLE_MAPS_API_KEY) return null;

    const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(query)}&inputtype=textquery&fields=name,types,formatted_address&key=${GOOGLE_MAPS_API_KEY}`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.candidates && data.candidates.length > 0) {
        const place = data.candidates[0];
        return {
            name: place.name,
            types: place.types || [],
            formattedAddress: place.formatted_address || '',
        };
    }

    return null;
}

function mapGoogleTypeToCategory(types: string[]): string {
    const typeMapping: Record<string, string> = {
        'airport': 'Travel',
        'train_station': 'Travel',
        'transit_station': 'Travel',
        'subway_station': 'Travel',
        'restaurant': 'Restaurant',
        'food': 'Restaurant',
        'cafe': 'Cafe',
        'bar': 'Entertainment',
        'gym': 'Gym',
        'health': 'Health',
        'hospital': 'Health',
        'doctor': 'Health',
        'dentist': 'Health',
        'park': 'Park',
        'shopping_mall': 'Shopping',
        'store': 'Shopping',
        'movie_theater': 'Entertainment',
        'museum': 'Entertainment',
        'night_club': 'Entertainment',
        'lodging': 'Hotel',
        'hotel': 'Hotel',
        'church': 'Religious',
        'mosque': 'Religious',
        'temple': 'Religious',
        'school': 'Education',
        'university': 'Education',
        'library': 'Library',
        'bank': 'Finance',
        'atm': 'Finance',
        'establishment': 'Business',
        'point_of_interest': 'Other',
    };

    for (const type of types) {
        if (typeMapping[type]) {
            return typeMapping[type];
        }
    }

    return 'Other';
}

function guessCategory(location: string): string {
    const lower = location.toLowerCase();

    const patterns: [string[], string][] = [
        [['airport', 'terminal', 'flight'], 'Travel'],
        [['hotel', 'inn', 'resort', 'hostel'], 'Hotel'],
        [['restaurant', 'cafe', 'coffee', 'bistro', 'grill', 'kitchen'], 'Restaurant'],
        [['gym', 'fitness', 'workout', 'yoga'], 'Gym'],
        [['office', 'headquarter', 'hq', 'building', 'tower', 'corp', 'inc'], 'Office'],
        [['hospital', 'clinic', 'doctor', 'medical', 'health'], 'Health'],
        [['mall', 'shopping', 'store', 'shop'], 'Shopping'],
        [['park', 'garden', 'beach', 'nature'], 'Park'],
        [['university', 'college', 'school', 'campus'], 'Education'],
        [['church', 'mosque', 'temple', 'synagogue'], 'Religious'],
        [['cinema', 'theater', 'theatre', 'museum', 'gallery'], 'Entertainment'],
        [['home', 'house', 'apartment', 'residence'], 'Home'],
    ];

    for (const [keywords, category] of patterns) {
        if (keywords.some(kw => lower.includes(kw))) {
            return category;
        }
    }

    return 'Other';
}
