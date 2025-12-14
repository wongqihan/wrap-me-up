import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { cookies } from 'next/headers';
import { groupRecurringEvents, categorizeEvent, extractLocations } from '@/lib/aggregation';
import type { CalendarEvent, AggregatedEvent } from '@/types';

export async function POST(request: NextRequest) {
    try {
        const { startDate, endDate } = await request.json();
        console.log('API CALENDAR: Starting request processing', { startDate, endDate });

        if (!startDate || !endDate) {
            console.error('API CALENDAR: Missing date range');
            return NextResponse.json(
                { error: 'Start and end dates are required' },
                { status: 400 }
            );
        }

        const cookieStore = await cookies();
        const accessToken = cookieStore.get('google_access_token')?.value;

        if (!accessToken) {
            console.error('API CALENDAR: No access token found in cookies');
            return NextResponse.json(
                { error: 'Not authenticated' },
                { status: 401 }
            );
        }

        console.log('API CALENDAR: Initializing OAuth client');
        const oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET
        );
        oauth2Client.setCredentials({ access_token: accessToken });

        const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

        console.log(`API CALENDAR: Fetching all selected calendars from ${startDate} to ${endDate}`);

        // 1. Get list of all calendars
        let calendarListResponse;
        try {
            calendarListResponse = await calendar.calendarList.list({
                minAccessRole: 'reader',
            });
        } catch (listError: any) {
            console.error('API CALENDAR: Failed to list calendars', listError.message);
            // Fallback to just primary if list fails
            calendarListResponse = { data: { items: [{ id: 'primary', summary: 'Primary', selected: true }] } };
        }

        const calendarsToFetch = calendarListResponse.data.items?.filter(c => c.selected) || [];
        console.log(`API CALENDAR: Found ${calendarsToFetch.length} selected calendars: ${calendarsToFetch.map(c => c.summary).join(', ')}`);

        // 2. Fetch events for all selected calendars in parallel
        const eventsPromises = calendarsToFetch.map(async (cal) => {
            try {
                const res = await calendar.events.list({
                    calendarId: cal.id || 'primary',
                    timeMin: new Date(startDate).toISOString(),
                    timeMax: new Date(endDate).toISOString(),
                    maxResults: 2500,
                    singleEvents: true,
                    orderBy: 'startTime',
                });
                return res.data.items || [];
            } catch (err: any) {
                console.warn(`API CALENDAR: Failed to fetch events for calendar ${cal.summary}`, err.message);
                return [];
            }
        });

        const results = await Promise.all(eventsPromises);
        const events = results.flat();

        console.log(`API CALENDAR: Total events fetched: ${events.length}`);

        console.log('API CALENDAR: Processing events...');

        // Transform to our CalendarEvent type
        const calendarEvents: CalendarEvent[] = events
            .filter(event => event.start?.dateTime || event.start?.date)
            .map(event => {
                const startTime = new Date(event.start?.dateTime || event.start?.date || '');
                const endTime = new Date(event.end?.dateTime || event.end?.date || '');
                const duration = Math.round((endTime.getTime() - startTime.getTime()) / (1000 * 60));

                return {
                    id: event.id || '',
                    summary: event.summary || 'Untitled Event',
                    description: event.description || undefined,
                    location: event.location || undefined,
                    startTime,
                    endTime,
                    duration,
                    attendees: event.attendees?.map(a => a.email || '').filter(Boolean),
                    isRecurring: !!event.recurringEventId,
                    recurringEventId: event.recurringEventId || undefined,
                };
            });

        // Group recurring events
        const { habits, oneOffs, meetings } = groupRecurringEvents(calendarEvents);

        // Helper to find travel events (added for Gemini to detect cities)
        const travelEvents = calendarEvents
            .filter(e => {
                const lower = e.summary.toLowerCase();
                // Broad regex for travel
                return lower.match(/(trip|flight|fly|travel|holiday|vacation|stay|hotel|airbnb)\s+(to|in|at)\s+/);
            })
            .map(e => e.summary);

        const summary = {
            totalEvents: calendarEvents.length,
            totalHours: Math.round(calendarEvents.reduce((sum, e) => sum + e.duration, 0) / 60),
            habits,
            oneOffEvents: oneOffs,
            meetings,
            travelEvents, // Added for Gemini
            peakEventsByMonth: [] as { month: string; events: string[] }[],
            categories: oneOffs.reduce((acc, e) => {
                // Quick category summary for Gemini
                const cat = e.category || 'one-off';
                if (!acc[cat]) acc[cat] = { count: 0, duration: 0 };
                acc[cat].count++;
                return acc;
            }, {} as Record<string, { count: number, duration: number }>)
        };

        // Recalculate peak events carefully
        const eventsByMonth = new Map<string, CalendarEvent[]>();
        calendarEvents.forEach(event => {
            // Using en-US to get full month name
            const monthKey = event.startTime.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            if (!eventsByMonth.has(monthKey)) {
                eventsByMonth.set(monthKey, []);
            }
            eventsByMonth.get(monthKey)!.push(event);
        });

        summary.peakEventsByMonth = Array.from(eventsByMonth.entries()).map(([month, events]) => {
            const significant = events
                .filter(e => !e.isRecurring && e.duration >= 60)
                .sort((a, b) => b.duration - a.duration)
                .slice(0, 5)
                .map(e => e.summary);
            return { month, events: significant };
        });

        console.log('API CALENDAR: Success, returning summary');

        return NextResponse.json({
            summary,
            locations: extractLocations(calendarEvents),
        });
    } catch (error: any) {
        console.error('API CALENDAR CRASH:', error);
        return NextResponse.json(
            { error: `Failed to fetch calendar events: ${error.message}` },
            { status: 500 }
        );
    }
}
