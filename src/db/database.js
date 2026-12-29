import Dexie from 'dexie';

export const db = new Dexie('PaceTrackDB');

db.version(1).stores({
  activities: '++id, uuid, type, source, status, activityDate, createdAt',
  gpsPoints: '++id, activityUuid, sequence, timestamp',
  goals: '++id, type, period',
});

db.version(2).stores({
  activities: '++id, uuid, type, source, status, activityDate, gearId, createdAt',
  gpsPoints: '++id, activityUuid, sequence, timestamp',
  goals: '++id, type, period',
  gear: '++id, uuid, name, brand, initialMeters, retired',
});

db.version(3).stores({
  activities: '++id, uuid, type, source, status, activityDate, gearId, createdAt',
  gpsPoints: '++id, activityUuid, sequence, timestamp',
  goals: '++id, type, period',
  gear: '++id, uuid, name, brand, initialMeters, retired',
  routes: '++id, uuid, activityUuid, createdAt',
});

export const ACTIVITY_TYPES = {
  walking: { label: 'Walking', supportsGps: true, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  running: { label: 'Running', supportsGps: true, color: 'text-orange-400', bg: 'bg-orange-500/10' },
  hiking: { label: 'Hiking', supportsGps: true, color: 'text-amber-400', bg: 'bg-amber-500/10' },
  physiotherapy: { label: 'Physiotherapy', supportsGps: false, color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
  stair_stepper: { label: 'Stair Stepper', supportsGps: false, color: 'text-purple-400', bg: 'bg-purple-500/10' },
  swimming: { label: 'Swimming', supportsGps: false, color: 'text-blue-400', bg: 'bg-blue-500/10' },
};

export const ACTIVITY_TAGS = [
  'Race',
  'For a Cause',
  'Workout',
  'Recovery',
  'Commute',
  'With Pet',
  'With Kid',
];
