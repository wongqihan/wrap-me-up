import type { CalendarEvent, AggregatedEvent } from '@/types';

/**
 * Groups recurring calendar events to compress prompt size.
 * Example: "Gym" appearing 24 times becomes "Habit: Gym (24 sessions, 36h total)"
 */
export function groupRecurringEvents(events: CalendarEvent[]): {
    habits: AggregatedEvent[];
    oneOffs: AggregatedEvent[];
    meetings: AggregatedEvent[];
} {
    const eventGroups = new Map<string, {
        events: CalendarEvent[];
        totalMinutes: number;
        locations: Set<string>;
        attendees: Set<string>;
    }>();

    // Group by summary (title)
    events.forEach(event => {
        const key = normalizeEventTitle(event.summary);

        if (!eventGroups.has(key)) {
            eventGroups.set(key, {
                events: [],
                totalMinutes: 0,
                locations: new Set(),
                attendees: new Set(),
            });
        }

        const group = eventGroups.get(key)!;
        group.events.push(event);
        group.totalMinutes += event.duration;

        if (event.location) {
            group.locations.add(event.location);
        }

        event.attendees?.forEach(a => group.attendees.add(a));
    });

    const habits: AggregatedEvent[] = [];
    const oneOffs: AggregatedEvent[] = [];
    const meetings: AggregatedEvent[] = [];

    eventGroups.forEach((group, title) => {
        const count = group.events.length;
        const firstEvent = group.events[0];
        const lastEvent = group.events[group.events.length - 1];

        const aggregated: AggregatedEvent = {
            title,
            count,
            totalMinutes: group.totalMinutes,
            category: categorizeEvent(title, count, group.attendees.size),
            locations: Array.from(group.locations),
            attendees: Array.from(group.attendees),
            firstOccurrence: firstEvent.startTime,
            lastOccurrence: lastEvent.startTime,
        };

        // Categorize based on recurrence
        if (count >= 4) {
            // Recurring 4+ times in a quarter = habit
            habits.push(aggregated);
        } else if (group.attendees.size >= 2) {
            // Has multiple attendees = meeting
            meetings.push(aggregated);
        } else {
            // Everything else is a one-off
            oneOffs.push(aggregated);
        }
    });

    // Sort habits by frequency
    habits.sort((a, b) => b.count - a.count);

    // Sort one-offs by date (most recent first)
    oneOffs.sort((a, b) => b.lastOccurrence.getTime() - a.lastOccurrence.getTime());

    // Sort meetings by attendee count
    meetings.sort((a, b) => (b.attendees?.length || 0) - (a.attendees?.length || 0));

    return { habits, oneOffs, meetings };
}

/**
 * Normalize event titles for better grouping
 */
function normalizeEventTitle(title: string): string {
    return title
        .trim()
        .toLowerCase()
        // Remove common variable parts like dates, numbers
        .replace(/\d{1,2}\/\d{1,2}\/?\d{0,4}/g, '')
        .replace(/\d{1,2}:\d{2}/g, '')
        .replace(/#\d+/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        // Capitalize first letter of each word
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

/**
 * Categorize an event based on its characteristics
 */
export function categorizeEvent(
    title: string,
    count: number,
    attendeeCount: number
): 'habit' | 'one-off' | 'meeting' | 'travel' {
    const lower = title.toLowerCase();

    // Check for travel-related events
    const travelKeywords = ['flight', 'airport', 'travel', 'trip', 'vacation', 'hotel'];
    if (travelKeywords.some(kw => lower.includes(kw))) {
        return 'travel';
    }

    // Check for meetings
    const meetingKeywords = ['meeting', 'call', 'sync', '1:1', 'standup', 'review', 'interview'];
    if (meetingKeywords.some(kw => lower.includes(kw)) || attendeeCount >= 2) {
        return 'meeting';
    }

    // Check for habits (recurring personal activities)
    if (count >= 4) {
        return 'habit';
    }

    return 'one-off';
}

/**
 * Extract unique locations from calendar events for Maps API enrichment
 */
export function extractLocations(events: CalendarEvent[]): string[] {
    const locations = new Set<string>();

    events.forEach(event => {
        // 1. Explicit Location Field
        if (event.location && event.location.trim()) {
            const cleaned = event.location.split(',')[0].trim();
            if (cleaned.length >= 3 && !cleaned.startsWith('http')) {
                locations.add(cleaned);
            }
        }

        // 2. Implicit Location in Title (Travel events)
        const title = event.summary;
        // const lowerTitle = title.toLowerCase(); // Unused

        // Match patterns like "Trip to X", "Flight to X", "Travel to X"
        // Avoid "Flight to X" if it's just an airline code check, but usually "Flight to City" is good.
        const travelRegex = /(?:trip|flight|travel|fly)\s+to\s+([a-zA-Z\s]+)(?:$|\s|[-–—])/i;
        const match = title.match(travelRegex);

        if (match && match[1]) {
            const dest = match[1].trim();
            // Filter out common false positives
            const ignoreList = ['meeting', 'dinner', 'work', 'the', 'my', 'a'];
            if (dest.length > 2 && !ignoreList.includes(dest.toLowerCase())) {
                locations.add(dest);
            }
        }
    });

    return Array.from(locations);
}
