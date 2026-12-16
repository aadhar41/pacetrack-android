import React from 'react';
import { Trash2, X, Leaf, Edit3 } from 'lucide-react';
import { ACTIVITY_TYPES } from '../db/database';
import { formatDuration, formatPace, computeCadenceSpm } from '../domain/metrics';
import { GpsRoutePreview } from './Visuals';

export default function ActivityDetailModal({ activity, gpsPoints, onClose, onEdit, onDelete }) {
  if (!activity) return null;

  const distKm = activity.distanceMeters ? activity.distanceMeters / 1000 : 0;
  const tagList = Array.isArray(activity.tags)
    ? activity.tags
    : activity.tag
    ? [activity.tag]
    : [];
  const isCommute = tagList.includes('Commute') && distKm > 0;
  const carbonSavedKg = isCommute ? (distKm * 0.22).toFixed(2) : null;

  const photoList =
    Array.isArray(activity.photos) && activity.photos.length > 0
      ? activity.photos
      : activity.photoDataUrl
      ? [activity.photoDataUrl]
      : [];

  const boxClass =
    'bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/80 rounded-xl p-2.5';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center p-3">
      <div className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-md p-5 space-y-4 max-h-[88vh] overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-base font-bold">
                {activity.title || ACTIVITY_TYPES[activity.type]?.label}
              </span>
              <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                {activity.source}
              </span>
              {tagList.map((t) => (
                <span
                  key={t}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-600 dark:text-orange-300 font-semibold"
                >
                  {t}
                </span>
              ))}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              {ACTIVITY_TYPES[activity.type]?.label} • {activity.activityDate}
              {activity.startTime ? ` at ${activity.startTime}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activity.description && (
          <p className="text-xs text-zinc-600 dark:text-zinc-300">{activity.description}</p>
        )}

        {photoList.length === 1 && (
          <img
            src={photoList[0]}
            alt="Workout"
            className="w-full max-h-48 object-cover rounded-2xl border border-zinc-200 dark:border-zinc-800"
          />
        )}

        {photoList.length > 1 && (
          <div className="grid grid-cols-2 gap-2">
            {photoList.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`Workout ${i + 1}`}
                className="w-full h-36 object-cover rounded-2xl border border-zinc-200 dark:border-zinc-800"
              />
            ))}
          </div>
        )}

        {activity.source === 'gps' && <GpsRoutePreview points={gpsPoints} />}

        <div className="grid grid-cols-3 gap-2">
          <div className={boxClass}>
            <p className="text-[10px] text-zinc-500">Duration</p>
            <p className="text-sm font-bold mt-0.5">{formatDuration(activity.durationSeconds)}</p>
          </div>
          <div className={boxClass}>
            <p className="text-[10px] text-zinc-500">Distance</p>
            <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {activity.distanceMeters !== null ? `${distKm.toFixed(2)} km` : '--'}
            </p>
          </div>
          <div className={boxClass}>
            <p className="text-[10px] text-zinc-500">Avg Pace</p>
            <p className="text-sm font-bold mt-0.5">
              {activity.paceSecondsPerKm ? formatPace(activity.paceSecondsPerKm) : '--'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className={boxClass}>
            <p className="text-[10px] text-zinc-500">Effort (RPE)</p>
            <p className="text-xs font-semibold mt-0.5">
              {activity.perceivedEffort ? `${activity.perceivedEffort}/10` : 'NULL'}
            </p>
          </div>
          <div className={boxClass}>
            <p className="text-[10px] text-zinc-500">
              Steps {activity.stepsSource === 'estimated' ? '(Est.)' : ''}
            </p>
            <p className="text-xs font-semibold mt-0.5">
              {activity.steps !== null && activity.steps !== undefined
                ? `${activity.steps.toLocaleString()} (${computeCadenceSpm(activity.steps, activity.durationSeconds) || 0} spm)`
                : 'NULL'}
            </p>
          </div>
          <div className={boxClass}>
            <p className="text-[10px] text-zinc-500">
              {carbonSavedKg ? 'Carbon Saved' : 'Elev / Cal'}
            </p>
            {carbonSavedKg ? (
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
                <Leaf className="w-3 h-3" /> {carbonSavedKg} kg CO2
              </p>
            ) : (
              <p className="text-xs font-semibold mt-0.5">
                {activity.elevationGainMeters !== null ? `${activity.elevationGainMeters}m` : '--'}{' '}
                / {activity.calories !== null ? `${activity.calories} kcal` : '--'}
              </p>
            )}
          </div>
        </div>

        {Array.isArray(activity.targetMuscles) && activity.targetMuscles.length > 0 && (
          <div className={`${boxClass} p-3 space-y-1.5`}>
            <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
              Muscles Worked
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activity.targetMuscles.map((m) => (
                <span
                  key={m}
                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300 font-medium"
                >
                  {m}
                </span>
              ))}
            </div>
          </div>
        )}

        {activity.details && Object.keys(activity.details).length > 0 && (
          <div className={`${boxClass} p-3 space-y-1 text-xs`}>
            <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
              Session Details
            </p>
            {Object.entries(activity.details).map(([k, v]) =>
              v !== null ? (
                <div key={k} className="flex justify-between">
                  <span className="capitalize text-zinc-500">
                    {k.replace(/([A-Z])/g, ' $1')}:
                  </span>
                  <span className="font-medium">{String(v)}</span>
                </div>
              ) : null
            )}
          </div>
        )}

        {activity.notes && (
          <p className={`${boxClass} p-3 text-xs italic`}>🔒 "{activity.notes}"</p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onEdit(activity)}
            className="py-2.5 rounded-xl bg-orange-500/15 border border-orange-500/40 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit Session
          </button>
          <button
            type="button"
            onClick={() => onDelete(activity)}
            className="py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}
