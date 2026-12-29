import { db } from '../db/database';

function normalizePoint(point, sequence) {
  return {
    sequence,
    lat: Number(point.lat),
    lng: Number(point.lng),
    altitude: Number.isFinite(Number(point.altitude)) ? Number(point.altitude) : null,
    accuracy: Number.isFinite(Number(point.accuracy)) ? Number(point.accuracy) : null,
    timestamp: Number(point.timestamp) || Date.now(),
  };
}

export async function saveCompletedWalkRoute({
  activityUuid,
  title,
  points,
  distanceMeters,
  durationSeconds,
}) {
  if (!activityUuid || !Array.isArray(points) || points.length < 2) {
    throw new Error('A saved route requires an activity UUID and at least two points');
  }
  const normalized = points.map((point, index) => normalizePoint(point, index + 1));
  const routeRecord = {
    uuid: crypto.randomUUID(),
    activityUuid,
    title: String(title || 'Saved Walk Route').slice(0, 120),
    distanceMeters: Number(distanceMeters) || 0,
    durationSeconds: Number(durationSeconds) || 0,
    pointCount: normalized.length,
    points: normalized,
    createdAt: Date.now(),
  };

  await db.transaction('rw', db.routes, db.gpsPoints, async () => {
    await db.routes.add(routeRecord);
    await db.gpsPoints.bulkAdd(
      normalized.map((point) => ({ ...point, activityUuid: `${activityUuid}:route:${routeRecord.uuid}` }))
    );
  });
  return routeRecord;
}
