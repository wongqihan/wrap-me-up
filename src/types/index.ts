// Quarter and Date Types
export interface Quarter {
    year: number;
    quarter: 1 | 2 | 3 | 4;
    startDate: Date;
    endDate: Date;
    label: string;
}

// Calendar Types
export interface CalendarEvent {
    id: string;
    summary: string;
    description?: string;
    location?: string;
    startTime: Date;
    endTime: Date;
    duration: number; // in minutes
    attendees?: string[];
    isRecurring: boolean;
    recurringEventId?: string;
}

export interface AggregatedEvent {
    title: string;
    count: number;
    totalMinutes: number;
    category: 'habit' | 'one-off' | 'meeting' | 'travel';
    locations?: string[];
    attendees?: string[];
    firstOccurrence: Date;
    lastOccurrence: Date;
}

// Email Types
export interface EmailThread {
    id: string;
    subject: string;
    messageCount: number;
    participants: string[];
    lastMessage: Date;
    labels: string[];
}

export interface RelationshipVelocity {
    contact: string;
    emailCount: number;
    threadCount: number;
    lastInteraction: Date;
    averageResponseTime?: number;
}

// Maps Types
export interface LocationVisit {
    placeId?: string;
    name: string;
    address: string;
    coordinates?: {
        lat: number;
        lng: number;
    };
    category?: string;
    visitCount: number;
    totalMinutes: number;
}

export interface LocationCategory {
    category: string;
    percentage: number;
    totalMinutes: number;
    topPlaces: string[];
}

// Aggregated Data for Gemini
export interface QuarterlyData {
    quarter: Quarter;

    // Calendar Summary
    calendarSummary: {
        totalEvents: number;
        totalHours: number;
        habits: AggregatedEvent[];
        oneOffEvents: AggregatedEvent[];
        meetings: AggregatedEvent[];
        peakEventsByMonth: {
            month: string;
            events: string[];
        }[];
    };

    // Email Summary
    emailSummary: {
        totalSent: number;
        totalReceived: number;
        topRelationships: RelationshipVelocity[];
        driftedRelationships: RelationshipVelocity[];
        averageThreadLength: number;
        moodData: { label: string; warmth: number; productivity: number }[];
    };

    // Location Summary
    locationSummary: {
        uniquePlaces: number;
        categories: LocationCategory[];
        topLocations: LocationVisit[];
        workVsLifeRatio?: {
            work: number;
            life: number;
            thirdPlaces: number;
        };
    };
}

// Gemini Response Types
export interface QuarterlyReview {
    archetype: {
        title: string;
        description: string;
        icon: string;
        visualPrompt: string;
        stats: {
            focus: number; // 0-100
            chaos: number; // 0-100
        };
    };
    seasonTheme: {
        title: string;
        description: string;
        visualPrompt?: string;
    };
    moodMatrix: {
        timelineData: { label: string; warmth: number; productivity: number }[];
        insight: string;
        grumpyWeek: string;
    };
    expenseAnalysis: {
        topCategory: string;
        totalSpent: string;
        insight: string;
        habit: string;
    };
    bigRocks: {
        achievement: string;
        category: 'work' | 'personal' | 'health' | 'relationship';
        impact: string;
    }[];
    mapsReality: {
        visitedLocations: {
            name: string;
            lat: number;
            lng: number;
        }[];
        insight: string;
        alignment: 'aligned' | 'misaligned' | 'neutral';
    };
    nextQuarterStrategy: {
        focus: string;
        behavior: string;
        behaviorVisualPrompt?: string; // Optional: maybe we want an image for this too? User asked for Season Theme image.
        reason: string;
    };
    stats: {
        label: string;
        value: string | number;
        icon: string;
    }[];
}

// Auth Types
export interface GoogleTokens {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
}

// Cache Types
export interface MapsCacheEntry {
    placeId: string;
    data: {
        name: string;
        types: string[];
        formattedAddress: string;
    };
    cachedAt: number;
}

export interface MapsCache {
    [placeId: string]: MapsCacheEntry;
}
