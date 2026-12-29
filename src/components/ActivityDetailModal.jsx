import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Trash2, X, Edit3, MapPin, Footprints, ChevronDown, ChevronUp } from 'lucide-react';
import { ACTIVITY_TYPES, db } from '../db/database';
import { formatDuration, formatPace } from '../domain/metrics';
import { buildSplits, buildChartSeries, buildLocalInsights, buildBestEfforts, predict5K } from '../domain/activityDetail';
import { deleteActivityWithRoute } from '../db/activityActions';

const ElevationChart = lazy(async () => ({ default: (await import('./ActivityDetailCharts')).ElevationChart }));
const PaceChart = lazy(async () => ({ default: (await import('./ActivityDetailCharts')).PaceChart }));

const RPE_LABELS = ['Rest','Very easy','Easy','Moderate','Somewhat hard','Hard','Very hard','Very hard','Maximal','Maximal'];

function valueOrDash(value, suffix = '') {
  if (value === null || value === undefined || value === '' || String(value).toUpperCase() === 'NULL') return '—';
  return `${value}${suffix}`;
}

export default function ActivityDetailModal({
  activity,
  gpsPoints = [],
  gearList = [],
  activities = [],
  onClose,
  onEdit,
  onDeleted,
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editingRpe, setEditingRpe] = useState(false);
  const [rpe, setRpe] = useState(activity?.effortRpe ?? activity?.perceivedEffort ?? null);
  const [showAllSplits, setShowAllSplits] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    setRpe(activity?.effortRpe ?? activity?.perceivedEffort ?? null);
    setEditingRpe(false);
  }, [activity?.id, activity?.uuid, activity?.effortRpe, activity?.perceivedEffort]);

  const splits = useMemo(() => buildSplits(gpsPoints, activity?.durationSeconds || 0), [gpsPoints, activity?.durationSeconds]);
  const chartSeries = useMemo(() => buildChartSeries(gpsPoints), [gpsPoints]);
  const insights = useMemo(() => buildLocalInsights(activities, activity), [activities, activity]);
  const bestEfforts = useMemo(() => buildBestEfforts(activities), [activities]);
  const prediction = useMemo(() => predict5K(activities), [activities]);
  const paceChartData = useMemo(() => chartSeries.map((d) => ({ ...d, paceSec: d.paceSec || activity?.paceSecondsPerKm || 300 })), [chartSeries, activity?.paceSecondsPerKm]);

  if (!activity) return null;
  const type = ACTIVITY_TYPES[activity.type]?.label || activity.type || 'Activity';
  const distKm = (Number(activity.distanceMeters) || 0) / 1000;
  const tags = Array.isArray(activity.tags) ? activity.tags : activity.tag ? [activity.tag] : [];
  const gear = gearList.find((g) => g.uuid === activity.gearId);
  const effort = activity.effortRpe ?? activity.perceivedEffort ?? rpe;
  const maxElevation = chartSeries.length ? Math.max(...chartSeries.map((d) => d.elevation)) : null;
  const elevationGain = Number(activity.elevationGainMeters) || 0;
  const fastestSplit = splits.length ? Math.min(...splits.map((s) => s.paceSecondsPerKm).filter(Boolean)) : null;
  const avgElapsedPace = distKm > 0 && activity.durationSeconds ? Math.round(activity.durationSeconds / distKm) : null;
  const location = valueOrDash(activity.location || activity.details?.location);

  const saveRpe = async () => {
    const rawKey = activity.id ?? activity.uuid;
    const key = typeof rawKey === 'string' && /^\d+$/.test(rawKey) ? Number(rawKey) : rawKey;
    await db.activities.update(key, { effortRpe: rpe, perceivedEffort: rpe, updatedAt: Date.now() });
    setEditingRpe(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteActivityWithRoute(activity);
      await onDeleted?.(activity.id ?? activity.uuid);
      onClose?.();
    } catch (error) {
      setDeleteError(error?.message || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const metrics = [
    ['Distance', distKm ? `${distKm.toFixed(2)} km` : '—'],
    ['Moving Time', formatDuration(activity.durationSeconds)],
    ['Carbon Saved', `${(distKm * 0.218).toFixed(2)} kg CO₂`],
    ['Elevation Gain', `${elevationGain} m`],
    ['Calories', valueOrDash(activity.calories, ' kcal')],
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center p-2">
      <div className="pacetrack-modal-sheet bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-md p-4 max-h-[92vh] overflow-y-auto overflow-x-hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold truncate">{valueOrDash(activity.title || type)}</h2>
            <p className="text-xs text-zinc-500 mt-1">{type} • {valueOrDash(activity.activityDate)} {activity.startTime ? `at ${activity.startTime}` : ''}</p>
            <p className="text-[11px] text-zinc-500 flex items-center gap-1 mt-1"><MapPin className="w-3 h-3" /> {location}</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full bg-zinc-100 dark:bg-zinc-800"><X className="w-4 h-4" /></button>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4">
          {metrics.slice(0, 4).map(([label, val]) => <div key={label} className="rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3"><p className="text-[10px] text-zinc-500">{label}</p><p className="font-extrabold mt-1 pacetrack-metric-value">{val}</p></div>)}
          <div className="col-span-2 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3"><p className="text-[10px] text-zinc-500">Calories</p><p className="font-extrabold mt-1">{metrics[4][1]}</p></div>
        </div>

        <div className="flex flex-wrap gap-1.5 mt-3">
          {tags.slice(0, 3).map((tag) => <span key={tag} className="pacetrack-tag-pill text-[10px] px-2 py-1 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300">{tag}</span>)}
          {tags.length > 3 && <span className="text-[10px] px-2 py-1 rounded-full bg-zinc-200 dark:bg-zinc-800">+{tags.length - 3} more</span>}
          <span className="text-[10px] px-2 py-1 rounded-full bg-zinc-200 dark:bg-zinc-800">{gear ? `👟 ${gear.name}` : 'No gear linked'}</span>
          <span className="text-[10px] px-2 py-1 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-300">{activity.source === 'gps' ? 'PaceTrack App' : activity.source === 'strava_csv' ? 'Strava CSV' : 'PaceTrack App'}</span>
        </div>

        <section className="mt-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-3">
          <div className="flex items-center justify-between">
            <div><p className="text-[10px] text-zinc-500 uppercase font-bold">Perceived Effort</p>{effort ? <div className="flex items-center gap-2 mt-1"><span className="w-8 h-8 rounded-lg bg-orange-500 text-white flex items-center justify-center font-extrabold">{effort}</span><span className="text-xs font-bold">{RPE_LABELS[Math.max(0, Math.min(9, effort - 1))]}</span></div> : <p className="text-sm font-bold mt-1">Not rated</p>}</div>
            <button type="button" onClick={() => setEditingRpe((v) => !v)} className="text-xs font-bold text-orange-500">Edit perceived effort</button>
          </div>
          {editingRpe && <div className="mt-3"><input type="range" min="1" max="10" value={rpe || 1} onChange={(e) => setRpe(Number(e.target.value))} className="w-full accent-orange-500" /><div className="flex justify-between text-[10px] text-zinc-500"><span>1 Rest</span><span>{rpe || 1}/10</span><span>10 Max</span></div><button type="button" onClick={saveRpe} className="mt-2 w-full py-2 rounded-xl bg-orange-500 text-white font-bold text-xs">Save RPE</button></div>}
        </section>

        <section className="mt-4">
          <h3 className="text-sm font-extrabold">Splits</h3>
          {splits.length === 0 ? <p className="text-xs text-zinc-500 py-4 text-center">No GPS splits available.</p> : <div className="mt-2 overflow-x-hidden"><div className="grid grid-cols-[52px_1fr_58px] text-[10px] text-zinc-500 font-bold px-2 py-1"><span>Km</span><span>Pace</span><span>Elev</span></div>{splits.slice(0, showAllSplits ? splits.length : 5).map((s, i) => { const fastest = fastestSplit || 1; const width = s.paceSecondsPerKm ? Math.max(12, Math.min(100, fastest / s.paceSecondsPerKm * 100)) : 0; return <div key={i} className="grid grid-cols-[52px_1fr_58px] items-center text-xs px-2 py-2 border-t border-zinc-100 dark:border-zinc-800"><span>{s.partial ? `${s.km} partial` : s.km}</span><div><div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"><div className="h-full bg-blue-500" style={{ width: `${width}%` }} /></div><span>{s.paceSecondsPerKm ? formatPace(s.paceSecondsPerKm) : '—'}</span></div><span>{s.elevation == null ? '—' : `${Math.round(s.elevation)}m`}</span></div>; })}{splits.length > 5 && <button type="button" onClick={() => setShowAllSplits((v) => !v)} className="w-full py-2 text-xs font-bold text-orange-500 flex items-center justify-center gap-1">{showAllSplits ? <>Less <ChevronUp className="w-3 h-3" /></> : <>Full splits <ChevronDown className="w-3 h-3" /></>}</button>}</div>}
        </section>

        <section className="mt-4 space-y-3">
          <h3 className="text-sm font-extrabold">Charts</h3>
          <Suspense fallback={<p className="text-xs text-zinc-500 py-4 text-center">Loading elevation…</p>}><ElevationChart data={chartSeries} /></Suspense>
          <div className="grid grid-cols-2 gap-2 text-[11px]"><span>Elevation Gain: {elevationGain} m</span><span>Max Elevation: {maxElevation == null ? '—' : `${Math.round(maxElevation)} m`}</span></div>
          <Suspense fallback={<p className="text-xs text-zinc-500 py-4 text-center">Loading pace…</p>}><PaceChart data={paceChartData} avgPace={activity.paceSecondsPerKm} /></Suspense>
          <div className="grid grid-cols-2 gap-2 text-[11px]"><span>Avg Pace: {activity.paceSecondsPerKm ? formatPace(activity.paceSecondsPerKm) : '—'}</span><span>Moving Time: {formatDuration(activity.durationSeconds)}</span><span>Avg Elapsed Pace: {avgElapsedPace ? formatPace(avgElapsedPace) : '—'}</span><span>Elapsed Time: {formatDuration(activity.durationSeconds)}</span><span>Fastest Split: {fastestSplit ? formatPace(fastestSplit) : '—'}</span></div>
        </section>

        <section className="mt-4 space-y-2">
          <h3 className="text-sm font-extrabold">Offline Insights</h3>
          <div className="rounded-xl bg-zinc-100 dark:bg-zinc-950 p-3 text-xs"><b>Local Insight Summary</b><p className="text-zinc-500 mt-1">{insights.recentCount ? `Current pace is ${insights.deltaSeconds > 0 ? `${insights.deltaSeconds}s slower` : `${Math.abs(insights.deltaSeconds)}s faster`} than your ${insights.recentCount} same-type activity(ies) in the last 14 days.` : 'No same-type activities in the last 14 days.'}</p></div>
          <div className="rounded-xl bg-zinc-100 dark:bg-zinc-950 p-3 text-xs"><b>Laps Preview</b><p className="text-zinc-500 mt-1">{splits.slice(0, 3).map((s) => `${s.km}: ${s.paceSecondsPerKm ? formatPace(s.paceSecondsPerKm) : '—'}`).join(' • ') || 'No laps available.'}</p>{splits.length > 3 && <button type="button" onClick={() => setShowAllSplits(true)} className="text-orange-500 font-bold mt-2">Expand full splits</button>}</div>
          <div className="rounded-xl bg-zinc-100 dark:bg-zinc-950 p-3 text-xs"><b>Best Efforts</b>{Object.entries(bestEfforts).map(([label, efforts]) => <p key={label} className="text-zinc-500 mt-1">{label}: {efforts.length ? efforts.map((e) => formatDuration(e.timeSec)).join(' • ') : '—'}</p>)}</div>
          <div className="rounded-xl bg-zinc-100 dark:bg-zinc-950 p-3 text-xs"><b>5K Performance Prediction</b><p className="text-zinc-500 mt-1">{prediction ? `Estimated 5K: ${formatDuration(prediction)} (Riegel local estimate)` : 'Need more distance activities for a local prediction.'}</p></div>
        </section>

        <div className="grid grid-cols-2 gap-2 mt-5">
          <button type="button" onClick={() => onEdit?.(activity)} className="py-3 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 font-bold text-xs flex items-center justify-center gap-1"><Edit3 className="w-3.5 h-3.5" /> Edit</button>
          <button type="button" onClick={() => setConfirmDelete(true)} className="py-3 rounded-xl bg-red-500/10 text-red-500 font-bold text-xs flex items-center justify-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
        </div>
        {confirmDelete && <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3"><p className="text-xs font-bold">Delete this activity and its GPS route?</p>{deleteError && <p className="text-xs text-red-500 mt-1">{deleteError}</p>}<div className="grid grid-cols-2 gap-2 mt-2"><button type="button" onClick={() => setConfirmDelete(false)} className="py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold">Cancel</button><button type="button" disabled={deleting} onClick={handleDelete} className="py-2 rounded-xl bg-red-500 text-white text-xs font-bold disabled:opacity-50">{deleting ? 'Deleting…' : 'Confirm Delete'}</button></div></div>}
      </div>
    </div>
  );
}
