/**
 * Haversine distance between two coordinates in metres
 */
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

/**
 * Evaluate whether a new GPS fix is valid movement or stationary/triangulation noise
 */
export function evaluateGpsStep(lastPoint, rawLat, rawLng, accuracy, timestamp) {
  // 1. Reject coarse cell-tower / Wi-Fi fixes (> 22m error radius)
  if (typeof accuracy === 'number' && accuracy > 22) {
    return { accept: false, reason: 'low_accuracy' };
  }

  if (!lastPoint) {
    return {
      accept: true,
      lat: rawLat,
      lng: rawLng,
      deltaMeters: 0,
    };
  }

  // 2. Smooth minor zig-zag jitter with previous accepted point
  const alpha = 0.75;
  const smoothLat = lastPoint.lat + alpha * (rawLat - lastPoint.lat);
  const smoothLng = lastPoint.lng + alpha * (rawLng - lastPoint.lng);

  const deltaMeters = calculateHaversineMeters(
    lastPoint.lat,
    lastPoint.lng,
    smoothLat,
    smoothLng
  );

  // 3. Reject stationary GPS drift (must exceed dynamic noise floor)
  const noiseFloor = Math.max(4, (accuracy || 8) * 0.45);
  if (deltaMeters < noiseFloor) {
    return { accept: false, reason: 'stationary_drift' };
  }

  // 4. Reject impossible teleport spikes (> 11 m/s ≈ 40 km/h)
  const dtSeconds = Math.max(1, ((timestamp || Date.now()) - lastPoint.timestamp) / 1000);
  const instantSpeedMs = deltaMeters / dtSeconds;
  if (instantSpeedMs > 11) {
    return { accept: false, reason: 'spike_outlier' };
  }

  return {
    accept: true,
    lat: smoothLat,
    lng: smoothLng,
    deltaMeters,
  };
}

/**
 * Derive pace (sec/km) and speed (km/h) from base integer units
 */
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
