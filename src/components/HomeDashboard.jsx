import React, { useState, useMemo } from 'react';
import {
  Clock,
  MapPin,
  Gauge,
  Footprints,
  Pencil,
  Trash2,
  ChevronRight,
  Flame,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ReferenceLine,
  Cell,
} from 'recharts';
import { ACTIVITY_TYPES } from '../db/database';
import { formatDuration, formatPace } from '../domain/metrics';

function toIsoDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function HomeDashboard({
  activities = [],
  gear = [],
  weeklyGoalKm = 25,
  dailyStepGoal = 5000,
  onQuickLog,
  onEditActivity,
  onDeleteActivity,
  onViewHistory,
}) {
  const [chartMode, setChartMode] = useState('distance'); // 'distance' | 'steps'
  const [selectedBarIndex, setSelectedBarIndex] = useState(6); // default to Today

  const gearMap = useMemo(() => {
    const map = {};
    gear.forEach((g) => {
      map[g.uuid] = g.name.replace(/\s*Walking Shoes$/i, '').replace(/\s*Running Shoes$/i, '');
    });
    return map;
  }, [gear]);

  // Last 7 days rolling data
  const last7Days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const iso = toIsoDate(d);
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
      const dayActs = activities.filter((a) => a.activityDate === iso);

      const distKm = Number(
        (dayActs.reduce((sum, a) => sum + (a.distanceMeters || 0), 0) / 1000).toFixed(2)
      );
      const steps = dayActs.reduce((sum, a) => sum + (a.steps || 0), 0);
      const durationSec = dayActs.reduce((sum, a) => sum + (a.durationSeconds || 0), 0);

      return { iso, day: dayLabel, distKm, steps, durationSec, count: dayActs.length };
    });
  }, [activities]);

  // Weekly & all-time aggregates
  const stats = useMemo(() => {
    const weekDistKm = Number(last7Days.reduce((s, d) => s + d.distKm, 0).toFixed(2));
    const weekSteps = last7Days.reduce((s, d) => s + d.steps, 0);
    const weekDurationSec = last7Days.reduce((s, d) => s + d.durationSec, 0);
    const weekSessions = last7Days.reduce((s, d) => s + d.count, 0);

    const allTimeDistKm = Number(
      (activities.reduce((s, a) => s + (a.distanceMeters || 0), 0) / 1000).toFixed(2)
    );
    const allTimeDurationSec = activities.reduce((s, a) => s + (a.durationSeconds || 0), 0);

    const rawPct = weeklyGoalKm > 0 ? Math.round((weekDistKm / weeklyGoalKm) * 100) : 0;
    const ringPct = Math.min(100, rawPct);

    const avgDist = (weekDistKm / 7).toFixed(2);
    const avgSteps = Math.round(weekSteps / 7);

    return {
      weekDistKm,
      weekSteps,
      weekDurationSec,
      weekSessions,
      allTimeDistKm,
      allTimeDurationSec,
      rawPct,
      ringPct,
      avgDist,
      avgSteps,
    };
  }, [activities, last7Days, weeklyGoalKm]);

  const activeBar = last7Days[selectedBarIndex] || last7Days[6];
  const recentSessions = useMemo(() => activities.slice(0, 5), [activities]);

  // SVG Ring calculations
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (stats.ringPct / 100) * circumference;

  const formatHrsMins = (sec) => {
    const h = Math.floor(sec / 3600);
    const m = Math.round((sec % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 1. Hero Goal Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold tracking-wide uppercase text-orange-500">
                7-Day Distance Goal
              </span>
              {stats.rawPct >= 100 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400">
                  {stats.rawPct}% Met
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
              <span className="text-3xl font-extrabold tracking-tight">
                {stats.weekDistKm.toFixed(2)}
              </span>
              <span className="text-sm font-medium text-zinc-500">/ {weeklyGoalKm} km</span>
            </div>
            <p className="text-xs text-zinc-500 mt-1 whitespace-nowrap truncate tabular-nums">
              All-time: {stats.allTimeDistKm} km • {formatHrsMins(stats.allTimeDurationSec)}
            </p>
          </div>

          <div className="relative w-22 h-22 shrink-0 flex items-center justify-center">
            <svg className="w-22 h-22 -rotate-90" viewBox="0 0 88 88">
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                strokeWidth="7"
                className="stroke-zinc-100 dark:stroke-zinc-800"
              />
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                strokeWidth="7"
                strokeLinecap="round"
                stroke="#f97316"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-sm font-extrabold tabular-nums">{stats.rawPct}%</span>
              <span className="text-[10px] text-zinc-500 -mt-0.5">Goal</span>
            </div>
          </div>
        </div>

        {/* 3-Stat Strip */}
        <div className="grid grid-cols-3 divide-x divide-zinc-200 dark:divide-zinc-800 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-center">
          <div>
            <p className="text-sm font-extrabold tabular-nums">
              {stats.weekSteps.toLocaleString()}
            </p>
            <p className="text-[11px] text-zinc-500">Steps</p>
          </div>
          <div>
            <p className="text-sm font-extrabold tabular-nums">
              {formatHrsMins(stats.weekDurationSec)}
            </p>
            <p className="text-[11px] text-zinc-500">Duration</p>
          </div>
          <div>
            <p className="text-sm font-extrabold tabular-nums">{stats.weekSessions}</p>
            <p className="text-[11px] text-zinc-500">Sessions</p>
          </div>
        </div>
      </div>

      {/* 2. Quick Log Activity (Horizontal Pill Chips) */}
      <div className="space-y-2">
        <h3 className="text-[11px] font-bold tracking-wider uppercase text-zinc-500 px-0.5">
          Quick Log Activity
        </h3>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => (
            <button
              key={key}
              type="button"
              onClick={() => onQuickLog?.(key)}
              className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold shadow-xs active:scale-95 transition-transform"
            >
              <span className="text-orange-500">
                <Flame className="w-3.5 h-3.5" />
              </span>
              <span>{meta.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Unified 7-Day Activity Trend Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-bold tracking-wider uppercase text-zinc-500">
            7-Day Activity Trend
          </h3>

          <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-full">
            <button
              type="button"
              onClick={() => setChartMode('distance')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                chartMode === 'distance'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              Distance
            </button>
            <button
              type="button"
              onClick={() => setChartMode('steps')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                chartMode === 'steps'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              Steps
            </button>
          </div>
        </div>

        {/* Compact Dark Pill Readout */}
        <div className="flex justify-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-bold tabular-nums">
            {activeBar.day} •{' '}
            {chartMode === 'distance'
              ? `${activeBar.distKm.toFixed(2)} km`
              : `${activeBar.steps.toLocaleString()} steps`}
          </span>
        </div>

        <div className="h-40 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={last7Days}
              margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
              onClick={(state) => {
                if (state && typeof state.activeTooltipIndex === 'number') {
                  setSelectedBarIndex(state.activeTooltipIndex);
                }
              }}
            >
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#71717a', fontSize: 11, fontWeight: 600 }}
              />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#a1a1aa', fontSize: 10 }} />
              {chartMode === 'steps' && (
                <ReferenceLine y={dailyStepGoal} stroke="#f97316" strokeDasharray="4 4" />
              )}
              {chartMode === 'distance' && (
                <ReferenceLine y={Number(stats.avgDist)} stroke="#a1a1aa" strokeDasharray="4 4" />
              )}
              <Bar
                dataKey={chartMode === 'distance' ? 'distKm' : 'steps'}
                radius={[8, 8, 4, 4]}
                background={{ fill: 'rgba(161, 161, 170, 0.12)', radius: 8 }}
              >
                {last7Days.map((entry, idx) => (
                  <Cell
                    key={entry.iso}
                    fill={idx === selectedBarIndex ? '#10b981' : '#34d399'}
                    fillOpacity={idx === selectedBarIndex ? 1 : 0.72}
                    onClick={() => setSelectedBarIndex(idx)}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <p className="text-[11px] text-zinc-500 text-center tabular-nums">
          Average: {stats.avgDist} km/day • {stats.avgSteps.toLocaleString()} steps/day
        </p>
      </div>

      {/* 4. Compact Recent Sessions */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[11px] font-bold tracking-wider uppercase text-zinc-500">
            Recent Sessions
          </h3>
          {onViewHistory && (
            <button
              type="button"
              onClick={onViewHistory}
              className="flex items-center gap-0.5 text-xs font-bold text-orange-500"
            >
              <span>History</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {recentSessions.map((act) => {
            const meta = ACTIVITY_TYPES[act.type] || { label: act.type };
            const tags = Array.isArray(act.tags) && act.tags.length > 0 ? act.tags : act.tag ? [act.tag] : [];
            const gearName = act.gearId ? gearMap[act.gearId] : null;
            const distKm = act.distanceMeters ? (act.distanceMeters / 1000).toFixed(2) : null;

            return (
              <div
                key={act.id || act.uuid}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 shadow-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold truncate">{act.title}</h4>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400"
                        >
                          {t}
                        </span>
                      ))}
                      <span className="text-[11px] text-zinc-500 truncate">
                        {meta.label} • {act.activityDate}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditActivity?.(act)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      aria-label="Edit session"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteActivity?.(act)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500"
                      aria-label="Delete session"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Single-line Aligned Metrics + Truncated Gear */}
                <div className="flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300 pt-1 border-t border-zinc-100 dark:border-zinc-800/70 tabular-nums overflow-hidden">
                  <span className="flex items-center gap-1 shrink-0">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    {formatDuration(act.durationSeconds || 0)}
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                    {distKm ? `${distKm} km` : '--'}
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    <Gauge className="w-3.5 h-3.5 text-zinc-400" />
                    {act.paceSecondsPerKm ? `${formatPace(act.paceSecondsPerKm)} /km` : '--'}
                  </span>
                  {gearName && (
                    <span className="flex items-center gap-1 min-w-0 truncate text-[11px] text-zinc-400">
                      <Footprints className="w-3 h-3 shrink-0" />
                      <span className="truncate">{gearName}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
