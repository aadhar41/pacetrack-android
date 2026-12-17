import { MapPin } from 'lucide-react';
import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  AreaChart,
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
} from 'recharts';

export function WeeklyGoalRing({ currentKm, goalKm }) {
  const safeGoal = goalKm > 0 ? goalKm : 20;
  const pct = Math.min(100, Math.round((currentKm / safeGoal) * 100));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 84 84">
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="transparent"
          stroke="var(--bg-subtle)"
          strokeWidth="7"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="transparent"
          stroke="#f97316"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-base font-extrabold text-zinc-900 dark:text-zinc-100">{pct}%</span>
        <span className="text-[10px] font-medium text-zinc-500">Goal</span>
      </div>
    </div>
  );
}

export function SevenDayBarChart({ data }) {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#71717a', fontSize: 11 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#71717a', fontSize: 10 }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(249,115,22,0.08)' }}
            contentStyle={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
              borderRadius: '10px',
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(value, name) => [
              name === 'distanceKm' ? `${value} km` : `${value} mins`,
              name === 'distanceKm' ? 'Distance' : 'Duration',
            ]}
          />
          <Bar dataKey="distanceKm" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SevenDayStepsChart({ data, dailyStepGoal = 5000 }) {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#71717a', fontSize: 11 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#71717a', fontSize: 10 }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(16,185,129,0.08)' }}
            contentStyle={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
              borderRadius: '10px',
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(val) => [`${Number(val).toLocaleString()} steps`, 'Steps']}
          />
          <ReferenceLine y={dailyStepGoal} stroke="#f97316" strokeDasharray="4 4" />
          <Bar dataKey="steps" fill="#34d399" radius={[6, 6, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PerformanceAreaChart({ data }) {
  if (!data || data.length < 2) {
    return (
      <div className="h-40 flex items-center justify-center text-xs text-zinc-500 bg-zinc-100 dark:bg-zinc-950/60 rounded-xl border border-zinc-200 dark:border-zinc-800/70 px-4 text-center">
        Log at least 2 distance workouts (Walking, Running, Hiking, or Swimming) to unlock the trend curve.
      </div>
    );
  }

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
          <defs>
            <linearGradient id="distGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f97316" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
          <XAxis
            dataKey="date"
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
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(val) => [`${val} km`, 'Distance']}
          />
          <Area
            type="monotone"
            dataKey="distanceKm"
            stroke="#f97316"
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#distGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SpeedAndPaceChart({ data }) {
  if (!data || data.length < 2) {
    return (
      <div className="h-40 flex items-center justify-center text-xs text-zinc-500 bg-zinc-100 dark:bg-zinc-950/60 rounded-xl border border-zinc-200 dark:border-zinc-800/70 px-4 text-center">
        Log at least 2 distance sessions to view speed vs. pace trends.
      </div>
    );
  }

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
          <XAxis
            dataKey="date"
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
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(val, name) => [
              name === 'speedKmh' ? `${val} km/h` : `${val} min/km`,
              name === 'speedKmh' ? 'Avg Speed' : 'Pace',
            ]}
          />
          <Bar dataKey="speedKmh" fill="#38bdf8" radius={[5, 5, 0, 0]} maxBarSize={22} />
          <Line
            type="monotone"
            dataKey="paceMins"
            stroke="#fb923c"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#fb923c' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function EffortDurationChart({ data }) {
  if (!data || data.length < 2) {
    return (
      <div className="h-40 flex items-center justify-center text-xs text-zinc-500 bg-zinc-100 dark:bg-zinc-950/60 rounded-xl border border-zinc-200 dark:border-zinc-800/70 px-4 text-center">
        Log at least 2 sessions to compare duration and RPE effort.
      </div>
    );
  }

  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
          <XAxis
            dataKey="date"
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
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(val, name) => [
              name === 'durationMins' ? `${val} mins` : `${val}/10 RPE`,
              name === 'durationMins' ? 'Duration' : 'Perceived Effort',
            ]}
          />
          <Bar dataKey="durationMins" fill="#a855f7" radius={[5, 5, 0, 0]} maxBarSize={22} />
          <Line
            type="monotone"
            dataKey="effort"
            stroke="#facc15"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#facc15' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ActivityShareBar({ breakdown }) {
  const totalMins = breakdown.reduce((sum, item) => sum + item.durationMins, 0);
  if (totalMins === 0) return null;

  return (
    <div className="space-y-2">
      <div className="h-3 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden flex">
        {breakdown
          .filter((b) => b.durationMins > 0)
          .map((b) => {
            const widthPct = (b.durationMins / totalMins) * 100;
            return (
              <div
                key={b.key}
                style={{ width: `${widthPct}%`, backgroundColor: b.hex }}
                title={`${b.name}: ${b.durationMins} mins`}
              />
            );
          })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {breakdown
          .filter((b) => b.durationMins > 0)
          .map((b) => (
            <div key={b.key} className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: b.hex }} />
              <span>{b.name}</span>
            </div>
          ))}
      </div>
    </div>
  );
}

export function GpsRoutePreview({ points }) {
  if (!points || points.length < 2) {
    return (
      <div className="h-32 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/40 flex flex-col items-center justify-center gap-1.5 text-center px-4">
        <span className="w-8 h-8 rounded-full bg-orange-500/15 text-orange-500 flex items-center justify-center">
          <MapPin className="w-4 h-4" />
        </span>
        <p className="text-xs font-bold text-zinc-600 dark:text-zinc-300">Ready for GPS lock</p>
        <p className="text-[11px] text-zinc-400">Your route track will appear here once recording starts</p>
      </div>
    );
  }

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const latSpan = maxLat - minLat || 0.0001;
  const lngSpan = maxLng - minLng || 0.0001;

  const pad = 16;
  const width = 280;
  const height = 140;

  const coords = points.map((p) => {
    const x = pad + ((p.lng - minLng) / lngSpan) * (width - pad * 2);
    const y = height - pad - ((p.lat - minLat) / latSpan) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const start = coords[0].split(',');
  const end = coords[coords.length - 1].split(',');

  return (
    <div className="rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36">
        <polyline
          fill="none"
          stroke="#10b981"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords.join(' ')}
        />
        <circle cx={start[0]} cy={start[1]} r="4.5" fill="#34d399" />
        <circle cx={end[0]} cy={end[1]} r="4.5" fill="#f97316" />
      </svg>
      <div className="flex justify-between text-[10px] text-zinc-500 px-2 pb-1">
        <span>● Start</span>
        <span>{points.length} GPS points</span>
        <span className="text-orange-500">● Finish</span>
      </div>
    </div>
  );
}
