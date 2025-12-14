'use client';

import { useState, useEffect, useCallback } from 'react';
import { getAvailableQuarters, formatDateRange } from '@/lib/quarters';
import type { Quarter, QuarterlyReview, QuarterlyData } from '@/types';
import styles from './page.module.css';
import dynamic from 'next/dynamic';

const LocationMap = dynamic(() => import('@/components/LocationMap'), { ssr: false });
// import ArchetypeCard from '@/components/ArchetypeCard';

type ViewState = 'landing' | 'loading' | 'report';
type AuthState = 'checking' | 'unauthenticated' | 'authenticated';

export default function Home() {
    const [viewState, setViewState] = useState<ViewState>('landing');
    const [authState, setAuthState] = useState<AuthState>('checking');
    const [selectedQuarter, setSelectedQuarter] = useState<Quarter | null>(null);
    const [availableQuarters, setAvailableQuarters] = useState<Quarter[]>([]);
    const [review, setReview] = useState<QuarterlyReview | null>(null);
    const [rawData, setRawData] = useState<QuarterlyData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loadingStage, setLoadingStage] = useState<string>('');
    const [seasonVisual, setSeasonVisual] = useState<string | null>(null);
    const [isSeasonLoading, setIsSeasonLoading] = useState(false);

    useEffect(() => {
        const quarters = getAvailableQuarters();
        setAvailableQuarters(quarters);
        if (quarters.length > 0) {
            setSelectedQuarter(quarters[0]);
        }
        checkAuth();
    }, []);

    const checkAuth = async () => {
        try {
            const res = await fetch('/api/auth/status');
            const data = await res.json();
            setAuthState(data.authenticated ? 'authenticated' : 'unauthenticated');
        } catch {
            setAuthState('unauthenticated');
        }
    };

    const handleAuth = () => {
        window.location.href = '/api/auth/google';
    };

    const generateReview = useCallback(async () => {
        if (!selectedQuarter) return;

        setViewState('loading');
        setError(null);

        try {
            // Stage 1: Fetch Calendar
            setLoadingStage('Fetching calendar events...');
            const calendarRes = await fetch('/api/calendar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    startDate: selectedQuarter.startDate.toISOString(),
                    endDate: selectedQuarter.endDate.toISOString(),
                }),
            });
            if (!calendarRes.ok) throw new Error('Failed to fetch calendar');
            const calendarData = await calendarRes.json();

            // Stage 2: Fetch Emails
            setLoadingStage('Analyzing email patterns & receipts...');
            const emailRes = await fetch('/api/gmail', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    startDate: selectedQuarter.startDate.toISOString(),
                    endDate: selectedQuarter.endDate.toISOString(),
                }),
            });
            if (!emailRes.ok) throw new Error('Failed to fetch emails');
            const emailData = await emailRes.json();

            // Stage 3: Fetch Maps (if available)
            setLoadingStage('Processing location data...');
            let mapsData = null;
            try {
                const mapsRes = await fetch('/api/maps', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        locations: [
                            ...calendarData.locations || [],
                        ],
                    }),
                });
                if (mapsRes.ok) {
                    mapsData = await mapsRes.json();
                }
            } catch (e) {
                console.log('Maps data not available', e);
            }

            // Stage 4: Generate Review with Gemini
            setLoadingStage('Consulting your AI life coach...');
            const reviewRes = await fetch('/api/review', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    quarter: selectedQuarter,
                    calendarSummary: calendarData.summary,
                    emailSummary: emailData.summary,
                    locationSummary: mapsData?.summary || null,
                }),
            });
            if (!reviewRes.ok) throw new Error('Failed to generate review');
            const reviewData = await reviewRes.json();

            setReview(reviewData.review);
            setRawData({
                quarter: selectedQuarter,
                calendarSummary: calendarData.summary,
                emailSummary: emailData.summary,
                locationSummary: mapsData?.summary || {
                    uniquePlaces: 0,
                    categories: [],
                    topLocations: [],
                },
            });

            // Trigger Season Visual Generation (renamed from Avatar Generation)
            if (reviewData.review.seasonTheme?.visualPrompt) { // Changed from archetype to seasonTheme
                setIsSeasonLoading(true); // Renamed from setIsAvatarLoading
                setSeasonVisual(null); // Renamed from setAvatarImage
                fetch('/api/generate-avatar', { // API endpoint remains the same for now
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt: reviewData.review.seasonTheme.visualPrompt }), // Changed from archetype to seasonTheme
                })
                    .then(res => res.json())
                    .then(data => {
                        if (data.image) setSeasonVisual(data.image); // Renamed from setAvatarImage
                    })
                    .catch(e => console.error('Season visual gen error', e)) // Updated error message
                    .finally(() => setIsSeasonLoading(false)); // Renamed from setIsAvatarLoading
            } else {
                setSeasonVisual(null); // Renamed from setAvatarImage
                setIsSeasonLoading(false); // Renamed from setIsAvatarLoading
            }

            setViewState('report');
        } catch (err) {
            console.error('Error generating review:', err);
            setError(err instanceof Error ? err.message : 'An error occurred');
            setViewState('landing');
        }
    }, [selectedQuarter]);

    if (viewState === 'loading') {
        return <LoadingView stage={loadingStage} quarter={selectedQuarter} />;
    }

    if (viewState === 'report' && review && rawData) {
        return (
            <ReportView
                review={review}
                data={rawData}
                seasonVisual={seasonVisual} // Renamed from avatarImage
                isSeasonLoading={isSeasonLoading} // Renamed from isAvatarLoading
                onBack={() => setViewState('landing')}
            />
        );
    }

    return (
        <div className={styles.landing}>
            <div className={styles.heroGlow} />
            <div className={styles.container}>
                <header className={styles.header}>
                    <div className={styles.logo}>
                        <span className={styles.logoIcon}>🎁</span>
                        <span className={styles.logoText}>Wrap me up</span>
                    </div>
                </header>

                <main className={styles.hero}>
                    <div className={styles.heroContent}>
                        <h1 className={styles.heroTitle}>
                            Your <span className="text-gradient">Quarterly</span>
                            <br />Life Wrap Up
                        </h1>
                        <p className={styles.heroSubtitle}>
                            Aggregate 90 days of your digital footprint to uncover
                            life trends, relationship health, and personal growth patterns.
                        </p>

                        {authState === 'checking' && (
                            <div className={styles.authLoading}>
                                <div className="skeleton" style={{ width: 200, height: 50 }} />
                            </div>
                        )}

                        {authState === 'unauthenticated' && (
                            <button
                                className={`btn btn-primary btn-large ${styles.authBtn}`}
                                onClick={handleAuth}
                            >
                                <GoogleIcon />
                                Connect with Google
                            </button>
                        )}

                        {authState === 'authenticated' && (
                            <div className={styles.selectSection}>
                                <label className={styles.selectLabel}>
                                    Select Quarter to Review
                                </label>
                                <div className={styles.selectWrapper}>
                                    <select
                                        className="select"
                                        value={selectedQuarter?.label || ''}
                                        onChange={(e) => {
                                            const q = availableQuarters.find(
                                                (q) => q.label === e.target.value
                                            );
                                            setSelectedQuarter(q || null);
                                        }}
                                    >
                                        {availableQuarters.map((q) => (
                                            <option key={q.label} value={q.label}>
                                                {q.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                {selectedQuarter && (
                                    <p className={styles.dateRange}>
                                        {formatDateRange(selectedQuarter.startDate, selectedQuarter.endDate)}
                                    </p>
                                )}
                                <button
                                    className={`btn btn-primary btn-large ${styles.generateBtn}`}
                                    onClick={generateReview}
                                    disabled={!selectedQuarter}
                                >
                                    <SparkleIcon />
                                    Generate Life Review
                                </button>
                            </div>
                        )}

                        {error && (
                            <div className={styles.error}>
                                <span>⚠️</span> {error}
                            </div>
                        )}
                    </div>

                    <div className={styles.features}>
                        <FeatureCard
                            icon="📅"
                            title="Time Analysis"
                            description="90 days of calendar events, grouped by habits and one-offs"
                        />
                        <FeatureCard
                            icon="📧"
                            title="Relationship Velocity"
                            description="Who you invested in and who you drifted from"
                        />
                        <FeatureCard
                            icon="📍"
                            title="Location Intelligence"
                            description="Work vs life balance through location patterns"
                        />
                    </div>
                </main>
            </div>
        </div>
    );
}

function ReportView({
    review,
    data,
    seasonVisual, // Renamed from avatarImage
    isSeasonLoading, // Renamed from isAvatarLoading
    onBack,
}: {
    review: QuarterlyReview;
    data: QuarterlyData;
    seasonVisual: string | null; // Renamed from avatarImage
    isSeasonLoading: boolean; // Renamed from isAvatarLoading
    onBack: () => void;
}) {


    const getCategoryBadge = (category: string) => {
        switch (category.toLowerCase()) {
            case 'career': return 'badge-primary';
            case 'personal growth': return 'badge-info';
            case 'relationships': return 'badge-success';
            case 'health': return 'badge-warning';
            case 'finance': return 'badge-error';
            default: return 'badge-secondary';
        }
    };

    const getAlignmentBadge = (alignment: string) => {
        switch (alignment.toLowerCase()) {
            case 'aligned': return 'badge-success';
            case 'misaligned': return 'badge-error';
            default: return 'badge-info';
        }
    };

    return (
        <div className={styles.reportView}>
            <header className={styles.reportHeader}>
                <button className="btn btn-ghost" onClick={onBack}>
                    ← Back
                </button>
                <div className={styles.reportQuarter}>
                    <span className="badge">{data.quarter.label}</span>
                </div>
            </header>

            <main className={styles.reportContent}>
                {/* 1. SEASON THEME (Updated with Visual) */}
                <section className={`${styles.seasonSection} animate-fade-in`} style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
                    <div style={{ flex: 1 }}>
                        <span className={styles.seasonLabel}>The Season Theme</span>
                        <h1 className={styles.seasonTitle}>{review.seasonTheme.title}</h1>
                        <p className={styles.seasonDesc}>{review.seasonTheme.description}</p>
                    </div>
                    {/* Visual Prompt Image */}
                    <div className="card" style={{ width: '300px', height: '300px', flexShrink: 0, padding: 0, overflow: 'hidden', background: '#000', borderRadius: '24px', position: 'relative' }}>
                        {isSeasonLoading ? (
                            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.5)' }}>
                                <div className="spinner" style={{ width: 30, height: 30, border: '2px solid rgba(255,255,255,0.2)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                            </div>
                        ) : seasonVisual ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={seasonVisual} alt="Season Visualization" crossOrigin="anonymous" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                            <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #111 0%, #222 100%)' }} />
                        )}
                    </div>
                </section>

                {/* 2. ARCHETYPE CARD - REMOVED */}

                {/* 3. STATS (Limit to 3) */}
                <section className={styles.statsSection}>
                    <div className={`${styles.statsGrid} grid grid-3`}>
                        {review.stats.slice(0, 3).map((stat, i) => (
                            <div
                                key={stat.label}
                                className={`card card-gradient ${styles.statCard}`}
                                style={{ animationDelay: `${i * 100}ms` }}
                            >
                                <span className={styles.statIcon}>{stat.icon}</span>
                                <div className="stat-value">{stat.value}</div>
                                <div className="stat-label">{stat.label}</div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 3. RELATIONSHIP VELOCITY */}
                <section className={styles.mapsSection}>
                    <h2 className={styles.sectionTitle}>
                        <span>💌</span> Relationship Velocity
                    </h2>
                    <div className="grid grid-2" style={{ gap: '1rem' }}>
                        {/* Top Relationships */}
                        <div className="card card-glass" style={{ padding: '1.5rem' }}>
                            <h3 style={{ fontSize: '1.2rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span>🔥</span> Keeping it Warm
                            </h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                                {(data.emailSummary.topRelationships || []).slice(0, 3).map((rel, i) => (
                                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <div style={{ width: '32px', height: '32px', background: 'rgba(255,255,255,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                {rel.contact.charAt(0).toUpperCase()}
                                            </div>
                                            <span style={{ fontWeight: 500 }}>{rel.contact.split('@')[0]}</span>
                                        </div>
                                        <span className="badge badge-success">{rel.emailCount}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Drifted Relationships */}
                        <div className="card card-glass" style={{ padding: '1.5rem' }}>
                            <h3 style={{ fontSize: '1.2rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span>🧊</span> Needs Reconnection
                            </h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                                {(data.emailSummary.driftedRelationships || []).slice(0, 3).map((rel, i) => (
                                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <div style={{ width: '32px', height: '32px', background: 'rgba(255,255,255,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                {rel.contact.charAt(0).toUpperCase()}
                                            </div>
                                            <span style={{ fontWeight: 500 }}>{rel.contact.split('@')[0]}</span>
                                        </div>
                                        <span className="badge badge-warning">Quiet</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                {/* 4. MOOD MATRIX */}
                {review.moodMatrix && (
                    <section className={styles.mapsSection}>
                        <h2 className={styles.sectionTitle}>
                            <span>🎭</span> The Mood Matrix
                        </h2>
                        <div className={`card card-glass`} style={{ padding: '2rem' }}>
                            <div style={{ height: '200px', width: '100%', marginBottom: '1rem' }}>
                                <MoodChart data={review.moodMatrix.timelineData || []} />
                            </div>
                            <p className={styles.mapsInsight}>{review.moodMatrix.insight}</p>
                            <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(255,50,50,0.1)', borderRadius: '8px' }}>
                                <strong>Grumpy Week Alert:</strong> {review.moodMatrix.grumpyWeek}
                            </div>
                        </div>
                    </section>
                )}

                {/* 5. EXPENSIVE HABIT */}
                {review.expenseAnalysis && (
                    <section className={styles.mapsSection}>
                        <h2 className={styles.sectionTitle}>
                            <span>💸</span> The Expensive Habit
                        </h2>
                        <div className="card card-gradient" style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
                            <div style={{ fontSize: '3rem', background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '50%' }}>🧾</div>
                            <div>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                                    <h3 style={{ fontSize: '1.5rem', margin: 0 }}>{review.expenseAnalysis.habit}</h3>
                                    <span className="badge badge-warning">{review.expenseAnalysis.totalSpent}</span>
                                </div>
                                <p style={{ marginTop: '0.5rem', opacity: 0.9 }}>{review.expenseAnalysis.insight}</p>
                                <p style={{ fontSize: '0.9rem', opacity: 0.7, marginTop: '0.5rem' }}>Top Category: {review.expenseAnalysis.topCategory}</p>
                            </div>
                        </div>
                    </section>
                )}

                {/* 6. BIG ROCKS */}
                <section className={styles.rocksSection}>
                    <h2 className={styles.sectionTitle}>
                        <span>🪨</span> The Big Rocks
                    </h2>
                    <p className={styles.sectionSubtitle}>
                        Major achievements that moved the needle this quarter
                    </p>
                    <div className={`grid grid-3 ${styles.rocksGrid}`}>
                        {review.bigRocks.map((rock, i) => (
                            <div
                                key={i}
                                className={`card ${styles.rockCard}`}
                                style={{ animationDelay: `${i * 100}ms` }}
                            >
                                <span className={`badge ${getCategoryBadge(rock.category)}`}>
                                    {rock.category}
                                </span>
                                <h3 className={styles.rockTitle}>{rock.achievement}</h3>
                                <p className={styles.rockImpact}>{rock.impact}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 7. MAPS REALITY */}
                <section className={styles.mapsSection}>
                    <h2 className={styles.sectionTitle}>
                        <span>🗺️</span> Where You&apos;ve Been
                    </h2>
                    <div className={`card card-glass ${styles.mapsCard}`}>
                        <div style={{ marginBottom: '2rem' }}>
                            <LocationMap locations={review.mapsReality.visitedLocations || []} />
                        </div>
                        <p className={styles.mapsInsight}>{review.mapsReality.insight}</p>
                        <span className={`badge ${getAlignmentBadge(review.mapsReality.alignment)}`}>
                            {review.mapsReality.alignment === 'aligned' ? '✓ Aligned with goals' :
                                review.mapsReality.alignment === 'misaligned' ? '⚠ Needs attention' :
                                    '→ Neutral'}
                        </span>
                    </div>
                </section>

                {/* 8. NEXT STRATEGY */}
                <section className={styles.strategySection}>
                    <h2 className={styles.sectionTitle}>
                        <span>🎯</span> Next Quarter Strategy
                    </h2>
                    <div className={`card card-gradient ${styles.strategyCard}`}>
                        <div className={styles.strategyFocus}>
                            <span className={styles.strategyLabel}>One Behavior to Change</span>
                            <h3 className={styles.strategyTitle}>{review.nextQuarterStrategy.behavior}</h3>
                        </div>
                        <div className={styles.strategyDetails}>
                            <div className={styles.strategyItem}>
                                <span className={styles.strategyIcon}>🔍</span>
                                <div>
                                    <strong>Focus Area</strong>
                                    <p>{review.nextQuarterStrategy.focus}</p>
                                </div>
                            </div>
                            <div className={styles.strategyItem}>
                                <span className={styles.strategyIcon}>💡</span>
                                <div>
                                    <strong>Why This Matters</strong>
                                    <p>{review.nextQuarterStrategy.reason}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <footer className={styles.reportFooter}>
                <p>Generated by Wrap me up • Your AI Life Coach</p>
            </footer>
        </div>
    );
}

function MoodChart({ data }: { data: { label: string; warmth: number }[] }) {
    if (!data || data.length === 0) return null;

    // Normalize data (0-10 scale usually)
    const height = 150;
    const width = 600; // Virtual width for SVG coordinate space
    const maxVal = 10;
    const padding = 20;

    // Calculate dynamic thresholds based on User's data range
    // This ensures we show "Relative Highs and Lows" instead of judging against an arbitrary absolute bar
    const values = data.map(d => d.warmth);
    const minWarmth = Math.min(...values);
    const maxWarmth = Math.max(...values);
    const spread = maxWarmth - minWarmth;

    const getPointColor = (score: number) => {
        // If the mood line is basically flat (little variation), show as Neutral (Yellow)
        if (spread < 0.5) return '#FFC107';

        // Otherwise, color by relative position in the range
        const t = (score - minWarmth) / spread;
        if (t >= 0.66) return '#4CAF50'; // Top 33% of your range (Green)
        if (t >= 0.33) return '#FFC107'; // Middle 33% (Yellow)
        return '#FF5252';                // Bottom 33% (Red)
    };

    return (
        <svg viewBox={`0 0 ${width} ${height + padding}`} width="100%" height="100%" style={{ overflow: 'visible' }}>
            {/* Grid lines */}
            <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="rgba(255,255,255,0.1)" strokeDasharray="4" vectorEffect="non-scaling-stroke" />

            {/* The Line */}
            <polyline
                points={data.map((d, i) => {
                    const x = (i / (data.length - 1)) * width;
                    const y = height - ((d.warmth / maxVal) * height);
                    return `${x},${y}`;
                }).join(' ')}
                fill="none"
                stroke="#FFD700"
                strokeWidth="2"
                strokeOpacity="0.5"
            />

            {/* Points & Labels */}
            {data.map((d, i) => {
                const x = (i / (data.length - 1)) * width;
                const y = height - ((d.warmth / maxVal) * height);
                const color = getPointColor(d.warmth);

                return (
                    <g key={i}>
                        <circle cx={x} cy={y} r="6" fill={color} stroke="#000" strokeWidth="2">
                            <title>{d.label}: {d.warmth}/10</title>
                        </circle>
                        {/* X-Axis Label */}
                        <text
                            x={x}
                            y={height + 20}
                            fill="rgba(255,255,255,0.6)"
                            fontSize="12"
                            textAnchor="middle"
                        >
                            {d.label}
                        </text>
                    </g>
                );
            })}
        </svg>
    );
}

function FeatureCard({ icon, title, description }: {
    icon: string;
    title: string;
    description: string;
}) {
    return (
        <div className={`card card-glass ${styles.featureCard}`}>
            <span className={styles.featureIcon}>{icon}</span>
            <h3 className={styles.featureTitle}>{title}</h3>
            <p className={styles.featureDesc}>{description}</p>
        </div>
    );
}

function LoadingView({ stage, quarter }: { stage: string; quarter: Quarter | null }) {
    return (
        <div className={styles.loadingView}>
            <div className={styles.loadingContent}>
                <div className={`${styles.loadingOrb} animate-glow`} />
                <h2 className={styles.loadingTitle}>Analyzing Your Quarter</h2>
                {quarter && (
                    <p className={styles.loadingQuarter}>{quarter.label}</p>
                )}
                <div className={styles.loadingStage}>
                    <div className={`${styles.loadingDot} animate-pulse`} />
                    <span>{stage}</span>
                </div>
                <div className={styles.loadingBar}>
                    <div className={styles.loadingProgress} />
                </div>
            </div>
        </div>
    );
}



function GoogleIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
    );
}

function SparkleIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 0L14.59 9.41L24 12L14.59 14.59L12 24L9.41 14.59L0 12L9.41 9.41L12 0Z" />
        </svg>
    );
}
