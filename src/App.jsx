import React, { useState, useEffect, useRef } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import {
  Home,
  Calendar,
  Plus,
  BarChart2,
  User,
  Play,
  Pause,
  Square,
  CheckCircle2,
  Trash2,
  Download,
  MapPin,
  Clock,
  Footprints,
  Activity,
  Flame,
  TrendingUp,
  Award,
  X,
  ChevronRight,
  Mountain,
  Waves,
  HeartPulse,
  Layers,
} from 'lucide-react';
import { db, ACTIVITY_TYPES } from './db/database';
import {
  calculateHaversineMeters,
  computeDerivedMetrics,
  formatDuration,
  formatPace,
} from './domain/metrics';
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
  GpsRoutePreview,
} from './components/Visuals';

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
  const [filterType, setFilterType] = useState('all');
  const [weeklyGoalKm, setWeeklyGoalKm] = useState(() => {
    const saved = localStorage.getItem('pacetrack_weekly_goal_km');
    return saved ? Number(saved) : 25;
  });

  // Detail Modal State
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [selectedActivityPoints, setSelectedActivityPoints] = useState([]);

  // Record Mode
  const [recordMode, setRecordMode] = useState('manual');
  const [selectedType, setSelectedType] = useState('running');

  // Live Tracker State
  const [trackingStatus, setTrackingStatus] = useState('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [liveDistanceMeters, setLiveDistanceMeters] = useState(0);
  const [gpsPoints, setGpsPoints] = useState([]);
  const [gpsError, setGpsError] = useState('');
  const watchIdRef = useRef(null);
  const timerRef = useRef(null);

  // Manual Form State
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [manualMinutes, setManualMinutes] = useState('');
  const [manualDistanceKm, setManualDistanceKm] = useState('');
  const [manualSteps, setManualSteps] = useState('');
  const [manualElevation, setManualElevation] = useState('');
  const [manualCalories, setManualCalories] = useState('');
  const [notes, setNotes] = useState('');

  // Activity-Specific Fields
  const [physioFocus, setPhysioFocus] = useState('');
  const [physioExercises, setPhysioExercises] = useState('');
  const [swimPoolLength, setSwimPoolLength] = useState('25');
  const [swimLaps, setSwimLaps] = useState('');
  const [swimStroke, setSwimStroke] = useState('Freestyle');
  const [stairFloors, setStairFloors] = useState('');
  const [stairResistance, setStairResistance] = useState('');
  const [hikeTrail, setHikeTrail] = useState('');
  const [hikeDifficulty, setHikeDifficulty] = useState('Moderate');

  const loadActivities = async () => {
    const all = await db.activities.orderBy('activityDate').reverse().toArray();
    setActivities(all);
  };

  useEffect(() => {
    loadActivities();
    return () => stopNativeWatch();
  }, []);

  useEffect(() => {
    if (trackingStatus === 'recording') {
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [trackingStatus]);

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

  const stopNativeWatch = async () => {
    if (watchIdRef.current !== null) {
      await Geolocation.clearWatch({ id: watchIdRef.current });
      watchIdRef.current = null;
    }
  };

  const startLiveTracking = async () => {
    setGpsError('');
    try {
      const perm = await Geolocation.requestPermissions();
      if (perm.location !== 'granted') {
        setGpsError('Location permission denied. Use Add Manually or enable GPS in Settings.');
        return;
      }

      setTrackingStatus('recording');
      watchIdRef.current = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
        (position, err) => {
          if (err) {
            setGpsError(err.message);
            return;
          }
          if (!position) return;

          const { latitude, longitude, altitude, accuracy } = position.coords;
          if (accuracy > 35) return;

          setGpsPoints((prev) => {
            if (prev.length > 0) {
              const last = prev[prev.length - 1];
              const delta = calculateHaversineMeters(last.lat, last.lng, latitude, longitude);
              if (delta >= 2) {
                setLiveDistanceMeters((d) => d + delta);
              }
            }
            return [
              ...prev,
              {
                sequence: prev.length + 1,
                lat: latitude,
                lng: longitude,
                altitude: altitude ?? null,
                accuracy,
                timestamp: position.timestamp,
              },
            ];
          });
        }
      );
    } catch (e) {
      setGpsError('GPS unavailable on this device. Switch to Add Manually.');
    }
  };

  const pauseLiveTracking = async () => {
    setTrackingStatus('paused');
    await stopNativeWatch();
  };

  const finishLiveTracking = async () => {
    await stopNativeWatch();
    const roundedMeters = Math.round(liveDistanceMeters);
    const derived = computeDerivedMetrics(roundedMeters, elapsedSeconds);
    const uuid = crypto.randomUUID();

    await db.transaction('rw', db.activities, db.gpsPoints, async () => {
      await db.activities.add({
        uuid,
        type: selectedType,
        source: 'gps',
        status: 'completed',
        activityDate: new Date().toISOString().split('T')[0],
        durationSeconds: elapsedSeconds,
        distanceMeters: roundedMeters,
        paceSecondsPerKm: derived.paceSecondsPerKm,
        speedKmh: derived.speedKmh,
        steps: null,
        elevationGainMeters: null,
        calories: null,
        details: { gpsPointCount: gpsPoints.length },
        notes: notes.trim() || null,
        createdAt: Date.now(),
      });

      if (gpsPoints.length > 0) {
        await db.gpsPoints.bulkAdd(gpsPoints.map((pt) => ({ ...pt, activityUuid: uuid })));
      }
    });

    setTrackingStatus('idle');
    setElapsedSeconds(0);
    setLiveDistanceMeters(0);
    setGpsPoints([]);
    setNotes('');
    await loadActivities();
    setActiveTab('log');
  };

  const handleSaveManual = async (e) => {
    e.preventDefault();
    const durationSeconds = Math.round(Number(manualMinutes) * 60);
    if (!durationSeconds || durationSeconds <= 0) return;

    let distanceMeters = null;
    if (selectedType === 'swimming' && swimLaps && swimPoolLength) {
      distanceMeters = Number(swimLaps) * Number(swimPoolLength);
    } else if (manualDistanceKm !== '') {
      distanceMeters = Math.round(Number(manualDistanceKm) * 1000);
    }

    const derived = computeDerivedMetrics(distanceMeters, durationSeconds);

    const details = {};
    if (selectedType === 'physiotherapy') {
      details.focus = physioFocus || null;
      details.exercises = physioExercises || null;
    } else if (selectedType === 'swimming') {
      details.poolLengthMeters = Number(swimPoolLength) || null;
      details.laps = Number(swimLaps) || null;
      details.stroke = swimStroke;
    } else if (selectedType === 'stair_stepper') {
      details.floors = stairFloors ? Number(stairFloors) : null;
      details.resistance = stairResistance ? Number(stairResistance) : null;
    } else if (selectedType === 'hiking') {
      details.trail = hikeTrail || null;
      details.difficulty = hikeDifficulty;
    }

    await db.activities.add({
      uuid: crypto.randomUUID(),
      type: selectedType,
      source: 'manual',
      status: 'completed',
      activityDate: manualDate,
      durationSeconds,
      distanceMeters,
      paceSecondsPerKm: derived.paceSecondsPerKm,
      speedKmh: derived.speedKmh,
      steps: manualSteps !== '' ? parseInt(manualSteps, 10) : null,
      elevationGainMeters: manualElevation !== '' ? Math.round(Number(manualElevation)) : null,
      calories: manualCalories !== '' ? Math.round(Number(manualCalories)) : null,
      details,
      notes: notes.trim() || null,
      createdAt: Date.now(),
    });

    setManualMinutes('');
    setManualDistanceKm('');
    setManualSteps('');
    setManualElevation('');
    setManualCalories('');
    setNotes('');
    await loadActivities();
    setActiveTab('log');
  };

  const deleteActivity = async (activity) => {
    await db.transaction('rw', db.activities, db.gpsPoints, async () => {
      await db.activities.delete(activity.id);
      await db.gpsPoints.where('activityUuid').equals(activity.uuid).delete();
    });
    if (selectedActivity?.id === activity.id) {
      setSelectedActivity(null);
    }
    await loadActivities();
  };

  const exportJsonBackup = async () => {
    const allActivities = await db.activities.toArray();
    const payload = JSON.stringify(
      { exportedAt: new Date().toISOString(), activities: allActivities },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pacetrack-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateWeeklyGoal = (val) => {
    const num = Math.max(1, Number(val) || 1);
    setWeeklyGoalKm(num);
    localStorage.setItem('pacetrack_weekly_goal_km', String(num));
  };

  // Analytics & Totals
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
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight leading-none">PaceTrack</h1>
            <p className="text-[10px] text-zinc-500 mt-0.5">Offline Activity Engine</p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">
            {activities.length} Workouts
          </span>
        </div>
      </header>

      {/* Main Scroll Viewport */}
      <main className="flex-1 p-4 pb-28 overflow-y-auto space-y-5">
        {/* TAB 1: HOME DASHBOARD */}
        {activeTab === 'home' && (
          <>
            {/* Weekly Goal Hero Card */}
            <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950/30 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-emerald-400">
                  7-Day Distance Goal
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold text-zinc-100">
                    {weeklyDistanceKm}
                  </span>
                  <span className="text-xs text-zinc-400">/ {weeklyGoalKm} km</span>
                </div>
                <p className="text-xs text-zinc-400">
                  All-time: <strong className="text-zinc-200">{totalDistanceKm} km</strong> •{' '}
                  {formatDuration(totalDurationSec)}
                </p>
              </div>
              <WeeklyGoalRing currentKm={weeklyDistanceKm} goalKm={weeklyGoalKm} />
            </div>

            {/* 7-Day Activity Bar Chart */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Last 7 Days Distance (km)
                </h2>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <SevenDayBarChart data={last7Days} />
            </div>

            {/* Quick Start 6 Activities */}
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">
                Start or Log Workout
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => {
                  const Icon = ACTIVITY_ICONS[key] || Activity;
                  return (
                    <button
                      key={key}
                      onClick={() => {
                        setSelectedType(key);
                        setRecordMode(meta.supportsGps ? 'live' : 'manual');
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

            {/* Recent Workouts */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Recent Sessions
                </h2>
                <button
                  onClick={() => setActiveTab('log')}
                  className="text-xs text-emerald-400 font-medium flex items-center gap-0.5"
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
                      onOpen={() => openActivityDetail(act)}
                      onDelete={deleteActivity}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: TRAINING LOG */}
        {activeTab === 'log' && (
          <div className="space-y-4">
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                onClick={() => setFilterType('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                  filterType === 'all'
                    ? 'bg-emerald-500 text-zinc-950 font-semibold'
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
                      ? 'bg-emerald-500 text-zinc-950 font-semibold'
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
                    onOpen={() => openActivityDetail(act)}
                    onDelete={deleteActivity}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: RECORD (GPS + MANUAL) */}
        {activeTab === 'record' && (
          <div className="space-y-4">
            {/* Horizontal Activity Pill Selector */}
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => {
                const Icon = ACTIVITY_ICONS[key] || Activity;
                const active = selectedType === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedType(key);
                      if (!meta.supportsGps) setRecordMode('manual');
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500 text-zinc-100'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : meta.color}`} />
                    <span className="text-[11px] font-medium truncate w-full text-center">
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
              <button
                type="button"
                disabled={!ACTIVITY_TYPES[selectedType].supportsGps}
                onClick={() => setRecordMode('live')}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  recordMode === 'live'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-400 disabled:opacity-35'
                }`}
              >
                GPS Tracking
              </button>
              <button
                type="button"
                onClick={() => setRecordMode('manual')}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  recordMode === 'manual' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'
                }`}
              >
                Add Manually
              </button>
            </div>

            {recordMode === 'live' && ACTIVITY_TYPES[selectedType].supportsGps ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 text-center space-y-5">
                {gpsError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                    {gpsError}
                  </div>
                )}

                <div>
                  <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-semibold">
                    {trackingStatus === 'recording' ? '● Recording Live' : 'Ready'}
                  </span>
                  <p className="text-5xl font-mono font-bold text-zinc-100 mt-3 tracking-tight">
                    {formatDuration(elapsedSeconds)}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-800">
                  <div className="bg-zinc-950/70 rounded-xl p-3">
                    <p className="text-[11px] text-zinc-400">Distance</p>
                    <p className="text-xl font-bold text-emerald-400 mt-0.5">
                      {(liveDistanceMeters / 1000).toFixed(2)} km
                    </p>
                  </div>
                  <div className="bg-zinc-950/70 rounded-xl p-3">
                    <p className="text-[11px] text-zinc-400">Avg Pace</p>
                    <p className="text-xl font-bold text-zinc-100 mt-0.5">
                      {formatPace(
                        computeDerivedMetrics(liveDistanceMeters, elapsedSeconds).paceSecondsPerKm
                      )}
                    </p>
                  </div>
                </div>

                <GpsRoutePreview points={gpsPoints} />

                <div className="flex justify-center gap-3 pt-1">
                  {trackingStatus === 'idle' && (
                    <button
                      onClick={startLiveTracking}
                      className="w-full py-3.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                    >
                      <Play className="w-4 h-4 fill-current" /> Start GPS Workout
                    </button>
                  )}

                  {trackingStatus === 'recording' && (
                    <button
                      onClick={pauseLiveTracking}
                      className="w-full py-3.5 rounded-xl bg-amber-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2"
                    >
                      <Pause className="w-4 h-4 fill-current" /> Pause
                    </button>
                  )}

                  {trackingStatus === 'paused' && (
                    <>
                      <button
                        onClick={startLiveTracking}
                        className="flex-1 py-3.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2"
                      >
                        <Play className="w-4 h-4 fill-current" /> Resume
                      </button>
                      <button
                        onClick={finishLiveTracking}
                        className="flex-1 py-3.5 rounded-xl bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2"
                      >
                        <Square className="w-4 h-4 fill-current" /> Save
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSaveManual}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3.5"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Date *</label>
                    <input
                      type="date"
                      required
                      value={manualDate}
                      onChange={(e) => setManualDate(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Duration (mins) *</label>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="1440"
                      required
                      placeholder="45"
                      value={manualMinutes}
                      onChange={(e) => setManualMinutes(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {['walking', 'running', 'hiking'].includes(selectedType) && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Distance (km) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        placeholder="5.00"
                        value={manualDistanceKm}
                        onChange={(e) => setManualDistanceKm(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Elevation Gain (m)</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="Optional"
                        value={manualElevation}
                        onChange={(e) => setManualElevation(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                {selectedType === 'hiking' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Trail Name</label>
                      <input
                        type="text"
                        placeholder="Nahargarh Fort"
                        value={hikeTrail}
                        onChange={(e) => setHikeTrail(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Difficulty</label>
                      <select
                        value={hikeDifficulty}
                        onChange={(e) => setHikeDifficulty(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      >
                        <option>Easy</option>
                        <option>Moderate</option>
                        <option>Hard</option>
                      </select>
                    </div>
                  </div>
                )}

                {selectedType === 'swimming' && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Pool (m)</label>
                      <input
                        type="number"
                        value={swimPoolLength}
                        onChange={(e) => setSwimPoolLength(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Laps *</label>
                      <input
                        type="number"
                        required
                        min="1"
                        placeholder="20"
                        value={swimLaps}
                        onChange={(e) => setSwimLaps(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Stroke</label>
                      <select
                        value={swimStroke}
                        onChange={(e) => setSwimStroke(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-2.5 text-sm"
                      >
                        <option>Freestyle</option>
                        <option>Breaststroke</option>
                        <option>Backstroke</option>
                      </select>
                    </div>
                  </div>
                )}

                {selectedType === 'physiotherapy' && (
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Session Focus</label>
                      <input
                        type="text"
                        placeholder="Knee mobility / Lower back"
                        value={physioFocus}
                        onChange={(e) => setPhysioFocus(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Exercises & Sets/Reps</label>
                      <input
                        type="text"
                        placeholder="3x12 Quad sets, 3x30s Plank"
                        value={physioExercises}
                        onChange={(e) => setPhysioExercises(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                {selectedType === 'stair_stepper' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Floors Climbed</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="45"
                        value={stairFloors}
                        onChange={(e) => setStairFloors(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Resistance Level</label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        placeholder="8"
                        value={stairResistance}
                        onChange={(e) => setStairResistance(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Steps (Optional)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="NULL if unknown"
                      value={manualSteps}
                      onChange={(e) => setManualSteps(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Calories (Optional)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="NULL if unknown"
                      value={manualCalories}
                      onChange={(e) => setManualCalories(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Notes</label>
                  <textarea
                    rows="2"
                    placeholder="Session notes..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/15"
                >
                  <CheckCircle2 className="w-4 h-4" /> Save Workout Offline
                </button>
              </form>
            )}
          </div>
        )}

        {/* TAB 4: PROGRESS & ANALYTICS */}
        {activeTab === 'progress' && (
          <div className="space-y-4">
            {/* Distance Trend Area Chart */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Distance Progression (Recent 12)
                </h2>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <PerformanceAreaChart data={distanceTrend} />
            </div>

            {/* Personal Records Highlight */}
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

            {/* Time Distribution Bar & Sport Cards */}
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

        {/* TAB 5: PROFILE & SETTINGS */}
        {activeTab === 'profile' && (
          <div className="space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="font-bold text-sm">Weekly Distance Target</h2>
              <p className="text-xs text-zinc-400">
                Adjust your 7-day rolling distance ring target on the Home dashboard.
              </p>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={weeklyGoalKm}
                  onChange={(e) => updateWeeklyGoal(e.target.value)}
                  className="w-28 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm font-bold text-emerald-400"
                />
                <span className="text-xs text-zinc-400">kilometres / week</span>
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="font-bold text-sm">Data Sovereignty & Backup</h2>
              <p className="text-xs text-zinc-400">
                All activity metrics, GPS tracks, and provenance flags remain stored offline on your device.
              </p>
              <button
                onClick={exportJsonBackup}
                className="w-full py-3 px-4 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-emerald-500/50 flex items-center justify-between text-xs font-semibold"
              >
                <span>Export Full JSON Backup</span>
                <Download className="w-4 h-4 text-emerald-400" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* WORKOUT DETAIL MODAL */}
      {selectedActivity && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end justify-center p-3">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-base font-bold ${
                      ACTIVITY_TYPES[selectedActivity.type]?.color || 'text-emerald-400'
                    }`}
                  >
                    {ACTIVITY_TYPES[selectedActivity.type]?.label || selectedActivity.type}
                  </span>
                  <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
                    {selectedActivity.source}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">{selectedActivity.activityDate}</p>
              </div>
              <button
                onClick={() => setSelectedActivity(null)}
                className="p-1.5 rounded-full bg-zinc-800 text-zinc-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedActivity.source === 'gps' && (
              <GpsRoutePreview points={selectedActivityPoints} />
            )}

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500">Duration</p>
                <p className="text-sm font-bold text-zinc-100 mt-0.5">
                  {formatDuration(selectedActivity.durationSeconds)}
                </p>
              </div>
              <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500">Distance</p>
                <p className="text-sm font-bold text-emerald-400 mt-0.5">
                  {selectedActivity.distanceMeters !== null
                    ? `${(selectedActivity.distanceMeters / 1000).toFixed(2)} km`
                    : '--'}
                </p>
              </div>
              <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500">Avg Pace</p>
                <p className="text-sm font-bold text-zinc-100 mt-0.5">
                  {selectedActivity.paceSecondsPerKm
                    ? formatPace(selectedActivity.paceSecondsPerKm)
                    : '--'}
                </p>
              </div>
            </div>

            {/* Extra Metrics Row */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500">Speed</p>
                <p className="text-xs font-semibold text-zinc-200 mt-0.5">
                  {selectedActivity.speedKmh ? `${selectedActivity.speedKmh} km/h` : 'NULL'}
                </p>
              </div>
              <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500">Steps</p>
                <p className="text-xs font-semibold text-zinc-200 mt-0.5">
                  {selectedActivity.steps !== null ? selectedActivity.steps.toLocaleString() : 'NULL'}
                </p>
              </div>
              <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500">Calories</p>
                <p className="text-xs font-semibold text-zinc-200 mt-0.5">
                  {selectedActivity.calories !== null ? `${selectedActivity.calories} kcal` : 'NULL'}
                </p>
              </div>
            </div>

            {/* Activity Specific Details */}
            {selectedActivity.details && Object.keys(selectedActivity.details).length > 0 && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-1 text-xs">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                  Session Details
                </p>
                {Object.entries(selectedActivity.details).map(([k, v]) =>
                  v !== null ? (
                    <div key={k} className="flex justify-between text-zinc-300">
                      <span className="capitalize text-zinc-500">
                        {k.replace(/([A-Z])/g, ' $1')}:
                      </span>
                      <span className="font-medium">{String(v)}</span>
                    </div>
                  ) : null
                )}
              </div>
            )}

            {selectedActivity.notes && (
              <p className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-xl p-3 italic">
                "{selectedActivity.notes}"
              </p>
            )}

            <button
              onClick={() => deleteActivity(selectedActivity)}
              className="w-full py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Workout
            </button>
          </div>
        </div>
      )}

      {/* Bottom 5-Tab Bar with Raised Center Record FAB */}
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
                <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-zinc-950 flex items-center justify-center shadow-lg shadow-emerald-500/30 active:scale-95 transition">
                  <Icon className="w-6 h-6 stroke-[2.5]" />
                </div>
                <span className="text-[10px] font-semibold text-emerald-400 mt-1">Record</span>
              </button>
            );
          }

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium transition ${
                isActive ? 'text-emerald-400' : 'text-zinc-500'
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

function ActivityCard({ activity, onOpen, onDelete }) {
  const meta = ACTIVITY_TYPES[activity.type] || ACTIVITY_TYPES.walking;
  const Icon = ACTIVITY_ICONS[activity.type] || Activity;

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
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-zinc-100">{meta.label}</span>
              <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 font-semibold">
                {activity.source}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">{activity.activityDate}</p>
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
