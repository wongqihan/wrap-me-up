import { Quarter } from '@/types';

/**
 * Get the previous quarter based on a given date
 * e.g., if today is Dec 14, returns Q3 (Sept 1 - Nov 30)
 */
export function getPreviousQuarter(date: Date = new Date()): Quarter {
    const month = date.getMonth(); // 0-11
    const year = date.getFullYear();

    // Determine current quarter (1-4)
    const currentQuarter = Math.floor(month / 3) + 1;

    // Get previous quarter
    let prevQuarter = currentQuarter - 1;
    let prevYear = year;

    if (prevQuarter === 0) {
        prevQuarter = 4;
        prevYear = year - 1;
    }

    return getQuarter(prevYear, prevQuarter as 1 | 2 | 3 | 4);
}

/**
 * Get a specific quarter's date range
 */
export function getQuarter(year: number, quarter: 1 | 2 | 3 | 4): Quarter {
    const quarterStartMonths = {
        1: 0,  // Jan
        2: 3,  // Apr
        3: 6,  // Jul
        4: 9,  // Oct
    };

    const quarterEndMonths = {
        1: 2,  // Mar
        2: 5,  // Jun
        3: 8,  // Sep
        4: 11, // Dec
    };

    const quarterLabels = {
        1: 'Q1 (Jan - Mar)',
        2: 'Q2 (Apr - Jun)',
        3: 'Q3 (Jul - Sep)',
        4: 'Q4 (Oct - Dec)',
    };

    const startDate = new Date(year, quarterStartMonths[quarter], 1, 0, 0, 0, 0);
    const endMonth = quarterEndMonths[quarter];
    const endDay = new Date(year, endMonth + 1, 0).getDate(); // Last day of the month
    const endDate = new Date(year, endMonth, endDay, 23, 59, 59, 999);

    return {
        year,
        quarter,
        startDate,
        endDate,
        label: `${year} ${quarterLabels[quarter]}`,
    };
}

/**
 * Get all quarters for the last 2 years (for dropdown selection)
 */
export function getAvailableQuarters(): Quarter[] {
    const quarters: Quarter[] = [];
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();
    const currentQuarter = Math.floor(currentMonth / 3) + 1;

    // Go back 2 years
    for (let year = currentYear; year >= currentYear - 2; year--) {
        const maxQuarter = year === currentYear ? currentQuarter - 1 : 4;
        for (let q = maxQuarter; q >= 1; q--) {
            if (year === currentYear - 2 && q < currentQuarter) continue;
            quarters.push(getQuarter(year, q as 1 | 2 | 3 | 4));
        }
    }

    return quarters.filter(q => q.endDate < today);
}

/**
 * Format a date range for display
 */
export function formatDateRange(start: Date, end: Date): string {
    const options: Intl.DateTimeFormatOptions = {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    };
    return `${start.toLocaleDateString('en-US', options)} - ${end.toLocaleDateString('en-US', options)}`;
}

/**
 * Get the number of days in a quarter
 */
export function getQuarterDays(quarter: Quarter): number {
    const diffTime = Math.abs(quarter.endDate.getTime() - quarter.startDate.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Get month name from date
 */
export function getMonthName(date: Date): string {
    return date.toLocaleDateString('en-US', { month: 'long' });
}

/**
 * Group dates by month
 */
export function groupByMonth<T extends { date: Date }>(items: T[]): Map<string, T[]> {
    const grouped = new Map<string, T[]>();

    items.forEach(item => {
        const monthKey = `${item.date.getFullYear()}-${item.date.getMonth()}`;
        if (!grouped.has(monthKey)) {
            grouped.set(monthKey, []);
        }
        grouped.get(monthKey)!.push(item);
    });

    return grouped;
}

/**
 * Calculate duration in minutes between two dates
 */
export function getDurationMinutes(start: Date, end: Date): number {
    return Math.round((end.getTime() - start.getTime()) / (1000 * 60));
}

/**
 * Format minutes to human-readable duration
 */
export function formatDuration(minutes: number): string {
    if (minutes < 60) {
        return `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    if (remainingMinutes === 0) {
        return `${hours}h`;
    }
    return `${hours}h ${remainingMinutes}m`;
}

/**
 * Format hours for display
 */
export function formatHours(minutes: number): string {
    const hours = Math.round(minutes / 60);
    return `${hours} hours`;
}
