import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { cookies } from 'next/headers';

// Helper to reliably get start of week
function getWeekNumber(d: Date): string {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `W${weekNo}`;
}

export async function POST(request: NextRequest) {
    try {
        const { startDate, endDate } = await request.json();

        if (!startDate || !endDate) {
            return NextResponse.json({ error: 'Start and end dates are required' }, { status: 400 });
        }

        const cookieStore = await cookies();
        const accessToken = cookieStore.get('google_access_token')?.value;

        if (!accessToken) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        const oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET
        );
        oauth2Client.setCredentials({ access_token: accessToken });

        const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
        const start = new Date(startDate);
        const end = new Date(endDate);
        const startQuery = `${start.getFullYear()}/${start.getMonth() + 1}/${start.getDate()}`;
        const endQuery = `${end.getFullYear()}/${end.getMonth() + 1}/${end.getDate()}`;

        // 1. Fetch RECEIVED Emails (Volume & Relationships)
        // ------------------------------------------------
        const receivedResponse = await gmail.users.messages.list({
            userId: 'me',
            q: `after:${startQuery} before:${endQuery} (in:inbox OR category:social OR category:promotions)`,
            maxResults: 200, // Capped for speed
        });
        const receivedIds = receivedResponse.data.messages || [];

        // 2. Fetch SENT Emails (Mood/Warmth Analysis)
        // ------------------------------------------------
        const sentResponse = await gmail.users.messages.list({
            userId: 'me',
            q: `in:sent after:${startQuery} before:${endQuery}`,
            maxResults: 100, // Sample 100 sent emails
        });
        const sentIds = sentResponse.data.messages || [];

        // 3. Fetch RECEIPT Emails (Expense Analysis)
        // ------------------------------------------------
        const receiptResponse = await gmail.users.messages.list({
            userId: 'me',
            q: `after:${startQuery} before:${endQuery} (subject:"receipt" OR subject:"order confirmed" OR subject:"invoice" OR from:"grab" OR from:"uber" OR from:"amazon")`,
            maxResults: 50,
        });
        const receiptIds = receiptResponse.data.messages || [];


        // PROCESSING: Combined Batch Fetch
        // We'll process batches to respect potential timeouts, but for now we do parallel

        // --- Process Relationships (Received) ---
        // Simplified: Just count domains or names from headers.
        const senderCounts = new Map<string, number>();

        // Fetch headers for received (First 50 only for speed in this demo/MVP)
        const bucketReceived = receivedIds.slice(0, 50);
        await Promise.all(bucketReceived.map(async (msg) => {
            try {
                const res = await gmail.users.messages.get({ userId: 'me', id: msg.id!, format: 'metadata', metadataHeaders: ['From'] });
                const from = res.data.payload?.headers?.find(h => h.name === 'From')?.value;
                if (from) extractEmails(from).forEach(e => {
                    const norm = normalizeEmail(e);
                    if (norm && !isAutomatedEmail(norm)) senderCounts.set(norm, (senderCounts.get(norm) || 0) + 1);
                });
            } catch (e) { console.error('Error fetching received msg', e); }
        }));


        // --- Process Mood (Sent) ---
        const weeklyMood = new Map<string, { count: number, warmthScore: number, wordCount: number }>();
        const bucketSent = sentIds; // All 100

        await Promise.all(bucketSent.map(async (msg) => {
            try {
                const res = await gmail.users.messages.get({ userId: 'me', id: msg.id!, format: 'full' }); // Need snippet
                const snippet = res.data.snippet || '';
                const dateHeader = res.data.payload?.headers?.find(h => h.name === 'Date')?.value;
                if (!dateHeader) return;

                const date = new Date(dateHeader);
                const week = getWeekNumber(date);

                // Analyze Sentiment
                const words = snippet.split(/\s+/).length;
                let warmth = 0;
                const lower = snippet.toLowerCase();
                if (lower.includes('thanks') || lower.includes('thank you')) warmth += 2;
                if (lower.includes('great')) warmth += 1;
                if (lower.includes('appreciate')) warmth += 2;
                if (lower.includes('love')) warmth += 2;
                if (lower.includes('sorry')) warmth -= 1;
                if (lower.includes('unfortunately')) warmth -= 1;

                if (!weeklyMood.has(week)) weeklyMood.set(week, { count: 0, warmthScore: 0, wordCount: 0 });
                const d = weeklyMood.get(week)!;
                d.count++;
                d.warmthScore += warmth;
                d.wordCount += words;
            } catch {
                // ignore
            }
        }));

        // --- Process Expenses (Receipts) ---
        const vendorCounts = new Map<string, number>();
        await Promise.all(receiptIds.map(async (msg) => {
            try {
                const res = await gmail.users.messages.get({ userId: 'me', id: msg.id!, format: 'metadata', metadataHeaders: ['From', 'Subject'] });
                const from = res.data.payload?.headers?.find(h => h.name === 'From')?.value || '';
                const subject = res.data.payload?.headers?.find(h => h.name === 'Subject')?.value || '';

                // Identify vendor (simple heuristics)
                let vendor = 'Unknown';
                if (from.toLowerCase().includes('uber') || subject.toLowerCase().includes('uber')) vendor = 'Uber';
                else if (from.toLowerCase().includes('grab') || subject.toLowerCase().includes('grab')) vendor = 'Grab';
                else if (from.toLowerCase().includes('amazon') || subject.toLowerCase().includes('amazon')) vendor = 'Amazon';
                else if (from.toLowerCase().includes('starbucks')) vendor = 'Starbucks';
                else vendor = 'Other Shopping';

                vendorCounts.set(vendor, (vendorCounts.get(vendor) || 0) + 1);
            } catch { }
        }));

        // CONSTRUCT SUMMARY
        const topRelationships = Array.from(senderCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([e, c]) => ({ contact: extractName(e), emailCount: c, threadCount: c, lastInteraction: new Date() }));

        const timelineData = Array.from(weeklyMood.entries())
            .map(([week, data]) => ({
                label: week, // Using Week (W1, W2) as label
                warmth: data.count > 0 ? Number((data.warmthScore / data.count).toFixed(1)) : 0,
                productivity: data.wordCount
            }))
            .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));


        const driftedRelationships = Array.from(senderCounts.entries())
            .sort((a, b) => a[1] - b[1]) // Ascending count
            .slice(0, 5)
            .map(([e, c]) => ({ contact: extractName(e), emailCount: c, threadCount: c, lastInteraction: new Date() }));

        const expenseSummary = Array.from(vendorCounts.entries())
            .map(([v, c]) => ({ vendor: v, count: c }));

        return NextResponse.json({
            summary: {
                totalReceived: receivedResponse.data.resultSizeEstimate,
                totalSent: sentResponse.data.resultSizeEstimate,
                topRelationships,
                driftedRelationships,
                averageThreadLength: 3, // Mocked for MVP
                moodData: timelineData, // Mapping to existing frontend prop name if needed, but we changed types...
                // Wait, I changed types to `timelineData`. so:
                timelineData,
                // But the `QuarterlyData` type in frontend likely expects `emailSummary` structure.
                // Let's check `QuarterlyData` definition in `src/types/index.ts`.
                // It has `moodData` (formerly). I changed `QuarterlyReview` but maybe not `QuarterlyData`?
                // I need to check `src/types/index.ts`.
                expenseSummary
            }
        });

    } catch (error) {
        console.error('Gmail API Error', error);
        return NextResponse.json({ error: 'Failed to fetch emails' }, { status: 500 });
    }
}

// Helpers
function extractEmails(header: string): string[] {
    return header.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
}
function normalizeEmail(email: string): string {
    return email.toLowerCase().trim();
}
function extractName(email: string): string {
    return email.split('@')[0].replace(/[._]/g, ' ');
}
function isAutomatedEmail(email: string): boolean {
    return ['noreply', 'no-reply', 'info', 'support', 'newsletter', 'marketing'].some(x => email.includes(x));
}
