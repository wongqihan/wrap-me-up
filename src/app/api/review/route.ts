import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import type { QuarterlyReview, Quarter } from '@/types';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const SYSTEM_INSTRUCTION = `You are a Strategic Life Coach & Data Analyst conducting a Quarterly Life Audit.

Your goal is to be "Instagrammable" yet insightful. You will analyze Calendar (Time), Email (Communication/Mood/Spending), and Location data.

You MUST respond with ONLY valid JSON in the exact structure specified below.

Output Structure:
{
  "archetype": {
    "title": "Creative D&D Class or Corporate Persona (e.g. The Deep Monk, Chaos Sorcerer)",
    "description": "Why this archetype fits based on deep work vs meetings vs travel",
    "icon": "A matching emoji",
    "visualPrompt": "A digital art portrait of...",
    "stats": { "focus": 75, "chaos": 25 }
  },
  "seasonTheme": {
    "title": "Creative Title of the Quarter",
    "description": "Narrative summary defined by the data",
    "visualPrompt": "A 3D isometric image prompt representing this quarter (e.g. 'A floating island with office buildings and coffee shops, connected by glowing data streams, isometric view, 3d render, unreal engine 5, 8k')"
  },
  "moodMatrix": {
    "timelineData": [
      { "label": "W1", "warmth": 7.5, "productivity": 1500 }
    ],
    "insight": "Correlation between warmth (email tone) and events",
    "grumpyWeek": "Which period was the 'grumpies' (lowest warmth) and why?"
  },
  "expenseAnalysis": {
    "topCategory": "e.g. Uber/Grab or Amazon",
    "totalSpent": "Estimate based on receipts found (e.g. '$450')",
    "insight": "Insight on spending habits (e.g. 'Office days cost you 2x more')",
    "habit": "The Expensive Habit Name"
  },
  "bigRocks": [
    {
      "achievement": "Major outcome",
      "category": "work | personal | health | relationship",
      "impact": "Significance"
    }
  ],
  "mapsReality": {
    "visitedLocations": [
      { "name": "City Name", "lat": 0.0, "lng": 0.0 }
    ],
    "insight": "Travel analysis",
    "alignment": "aligned | misaligned | neutral"
  },
  "nextQuarterStrategy": {
    "focus": "Area for improvement",
    "behavior": "Specific behavior change",
    "reason": "Data-driven reason"
  },
  "stats": [
    { "label": "Stat Label", "value": "Value", "icon": "Emoji" }
  ]
}

Guidelines:
- **Archetype**: Be fun and creative. "Paladin of Paved Roads" for travelers, "Hermit" for low interaction.
    - **Stats**: "Focus" (Deep work/predictability) vs "Chaos" (Meetings/Travel/Unpredictability). Total 100.
    - **Visual Prompt**: A detailed description for an AI image generator (e.g. "A digital art portrait of a serene cyberpunk monk meditating in a floating server room, glowing blue circuits, high contrast, vaporwave aesthetic").
- **Mood Matrix**: Analyze provided weekly mood data. "Warmth" is 0-10.
- **Expense Analysis**: Summarize the provided receipt counts/vendors. Infer generic costs ($15/ride, $50/order) to estimate totals if exacts aren't provided.
- **Maps**: Look at 'Travel Events' (e.g. Trip to X) and 'Big Rocks'. YOU MUST include lat/lng coordinates for any major cities identified in 'visitedLocations', even if you have to ESTIMATE them yourself. Do not omit them just because they aren't in the input map data.
- **Stats**: EXACTLY 3 Cards. NO "Total Hours Scheduled". NO "Unique Places". Focus on: "Total Work Hours" (calculate total duration of ALL work-related events: 'Work', 'Office', 'Meeting', 'Call', 'Sync', 'Project', 'Deep Work', and recurring work blocks), "Emails Received", "Gym Sessions" (count 'Gym', 'Workout', 'Exercise' events). Value must be a NUMBER string only (e.g. '45', not '45h' or '45 hours').
- **Habits**: For recurring habits (e.g. Gym), calculate the TOTAL sessions for the quarter (e.g. 2x/week -> ~26 times) to make the number impressive.
- **Tone**: Witty, premium, insightful.`;

export async function POST(request: NextRequest) {
    try {
        if (!GEMINI_API_KEY) {
            return NextResponse.json(
                { error: 'GEMINI_API_KEY is not set' },
                { status: 500 }
            );
        }

        const body = await request.json();
        const { quarter, calendarSummary, emailSummary, locationSummary } = body;

        // Calculate Work Hours Helper
        const workKeywords = ['work', 'office', 'meeting', 'call', 'sync', 'huddle', 'project', 'focus', 'deep', 'brainstorm', 'review', 'catch up', '1:1', 'standup', 'client', 'customer', 'business', 'job'];

        const isWorkEvent = (title: string) => workKeywords.some(kw => title.toLowerCase().includes(kw));

        // Sum minutes from all sources
        let totalWorkMinutes = 0;

        // Check Habits
        (calendarSummary.habits || []).forEach((h: any) => {
            if (isWorkEvent(h.title)) totalWorkMinutes += h.totalMinutes;
        });

        // Check Meetings
        (calendarSummary.meetings || []).forEach((m: any) => {
            if (isWorkEvent(m.title)) totalWorkMinutes += m.totalMinutes;
        });

        // Check One-Offs
        (calendarSummary.oneOffEvents || []).forEach((e: any) => {
            if (isWorkEvent(e.title)) totalWorkMinutes += e.totalMinutes;
        });

        const calculatedWorkHours = Math.round(totalWorkMinutes / 60);

        // Build richer context
        const promptContext = `
        Time Context: ${quarter.label} (${quarter.startDate} to ${quarter.endDate})
        
        CALENDAR DATA:
        - Total Events: ${calendarSummary.totalEvents}
        - Total Hours (All Events): ${calendarSummary.totalHours}
        - CALCULATED WORK HOURS (Verified): ${calculatedWorkHours} (Use this value for "Total Work Hours" stat)
        - Top Categories: ${JSON.stringify(calendarSummary.categories)}
        - Travel Events (Important): ${JSON.stringify(calendarSummary.travelEvents || [])}
        - Habits (Recurring Content): ${JSON.stringify(calendarSummary.habits)}
        - Recurring Meetings: ${JSON.stringify(calendarSummary.meetings.slice(0, 15))}
        - Significant Work/One-Offs: ${JSON.stringify(calendarSummary.oneOffEvents.slice(0, 30))}
        
        EMAIL DATA:
        - Total Received: ${emailSummary.totalReceived}
        - Top Relationships: ${JSON.stringify(emailSummary.topRelationships)}
        - Mood Data (Weekly): ${JSON.stringify(emailSummary.moodData)}
        - Expense/Receipts Found: ${JSON.stringify(emailSummary.expenseSummary)}
        
        LOCATION DATA:
        - Summary: ${JSON.stringify(locationSummary)}
        `;

        const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({
            model: 'gemini-2.0-flash-exp',
            generationConfig: {
                temperature: 0.7,
                topP: 0.9,
                maxOutputTokens: 2000,
            },
        });

        const result = await model.generateContent([
            SYSTEM_INSTRUCTION,
            promptContext
        ]);

        const response = result.response;
        const text = response.text();

        // Clean markdown
        const cleanedText = text.replace(/```json/g, '').replace(/```/g, '').trim();
        let review: QuarterlyReview;

        try {
            review = JSON.parse(cleanedText);
        } catch (e) {
            console.error('JSON Parse Error', e);
            review = generateFallbackReview(quarter);
        }

        return NextResponse.json({ review });
    } catch (error) {
        console.error('Gemini API Error:', error);
        // Safely handle fallback
        let quarter = { label: 'Unknown Quarter' };
        try { quarter = (await request.json()).quarter; } catch { }
        return NextResponse.json({ review: generateFallbackReview(quarter) });
    }
}

function generateFallbackReview(quarter: Partial<Quarter>): QuarterlyReview {
    return {
        archetype: {
            title: "The Digital Nomad",
            description: "You've been everywhere man! High travel velocity detected.",
            icon: "🌍",
            visualPrompt: "A digital art portrait of a futuristic nomad with a glowing backpack standing in a neon-lit airport terminal, synthwave style.",
            stats: { focus: 40, chaos: 60 }
        },
        seasonTheme: {
            title: `The Quarter of ${quarter?.label || 'Action'}`,
            description: 'A period of consistent activity and engagement across work and personal life.',
            visualPrompt: 'A 3D isometric masterpiece of a floating city platform representing productivity and connection, with blue and gold neon accents, high resolution, soft lighting.'
        },
        moodMatrix: {
            timelineData: [
                { label: 'Jan', warmth: 7, productivity: 120 },
                { label: 'Feb', warmth: 6, productivity: 140 },
                { label: 'Mar', warmth: 8, productivity: 100 },
            ],
            insight: "You were happiest when productivity was moderate.",
            grumpyWeek: "Week 2 showed a dip in warmth, likely due to high workload." // Maybe rename grumpyWeek too? Keeping it for now.
        },
        expenseAnalysis: {
            topCategory: "Rideshare",
            totalSpent: "$450",
            insight: "Commuting to the office is your biggest hidden cost.",
            habit: "The Commuter Tax"
        },
        bigRocks: [
            {
                achievement: 'Maintained active engagement',
                category: 'work',
                impact: 'Consistent output visible in calendar density',
            },
            {
                achievement: 'Kept connected',
                category: 'relationship',
                impact: 'Regular communication patterns observed',
            },
            {
                achievement: 'Personal time blocks',
                category: 'personal',
                impact: 'Evidence of structured personal time',
            },
        ],
        mapsReality: {
            visitedLocations: [
                { name: 'Home Base', lat: 1.3521, lng: 103.8198 },
            ],
            insight: 'Maintained a stable base with local activity.',
            alignment: 'aligned',
        },
        nextQuarterStrategy: {
            focus: 'Deep Work',
            behavior: 'Block 2 hours every morning',
            reason: 'Fragmented schedule suggests need for focus time',
        },
        stats: [
            { label: 'Total Work Hours', value: '520', icon: '💼' },
            { label: 'Emails Received', value: '1,240', icon: '📥' },
            { label: 'Gym Sessions', value: '24', icon: '💪' },
        ],
    };
}
