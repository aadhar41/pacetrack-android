import React, { useState, useRef } from 'react';
import {
  BarChart2,
  Activity,
  Grid,
  Menu,
  Flame,
  Award,
  Trophy,
  Download,
  Upload,
  Trash2,
  Edit3,
  Share2,
  Leaf,
  Footprints,
  Route,
  Sparkles,
  Check,
} from 'lucide-react';
import { ACTIVITY_TYPES } from '../db/database';
import { formatDuration, formatPace } from '../domain/metrics';
import { buildLast7DaysSeries, buildDistanceTrendSeries } from '../domain/analytics';
import { PerformanceAreaChart, WeeklyGoalRing } from './Visuals';

export default function YouProfileTab({
  activities,
  gearList,
  weeklyGoalKm,
  onUpdateWeeklyGoal,
  onAddGear,
  onDeleteGear,
  onExportJson,
  onImportJson,
  importStatus,
  onOpenActivity,
}) {
  const [subTab, setSubTab] = useState('progress'); // 'progress' | 'activities' | 'gallery' | 'more'
  const [newGearName, setNewGearName] = useState('');
  const [isEditingBio, setIsEditingBio] = useState(false);

  const [profile, setProfile] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('pacetrack_athlete_profile') || '{}');
      return {
        name: saved.name || 'Aadhar Gaur',
        bio: saved.bio || 'Running to stay fit, clear my mind, and push my limits every day 🏃‍♂️.',
        avatar: saved.avatar || null,
        pr5k: saved.pr5k || '26:54',
      };
    } catch {
      return {
        name: 'Aadhar Gaur',
        bio: 'Running to stay fit, clear my mind, and push my limits every day 🏃‍♂️.',
        avatar: null,
        pr5k: '26:54',
      };
    }
  });

  const fileInputRef = useRef(null);
  const avatarInputRef = useRef(null);

  const saveProfile = (next) => {
    setProfile(next);
    localStorage.setItem('pacetrack_athlete_profile', JSON.stringify(next));
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 200;
        canvas.height = 200;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 200, 200);
        saveProfile({ ...profile, avatar: canvas.toDataURL('image/jpeg', 0.8) });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const shareProfileSummary = async () => {
    const totalKm = (
      activities.reduce((sum, a) => sum + (a.distanceMeters || 0), 0) / 1000
    ).toFixed(1);
    const text = `${profile.name} on PaceTrack • ${activities.length} workouts • ${totalKm} km total • 5K PR ${profile.pr5k}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${profile.name} — PaceTrack`, text });
        return;
      } catch (_) {}
    }
    navigator.clipboard?.writeText(text);
  };

  // Weekly & Streaks Calculation
  const last7Days = buildLast7DaysSeries(activities);
  const weeklyDistanceKm = Number(
    last7Days.reduce((sum, d) => sum + d.distanceKm, 0).toFixed(1)
  );
  const weeklyDurationSec = last7Days.reduce((sum, d) => sum + d.durationMins * 60, 0);
  const weeklyElevM = activities
    .filter((a) => last7Days.some((d) => d.date === a.activityDate))
    .reduce((sum, a) => sum + (a.elevationGainMeters || 0), 0);

  const distanceTrend = buildDistanceTrendSeries(activities);
  const photosOnly = activities.filter((a) => a.photoDataUrl);
  const gpsRoutesCount = activities.filter((a) => a.source === 'gps').length;

  // Dynamic Challenges
  const activeDaysThisMonth = new Set(
    activities
      .filter((a) => a.activityDate.startsWith(new Date().toISOString().slice(0, 7)))
      .map((a) => a.activityDate)
  ).size;

  const totalDistanceKm =
    activities.reduce((sum, a) => sum + (a.distanceMeters || 0), 0) / 1000;

  return (
    <div className="space-y-4">
      {/* Year in Sport Banner */}
      <div className="bg-gradient-to-r from-orange-500/15 via-zinc-900 to-zinc-900 border border-orange-500/30 rounded-2xl p-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-500 text-zinc-950 flex items-center justify-center font-black text-xs">
            2026
          </div>
          <div>
            <p className="text-xs font-bold text-zinc-100">Your Year In Sport</p>
            <p className="text-[11px] text-zinc-400">
              {activities.length} activities • {totalDistanceKm.toFixed(1)} km logged
            </p>
          </div>
        </div>
        <Sparkles className="w-4 h-4 text-orange-400" />
      </div>

      {/* Athlete Header Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            className="w-16 h-16 rounded-full bg-zinc-800 border-2 border-orange-500/60 overflow-hidden flex items-center justify-center shrink-0 text-lg font-extrabold text-orange-400"
          >
            {profile.avatar ? (
              <img src={profile.avatar} alt={profile.name} className="w-full h-full object-cover" />
            ) : (
              profile.name.slice(0, 2).toUpperCase()
            )}
          </button>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            className="hidden"
          />

          <div className="flex-1 min-w-0">
            {isEditingBio ? (
              <input
                type="text"
                value={profile.name}
                onChange={(e) => saveProfile({ ...profile, name: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1 text-sm font-bold text-zinc-100"
              />
            ) : (
              <h2 className="text-lg font-bold text-zinc-100 truncate">{profile.name}</h2>
            )}
            <p className="text-xs text-zinc-400">{activities.length} activities</p>
            <div className="flex items-center gap-3 mt-1 text-[11px] font-semibold">
              <span className="text-zinc-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-orange-400" /> Top 10% in 2026
              </span>
              <span className="text-orange-400 flex items-center gap-1">
                <Flame className="w-3 h-3 fill-current" /> Active Streak
              </span>
            </div>
          </div>
        </div>

        {isEditingBio ? (
          <textarea
            rows="2"
            value={profile.bio}
            onChange={(e) => saveProfile({ ...profile, bio: e.target.value })}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-2.5 text-xs text-zinc-200"
          />
        ) : (
          <p className="text-xs text-zinc-300 leading-relaxed">{profile.bio}</p>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setIsEditingBio(!isEditingBio)}
            className="py-2 rounded-full border border-zinc-700 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5"
          >
            {isEditingBio ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Save profile
              </>
            ) : (
              <>
                <Edit3 className="w-3.5 h-3.5" /> Edit profile
              </>
            )}
          </button>
          <button
            type="button"
            onClick={shareProfileSummary}
            className="py-2 rounded-full border border-zinc-700 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" /> Share profile
          </button>
        </div>
      </div>

      {/* 4 Sub-Tabs: Progress | Activities | Gallery | More */}
      <div className="grid grid-cols-4 border-b border-zinc-800 text-xs font-semibold">
        {[
          { id: 'progress', label: 'Progress', icon: BarChart2 },
          { id: 'activities', label: 'Activities', icon: Activity },
          { id: 'gallery', label: 'Gallery', icon: Grid },
          { id: 'more', label: 'More', icon: Menu },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`py-2.5 flex flex-col items-center gap-1 border-b-2 transition ${
                active
                  ? 'border-orange-500 text-orange-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: PROGRESS */}
      {subTab === 'progress' && (
        <div className="space-y-4">
          {/* This Week Summary + 12-Week Curve */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">This week</h3>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-zinc-950 border border-zinc-800 text-zinc-300">
                All Sports
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-[11px] text-zinc-500">Time</p>
                <p className="text-base font-extrabold text-zinc-100">
                  {formatDuration(weeklyDurationSec)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Distance</p>
                <p className="text-base font-extrabold text-orange-400">{weeklyDistanceKm} km</p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Elev Gain</p>
                <p className="text-base font-extrabold text-zinc-100">{weeklyElevM} m</p>
              </div>
            </div>
            <PerformanceAreaChart data={distanceTrend} />
          </div>

          {/* Weekly Training Log Bubble Strip (M T W T F S S) */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">Training Log</h3>
              <span className="text-xs font-bold text-emerald-400">{weeklyDistanceKm} km</span>
            </div>
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {last7Days.map((d) => {
                const hasDist = d.distanceKm > 0;
                const hasAct = d.sessions > 0;
                return (
                  <div key={d.date} className="flex flex-col items-center gap-2">
                    <span className="text-[11px] font-semibold text-zinc-400">
                      {d.day.slice(0, 1)}
                    </span>
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-[10px] font-bold transition ${
                        hasDist
                          ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                          : hasAct
                          ? 'bg-orange-500/20 border border-orange-500/50 text-orange-300'
                          : 'bg-zinc-950 border border-zinc-800 text-zinc-600'
                      }`}
                    >
                      {hasDist ? `${d.distanceKm}` : hasAct ? '✓' : '·'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Best Efforts & Goals Row */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">Best Efforts</h3>
              <span className="text-[10px] text-zinc-500">5K Personal Record</span>
            </div>
            <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black text-xs">
                  PR
                </div>
                <div>
                  <p className="text-xs font-bold text-zinc-100">5K PR</p>
                  <p className="text-[11px] text-zinc-500">Verified Personal Best</p>
                </div>
              </div>
              <input
                type="text"
                value={profile.pr5k}
                onChange={(e) => saveProfile({ ...profile, pr5k: e.target.value })}
                className="w-20 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-right font-mono text-sm font-bold text-amber-400"
              />
            </div>
          </div>

          {/* Weekly Goal Ring Card */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-zinc-100">Weekly Distance Goal</h3>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={weeklyGoalKm}
                  onChange={(e) => onUpdateWeeklyGoal(e.target.value)}
                  className="w-20 bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1 text-sm font-bold text-orange-400"
                />
                <span className="text-xs text-zinc-400">km / week</span>
              </div>
            </div>
            <WeeklyGoalRing currentKm={weeklyDistanceKm} goalKm={weeklyGoalKm} />
          </div>
        </div>
      )}

      {/* SUB-TAB 2: ACTIVITIES FEED (WITH CARBON SAVED) */}
      {subTab === 'activities' && (
        <div className="space-y-3">
          {activities.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-8">No activities recorded yet.</p>
          ) : (
            activities.map((act) => {
              const distKm = act.distanceMeters ? act.distanceMeters / 1000 : 0;
              const isCommute = act.tag === 'Commute' && distKm > 0;
              const carbonSavedKg = isCommute ? (distKm * 0.22).toFixed(2) : null;

              return (
                <div
                  key={act.id}
                  onClick={() => onOpenActivity(act)}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-bold text-orange-400">
                      {profile.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-zinc-100">{profile.name}</p>
                      <p className="text-[10px] text-zinc-500">
                        {ACTIVITY_TYPES[act.type]?.label} • {act.activityDate}
                        {act.startTime ? ` at ${act.startTime}` : ''}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-zinc-100">
                      {act.title || ACTIVITY_TYPES[act.type]?.label}
                    </h4>
                    {act.tag && (
                      <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 font-semibold">
                        {act.tag}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-zinc-800/80">
                    <div>
                      <p className="text-[10px] text-zinc-500">Distance</p>
                      <p className="text-sm font-bold text-zinc-100">
                        {act.distanceMeters !== null ? `${distKm.toFixed(2)} km` : '--'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">Time</p>
                      <p className="text-sm font-bold text-zinc-100">
                        {formatDuration(act.durationSeconds)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">
                        {carbonSavedKg ? 'Carbon Saved' : 'Avg Pace'}
                      </p>
                      {carbonSavedKg ? (
                        <p className="text-sm font-bold text-emerald-400 flex items-center gap-1">
                          <Leaf className="w-3.5 h-3.5" /> {carbonSavedKg} kg CO2
                        </p>
                      ) : (
                        <p className="text-sm font-bold text-zinc-100">
                          {act.paceSecondsPerKm ? formatPace(act.paceSecondsPerKm) : '--'}
                        </p>
                      )}
                    </div>
                  </div>

                  {act.photoDataUrl && (
                    <img
                      src={act.photoDataUrl}
                      alt="Activity"
                      className="w-full max-h-44 object-cover rounded-xl border border-zinc-800"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 3: GALLERY */}
      {subTab === 'gallery' && (
        <div>
          {photosOnly.length === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
              No workout photos attached yet. Add photos when saving a Manual Activity.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {photosOnly.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onOpenActivity(act)}
                  className="aspect-square rounded-xl overflow-hidden border border-zinc-800"
                >
                  <img
                    src={act.photoDataUrl}
                    alt={act.title || 'Workout'}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: MORE (ROUTES, GEAR, CHALLENGES, TROPHY CASE, IMPORT/EXPORT) */}
      {subTab === 'more' && (
        <div className="space-y-4">
          {/* Routes Summary */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Route className="w-5 h-5 text-orange-400" />
              <div>
                <p className="text-sm font-bold text-zinc-100">Saved GPS Routes</p>
                <p className="text-xs text-zinc-400">{gpsRoutesCount} recorded outdoor tracks</p>
              </div>
            </div>
            <span className="text-sm font-bold text-zinc-200">{gpsRoutesCount}</span>
          </div>

          {/* Gear & Shoes */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Footprints className="w-4 h-4 text-orange-400" />
              <h3 className="text-sm font-bold text-zinc-100">Gear & Walking Shoes</h3>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newGearName.trim()) return;
                onAddGear(newGearName.trim());
                setNewGearName('');
              }}
              className="flex gap-2"
            >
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
              <div className="space-y-2">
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
                          {(gearMeters / 1000).toFixed(1)} km
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteGear(g)}
                          className="text-zinc-600 hover:text-red-400"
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

          {/* Challenges */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">Challenges</h3>
              <span className="text-xs text-zinc-400">2 Active</span>
            </div>
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 font-black text-xs shrink-0">
                10x
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <p className="text-xs font-bold text-zinc-100 truncate">
                  Monthly Ten Days Active Challenge
                </p>
                <p className="text-[11px] text-zinc-400">
                  {Math.min(10, activeDaysThisMonth)} days / 10 days
                </p>
                <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 rounded-full"
                    style={{ width: `${Math.min(100, activeDaysThisMonth * 10)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Trophy Case */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">Trophy Case</h3>
              <Trophy className="w-4 h-4 text-amber-400" />
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { badge: '100', label: '100 km Club', unlocked: totalDistanceKm >= 100, color: 'text-orange-400 border-orange-500/40 bg-orange-500/15' },
                { badge: '10x', label: '10 Active Days', unlocked: activeDaysThisMonth >= 10, color: 'text-cyan-400 border-cyan-500/40 bg-cyan-500/15' },
                { badge: '5K', label: '5K Finisher', unlocked: activities.some((a) => (a.distanceMeters || 0) >= 5000), color: 'text-amber-400 border-amber-500/40 bg-amber-500/15' },
                { badge: '400m', label: '400m+ Session', unlocked: activities.some((a) => (a.distanceMeters || 0) >= 400), color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15' },
              ].map((t) => (
                <div
                  key={t.label}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 ${
                    t.unlocked ? t.color : 'border-zinc-800 bg-zinc-950 text-zinc-600 opacity-50'
                  }`}
                >
                  <Award className="w-5 h-5" />
                  <span className="text-[11px] font-black">{t.badge}</span>
                  <span className="text-[9px] leading-tight">{t.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Data Import & Export */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-zinc-100">Data Import & Export</h3>
            <p className="text-xs text-zinc-400">
              Export all activities, GPS tracks, and gear to JSON, or import a backup file without duplicates.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportJson}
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
                onChange={onImportJson}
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
    </div>
  );
}
