import React, { useState, useEffect, useRef } from 'react';
import { registerPlugin } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

import {
  Play,
  Pause,
  Square,
  CheckCircle2,
  MapPin,
  Clock,
  Calendar,
  ChevronDown,
  ImagePlus,
  Tag,
  Gauge,
  Lock,
  Globe,
  EyeOff,
  RotateCcw,
  Dumbbell,
  X,
} from 'lucide-react';
import { db, ACTIVITY_TYPES } from '../db/database';
import {
  evaluateGpsStep,
  computeDerivedMetrics,
  estimateStepsFromActivity,
  computeCadenceSpm,
  formatDuration,
  formatPace,
} from '../domain/metrics';
import { estimateActivityMetrics } from '../utils/activityEstimates';
import { createMilestoneTracker } from '../utils/kmMilestoneAlert';
import { saveCompletedWalkRoute } from '../utils/routeStorage';
import { GpsRoutePreview } from './Visuals';
import {
  DurationPickerModal,
  DistancePickerModal,
  PacePickerModal,
  TagPickerModal,
  EffortPickerModal,
} from './ActivityPickers';
import MusclePickerModal from './MusclePickerModal';

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

function normalizePhotos(act) {
  if (!act) return [];
  if (Array.isArray(act.photos) && act.photos.length > 0) return act.photos;
  if (act.photoDataUrl) return [act.photoDataUrl];
  return [];
}

function resolveMetricOverride(value, wasManuallyEdited, estimate) {
  const parsedValue = Number(value);
  const hasManualValue =
    wasManuallyEdited && value.trim() !== '' && Number.isFinite(parsedValue);

  return {
    value: hasManualValue ? Math.max(0, Math.round(parsedValue)) : estimate,
    source: hasManualValue ? 'manual' : 'estimated',
  };
}

export default function RecordTab({
  selectedType,
  setSelectedType,
  recordMode,
  setRecordMode,
  gearList,
  selectedGearId,
  setSelectedGearId,
  editingActivity,
  onCancelEdit,
  onSaved,
}) {
  const [trackingStatus, setTrackingStatus] = useState('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [liveDistanceMeters, setLiveDistanceMeters] = useState(0);
  const [gpsPoints, setGpsPoints] = useState([]);
  const [gpsError, setGpsError] = useState('');
  const [currentAccuracy, setCurrentAccuracy] = useState(null);
  const [milestoneAlert, setMilestoneAlert] = useState('');
  const [completedWalk, setCompletedWalk] = useState(null);
  const [saveRouteEnabled, setSaveRouteEnabled] = useState(true);
  const [routeSaveError, setRouteSaveError] = useState('');

  const watcherIdRef = useRef(null);
  const timerRef = useRef(null);
  const accumulatedMsRef = useRef(0);
  const segmentStartMsRef = useRef(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState([]);
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [paceOverrideSec, setPaceOverrideSec] = useState(null);
  const [activityTags, setActivityTags] = useState([]);
  const [perceivedEffort, setPerceivedEffort] = useState(null);
  const [targetMuscles, setTargetMuscles] = useState([]);
  const [privateNotes, setPrivateNotes] = useState('');
  const [visibility, setVisibility] = useState('Everyone');
  const [hiddenDetails, setHiddenDetails] = useState('None');
  const [muteActivity, setMuteActivity] = useState(false);

  const [manualSteps, setManualSteps] = useState('');
  const [stepsSource, setStepsSource] = useState('manual');
  const [manualElevation, setManualElevation] = useState('');
  const [elevationManuallyEdited, setElevationManuallyEdited] = useState(false);
  const [manualCalories, setManualCalories] = useState('');
  const [caloriesManuallyEdited, setCaloriesManuallyEdited] = useState(false);
  const [physioFocus, setPhysioFocus] = useState('');
  const [physioExercises, setPhysioExercises] = useState('');
  const [swimPoolLength, setSwimPoolLength] = useState('25');
  const [swimLaps, setSwimLaps] = useState('');
  const [swimStroke, setSwimStroke] = useState('Freestyle');
  const [stairFloors, setStairFloors] = useState('');
  const [stairResistance, setStairResistance] = useState('');
  const [hikeTrail, setHikeTrail] = useState('');
  const [hikeDifficulty, setHikeDifficulty] = useState('Moderate');

  const [activePicker, setActivePicker] = useState(null);

  const estimateForActivity = (type, distance, duration, routePoints = gpsPoints) =>
    estimateActivityMetrics({
      type,
      distanceMeters: Number(distance) || 0,
      durationSeconds: Number(duration) || 0,
      hikingDifficulty: hikeDifficulty,
      stairFloors: Number(stairFloors) || 0,
      gpsAltitudesMeters: routePoints
        .map((point) => point.altitude)
        .filter((altitude) => Number.isFinite(altitude)),
    });

  useEffect(() => {
    return () => {
      stopBackgroundWatcher();
    };
  }, []);

  useEffect(() => {
    if (!editingActivity) return;
    setRecordMode('manual');
    setSelectedType(editingActivity.type || 'walking');
    setTitle(editingActivity.title || '');
    setDescription(editingActivity.description || '');
    setPhotos(normalizePhotos(editingActivity));
    setManualDate(editingActivity.activityDate || new Date().toISOString().split('T')[0]);
    setStartTime(editingActivity.startTime || '08:00');
    setDurationSeconds(editingActivity.durationSeconds || 0);
    setDistanceMeters(editingActivity.distanceMeters || 0);

    const autoPace = computeDerivedMetrics(
      editingActivity.distanceMeters,
      editingActivity.durationSeconds
    ).paceSecondsPerKm;
    if (editingActivity.paceSecondsPerKm && editingActivity.paceSecondsPerKm !== autoPace) {
      setPaceOverrideSec(editingActivity.paceSecondsPerKm);
    } else {
      setPaceOverrideSec(null);
    }

    const existingTags = Array.isArray(editingActivity.tags)
      ? editingActivity.tags
      : editingActivity.tag
      ? [editingActivity.tag]
      : [];
    setActivityTags(existingTags);
    setPerceivedEffort(editingActivity.perceivedEffort ?? null);
    setTargetMuscles(
      editingActivity.type === 'physiotherapy' && Array.isArray(editingActivity.targetMuscles)
        ? editingActivity.targetMuscles
        : []
    );
    setPrivateNotes(editingActivity.notes || '');
    if (editingActivity.gearId !== undefined) {
      setSelectedGearId(editingActivity.gearId || '');
    }
    setVisibility(editingActivity.visibility || 'Everyone');
    setHiddenDetails(editingActivity.hiddenDetails || 'None');
    setMuteActivity(Boolean(editingActivity.muteActivity));

    setManualSteps(
      editingActivity.steps !== null && editingActivity.steps !== undefined
        ? String(editingActivity.steps)
        : ''
    );
    const hasManualElevation =
      editingActivity.elevationGainMeters !== null &&
      editingActivity.elevationGainMeters !== undefined &&
      editingActivity.elevationSource !== 'estimated';
    setManualElevation(hasManualElevation ? String(editingActivity.elevationGainMeters) : '');
    setElevationManuallyEdited(hasManualElevation);

    const hasManualCalories =
      editingActivity.calories !== null &&
      editingActivity.calories !== undefined &&
      editingActivity.caloriesSource !== 'estimated';
    setManualCalories(hasManualCalories ? String(editingActivity.calories) : '');
    setCaloriesManuallyEdited(hasManualCalories);

    const d = editingActivity.details || {};
    setPhysioFocus(d.focus || '');
    setPhysioExercises(d.exercises || '');
    setSwimPoolLength(d.poolLengthMeters ? String(d.poolLengthMeters) : '25');
    setSwimLaps(d.laps ? String(d.laps) : '');
    setSwimStroke(d.stroke || 'Freestyle');
    setStairFloors(d.floors ? String(d.floors) : '');
    setStairResistance(d.resistance ? String(d.resistance) : '');
    setHikeTrail(d.trail || '');
    setHikeDifficulty(d.difficulty || 'Moderate');
  }, [editingActivity]);

  // User toggles (persisted in localStorage so preferences stick between workouts)
  const [autoPauseEnabled, setAutoPauseEnabled] = useState(() => {
    return localStorage.getItem('pacetrack_auto_pause') !== '0';
  });
  const [kmAlertsEnabled, setKmAlertsEnabled] = useState(() => {
    return localStorage.getItem('pacetrack_km_alerts') !== '0';
  });
  const [isAutoPaused, setIsAutoPaused] = useState(false);

  // Mutable refs so GPS callbacks don't trigger extra re-renders or stale closures
  const lastSplitKmRef = useRef(0);
  const milestoneTrackerRef = useRef(createMilestoneTracker({ onAlert: ({ message }) => setMilestoneAlert(message) }));
  const lowSpeedSinceRef = useRef(null);
  const trackingStatusRef = useRef(trackingStatus);
  const elapsedSecondsRef = useRef(elapsedSeconds);

  useEffect(() => {
    trackingStatusRef.current = trackingStatus;
  }, [trackingStatus]);

  useEffect(() => {
    elapsedSecondsRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    localStorage.setItem('pacetrack_auto_pause', autoPauseEnabled ? '1' : '0');
  }, [autoPauseEnabled]);

  useEffect(() => {
    localStorage.setItem('pacetrack_km_alerts', kmAlertsEnabled ? '1' : '0');
  }, [kmAlertsEnabled]);

  const liveDistanceMetersRef = useRef(0);
  const autoPauseEnabledRef = useRef(autoPauseEnabled);
  const kmAlertsEnabledRef = useRef(kmAlertsEnabled);
  const isAutoPausedRef = useRef(isAutoPaused);

  useEffect(() => {
    liveDistanceMetersRef.current = liveDistanceMeters;
  }, [liveDistanceMeters]);

  useEffect(() => {
    autoPauseEnabledRef.current = autoPauseEnabled;
  }, [autoPauseEnabled]);

  useEffect(() => {
    kmAlertsEnabledRef.current = kmAlertsEnabled;
  }, [kmAlertsEnabled]);

  useEffect(() => {
    isAutoPausedRef.current = isAutoPaused;
  }, [isAutoPaused]);

  const speakAndVibrate = async (message) => {
    if (!Capacitor.isNativePlatform()) {
      console.log('[Split Alert]', message);
      return;
    }

    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } catch (_) {}

    try {
      await TextToSpeech.speak({
        text: message,
        lang: 'en-IN',
        rate: 1.0,
        pitch: 1.0,
        volume: 1.0,
      });
    } catch (_) {}
  };

  const resetSplitAndAutoPauseRefs = () => {
    lastSplitKmRef.current = 0;
    milestoneTrackerRef.current.reset();
    lowSpeedSinceRef.current = null;
    setIsAutoPaused(false);
  };


  useEffect(() => {
    if (trackingStatus === 'recording') {
      if (!segmentStartMsRef.current) {
        segmentStartMsRef.current = Date.now();
      }
      timerRef.current = setInterval(() => {
        const liveMs = accumulatedMsRef.current + (Date.now() - segmentStartMsRef.current);
        setElapsedSeconds(Math.floor(liveMs / 1000));
      }, 500);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [trackingStatus]);

  const stopBackgroundWatcher = async () => {
    if (watcherIdRef.current !== null) {
      try {
        await BackgroundGeolocation.removeWatcher({ id: watcherIdRef.current });
      } catch (_) {}
      watcherIdRef.current = null;
    }
    KeepAwake.allowSleep().catch(() => {});
  };

  const handleBackgroundLocation = (location, error) => {
    if (error) {
      if (error.code === 'NOT_AUTHORIZED') {
        setGpsError(
          'Background location denied. Open Android Settings -> Apps -> PaceTrack -> Permissions -> Location -> Allow all the time.'
        );
      } else {
        setGpsError(`GPS status: ${error.message || 'Acquiring satellite fix...'}`);
      }
      return;
    }

    if (!location) return;
    const { latitude, longitude, altitude, accuracy, time, speed } = location;

    if (typeof accuracy === 'number') {
      setCurrentAccuracy(Math.round(accuracy));
    }

    setGpsPoints((prev) => {
      const last = prev.length > 0 ? prev[prev.length - 1] : null;
      const ts = time || Date.now();
      const check = evaluateGpsStep(last, latitude, longitude, accuracy, ts);

      if (!check.accept) {
        return prev;
      }

      setGpsError('');
      if (check.deltaMeters > 0) {
        const nextDistance = liveDistanceMetersRef.current + check.deltaMeters;
        liveDistanceMetersRef.current = nextDistance;
        setLiveDistanceMeters(nextDistance);

        // 1 km Split Haptic + Voice Alert
        if (kmAlertsEnabledRef.current) {
          const derived = computeDerivedMetrics(nextDistance, elapsedSecondsRef.current);
          milestoneTrackerRef.current.update({
            distanceMeters: nextDistance,
            elapsedSeconds: elapsedSecondsRef.current,
            paceSecondsPerKm: derived.paceSecondsPerKm,
          });
        }
      }

      // Auto-Pause / Auto-Resume (walking threshold: ~0.4 m/s = 1.44 km/h)
      if (autoPauseEnabledRef.current && speed !== null && speed !== undefined) {
        const now = Date.now();
        if (speed < 0.4) {
          if (!lowSpeedSinceRef.current) {
            lowSpeedSinceRef.current = now;
          } else if (
            now - lowSpeedSinceRef.current >= 15000 &&
            trackingStatusRef.current === 'recording'
          ) {
            setIsAutoPaused(true);
            setTrackingStatus('paused');
            speakAndVibrate('Workout auto paused');
          }
        } else {
          lowSpeedSinceRef.current = null;
          if (isAutoPausedRef.current && trackingStatusRef.current === 'paused') {
            setIsAutoPaused(false);
            setTrackingStatus('recording');
            speakAndVibrate('Workout resumed');
          }
        }
      }

      return [
        ...prev,
        {
          sequence: prev.length + 1,
          lat: check.lat,
          lng: check.lng,
          altitude: altitude ?? null,
          accuracy: accuracy ?? null,
          timestamp: ts,
        },
      ];
    });
  };

  const startLiveTracking = async () => {
    setGpsError('');
    setCurrentAccuracy(null);
    if (trackingStatusRef.current === 'idle') {
      resetSplitAndAutoPauseRefs();
      liveDistanceMetersRef.current = 0;
    } else {
      lowSpeedSinceRef.current = null;
      setIsAutoPaused(false);
    }

    try {
      segmentStartMsRef.current = Date.now();
      setTrackingStatus('recording');
      KeepAwake.keepAwake().catch(() => {});

      const id = await BackgroundGeolocation.addWatcher(
        {
          backgroundMessage: 'Recording GPS route in background',
          backgroundTitle: 'PaceTrack Active Workout',
          requestPermissions: true,
          stale: false,
          distanceFilter: 3,
        },
        handleBackgroundLocation
      );
      watcherIdRef.current = id;
    } catch (e) {
      setTrackingStatus('idle');
      setGpsError(
        'Could not start background GPS service. Verify Location permission is set to Allow all the time.'
      );
    }
  };

  const pauseLiveTracking = async () => {
    if (segmentStartMsRef.current) {
      accumulatedMsRef.current += Date.now() - segmentStartMsRef.current;
      segmentStartMsRef.current = null;
      setElapsedSeconds(Math.floor(accumulatedMsRef.current / 1000));
    }
    setTrackingStatus('paused');
    await stopBackgroundWatcher();
  };

  const finishLiveTracking = async () => {
    await stopBackgroundWatcher();
    const finalSeconds =
      segmentStartMsRef.current !== null
        ? Math.floor((accumulatedMsRef.current + (Date.now() - segmentStartMsRef.current)) / 1000)
        : Math.floor(accumulatedMsRef.current / 1000);

    const roundedMeters = Math.round(liveDistanceMeters);
    const derived = computeDerivedMetrics(roundedMeters, finalSeconds);
    const estimates = estimateForActivity(selectedType, roundedMeters, finalSeconds, gpsPoints);
    const elevation = resolveMetricOverride(
      manualElevation,
      elevationManuallyEdited,
      estimates.elevationGainMeters
    );
    const calories = resolveMetricOverride(
      manualCalories,
      caloriesManuallyEdited,
      estimates.caloriesKcal
    );
    const uuid = crypto.randomUUID();

    await db.transaction('rw', db.activities, db.gpsPoints, async () => {
      await db.activities.add({
        uuid,
        title: title.trim() || `${ACTIVITY_TYPES[selectedType]?.label} Session`,
        description: description.trim() || null,
        type: selectedType,
        source: 'gps',
        status: 'completed',
        activityDate: new Date().toISOString().split('T')[0],
        startTime,
        durationSeconds: finalSeconds,
        distanceMeters: roundedMeters,
        paceSecondsPerKm: derived.paceSecondsPerKm,
        speedKmh: derived.speedKmh,
        steps: estimateStepsFromActivity({
          type: selectedType,
          distanceMeters: roundedMeters,
          durationSeconds: finalSeconds,
        }),
        stepsSource: 'estimated',
        elevationGainMeters: elevation.value,
        elevationSource: elevation.source,
        calories: calories.value,
        caloriesSource: calories.source,
        tags: activityTags,
        tag: activityTags[0] || null,
        perceivedEffort,
        targetMuscles: [],
        gearId: selectedGearId || null,
        visibility,
        hiddenDetails,
        muteActivity,
        photos,
        photoDataUrl: photos[0] || null,
        details: { gpsPointCount: gpsPoints.length },
        notes: privateNotes.trim() || null,
        createdAt: Date.now(),
      });

      if (gpsPoints.length > 0) {
        await db.gpsPoints.bulkAdd(gpsPoints.map((pt) => ({ ...pt, activityUuid: uuid })));
      }
    });

    resetManualForm();
    accumulatedMsRef.current = 0;
    segmentStartMsRef.current = null;
    setTrackingStatus('idle');
    setElapsedSeconds(0);
    setLiveDistanceMeters(0);
    setGpsPoints([]);
    resetSplitAndAutoPauseRefs();
    liveDistanceMetersRef.current = 0;
    setCompletedWalk({
      activityUuid: uuid,
      title: title.trim() || `${ACTIVITY_TYPES[selectedType]?.label} Session`,
      points: gpsPoints.map((point) => ({ ...point })),
      distanceMeters: roundedMeters,
      durationSeconds: finalSeconds,
    });
  };

  const compressImageFile = (file) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 800;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.onerror = () => resolve(null);
        img.src = reader.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

  const handleMultiplePhotosUpload = async (e) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;

    const compressedList = await Promise.all(fileList.map(compressImageFile));
    const valid = compressedList.filter(Boolean);
    setPhotos((prev) => [...prev, ...valid]);
    e.target.value = '';
  };

  const removePhotoAt = (idx) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetManualForm = () => {
    setTitle('');
    setDescription('');
    setPhotos([]);
    setDurationSeconds(0);
    setDistanceMeters(0);
    setPaceOverrideSec(null);
    setActivityTags([]);
    setPerceivedEffort(null);
    setTargetMuscles([]);
    setPrivateNotes('');
    setManualSteps('');
    setManualElevation('');
    setElevationManuallyEdited(false);
    setManualCalories('');
    setCaloriesManuallyEdited(false);
    setPhysioFocus('');
    setPhysioExercises('');
    setSwimLaps('');
    setStairFloors('');
    setStairResistance('');
    setHikeTrail('');
    setMuteActivity(false);
    if (editingActivity && onCancelEdit) {
      onCancelEdit();
    }
  };

  const handleSaveManual = async (e) => {
    e.preventDefault();
    if (durationSeconds <= 0) return;

    let finalDistanceMeters = distanceMeters > 0 ? distanceMeters : null;
    if (selectedType === 'swimming' && swimLaps && swimPoolLength) {
      finalDistanceMeters = Math.round(Number(swimLaps) * Number(swimPoolLength));
    }

    const derived = computeDerivedMetrics(finalDistanceMeters, durationSeconds);
    const finalPace = paceOverrideSec !== null ? paceOverrideSec : derived.paceSecondsPerKm;
    const estimates = estimateForActivity(
      selectedType,
      finalDistanceMeters,
      durationSeconds
    );
    const elevation = resolveMetricOverride(
      manualElevation,
      elevationManuallyEdited,
      estimates.elevationGainMeters
    );
    const calories = resolveMetricOverride(
      manualCalories,
      caloriesManuallyEdited,
      estimates.caloriesKcal
    );

    const details = editingActivity?.details ? { ...editingActivity.details } : {};
    if (selectedType === 'physiotherapy') {
      details.focus = physioFocus || null;
      details.exercises = physioExercises || null;
    } else if (selectedType === 'swimming') {
      details.poolLengthMeters = swimPoolLength ? Number(swimPoolLength) : null;
      details.laps = swimLaps ? Number(swimLaps) : null;
      details.stroke = swimStroke;
    } else if (selectedType === 'stair_stepper') {
      details.floors = stairFloors ? Number(stairFloors) : null;
      details.resistance = stairResistance ? Number(stairResistance) : null;
    } else if (selectedType === 'hiking') {
      details.trail = hikeTrail || null;
      details.difficulty = hikeDifficulty;
    }

    const payload = {
      title: title.trim() || `${ACTIVITY_TYPES[selectedType]?.label} Workout`,
      description: description.trim() || null,
      type: selectedType,
      activityDate: manualDate,
      startTime,
      durationSeconds,
      distanceMeters: finalDistanceMeters,
      paceSecondsPerKm: finalPace,
      speedKmh: derived.speedKmh,
      steps: manualSteps !== '' ? parseInt(manualSteps, 10) : null,
      stepsSource: manualSteps !== '' ? stepsSource : null,
      elevationGainMeters: elevation.value,
      elevationSource: elevation.source,
      calories: calories.value,
      caloriesSource: calories.source,
      tags: activityTags,
      tag: activityTags[0] || null,
      perceivedEffort,
      targetMuscles: selectedType === 'physiotherapy' ? targetMuscles : [],
      gearId: selectedGearId || null,
      visibility,
      hiddenDetails,
      muteActivity,
      photos,
      photoDataUrl: photos[0] || null,
      details,
      notes: privateNotes.trim() || null,
    };

    if (editingActivity?.id) {
      await db.activities.update(editingActivity.id, {
        ...payload,
        updatedAt: Date.now(),
      });
    } else {
      await db.activities.add({
        ...payload,
        uuid: crypto.randomUUID(),
        source: 'manual',
        status: 'completed',
        createdAt: Date.now(),
      });
    }

    resetManualForm();
    await onSaved();
  };

  const calculatedPaceSec =
    paceOverrideSec !== null
      ? paceOverrideSec
      : computeDerivedMetrics(distanceMeters, durationSeconds).paceSecondsPerKm;

  const canSaveManual =
    durationSeconds > 0 && (selectedType !== 'swimming' || Number(swimLaps) > 0);

  const manualDistanceForEstimate =
    selectedType === 'swimming'
      ? Number(swimLaps || 0) * Number(swimPoolLength || 25)
      : distanceMeters;
  const manualEstimates =
    recordMode === 'live'
      ? null
      : estimateForActivity(selectedType, manualDistanceForEstimate, durationSeconds);

  const cardClass =
    'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl';

  return (
    <div className="pacetrack-scroll-page record-tab-scroll h-full overflow-y-auto space-y-4">
      {editingActivity ? (
        <div className="flex items-center justify-between bg-orange-500/15 border border-orange-500/40 rounded-xl px-3.5 py-2.5">
          <div>
            <p className="text-xs font-bold text-orange-500">Editing Session</p>
            <p className="text-[11px] text-zinc-500">
              Source: {(editingActivity?.source || 'manual').toUpperCase()} • {editingActivity?.activityDate || ''}
            </p>
          </div>
          <button
            type="button"
            onClick={resetManualForm}
            className="text-xs font-bold px-3 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700"
          >
            Cancel Edit
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 bg-zinc-200/70 dark:bg-zinc-900 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setRecordMode('manual')}
            className={`py-2 rounded-lg text-xs font-semibold transition ${
              recordMode === 'manual'
                ? 'bg-orange-500 text-white dark:text-zinc-950'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Manual Activity
          </button>
          <button
            type="button"
            disabled={!ACTIVITY_TYPES[selectedType].supportsGps}
            onClick={() => setRecordMode('live')}
            className={`py-2 rounded-lg text-xs font-semibold transition ${
              recordMode === 'live'
                ? 'bg-orange-500 text-white dark:text-zinc-950'
                : 'text-zinc-600 dark:text-zinc-400 disabled:opacity-35'
            }`}
          >
            GPS Recorder
          </button>
        </div>
      )}

      {completedWalk ? (
        <div className={`${cardClass} rounded-2xl p-5 text-center space-y-4`}>
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <h2 className="text-xl font-extrabold">Walk complete</h2>
          <p className="text-sm text-zinc-500">{(completedWalk.distanceMeters / 1000).toFixed(2)} km • {formatDuration(completedWalk.durationSeconds)}</p>
          {completedWalk.points.length >= 2 ? (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-left">
              <span><b className="text-sm">Save Route</b><span className="block text-[11px] text-zinc-500">Store this GPS track in Saved GPS Routes</span></span>
              <input type="checkbox" checked={saveRouteEnabled} onChange={(e) => setSaveRouteEnabled(e.target.checked)} className="w-5 h-5 accent-orange-500" />
            </label>
          ) : <p className="text-xs text-zinc-500">A route needs at least two GPS points.</p>}
          {routeSaveError && <p className="text-xs text-red-500">{routeSaveError}</p>}
          <button type="button" onClick={async () => {
            setRouteSaveError('');
            try {
              if (saveRouteEnabled && completedWalk.points.length >= 2) await saveCompletedWalkRoute(completedWalk);
              setCompletedWalk(null);
              await onSaved();
            } catch (error) {
              setRouteSaveError(error?.message || 'Could not save route');
            }
          }} className="w-full py-3 rounded-full bg-orange-500 text-white font-bold text-sm">{saveRouteEnabled && completedWalk.points.length >= 2 ? 'Save Route & Finish' : 'Finish'}</button>
          <button type="button" onClick={async () => { setCompletedWalk(null); await onSaved(); }} className="text-xs font-bold text-zinc-500">Skip route & finish</button>
        </div>
      ) : recordMode === 'live' && ACTIVITY_TYPES[selectedType].supportsGps && !editingActivity ? (
        <div className={`${cardClass} rounded-2xl p-5 text-center space-y-5`}>
          {gpsError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 dark:text-red-300">
              {gpsError}
            </div>
          )}

          <div>
            <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold">
              {trackingStatus === 'recording'
                ? currentAccuracy !== null
                  ? `● Background GPS (±${currentAccuracy}m)`
                  : '● Acquiring GPS...'
                : 'Ready'}
            </span>
            <p className="text-5xl font-mono font-bold mt-3 tracking-tight">
              {formatDuration(elapsedSeconds)}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <div className="bg-zinc-100 dark:bg-zinc-950/70 rounded-xl p-2.5">
              <p className="text-[10px] text-zinc-500">Distance</p>
              <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {(liveDistanceMeters / 1000).toFixed(2)} km
              </p>
            </div>
            <div className="bg-zinc-100 dark:bg-zinc-950/70 rounded-xl p-2.5">
              <p className="text-[11px] font-medium text-zinc-500">Avg Pace</p>
              <p className="text-base font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap mt-0.5">
                {formatPace(
                  computeDerivedMetrics(liveDistanceMeters, elapsedSeconds).paceSecondsPerKm
                )}
              </p>
            </div>
            <div className="bg-zinc-100 dark:bg-zinc-950/70 rounded-xl p-2.5">
              <p className="text-[10px] text-zinc-500">Est. Steps</p>
              <p className="text-base font-bold text-orange-500 mt-0.5">
                {(
                  estimateStepsFromActivity({
                    type: selectedType,
                    distanceMeters: liveDistanceMeters,
                    durationSeconds: elapsedSeconds,
                  }) || 0
                ).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAutoPauseEnabled((prev) => !prev)}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                autoPauseEnabled
                  ? 'bg-orange-500/10 border-orange-500/40 text-orange-600 dark:text-orange-400'
                  : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              Auto-Pause: {autoPauseEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setKmAlertsEnabled((prev) => !prev)}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                kmAlertsEnabled
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                  : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              1 km Alerts: {kmAlertsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {isAutoPaused && (
            <div className="text-center text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl py-1.5">
              Auto-paused while stationary — move to resume
            </div>
          )}
          {milestoneAlert && <div className="text-center text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 rounded-xl py-1.5">{milestoneAlert}</div>}

          <GpsRoutePreview points={gpsPoints} />

          <div className="flex justify-center gap-3 pt-1">
            {trackingStatus === 'idle' && (
              <button
                type="button"
                onClick={startLiveTracking}
                className="w-full py-3.5 rounded-full bg-orange-500 text-white dark:text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20"
              >
                <Play className="w-4 h-4 fill-current" /> Start GPS Workout
              </button>
            )}

            {trackingStatus === 'recording' && (
              <button
                type="button"
                onClick={pauseLiveTracking}
                className="w-full py-3.5 rounded-full bg-amber-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2"
              >
                <Pause className="w-4 h-4 fill-current" /> Pause
              </button>
            )}

            {trackingStatus === 'paused' && (
              <>
                <button
                  type="button"
                  onClick={startLiveTracking}
                  className="flex-1 py-3.5 rounded-full bg-emerald-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current" /> Resume
                </button>
                <button
                  type="button"
                  onClick={finishLiveTracking}
                  className="flex-1 py-3.5 rounded-full bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Square className="w-4 h-4 fill-current" /> Save
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSaveManual} className="space-y-4">
          <div className="space-y-2.5">
            <input
              type="text"
              placeholder={`Title your ${ACTIVITY_TYPES[selectedType]?.label.toLowerCase()}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={`w-full ${cardClass} px-3.5 py-3 text-sm placeholder:text-zinc-400`}
            />
            <textarea
              rows="2"
              placeholder="How'd it go? Share more about your activity..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`w-full ${cardClass} px-3.5 py-2.5 text-sm placeholder:text-zinc-400`}
            />
          </div>

          <div className="relative">
            <select
              value={selectedType}
              onChange={(e) => {
                const nextType = e.target.value;
                setSelectedType(nextType);
                if (nextType !== 'physiotherapy') setTargetMuscles([]);
              }}
              className={`w-full appearance-none ${cardClass} px-3.5 py-3 text-sm font-medium`}
            >
              {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-3.5 top-3.5 pointer-events-none" />
          </div>

          <div className={selectedType === 'physiotherapy' ? 'grid grid-cols-2 gap-2.5' : 'block'}>
            {selectedType === 'physiotherapy' && (
              <button
                type="button"
                onClick={() => setActivePicker('muscles')}
                className="border border-orange-500/60 bg-white dark:bg-zinc-900/60 hover:bg-orange-500/5 rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 text-orange-500 transition min-h-[108px]"
              >
                <Dumbbell className="w-6 h-6" />
                <span className="text-xs font-bold text-center">
                  {targetMuscles.length > 0
                    ? `${targetMuscles.length} Muscle(s)`
                    : 'Add muscle groups'}
                </span>
              </button>
            )}

            <label className="w-full border-2 border-dashed border-orange-500/40 bg-white dark:bg-zinc-900/60 hover:bg-orange-500/5 rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 text-orange-500 cursor-pointer transition min-h-[108px]">
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleMultiplePhotosUpload}
                className="hidden"
              />
              <ImagePlus className="w-6 h-6" />
              <span className="text-xs font-bold text-center">
                {photos.length > 0 ? `Add More Photos (${photos.length})` : 'Add Photos'}
              </span>
            </label>
          </div>

          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((src, idx) => (
                <div
                  key={idx}
                  className="relative aspect-square rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800"
                >
                  <img src={src} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhotoAt(idx)}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center"
                    aria-label="Remove photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <h2 className="text-base font-bold">Activity Stats</h2>

            <div className={`flex items-center justify-between ${cardClass} px-3.5 py-2.5`}>
              <div className="flex items-center gap-2.5 text-sm">
                <Calendar className="w-4 h-4 text-zinc-400" />
                <span>Date</span>
              </div>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="bg-transparent text-sm font-medium text-right focus:outline-none"
              />
            </div>

            <div className={`flex items-center justify-between ${cardClass} px-3.5 py-2.5`}>
              <div className="flex items-center gap-2.5 text-sm">
                <Clock className="w-4 h-4 text-zinc-400" />
                <span>Start Time</span>
              </div>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="bg-transparent text-sm font-medium text-right focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setActivePicker('duration')}
              className={`w-full flex items-center justify-between ${cardClass} px-3.5 py-3 text-sm`}
            >
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-zinc-400" />
                <span>
                  {durationSeconds > 0 ? formatDuration(durationSeconds) : '0h 00m 00s *'}
                </span>
              </div>
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            </button>

            {['walking', 'running', 'hiking'].includes(selectedType) && (
              <>
                <button
                  type="button"
                  onClick={() => setActivePicker('distance')}
                  className={`w-full flex items-center justify-between ${cardClass} px-3.5 py-3 text-sm`}
                >
                  <div className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-zinc-400" />
                    <span>{(distanceMeters / 1000).toFixed(2)} km</span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-zinc-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setActivePicker('pace')}
                  className={`w-full flex items-center justify-between ${cardClass} px-3.5 py-3 text-sm`}
                >
                  <div className="flex items-center gap-2.5">
                    <Gauge className="w-4 h-4 text-zinc-400" />
                    <span>{calculatedPaceSec ? formatPace(calculatedPaceSec) : '-:-- /km'}</span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-zinc-400" />
                </button>
              </>
            )}

            {selectedType === 'swimming' && (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  placeholder="Pool (m)"
                  value={swimPoolLength}
                  onChange={(e) => setSwimPoolLength(e.target.value)}
                  className={`${cardClass} px-3 py-2.5 text-xs`}
                />
                <input
                  type="number"
                  min="1"
                  placeholder="Laps *"
                  value={swimLaps}
                  onChange={(e) => setSwimLaps(e.target.value)}
                  className={`${cardClass} px-3 py-2.5 text-xs`}
                />
                <select
                  value={swimStroke}
                  onChange={(e) => setSwimStroke(e.target.value)}
                  className={`${cardClass} px-2.5 py-2.5 text-xs`}
                >
                  <option>Freestyle</option>
                  <option>Breaststroke</option>
                  <option>Backstroke</option>
                </select>
              </div>
            )}

            {selectedType === 'physiotherapy' && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Session Focus (e.g., Lower Back / Knee)"
                  value={physioFocus}
                  onChange={(e) => setPhysioFocus(e.target.value)}
                  className={`w-full ${cardClass} px-3.5 py-2.5 text-xs`}
                />
                <input
                  type="text"
                  placeholder="Exercises & Sets/Reps (e.g., 3x12 Quad sets)"
                  value={physioExercises}
                  onChange={(e) => setPhysioExercises(e.target.value)}
                  className={`w-full ${cardClass} px-3.5 py-2.5 text-xs`}
                />
              </div>
            )}

            {selectedType === 'stair_stepper' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Floors Climbed"
                  value={stairFloors}
                  onChange={(e) => setStairFloors(e.target.value)}
                  className={`${cardClass} px-3.5 py-2.5 text-xs`}
                />
                <input
                  type="number"
                  placeholder="Resistance (1-20)"
                  value={stairResistance}
                  onChange={(e) => setStairResistance(e.target.value)}
                  className={`${cardClass} px-3.5 py-2.5 text-xs`}
                />
              </div>
            )}

            {selectedType === 'hiking' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Trail Name"
                  value={hikeTrail}
                  onChange={(e) => setHikeTrail(e.target.value)}
                  className={`${cardClass} px-3.5 py-2.5 text-xs`}
                />
                <select
                  value={hikeDifficulty}
                  onChange={(e) => setHikeDifficulty(e.target.value)}
                  className={`${cardClass} px-3.5 py-2.5 text-xs`}
                >
                  <option>Easy</option>
                  <option>Moderate</option>
                  <option>Hard</option>
                </select>
              </div>
            )}
          </div>

          <div className="space-y-2.5 pt-2">
            <h2 className="text-base font-bold">Details</h2>

            <button
              type="button"
              onClick={() => setActivePicker('tag')}
              className={`w-full flex items-center justify-between ${cardClass} px-3.5 py-3 text-sm`}
            >
              <div className="flex items-center gap-2.5">
                <Tag className="w-4 h-4 text-zinc-400" />
                <span>{activityTags.length > 0 ? activityTags.join(', ') : 'Activity Tags'}</span>
              </div>
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            </button>

            <button
              type="button"
              onClick={() => setActivePicker('effort')}
              className={`w-full flex items-center justify-between ${cardClass} px-3.5 py-3 text-sm`}
            >
              <div className="flex items-center gap-2.5">
                <Gauge className="w-4 h-4 text-zinc-400" />
                <span>
                  {perceivedEffort
                    ? `Perceived Effort: ${perceivedEffort}/10`
                    : 'How hard was this workout?'}
                </span>
              </div>
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            </button>

            <div className={`${cardClass} px-3.5 py-2.5 flex items-start gap-2.5`}>
              <Lock className="w-4 h-4 text-zinc-400 mt-1 shrink-0" />
              <textarea
                rows="2"
                placeholder="Jot down private notes here. Only you can see these."
                value={privateNotes}
                onChange={(e) => setPrivateNotes(e.target.value)}
                className="w-full bg-transparent text-xs placeholder:text-zinc-400 focus:outline-none"
              />
            </div>

            <div className="relative">
              <select
                value={selectedGearId}
                onChange={(e) => setSelectedGearId(e.target.value)}
                className={`w-full appearance-none ${cardClass} px-3.5 py-3 text-sm`}
              >
                <option value="">No gear / shoes selected</option>
                {gearList.map((g) => (
                  <option key={g.uuid} value={g.uuid}>
                    👟 {g.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-3.5 top-3.5 pointer-events-none" />
            </div>

            {(() => {
              const est = estimateStepsFromActivity({
                type: selectedType,
                distanceMeters: manualDistanceForEstimate,
                durationSeconds,
              });
              if (!manualEstimates) return null;
              return (
                <div className="flex items-center justify-between gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 text-xs">
                  <span className="min-w-0 flex-[1_1_auto] break-words text-zinc-600 dark:text-zinc-300">
                    {est > 0 ? (
                      <>
                        Stride estimate: <strong>~{est.toLocaleString()} steps</strong> (
                        {computeCadenceSpm(est, durationSeconds) || 0} spm)
                      </>
                    ) : (
                      'Stride estimate unavailable'
                    )}
                    <span className="block mt-1 text-[10px]">
                      Auto: ~{manualEstimates.elevationGainMeters} m elevation · ~
                      {manualEstimates.caloriesKcal} kcal at 105 kg
                    </span>
                  </span>
                  {est > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualSteps(String(est));
                        setStepsSource('estimated');
                      }}
                      className="shrink-0 px-2.5 py-1 rounded-full bg-emerald-500 text-zinc-950 font-bold text-[11px]"
                    >
                      Apply
                    </button>
                  )}
                </div>
              );
            })()}

            <div className="metrics-input-row">
              <input
                type="number"
                min="0"
                placeholder="Steps"
                value={manualSteps}
                onChange={(e) => {
                  setManualSteps(e.target.value);
                  setStepsSource('manual');
                }}
                className={`${cardClass} w-full min-w-0 max-w-full px-3 py-2.5 text-xs`}
              />
              <div className="space-y-1">
                <input
                  type="number"
                  min="0"
                  placeholder="Elev (m)"
                  aria-label="Elevation gain in meters"
                  value={
                    elevationManuallyEdited
                      ? manualElevation
                      : String(manualEstimates?.elevationGainMeters ?? 0)
                  }
                  onChange={(e) => {
                    setManualElevation(e.target.value);
                    setElevationManuallyEdited(true);
                  }}
                  className={`${cardClass} w-full min-w-0 max-w-full px-3 py-2.5 text-xs`}
                />
                {elevationManuallyEdited && (
                  <button
                    type="button"
                    onClick={() => {
                      setManualElevation('');
                      setElevationManuallyEdited(false);
                    }}
                    className="text-[10px] text-emerald-600 dark:text-emerald-400 text-left"
                  >
                    Use auto estimate
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <input
                  type="number"
                  min="0"
                  placeholder="Calories"
                  aria-label="Calories in kilocalories"
                  value={
                    caloriesManuallyEdited
                      ? manualCalories
                      : String(manualEstimates?.caloriesKcal ?? 0)
                  }
                  onChange={(e) => {
                    setManualCalories(e.target.value);
                    setCaloriesManuallyEdited(true);
                  }}
                  className={`${cardClass} w-full min-w-0 max-w-full px-3 py-2.5 text-xs`}
                />
                {caloriesManuallyEdited && (
                  <button
                    type="button"
                    onClick={() => {
                      setManualCalories('');
                      setCaloriesManuallyEdited(false);
                    }}
                    className="text-[10px] text-emerald-600 dark:text-emerald-400 text-left"
                  >
                    Use auto estimate
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <h2 className="text-base font-bold">Visibility</h2>

            <div className={`${cardClass} px-3.5 py-2.5`}>
              <p className="text-[10px] text-zinc-500">Who can see</p>
              <div className="flex items-center gap-2 text-sm mt-0.5">
                <Globe className="w-4 h-4 text-zinc-400" />
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="bg-transparent font-medium focus:outline-none w-full"
                >
                  <option className="bg-white dark:bg-zinc-900" value="Everyone">Everyone</option>
                  <option className="bg-white dark:bg-zinc-900" value="Followers">Followers</option>
                  <option className="bg-white dark:bg-zinc-900" value="Only You">Only You</option>
                </select>
              </div>
            </div>

            <div className={`${cardClass} px-3.5 py-2.5`}>
              <p className="text-[10px] text-zinc-500">Hidden Details</p>
              <div className="flex items-center gap-2 text-sm mt-0.5">
                <EyeOff className="w-4 h-4 text-zinc-400" />
                <select
                  value={hiddenDetails}
                  onChange={(e) => setHiddenDetails(e.target.value)}
                  className="bg-transparent font-medium focus:outline-none w-full"
                >
                  <option className="bg-white dark:bg-zinc-900" value="None">None</option>
                  <option className="bg-white dark:bg-zinc-900" value="Start & End Location">Start & End Location</option>
                  <option className="bg-white dark:bg-zinc-900" value="Pace & Heart Rate">Pace & Heart Rate</option>
                </select>
              </div>
            </div>

            <label className="flex items-start justify-between gap-3 pt-1 cursor-pointer">
              <div>
                <p className="text-sm font-bold">Mute Activity</p>
                <p className="text-xs text-zinc-500">
                  Don't publish to Home or Club feeds. Still visible on your profile.
                </p>
              </div>
              <input
                type="checkbox"
                checked={muteActivity}
                onChange={(e) => setMuteActivity(e.target.checked)}
                className="w-5 h-5 mt-1 accent-orange-500 rounded"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-3">
            <button
              type="button"
              onClick={resetManualForm}
              className="w-full py-3 rounded-full border border-red-500/60 text-red-500 dark:text-red-400 font-bold text-sm flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              {editingActivity ? 'Cancel edit' : 'Discard activity'}
            </button>

            <button
              type="submit"
              disabled={!canSaveManual}
              className={`w-full py-3.5 rounded-full font-bold text-sm flex items-center justify-center gap-2 transition ${
                canSaveManual
                  ? 'bg-orange-500 text-white dark:text-zinc-950 shadow-lg shadow-orange-500/20'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {editingActivity ? 'Update Activity' : 'Save Activity'}
            </button>
          </div>
        </form>
      )}

      {activePicker === 'duration' && (
        <DurationPickerModal
          initialSeconds={durationSeconds}
          onConfirm={setDurationSeconds}
          onClose={() => setActivePicker(null)}
        />
      )}
      {activePicker === 'distance' && (
        <DistancePickerModal
          initialMeters={distanceMeters}
          onConfirm={setDistanceMeters}
          onClose={() => setActivePicker(null)}
        />
      )}
      {activePicker === 'pace' && (
        <PacePickerModal
          initialPaceSec={calculatedPaceSec}
          onConfirm={setPaceOverrideSec}
          onClear={() => setPaceOverrideSec(null)}
          onClose={() => setActivePicker(null)}
        />
      )}
      {activePicker === 'tag' && (
        <TagPickerModal
          selectedTags={activityTags}
          onConfirm={setActivityTags}
          onClose={() => setActivePicker(null)}
        />
      )}
      {activePicker === 'effort' && (
        <EffortPickerModal
          initialEffort={perceivedEffort}
          onConfirm={setPerceivedEffort}
          onClose={() => setActivePicker(null)}
        />
      )}
      {activePicker === 'muscles' && (
        <MusclePickerModal
          selectedMuscles={targetMuscles}
          onConfirm={setTargetMuscles}
          onClose={() => setActivePicker(null)}
        />
      )}
    </div>
  );
}
