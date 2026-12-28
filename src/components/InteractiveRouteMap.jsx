import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Play, Pause } from 'lucide-react';
import { calculateHaversineMeters } from '../domain/metrics';

export default function InteractiveRouteMap({ points = [] }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const runnerMarkerRef = useRef(null);
  const [playIdx, setPlayIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!containerRef.current || points.length < 2) return;

    const coords = points.map((p) => [p.lat, p.lng]);
    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: false });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    const line = L.polyline(coords, { color: '#f97316', weight: 4, opacity: 0.9 }).addTo(map);

    // Start (green) & Finish (red) markers
    L.circleMarker(coords[0], { radius: 6, color: '#10b981', fillColor: '#10b981', fillOpacity: 1 }).addTo(map);
    L.circleMarker(coords[coords.length - 1], { radius: 6, color: '#ef4444', fillColor: '#ef4444', fillOpacity: 1 }).addTo(map);

    // 1 km split markers
    let accDist = 0;
    let nextKm = 1;
    for (let i = 1; i < points.length; i++) {
      accDist += calculateHaversineMeters(
        points[i - 1].lat, points[i - 1].lng,
        points[i].lat, points[i].lng
      );
      if (accDist >= nextKm * 1000) {
        L.circleMarker([points[i].lat, points[i].lng], {
          radius: 5,
          color: '#18181b',
          fillColor: '#ffffff',
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip(`${nextKm} km`, { permanent: false, direction: 'top' })
          .addTo(map);
        nextKm++;
      }
    }

    runnerMarkerRef.current = L.circleMarker(coords[0], {
      radius: 7,
      color: '#ffffff',
      fillColor: '#3b82f6',
      fillOpacity: 1,
      weight: 2,
    }).addTo(map);

    map.fitBounds(line.getBounds(), { padding: [20, 20] });
    return () => map.remove();
  }, [points]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || points.length < 2) return;
    const id = setInterval(() => {
      setPlayIdx((prev) => {
        if (prev >= points.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 150);
    return () => clearInterval(id);
  }, [isPlaying, points.length]);

  useEffect(() => {
    if (runnerMarkerRef.current && points[playIdx]) {
      runnerMarkerRef.current.setLatLng([points[playIdx].lat, points[playIdx].lng]);
    }
  }, [playIdx, points]);

  if (points.length < 2) return null;

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="h-56 w-full rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 z-0"
      />
      <div className="flex items-center gap-2 px-1">
        <button
          type="button"
          onClick={() => {
            if (playIdx >= points.length - 1) setPlayIdx(0);
            setIsPlaying((v) => !v);
          }}
          className="p-1.5 rounded-full bg-orange-500 text-white"
          aria-label="Play route"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
        <input
          type="range"
          min={0}
          max={points.length - 1}
          value={playIdx}
          onChange={(e) => setPlayIdx(Number(e.target.value))}
          className="flex-1 accent-orange-500"
        />
      </div>
    </div>
  );
}
