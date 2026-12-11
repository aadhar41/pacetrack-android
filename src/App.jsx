import React, { useState, useEffect, useRef } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import {
  Home,
  Calendar,
  PlusCircle,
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
} from 'lucide-react';
import { db, ACTIVITY_TYPES } from './db/database';
import {
  calculateHaversineMeters,
  computeDerivedMetrics,
  formatDuration,
  formatPace,
} from './domain/metrics';

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [activities, setActivities] = useState([]);
  const [filterType, setFilterType] = useState('all');

  const [recordMode, setRecordMode] = useState('manual');
  const [selectedType, setSelectedType] = useState('running');

  const [trackingStatus, setTrackingStatus] = useState('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [liveDistanceMeters, setLiveDistanceMeters] = useState(0);
  const [gpsPoints, setGpsPoints] = useState([]);
  const [gpsError, setGpsError] = useState('');
  const watchIdRef = useRef(null);
  const timerRef = useRef(null);

  const [manualDate, setManualDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [manualMinutes, setManualMinutes] = useState('');
  const [manualDistanceKm, setManualDistanceKm] = useState('');
  const [manualSteps, setManualSteps] = useState('');
  const [manualElevation, setManualElevation] = useState('');
  const [manualCalories, setManualCalories] = useState('');
  const [notes, setNotes] = useState('');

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
        setGpsError('Location permission denied. Use Manual Entry or enable GPS in Settings.');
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
      setGpsError('GPS unavailable on this device. Switch to Manual Entry.');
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
    await loadActivities();
  };

  const exportJsonBackup = async () => {
    const allActivities = await db.activities.toArray();
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), activities: allActivities }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pacetrack-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalDistanceKm = (
    activities.reduce((acc, a) => acc + (a.distanceMeters || 0), 0) / 1000
  ).toFixed(2);
  const totalDurationSec = activities.reduce((acc, a) => acc + (a.durationSeconds || 0), 0);
  const totalSteps = activities.reduce((acc, a) => acc + (a.steps || 0), 0);

  const filteredActivities =
    filterType === 'all' ? activities : activities.filter((a) => a.type === filterType);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col max-w-md mx-auto">
      <header className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between sticky top-0 bg-zinc-950/95 backdrop-blur z-10">
        <div className="flex items-center gap-2">
          <Activity className="w-6 h-6 text-emerald-400" />
          <h1 className="text-lg font-bold tracking-tight">PaceTrack</h1>
        </div>
        <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
          Offline Local DB
        </span>
      </header>

      <main className="flex-1 p-4 pb-24 overflow-y-auto space-y-5">
        {activeTab === 'home' && (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                <p className="text-xs text-zinc-400">Distance</p>
                <p className="text-lg font-bold text-emerald-400 mt-0.5">{totalDistanceKm} km</p>
              </div>
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                <p className="text-xs text-zinc-400">Active Time</p>
                <p className="text-lg font-bold text-zinc-100 mt-0.5">
                  {formatDuration(totalDurationSec)}
                </p>
              </div>
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                <p className="text-xs text-zinc-400">Logged Steps</p>
                <p className="text-lg font-bold text-orange-400 mt-0.5">
                  {totalSteps.toLocaleString()}
                </p>
              </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-zinc-300 mb-2.5">Quick Log Activity</h2>
              <div className="grid grid-cols-2 gap-2.5">
                {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => (
                  <button
                    key={key}
                    onClick={() => {
                      setSelectedType(key);
                      setRecordMode(meta.supportsGps ? 'live' : 'manual');
                      setActiveTab('record');
                    }}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-left transition"
                  >
                    <div>
                      <p className={`font-semibold text-sm ${meta.color}`}>{meta.label}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {meta.supportsGps ? 'GPS / Manual' : 'Manual Entry'}
                      </p>
                    </div>
                    <PlusCircle className="w-4 h-4 text-zinc-500" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-sm font-semibold text-zinc-300">Recent Workouts</h2>
                <button
                  onClick={() => setActiveTab('log')}
                  className="text-xs text-emerald-400 font-medium"
                >
                  View All
                </button>
              </div>
              {activities.length === 0 ? (
                <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-6 text-center text-sm text-zinc-500">
                  No workouts logged yet. Tap any activity above to start.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activities.slice(0, 3).map((act) => (
                    <ActivityCard key={act.id} activity={act} onDelete={deleteActivity} />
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
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  filterType === 'all' ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
                }`}
              >
                All ({activities.length})
              </button>
              {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => (
                <button
                  key={key}
                  onClick={() => setFilterType(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                    filterType === key ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
                  }`}
                >
                  {meta.label}
                </button>
              ))}
            </div>

            {filteredActivities.length === 0 ? (
              <p className="text-center text-sm text-zinc-500 py-10">No matching records.</p>
            ) : (
              <div className="space-y-3">
                {filteredActivities.map((act) => (
                  <ActivityCard key={act.id} activity={act} onDelete={deleteActivity} />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'record' && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 block mb-1.5">Activity Type</label>
              <select
                value={selectedType}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedType(val);
                  if (!ACTIVITY_TYPES[val].supportsGps) setRecordMode('manual');
                }}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
              >
                {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
              <button
                type="button"
                disabled={!ACTIVITY_TYPES[selectedType].supportsGps}
                onClick={() => setRecordMode('live')}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  recordMode === 'live'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-400 disabled:opacity-40'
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
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                    {gpsError}
                  </div>
                )}

                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-400">Elapsed Time</p>
                  <p className="text-4xl font-mono font-bold text-zinc-100 mt-1">
                    {formatDuration(elapsedSeconds)}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-800">
                  <div>
                    <p className="text-xs text-zinc-400">Distance</p>
                    <p className="text-xl font-bold text-emerald-400">
                      {(liveDistanceMeters / 1000).toFixed(2)} km
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-400">Avg Pace</p>
                    <p className="text-xl font-bold text-zinc-100">
                      {formatPace(
                        computeDerivedMetrics(liveDistanceMeters, elapsedSeconds).paceSecondsPerKm
                      )}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-zinc-500">GPS Samples Captured: {gpsPoints.length}</p>

                <div className="flex justify-center gap-3 pt-2">
                  {trackingStatus === 'idle' && (
                    <button
                      onClick={startLiveTracking}
                      className="flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm"
                    >
                      <Play className="w-4 h-4" /> Start GPS
                    </button>
                  )}

                  {trackingStatus === 'recording' && (
                    <button
                      onClick={pauseLiveTracking}
                      className="flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm"
                    >
                      <Pause className="w-4 h-4" /> Pause
                    </button>
                  )}

                  {trackingStatus === 'paused' && (
                    <>
                      <button
                        onClick={startLiveTracking}
                        className="flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm"
                      >
                        <Play className="w-4 h-4" /> Resume
                      </button>
                      <button
                        onClick={finishLiveTracking}
                        className="flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-500 text-white font-semibold text-sm"
                      >
                        <Square className="w-4 h-4" /> Finish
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
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                      placeholder="60"
                      value={manualMinutes}
                      onChange={(e) => setManualMinutes(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                        placeholder="Nahargarh Trail"
                        value={hikeTrail}
                        onChange={(e) => setHikeTrail(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Difficulty</label>
                      <select
                        value={hikeDifficulty}
                        onChange={(e) => setHikeDifficulty(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-sm"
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
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Stroke</label>
                      <select
                        value={swimStroke}
                        onChange={(e) => setSwimStroke(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-sm"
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
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Exercises & Sets/Reps</label>
                      <input
                        type="text"
                        placeholder="3x12 Quad sets, 3x30s Plank"
                        value={physioExercises}
                        onChange={(e) => setPhysioExercises(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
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
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Notes</label>
                  <textarea
                    rows="2"
                    placeholder="How did the session feel?"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" /> Save Workout Offline
                </button>
              </form>
            )}
          </div>
        )}

        {activeTab === 'progress' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold">Activity Breakdown</h2>
            <div className="space-y-2.5">
              {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => {
                const items = activities.filter((a) => a.type === key);
                const distKm = (
                  items.reduce((acc, a) => acc + (a.distanceMeters || 0), 0) / 1000
                ).toFixed(2);
                const mins = Math.round(
                  items.reduce((acc, a) => acc + (a.durationSeconds || 0), 0) / 60
                );

                return (
                  <div
                    key={key}
                    className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between"
                  >
                    <div>
                      <p className={`font-semibold text-sm ${meta.color}`}>{meta.label}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {items.length} sessions • {mins} mins
                      </p>
                    </div>
                    <p className="font-mono text-sm font-bold text-zinc-200">{distKm} km</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-1">
              <h2 className="font-bold text-base">Local-First Profile</h2>
              <p className="text-xs text-zinc-400">
                All workouts are stored locally on device with provenance tracking (manual vs GPS).
              </p>
            </div>

            <button
              onClick={exportJsonBackup}
              className="w-full py-3 px-4 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 flex items-center justify-between text-sm font-medium"
            >
              <span>Export JSON Activity Backup</span>
              <Download className="w-4 h-4 text-emerald-400" />
            </button>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-zinc-950/95 backdrop-blur border-t border-zinc-800 grid grid-cols-5 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'log', label: 'Log', icon: Calendar },
          { id: 'record', label: 'Record', icon: PlusCircle },
          { id: 'progress', label: 'Progress', icon: BarChart2 },
          { id: 'profile', label: 'Profile', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-1 py-1 text-[11px] font-medium ${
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

function ActivityCard({ activity, onDelete }) {
  const meta = ACTIVITY_TYPES[activity.type] || ACTIVITY_TYPES.walking;
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className={`text-sm font-bold ${meta.color}`}>{meta.label}</span>
            <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
              {activity.source}
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">{activity.activityDate}</p>
        </div>
        <button
          onClick={() => onDelete(activity)}
          className="text-zinc-500 hover:text-red-400 p-1"
          aria-label="Delete workout"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800/80 text-xs">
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

      {activity.notes && <p className="text-xs text-zinc-400 italic">"{activity.notes}"</p>}
    </div>
  );
}
