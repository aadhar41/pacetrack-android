import React, { useState, useEffect, useRef } from 'react';
import {
  Home,
  Calendar,
  Plus,
  BarChart2,
  User,
  Trash2,
  Download,
  Upload,
  MapPin,
  Clock,
  Footprints,
  Activity,
  TrendingUp,
  Award,
  ChevronRight,
  Mountain,
  Waves,
  HeartPulse,
  Layers,
} from 'lucide-react';
import { db, ACTIVITY_TYPES } from './db/database';
import { formatDuration, formatPace } from './domain/metrics';
import {
  buildLast7DaysSeries,
  buildDistanceTrendSeries,
  buildActivityBreakdown,
} from './domain/analytics';
import {
  WeeklyGoalRing,
  SevenDayBarChart,
  PerformanceAreaChart,
  ActivityShareBar,
} from './components/Visuals';
import RecordTab from './components/RecordTab';
import ActivityDetailModal from './components/ActivityDetailModal';

const ACTIVITY_ICONS = {
  walking: Footprints,
  running: Activity,
  hiking: Mountain,
  physiotherapy: HeartPulse,
  stair_stepper: Layers,
  swimming: Waves,
};

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [activities, setActivities] = useState([]);
  const [gearList, setGearList] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [weeklyGoalKm, setWeeklyGoalKm] = useState(() => {
    const saved = localStorage.getItem('pacetrack_weekly_goal_km');
    return saved ? Number(saved) : 25;
  });

  const [selectedActivity, setSelectedActivity] = useState(null);
  const [selectedActivityPoints, setSelectedActivityPoints] = useState([]);

  const [recordMode, setRecordMode] = useState('manual');
  const [selectedType, setSelectedType] = useState('walking');
  const [selectedGearId, setSelectedGearId] = useState('');

  const [newGearName, setNewGearName] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const fileInputRef = useRef(null);

  const loadData = async () => {
    const allActs = await db.activities.orderBy('activityDate').reverse().toArray();
    setActivities(allActs);
    const allGear = await db.gear.toArray();
    setGearList(allGear);
    setSelectedGearId((prev) => {
      if (prev && allGear.some((g) => g.uuid === prev)) return prev;
      return allGear.length > 0 ? allGear[0].uuid : '';
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const openActivityDetail = async (activity) => {
    setSelectedActivity(activity);
    if (activity.source === 'gps') {
      const pts = await db.gpsPoints
        .where('activityUuid')
        .equals(activity.uuid)
        .sortBy('sequence');
      setSelectedActivityPoints(pts);
    } else {
      setSelectedActivityPoints([]);
    }
  };

  const deleteActivity = async (activity) => {
    await db.transaction('rw', db.activities, db.gpsPoints, async () => {
      await db.activities.delete(activity.id);
      await db.gpsPoints.where('activityUuid').equals(activity.uuid).delete();
    });
    if (selectedActivity?.id === activity.id) {
      setSelectedActivity(null);
    }
    await loadData();
  };

  const handleAddGear = async (e) => {
    e.preventDefault();
    if (!newGearName.trim()) return;
    const uuid = crypto.randomUUID();
    await db.gear.add({
      uuid,
      name: newGearName.trim(),
      initialMeters: 0,
      retired: false,
    });
    setNewGearName('');
    setSelectedGearId(uuid);
    await loadData();
  };

  const handleDeleteGear = async (gearItem) => {
    await db.gear.delete(gearItem.id);
    if (selectedGearId === gearItem.uuid) setSelectedGearId('');
    await loadData();
  };

  const exportJsonBackup = async () => {
    const allActivities = await db.activities.toArray();
    const allPoints = await db.gpsPoints.toArray();
    const allGear = await db.gear.toArray();

    const payload = JSON.stringify(
      {
        app: 'PaceTrack',
        schemaVersion: 2,
        exportedAt: new Date().toISOString(),
        activities: allActivities,
        gpsPoints: allPoints,
        gear: allGear,
      },
      null,
      2
    );

    const fileName = `pacetrack-backup-${new Date().toISOString().split('T')[0]}.json`;
    const blob = new Blob([payload], { type: 'application/json' });
    const file = new File([blob], fileName, { type: 'application/json' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title: 'PaceTrack Backup', files: [file] });
        return;
      } catch (_) {
        // Fallback to download
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus('Reading backup...');

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const incomingActivities = Array.isArray(parsed) ? parsed : parsed.activities;

      if (!Array.isArray(incomingActivities)) {
        setImportStatus('Invalid backup file: activities array missing.');
        return;
      }

      const existingUuids = new Set((await db.activities.toArray()).map((a) => a.uuid));
      let addedCount = 0;

      await db.transaction('rw', db.activities, db.gpsPoints, db.gear, async () => {
        for (const item of incomingActivities) {
          const itemUuid = item.uuid || crypto.randomUUID();
          if (existingUuids.has(itemUuid)) continue;

          const { id, ...cleanRecord } = item;
          await db.activities.add({
            ...cleanRecord,
            uuid: itemUuid,
            createdAt: cleanRecord.createdAt || Date.now(),
          });
          existingUuids.add(itemUuid);
          addedCount++;
        }

        if (Array.isArray(parsed.gpsPoints)) {
          const existingPtKeys = new Set(
            (await db.gpsPoints.toArray()).map((p) => `${p.activityUuid}_${p.sequence}`)
          );
          const newPts = parsed.gpsPoints
            .filter((p) => !existingPtKeys.has(`${p.activityUuid}_${p.sequence}`))
            .map(({ id, ...cleanPt }) => cleanPt);
          if (newPts.length > 0) await db.gpsPoints.bulkAdd(newPts);
        }

        if (Array.isArray(parsed.gear)) {
          const existingGearUuids = new Set((await db.gear.toArray()).map((g) => g.uuid));
          for (const g of parsed.gear) {
            if (g.uuid && !existingGearUuids.has(g.uuid)) {
              const { id, ...cleanGear } = g;
              await db.gear.add(cleanGear);
            }
          }
        }
      });

      await loadData();
      setImportStatus(`Imported ${addedCount} new workout(s) successfully.`);
    } catch (err) {
      setImportStatus(`Import failed: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  };

  const updateWeeklyGoal = (val) => {
    const num = Math.max(1, Number(val) || 1);
    setWeeklyGoalKm(num);
    localStorage.setItem('pacetrack_weekly_goal_km', String(num));
  };

  const last7Days = buildLast7DaysSeries(activities);
  const weeklyDistanceKm = Number(
    last7Days.reduce((sum, d) => sum + d.distanceKm, 0).toFixed(2)
  );
  const distanceTrend = buildDistanceTrendSeries(activities);
  const breakdown = buildActivityBreakdown(activities);

  const totalDistanceKm = (
    activities.reduce((acc, a) => acc + (a.distanceMeters || 0), 0) / 1000
  ).toFixed(2);
  const totalDurationSec = activities.reduce((acc, a) => acc + (a.durationSeconds || 0), 0);

  const longestDistanceAct = [...activities].sort(
    (a, b) => (b.distanceMeters || 0) - (a.distanceMeters || 0)
  )[0];
  const longestDurationAct = [...activities].sort(
    (a, b) => (b.durationSeconds || 0) - (a.durationSeconds || 0)
  )[0];

  const filteredActivities =
    filterType === 'all' ? activities : activities.filter((a) => a.type === filterType);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col max-w-md mx-auto">
      {/* Top Bar */}
      <header className="px-4 py-3.5 border-b border-zinc-800/80 flex items-center justify-between sticky top-0 bg-zinc-950/90 backdrop-blur-md z-20">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
            <Activity className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight leading-none">PaceTrack</h1>
            <p className="text-[10px] text-zinc-500 mt-0.5">Offline Fitness Log</p>
          </div>
        </div>
        <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">
          {activities.length} Activities
        </span>
      </header>

      <main className="flex-1 p-4 pb-28 overflow-y-auto space-y-5">
        {activeTab === 'home' && (
          <>
            <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-orange-950/25 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-orange-400">
                  7-Day Distance Goal
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold text-zinc-100">{weeklyDistanceKm}</span>
                  <span className="text-xs text-zinc-400">/ {weeklyGoalKm} km</span>
                </div>
                <p className="text-xs text-zinc-400">
                  All-time: <strong className="text-zinc-200">{totalDistanceKm} km</strong> •{' '}
                  {formatDuration(totalDurationSec)}
                </p>
              </div>
              <WeeklyGoalRing currentKm={weeklyDistanceKm} goalKm={weeklyGoalKm} />
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Last 7 Days Distance (km)
                </h2>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <SevenDayBarChart data={last7Days} />
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">
                Quick Log Activity
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => {
                  const Icon = ACTIVITY_ICONS[key] || Activity;
                  return (
                    <button
                      key={key}
                      onClick={() => {
                        setSelectedType(key);
                        setRecordMode('manual');
                        setActiveTab('record');
                      }}
                      className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900 border border-zinc-800/90 hover:border-zinc-700 active:scale-[0.98] transition text-left"
                    >
                      <div className={`p-2 rounded-lg ${meta.bg}`}>
                        <Icon className={`w-4 h-4 ${meta.color}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-xs text-zinc-100 truncate">{meta.label}</p>
                        <p className="text-[10px] text-zinc-500">
                          {meta.supportsGps ? 'GPS / Manual' : 'Manual'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Recent Sessions
                </h2>
                <button
                  onClick={() => setActiveTab('log')}
                  className="text-xs text-orange-400 font-medium flex items-center gap-0.5"
                >
                  History <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {activities.length === 0 ? (
                <div className="bg-zinc-900/60 border border-dashed border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-500">
                  No workouts logged yet. Tap any activity above or press <strong>+</strong> below.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activities.slice(0, 3).map((act) => (
                    <ActivityCard
                      key={act.id}
                      activity={act}
                      gearList={gearList}
                      onOpen={() => openActivityDetail(act)}
                      onDelete={deleteActivity}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'log' && (
          <div className="space-y-4">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                onClick={() => setFilterType('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                  filterType === 'all'
                    ? 'bg-orange-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                }`}
              >
                All ({activities.length})
              </button>
              {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => (
                <button
                  key={key}
                  onClick={() => setFilterType(key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                    filterType === key
                      ? 'bg-orange-500 text-zinc-950 font-semibold'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  {meta.label}
                </button>
              ))}
            </div>

            {filteredActivities.length === 0 ? (
              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-10 text-center text-xs text-zinc-500">
                No workouts found for this filter.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredActivities.map((act) => (
                  <ActivityCard
                    key={act.id}
                    activity={act}
                    gearList={gearList}
                    onOpen={() => openActivityDetail(act)}
                    onDelete={deleteActivity}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'record' && (
          <RecordTab
            selectedType={selectedType}
            setSelectedType={setSelectedType}
            recordMode={recordMode}
            setRecordMode={setRecordMode}
            gearList={gearList}
            selectedGearId={selectedGearId}
            setSelectedGearId={setSelectedGearId}
            onSaved={async () => {
              await loadData();
              setActiveTab('log');
            }}
          />
        )}

        {activeTab === 'progress' && (
          <div className="space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Distance Progression (Recent 12)
                </h2>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <PerformanceAreaChart data={distanceTrend} />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-400 text-xs font-semibold">
                  <Award className="w-4 h-4" /> Longest Distance
                </div>
                <p className="text-lg font-bold text-zinc-100">
                  {longestDistanceAct?.distanceMeters
                    ? `${(longestDistanceAct.distanceMeters / 1000).toFixed(2)} km`
                    : '--'}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {longestDistanceAct
                    ? `${ACTIVITY_TYPES[longestDistanceAct.type]?.label} • ${longestDistanceAct.activityDate}`
                    : 'No distance logged'}
                </p>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-cyan-400 text-xs font-semibold">
                  <Clock className="w-4 h-4" /> Longest Session
                </div>
                <p className="text-lg font-bold text-zinc-100">
                  {longestDurationAct ? formatDuration(longestDurationAct.durationSeconds) : '--'}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {longestDurationAct
                    ? `${ACTIVITY_TYPES[longestDurationAct.type]?.label} • ${longestDurationAct.activityDate}`
                    : 'No sessions logged'}
                </p>
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Time Split by Sport
              </h2>
              <ActivityShareBar breakdown={breakdown} />

              <div className="space-y-2 pt-2">
                {breakdown.map((b) => (
                  <div
                    key={b.key}
                    className="flex items-center justify-between py-2 border-t border-zinc-800/70 first:border-t-0"
                  >
                    <div>
                      <p className={`text-xs font-semibold ${b.colorClass}`}>{b.name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {b.sessions} sessions • {b.durationMins} mins
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-zinc-200">
                      {b.distanceKm} km
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="font-bold text-sm">Weekly Distance Target</h2>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={weeklyGoalKm}
                  onChange={(e) => updateWeeklyGoal(e.target.value)}
                  className="w-28 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm font-bold text-orange-400"
                />
                <span className="text-xs text-zinc-400">kilometres / week</span>
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="font-bold text-sm">My Gear & Shoes</h2>
              <form onSubmit={handleAddGear} className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g., Reebok Coastland Echelon"
                  value={newGearName}
                  onChange={(e) => setNewGearName(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-500 text-zinc-950 font-bold text-xs"
                >
                  Add
                </button>
              </form>
              {gearList.length > 0 && (
                <div className="space-y-2 pt-1">
                  {gearList.map((g) => {
                    const gearMeters = activities
                      .filter((a) => a.gearId === g.uuid)
                      .reduce((sum, a) => sum + (a.distanceMeters || 0), 0);
                    return (
                      <div
                        key={g.uuid}
                        className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs"
                      >
                        <span className="font-medium text-zinc-200">👟 {g.name}</span>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-emerald-400 font-bold">
                            {(gearMeters / 1000).toFixed(2)} km
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteGear(g)}
                            className="text-zinc-600 hover:text-red-400"
                            aria-label="Remove gear"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="font-bold text-sm">Data Backup, Import & Export</h2>
              <p className="text-xs text-zinc-400">
                Export all workouts, GPS coordinates, and gear to JSON, or restore a backup file without duplicating existing activities.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={exportJsonBackup}
                  className="py-3 px-3 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-emerald-500/50 flex items-center justify-center gap-2 text-xs font-semibold text-emerald-400"
                >
                  <Download className="w-4 h-4" /> Export JSON
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-3 px-3 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-orange-500/50 flex items-center justify-center gap-2 text-xs font-semibold text-orange-400"
                >
                  <Upload className="w-4 h-4" /> Import JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </div>

              {importStatus && (
                <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
                  {importStatus}
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      <ActivityDetailModal
        activity={selectedActivity}
        gpsPoints={selectedActivityPoints}
        onClose={() => setSelectedActivity(null)}
        onDelete={deleteActivity}
      />

      {/* Bottom 5-Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800/90 grid grid-cols-5 items-center py-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom))] z-30">
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'log', label: 'Log', icon: Calendar },
          { id: 'record', label: 'Record', icon: Plus, isCenter: true },
          { id: 'progress', label: 'Progress', icon: BarChart2 },
          { id: 'profile', label: 'Profile', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          if (tab.isCenter) {
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab('record')}
                className="flex flex-col items-center justify-center -mt-5"
                aria-label="Record workout"
              >
                <div className="w-12 h-12 rounded-2xl bg-orange-500 text-zinc-950 flex items-center justify-center shadow-lg shadow-orange-500/30 active:scale-95 transition">
                  <Icon className="w-6 h-6 stroke-[2.5]" />
                </div>
                <span className="text-[10px] font-semibold text-orange-400 mt-1">Record</span>
              </button>
            );
          }

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium transition ${
                isActive ? 'text-orange-400' : 'text-zinc-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function ActivityCard({ activity, gearList, onOpen, onDelete }) {
  const meta = ACTIVITY_TYPES[activity.type] || ACTIVITY_TYPES.walking;
  const Icon = ACTIVITY_ICONS[activity.type] || Activity;
  const gearItem = gearList.find((g) => g.uuid === activity.gearId);

  return (
    <div
      onClick={onOpen}
      className="bg-zinc-900 border border-zinc-800/90 hover:border-zinc-700 rounded-2xl p-3.5 space-y-2.5 cursor-pointer active:scale-[0.99] transition"
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <div className={`p-2 rounded-xl ${meta.bg}`}>
            <Icon className={`w-4 h-4 ${meta.color}`} />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-bold text-zinc-100">
                {activity.title || meta.label}
              </span>
              {activity.tag && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 font-semibold">
                  {activity.tag}
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">
              {meta.label} • {activity.activityDate}
              {gearItem ? ` • 👟 ${gearItem.name}` : ''}
            </p>
          </div>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(activity);
          }}
          className="text-zinc-600 hover:text-red-400 p-1"
          aria-label="Delete workout"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800/70 text-xs">
        <div className="flex items-center gap-1.5 text-zinc-300">
          <Clock className="w-3.5 h-3.5 text-zinc-500" />
          <span>{formatDuration(activity.durationSeconds)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-zinc-300">
          <MapPin className="w-3.5 h-3.5 text-zinc-500" />
          <span>
            {activity.distanceMeters !== null
              ? `${(activity.distanceMeters / 1000).toFixed(2)} km`
              : '--'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-zinc-300">
          <Footprints className="w-3.5 h-3.5 text-zinc-500" />
          <span>{activity.paceSecondsPerKm ? formatPace(activity.paceSecondsPerKm) : '--'}</span>
        </div>
      </div>
    </div>
  );
}
