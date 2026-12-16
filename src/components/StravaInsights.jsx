import React, { useState, useMemo } from 'react';
import {
  Flame,
  Trophy,
  TrendingUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Zap,
  Calendar as CalendarIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceArea,
  LineChart,
  Line,
} from 'recharts';
import { ACTIVITY_TYPES } from '../db/database';
import { formatDuration } from '../domain/metrics';

function getMondayOfWeek(dateObj) {
  const d = new Date(dateObj);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toIsoDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function StravaInsights({ activities }) {
  const [selectedSport, setSelectedSport] = useState('all');
  const [sportMenuOpen, setSportMenuOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const filteredActivities = useMemo(() => {
    if (selectedSport === 'all') return activities;
    return activities.filter((a) => a.type === selectedSport);
  }, [activities, selectedSport]);

  // 1. This Week & Past 12 Weeks Series (Strava Progress Card)
  const { thisWeekSummary, twelveWeekSeries } = useMemo(() => {
    const now = new Date();
    const currentMon = getMondayOfWeek(now);
    const weeks = [];

    for (let w = 11; w >= 0; w--) {
      const start = new Date(currentMon);
      start.setDate(currentMon.getDate() - w * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      const startIso = toIsoDate(start);
      const endIso = toIsoDate(end);
      const bucket = filteredActivities.filter(
        (a) => a.activityDate >= startIso && a.activityDate <= endIso
      );

      const distKm = Number(
        (bucket.reduce((s, a) => s + (a.distanceMeters || 0), 0) / 1000).toFixed(2)
      );
      const timeMins = Math.round(
        bucket.reduce((s, a) => s + (a.durationSeconds || 0), 0) / 60
      );
      const elevM = Math.round(
        bucket.reduce((s, a) => s + (a.elevationGainMeters || 0), 0)
      );

      weeks.push({
        label: start.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
        dateRange: `${startIso.slice(5)} to ${endIso.slice(5)}`,
        distanceKm: distKm,
        timeMins,
        elevM,
      });
    }

    return {
      thisWeekSummary: weeks[weeks.length - 1] || { distanceKm: 0, timeMins: 0, elevM: 0 },
      twelveWeekSeries: weeks,
    };
  }, [filteredActivities]);

  // 2. Consecutive Weekly Streak + Monthly Calendar Grid
  const { streakWeeks, streakActivitiesCount, activeDayCounts } = useMemo(() => {
    const counts = {};
    activities.forEach((a) => {
      if (a.activityDate) {
        counts[a.activityDate] = (counts[a.activityDate] || 0) + 1;
      }
    });

    const weekSet = new Set();
    activities.forEach((a) => {
      if (!a.activityDate) return;
      const mon = getMondayOfWeek(new Date(`${a.activityDate}T00:00:00`));
      weekSet.add(toIsoDate(mon));
    });

    let streak = 0;
    const cursor = getMondayOfWeek(new Date());
    if (!weekSet.has(toIsoDate(cursor))) {
      cursor.setDate(cursor.getDate() - 7);
    }
    while (weekSet.has(toIsoDate(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 7);
    }

    return {
      streakWeeks: streak,
      streakActivitiesCount: activities.length,
      activeDayCounts: counts,
    };
  }, [activities]);

  // 3. Relative Effort Score (Duration mins * RPE factor)
  const relativeEffortData = useMemo(() => {
    const currentMon = getMondayOfWeek(new Date());
    const lastMon = new Date(currentMon);
    lastMon.setDate(currentMon.getDate() - 7);

    const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    let cumulative = 0;
    const dailyCurve = dayLabels.map((lbl, idx) => {
      const d = new Date(currentMon);
      d.setDate(currentMon.getDate() + idx);
      const iso = toIsoDate(d);
      const dayActs = activities.filter((a) => a.activityDate === iso);
      const dayScore = dayActs.reduce((sum, a) => {
        const mins = (a.durationSeconds || 0) / 60;
        const rpe = a.perceivedEffort || 4;
        return sum + Math.round(mins * (rpe / 10) * 1.15);
      }, 0);
      cumulative += dayScore;
      return { day: lbl, score: cumulative };
    });

    const lastWeekStartIso = toIsoDate(lastMon);
    const lastWeekEnd = new Date(lastMon);
    lastWeekEnd.setDate(lastMon.getDate() + 6);
    const lastWeekEndIso = toIsoDate(lastWeekEnd);

    const lastWeekScore = activities
      .filter((a) => a.activityDate >= lastWeekStartIso && a.activityDate <= lastWeekEndIso)
      .reduce((sum, a) => {
        const mins = (a.durationSeconds || 0) / 60;
        const rpe = a.perceivedEffort || 4;
        return sum + Math.round(mins * (rpe / 10) * 1.15);
      }, 0);

    return {
      thisWeekScore: cumulative,
      lastWeekScore,
      dailyCurve,
    };
  }, [activities]);

  // 4. All-Time 5K Best Efforts & 5K Prediction
  const { best5kEfforts, predicted5kSec } = useMemo(() => {
    const candidates = activities
      .filter(
        (a) =>
          (a.type === 'running' || a.type === 'walking') &&
          a.distanceMeters >= 5000 &&
          a.durationSeconds > 0
      )
      .map((a) => {
        const est5kSec = Math.round((a.durationSeconds / a.distanceMeters) * 5000);
        return {
          id: a.id || a.uuid,
          title: a.title,
          date: a.activityDate,
          type: a.type,
          timeSec: est5kSec,
        };
      })
      .sort((a, b) => a.timeSec - b.timeSec);

    const top3 = candidates.slice(0, 3);
    const prediction = top3.length > 0 ? Math.max(900, Math.round(top3[0].timeSec * 0.99)) : null;
    return { best5kEfforts: top3, predicted5kSec: prediction };
  }, [activities]);

  // 5. Training Log Mon-Sun Bubble Matrix (This Week vs Last Week)
  const trainingLogRows = useMemo(() => {
    const buildWeekRow = (mondayDate, label) => {
      let totalMins = 0;
      const days = Array.from({ length: 7 }, (_, idx) => {
        const d = new Date(mondayDate);
        d.setDate(mondayDate.getDate() + idx);
        const iso = toIsoDate(d);
        const dayActs = activities.filter((a) => a.activityDate === iso);
        const mins = Math.round(dayActs.reduce((s, a) => s + (a.durationSeconds || 0), 0) / 60);
        totalMins += mins;
        const primaryType = dayActs[0]?.type || null;
        return { iso, mins, count: dayActs.length, primaryType };
      });
      return { label, totalMins, days };
    };

    const currentMon = getMondayOfWeek(new Date());
    const lastMon = new Date(currentMon);
    lastMon.setDate(currentMon.getDate() - 7);

    return [
      buildWeekRow(currentMon, 'This week'),
      buildWeekRow(lastMon, 'Last week'),
    ];
  }, [activities]);

  // Calendar grid helper
  const year = calendarMonth.getFullYear();
  const monthIdx = calendarMonth.getMonth();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const firstWeekdayMon0 = (new Date(year, monthIdx, 1).getDay() + 6) % 7;

  const isDistanceSport =
    selectedSport === 'all' || ['walking', 'running', 'hiking', 'swimming'].includes(selectedSport);

  const cardClass =
    'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4';

  const medalStyles = [
    { badge: 'PR', bg: 'bg-amber-400 text-zinc-950 border-amber-500' },
    { badge: '2', bg: 'bg-zinc-300 text-zinc-900 border-zinc-400' },
    { badge: '3', bg: 'bg-orange-400 text-zinc-950 border-orange-500' },
  ];

  const dotColorForType = (t) => {
    if (t === 'running') return 'bg-orange-500';
    if (t === 'walking') return 'bg-emerald-500';
    if (t === 'physiotherapy') return 'bg-cyan-400';
    if (t === 'stair_stepper') return 'bg-purple-400';
    return 'bg-amber-400';
  };

  return (
    <div className="space-y-4">
      {/* 1. Strava Sport Filter + "This week" + Past 12 Weeks Chart */}
      <div className={`${cardClass} space-y-3 relative`}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">This week</h3>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSportMenuOpen((o) => !o)}
              className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
            >
              <span>
                {selectedSport === 'all' ? 'All Sports' : ACTIVITY_TYPES[selectedSport]?.label}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            </button>

            {sportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-44 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-xl z-30 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSport('all');
                    setSportMenuOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between ${
                    selectedSport === 'all' ? 'text-orange-500' : ''
                  }`}
                >
                  <span>All Sports</span>
                  {selectedSport === 'all' && <span>✓</span>}
                </button>
                {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedSport(key);
                      setSportMenuOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between ${
                      selectedSport === key ? 'text-orange-500' : ''
                    }`}
                  >
                    <span>{meta.label}</span>
                    {selectedSport === key && <span>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {isDistanceSport && (
            <div>
              <p className="text-[11px] text-zinc-500">Distance</p>
              <p className="text-lg font-extrabold mt-0.5">
                {thisWeekSummary.distanceKm.toFixed(2)} km
              </p>
            </div>
          )}
          <div>
            <p className="text-[11px] text-zinc-500">Time</p>
            <p className="text-lg font-extrabold mt-0.5">
              {thisWeekSummary.timeMins >= 60
                ? `${Math.floor(thisWeekSummary.timeMins / 60)}h ${thisWeekSummary.timeMins % 60}m`
                : `${thisWeekSummary.timeMins}m`}
            </p>
          </div>
          {isDistanceSport && (
            <div>
              <p className="text-[11px] text-zinc-500">Elev Gain</p>
              <p className="text-lg font-extrabold mt-0.5">{thisWeekSummary.elevM} m</p>
            </div>
          )}
        </div>

        <div>
          <p className="text-[11px] text-zinc-500 mb-1">Past 12 weeks</p>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={twelveWeekSeries} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="strava12w" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  interval={3}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderRadius: '10px',
                    fontSize: '11px',
                  }}
                  formatter={(val) => [
                    isDistanceSport ? `${val} km` : `${val} mins`,
                    isDistanceSport ? 'Weekly Distance' : 'Weekly Duration',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey={isDistanceSport ? 'distanceKm' : 'timeMins'}
                  stroke="#f97316"
                  strokeWidth={2.2}
                  dot={{ r: 2.5, fill: '#f97316' }}
                  fill="url(#strava12w)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 2. Streak & Monthly Activity Calendar */}
      <div className={`${cardClass} space-y-3`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-orange-500/15 text-orange-500 flex flex-col items-center justify-center">
              <Flame className="w-5 h-5 fill-current" />
              <span className="text-xs font-extrabold leading-none mt-0.5">{streakWeeks}</span>
            </div>
            <div>
              <h3 className="text-sm font-bold">{streakWeeks} Weeks Streak</h3>
              <p className="text-xs text-zinc-500">
                {streakActivitiesCount} total logged activities
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCalendarMonth(new Date(year, monthIdx - 1, 1))}
              className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-bold px-1.5">
              {calendarMonth.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
            </span>
            <button
              type="button"
              onClick={() => setCalendarMonth(new Date(year, monthIdx + 1, 1))}
              className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center pt-1">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <span key={i} className="text-[10px] font-bold text-zinc-400">
              {d}
            </span>
          ))}
          {Array.from({ length: firstWeekdayMon0 }).map((_, idx) => (
            <div key={`empty-${idx}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const dayNum = i + 1;
            const iso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const count = activeDayCounts[iso] || 0;
            return (
              <div
                key={iso}
                className={`relative h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                  count > 0
                    ? 'bg-zinc-900 dark:bg-orange-500 text-white dark:text-zinc-950'
                    : 'text-zinc-500 bg-zinc-100/70 dark:bg-zinc-800/50'
                }`}
              >
                {dayNum}
                {count > 1 && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-white dark:border-zinc-900" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Relative Effort & Target Zone */}
      <div className={`${cardClass} space-y-2`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-orange-500" />
            <h3 className="text-sm font-bold">Relative Effort</h3>
          </div>
          <span className="text-[11px] font-semibold text-zinc-500">Target: 76–150</span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold">{relativeEffortData.thisWeekScore}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  relativeEffortData.thisWeekScore >= 76 && relativeEffortData.thisWeekScore <= 150
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                    : relativeEffortData.thisWeekScore > 150
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {relativeEffortData.thisWeekScore >= 76 && relativeEffortData.thisWeekScore <= 150
                  ? 'In range'
                  : relativeEffortData.thisWeekScore > 150
                  ? 'Above range'
                  : 'Building'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Last week: {relativeEffortData.lastWeekScore}
            </p>
          </div>

          <div className="h-20 w-40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={relativeEffortData.dailyCurve}>
                <ReferenceArea y1={76} y2={150} fill="#a855f7" fillOpacity={0.14} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 9 }}
                />
                <Line
                  type="monotone"
                  dataKey="score"
                  stroke="#9333ea"
                  strokeWidth={2.5}
                  dot={{ r: 2.5, fill: '#9333ea' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 4. Performance Predictions & All-Time 5K Best Efforts Podium */}
      {best5kEfforts.length > 0 && (
        <div className={`${cardClass} space-y-3`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold">5K Best Efforts & Prediction</h3>
            </div>
            {predicted5kSec && (
              <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                Pred: {formatDuration(predicted5kSec)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center pt-1">
            {best5kEfforts.map((effort, i) => (
              <div
                key={effort.id}
                className="bg-zinc-100 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 flex flex-col items-center"
              >
                <span
                  className={`w-7 h-7 rounded-full border text-[11px] font-extrabold flex items-center justify-center ${medalStyles[i].bg}`}
                >
                  {medalStyles[i].badge}
                </span>
                <span className="text-[10px] text-zinc-500 mt-1.5">5K</span>
                <span className="text-sm font-extrabold">{formatDuration(effort.timeSec)}</span>
                <span className="text-[10px] text-zinc-400">{effort.date}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Training Log Mon-Sun Bubble Matrix */}
      <div className={`${cardClass} space-y-3`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <CalendarIcon className="w-4 h-4 text-orange-500" />
            <h3 className="text-sm font-bold">Training Log</h3>
          </div>
          <span className="text-[11px] text-zinc-500">Mon – Sun</span>
        </div>

        <div className="space-y-2.5">
          {trainingLogRows.map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-zinc-500">{row.label}</span>
                <span className="font-bold">
                  {row.totalMins >= 60
                    ? `${Math.floor(row.totalMins / 60)}h ${row.totalMins % 60}m`
                    : `${row.totalMins}m`}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5 items-center justify-items-center bg-zinc-100/70 dark:bg-zinc-950/60 rounded-xl py-2 px-2">
                {row.days.map((d) => {
                  const sizePx = d.mins === 0 ? 8 : Math.min(28, Math.max(14, Math.round(d.mins / 3)));
                  return (
                    <div
                      key={d.iso}
                      title={`${d.iso}: ${d.mins} mins`}
                      style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
                      className={`rounded-full transition-all ${
                        d.mins === 0
                          ? 'bg-zinc-300 dark:bg-zinc-700'
                          : dotColorForType(d.primaryType)
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
