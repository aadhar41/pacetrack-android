import { ACTIVITY_TYPES } from '../db/database';

/**
 * Build last 7 days dataset (distance in km, duration in mins, count)
 */
export function buildLast7DaysSeries(activities) {
  const days = [];
  const today = new Date();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = d.toISOString().split('T')[0];
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });

    const dayActs = activities.filter((a) => a.activityDate === iso);
    const distanceKm = Number(
      (dayActs.reduce((sum, a) => sum + (a.distanceMeters || 0), 0) / 1000).toFixed(2)
    );
    const durationMins = Math.round(
      dayActs.reduce((sum, a) => sum + (a.durationSeconds || 0), 0) / 60
    );

    days.push({
      date: iso,
      day: label,
      distanceKm,
      durationMins,
      sessions: dayActs.length,
    });
  }
  return days;
}

/**
 * Build cumulative trend series for distance-based workouts (chronological)
 */
export function buildDistanceTrendSeries(activities) {
  return [...activities]
    .filter((a) => a.distanceMeters && a.distanceMeters > 0)
    .sort((a, b) => a.activityDate.localeCompare(b.activityDate))
    .slice(-12)
    .map((a) => ({
      date: a.activityDate.slice(5), // MM-DD
      distanceKm: Number((a.distanceMeters / 1000).toFixed(2)),
      speedKmh: a.speedKmh || 0,
      type: ACTIVITY_TYPES[a.type]?.label || a.type,
    }));
}

/**
 * Build breakdown by activity type for charts and cards
 */
export function buildActivityBreakdown(activities) {
  const hexMap = {
    walking: '#34d399',
    running: '#fb923c',
    hiking: '#fbbf24',
    physiotherapy: '#22d3ee',
    stair_stepper: '#c084fc',
    swimming: '#60a5fa',
  };

  return Object.entries(ACTIVITY_TYPES).map(([key, meta]) => {
    const items = activities.filter((a) => a.type === key);
    const distanceKm = Number(
      (items.reduce((acc, a) => acc + (a.distanceMeters || 0), 0) / 1000).toFixed(2)
    );
    const durationMins = Math.round(
      items.reduce((acc, a) => acc + (a.durationSeconds || 0), 0) / 60
    );
    return {
      key,
      name: meta.label,
      colorClass: meta.color,
      hex: hexMap[key] || '#34d399',
      sessions: items.length,
      distanceKm,
      durationMins,
    };
  });
}
