import React from 'react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip,
  CartesianGrid, ReferenceLine,
} from 'recharts';
import { formatPace } from '../domain/metrics';

function tooltipStyle() {
  return { backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)', borderRadius: 10, fontSize: 11 };
}

export function ElevationChart({ data }) {
  if (!data?.length) return <p className="text-xs text-zinc-500 py-4 text-center">No elevation data available.</p>;
  return (
    <div className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ left: -24, right: 6, top: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
          <XAxis dataKey="distanceKm" tick={{ fill: '#71717a', fontSize: 9 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: '#71717a', fontSize: 9 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle()} formatter={(v) => [`${Math.round(v)} m`, 'Elevation']} />
          <Area type="monotone" dataKey="elevation" stroke="#71717a" fill="#a1a1aa" fillOpacity={0.28} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PaceChart({ data, avgPace }) {
  if (!data?.length) return <p className="text-xs text-zinc-500 py-4 text-center">No pace data available.</p>;
  const chartData = data.map((d, i) => ({ ...d, paceSec: d.paceSec || (i ? 300 : 300) }));
  return (
    <div className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ left: -24, right: 6, top: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
          <XAxis dataKey="distanceKm" tick={{ fill: '#71717a', fontSize: 9 }} tickLine={false} axisLine={false} />
          <YAxis reversed tick={{ fill: '#71717a', fontSize: 9 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle()} formatter={(v) => [formatPace(v), 'Pace']} />
          {avgPace && <ReferenceLine y={avgPace} stroke="#f97316" strokeDasharray="5 5" />}
          <Area type="monotone" dataKey="paceSec" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.22} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
