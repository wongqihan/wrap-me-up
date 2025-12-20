# Wrap Me Up 🎁
### Your Quarterly Life Wrap Up

Wrap Me Up is a personal analytics dashboard that helps you perform a "Quarterly Life Review" by aggregating your digital footprint—calendar events, emails, and location history—into a gamified, insightful report.

Think of it as "Spotify Wrapped" but for your actual life.

## Features

-   **📅 Time Analysis**: Categorizes 90 days of calendar data into Habits, Meetings, and One-off events.
-   **💌 Relationship Velocity**: Analyzes Gmail metadata to see who you're "Keeping it Warm" with versus who you're "Drifting" from.
-   **🗺️ Location Intelligence**: Visualizes where you spend your time (Home vs. Office vs. Third Places) on a map.
-   **🎭 Mood Matrix**: Infers weekly mood patterns from email sentiment and subject lines.
-   **🧾 Expense Habits**: Identifies your "Expensive Habit" based on receipt patterns in Gmail.
-   **🧠 AI Life Coach**: Uses Google's Gemini 2.0 Pro to synthesize all this data into a strategic life review, complete with a "Season Theme" and "Next Quarter Strategy".

## Getting Started

### Prerequisites

1.  **Node.js**: v18 or higher.
2.  **Google Cloud Project**: You need a project with the following APIs enabled:
    -   Google Calendar API
    -   Gmail API
    -   Google Places API (New) / Places API (Legacy)
    -   Generative Language API (Gemini)
3.  **Gemini API Key**: Get one from [Google AI Studio](https://aistudio.google.com/).

### Installation

1.  Clone the repository:
    ```bash
    git clone https://github.com/wongqihan/wrap-me-up.git
    cd wrap-me-up
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

3.  Set up environment variables:
    -   Copy `.env.example` to `.env.local`:
        ```bash
        cp .env.example .env.local
        ```
    -   Fill in your API keys in `.env.local`.

4.  Run the development server:
    ```bash
    npm run dev
    ```

5.  Open [http://localhost:3000](http://localhost:3000) with your browser.

## Architecture

```mermaid
graph TD
    User([🎅 User]) -->|Login| OAuth[Google OAuth 2.0]
    User -->|View Report| UI[Next.js Frontend]
    
    subgraph "Data Aggregation Layer"
        OAuth -->|Access Token| GCloud[Google Cloud APIs]
        GCloud -->|Events| Cal[Calendar API]
        GCloud -->|Emails| Mail[Gmail API]
        GCloud -->|Places| Maps[Places API]
    end
    
    subgraph "Intelligence Layer"
        Cal & Mail & Maps -->|Raw Data| Preproc[Data Normalizer]
        Preproc -->|Structured Context| AI["Gemini 2.0 Pro"]
        AI -->|Quarterly Review| Insights[Strategic Insights]
        AI -->|Sentiment Analysis| Mood[Mood Matrix]
    end
    
    subgraph "Visualization Layer"
        UI -->|Render| Leaflet[React Leaflet Map]
        UI -->|Render| Charts[CSS Glassmorphism Cards]
        Insights & Mood --> UI
    end
```

-   **Framework**: Next.js 15 (App Router)
-   **Styling**: Vanilla CSS Modules (Glassmorphism design)
-   **AI**: Gemini 2.0 Pro (Text) & Imagen 3/4 (Visuals)
-   **Maps**: React Leaflet + OpenStreetMap
-   **Auth**: Custom Google OAuth 2.0 implementation (Scope: Calendar Readonly, Gmail Readonly)

## Privacy

This application runs locally or on your own deployment. Your personal data (emails, calendar) is processed in-memory and sent *only* to the Gemini API for summarization. Data is not stored efficiently in any persistent database by default to ensure privacy, though some caching (maps) exists in `.cache`.

## License

MIT
