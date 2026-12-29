import { calculateHaversineMeters } from './metrics';

export function buildSplits(points = [], durationSeconds = 0) {
  if (!Array.isArray(points) || points.length < 2) return [];
  let distance = 0;
  let elapsed = 0;
  let splitStart = 0;
  let lastKmTime = 0;
  const splits = [];
  let currentKm = 1;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const point = points[i];
    const delta = calculateHaversineMeters(prev.lat, prev.lng, point.lat, point.lng);
    const timeDelta = point.timestamp && prev.timestamp ? Math.max(0, (point.timestamp - prev.timestamp) / 1000) : 0;
    distance += delta;
    elapsed += timeDelta;
    if (distance >= currentKm * 1000) {
      const beforeDistance = distance - delta;
      const beforeElapsed = elapsed - timeDelta;
      const fraction = delta > 0 ? (currentKm * 1000 - beforeDistance) / delta : 1;
      const timeAtKm = beforeElapsed + Math.max(0, Math.min(1, fraction)) * timeDelta;
      const splitTime = timeAtKm - lastKmTime;
      splits.push({ km: currentKm, distanceMeters: currentKm * 1000 - splitStart, paceSecondsPerKm: splitTime > 0 ? Math.round(splitTime) : null, elevation: point.altitude ?? null });
      splitStart = currentKm * 1000;
      lastKmTime = timeAtKm;
      currentKm++;
    }
  }
  const remaining = distance - splitStart;
  if (remaining > 20) {
    const pace = durationSeconds > 0 ? Math.round((durationSeconds * remaining) / distance) : null;
    splits.push({ km: currentKm, distanceMeters: remaining, paceSecondsPerKm: pace, elevation: points.at(-1)?.altitude ?? null, partial: true });
  }
  return splits;
}

export function buildChartSeries(points = []) {
  if (!Array.isArray(points) || points.length < 2) return [];
  let distance = 0;
  return points.map((point, index) => {
    let paceSec = null;
    if (index > 0) {
      const prev = points[index - 1];
      const delta = calculateHaversineMeters(prev.lat, prev.lng, point.lat, point.lng);
      distance += delta;
      const seconds = point.timestamp && prev.timestamp ? (point.timestamp - prev.timestamp) / 1000 : 0;
      paceSec = delta > 0 && seconds > 0 ? Math.round(seconds / (delta / 1000)) : null;
    }
    return { distanceKm: Number((distance / 1000).toFixed(3)), elevation: Number(point.altitude) || 0, timestamp: point.timestamp, paceSec };
  });
}

export function buildLocalInsights(activities = [], currentActivity) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 14);
  const recent = activities.filter((a) => a.type === currentActivity?.type && a.id !== currentActivity?.id && a.activityDate && new Date(a.activityDate) >= cutoff);
  const avgPace = recent.length ? recent.reduce((sum, a) => sum + (a.paceSecondsPerKm || 0), 0) / recent.length : null;
  const currentPace = currentActivity?.paceSecondsPerKm || null;
  return { recentCount: recent.length, avgPace, deltaSeconds: currentPace && avgPace ? Math.round(currentPace - avgPace) : null };
}

export function buildBestEfforts(activities = []) {
  const result = { '1K': [], '5K': [], '10K': [] };
  const targets = { '1K': 1000, '5K': 5000, '10K': 10000 };
  Object.entries(targets).forEach(([label, meters]) => {
    result[label] = activities.filter((a) => a.distanceMeters >= 1000 && a.durationSeconds > 0)
      .map((a) => ({
        id: a.id || a.uuid,
        title: a.title,
        date: a.activityDate,
        timeSec: Math.round(
          a.durationSeconds * Math.pow(meters / a.distanceMeters, 1.06)
        ),
      }))
      .sort((a, b) => a.timeSec - b.timeSec).slice(0, 3);
  });
  return result;
}

export function predict5K(activities = []) {
  const candidates = activities.filter((a) => a.distanceMeters >= 1000 && a.durationSeconds > 0)
    .sort((a, b) => (b.activityDate || '').localeCompare(a.activityDate || '')).slice(0, 5);
  if (!candidates.length) return null;
  const predictions = candidates.map((activity) =>
    Math.round(
      activity.durationSeconds *
        Math.pow(5000 / activity.distanceMeters, 1.06)
    )
  );
  return Math.round(
    predictions.reduce((sum, prediction) => sum + prediction, 0) /
      predictions.length
  );
}
