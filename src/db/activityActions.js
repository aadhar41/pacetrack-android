import { db } from './database';

export async function deleteActivityWithRoute(activity) {
  const rawKey = activity?.id ?? activity?.uuid;
  const key = typeof rawKey === 'string' && /^\d+$/.test(rawKey) ? Number(rawKey) : rawKey;
  if (key === undefined || key === null) throw new Error('Activity key is missing');

  await db.transaction('rw', db.activities, db.gpsPoints, async () => {
    await db.activities.delete(key);
    if (db.gpsPoints && activity?.uuid) {
      await db.gpsPoints.where('activityUuid').equals(activity.uuid).delete();
    }
  });
}
