import { ACTIVITY_TYPES } from '../db/database';
import { computeCadenceSpm } from './metrics';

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
    const steps = dayActs.reduce((sum, a) => sum + (a.steps || 0), 0);

    days.push({
      date: iso,
      day: label,
      distanceKm,
      durationMins,
      steps,
      sessions: dayActs.length,
    });
  }
  return days;
}

export function buildDistanceTrendSeries(activities) {
  return [...activities]
    .filter((a) => a.distanceMeters && a.distanceMeters > 0)
    .sort((a, b) => a.activityDate.localeCompare(b.activityDate))
    .slice(-12)
    .map((a) => ({
      date: a.activityDate.slice(5),
      distanceKm: Number((a.distanceMeters / 1000).toFixed(2)),
      speedKmh: a.speedKmh || 0,
      paceMins: a.paceSecondsPerKm ? Number((a.paceSecondsPerKm / 60).toFixed(2)) : 0,
      cadenceSpm: computeCadenceSpm(a.steps, a.durationSeconds) || 0,
      type: ACTIVITY_TYPES[a.type]?.label || a.type,
    }));
}

export function buildEffortAndDurationSeries(activities) {
  return [...activities]
    .sort((a, b) => a.activityDate.localeCompare(b.activityDate))
    .slice(-10)
    .map((a) => ({
      date: a.activityDate.slice(5),
      durationMins: Math.round((a.durationSeconds || 0) / 60),
      effort: a.perceivedEffort || 0,
      steps: a.steps || 0,
      type: ACTIVITY_TYPES[a.type]?.label || a.type,
    }));
}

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
    const totalSteps = items.reduce((acc, a) => acc + (a.steps || 0), 0);

    return {
      key,
      name: meta.label,
      colorClass: meta.color,
      hex: hexMap[key] || '#34d399',
      sessions: items.length,
      distanceKm,
      durationMins,
      totalSteps,
    };
  });
}
