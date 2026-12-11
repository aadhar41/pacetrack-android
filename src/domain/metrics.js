export function calculateHaversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function computeDerivedMetrics(distanceMeters, durationSeconds) {
  if (!distanceMeters || distanceMeters <= 0 || !durationSeconds || durationSeconds <= 0) {
    return { paceSecondsPerKm: null, speedKmh: null };
  }
  const distanceKm = distanceMeters / 1000;
  const durationHours = durationSeconds / 3600;

  return {
    paceSecondsPerKm: Math.round(durationSeconds / distanceKm),
    speedKmh: Number((distanceKm / durationHours).toFixed(2)),
  };
}

export function formatDuration(totalSeconds) {
  if (!totalSeconds) return '00:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatPace(paceSecondsPerKm) {
  if (!paceSecondsPerKm) return '--:-- /km';
  const mins = Math.floor(paceSecondsPerKm / 60);
  const secs = paceSecondsPerKm % 60;
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}
