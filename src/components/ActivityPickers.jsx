import React, { useState, useRef } from 'react';
import { X, Gauge } from 'lucide-react';
import { ACTIVITY_TAGS } from '../db/database';

export function DurationPickerModal({ initialSeconds, onConfirm, onClose }) {
  const [hrs, setHrs] = useState(Math.floor(initialSeconds / 3600));
  const [mins, setMins] = useState(Math.floor((initialSeconds % 3600) / 60));
  const [secs, setSecs] = useState(initialSeconds % 60);

  const applyMinutesPreset = (totalMins) => {
    setHrs(Math.floor(totalMins / 60));
    setMins(totalMins % 60);
    setSecs(0);
  };

  return (
    <SheetWrapper title="Duration" onClose={onClose}>
      <div className="flex gap-1.5 justify-center pb-1">
        {[15, 30, 45, 60, 90].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => applyMinutesPreset(m)}
            className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-orange-500/20 hover:text-orange-500"
          >
            {m >= 60 ? `${m / 60}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 text-center my-2">
        <ScrollWheelColumn label="h" value={hrs} min={0} max={23} onChange={setHrs} />
        <ScrollWheelColumn label="m" value={mins} min={0} max={59} onChange={setMins} pad />
        <ScrollWheelColumn label="s" value={secs} min={0} max={59} onChange={setSecs} pad />
      </div>

      <PrimaryButton
        label="OK"
        onClick={() => {
          onConfirm(hrs * 3600 + mins * 60 + secs);
          onClose();
        }}
      />
    </SheetWrapper>
  );
}

export function DistancePickerModal({ initialMeters, onConfirm, onClose }) {
  const initialKm = (initialMeters || 0) / 1000;
  const [wholeKm, setWholeKm] = useState(Math.floor(initialKm));
  const [tenths, setTenths] = useState(Math.round((initialKm - Math.floor(initialKm)) * 10) % 10);
  const [hundredths, setHundredths] = useState(
    Math.round((initialKm * 10 - Math.floor(initialKm * 10)) * 10) % 10
  );

  const applyKmPreset = (km) => {
    setWholeKm(Math.floor(km));
    setTenths(Math.round((km - Math.floor(km)) * 10) % 10);
    setHundredths(0);
  };

  return (
    <SheetWrapper title="Distance (km)" onClose={onClose}>
      <div className="flex gap-1.5 justify-center pb-1">
        {[1, 2, 3, 5, 10].map((km) => (
          <button
            key={km}
            type="button"
            onClick={() => applyKmPreset(km)}
            className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-orange-500/20 hover:text-orange-500"
          >
            {km} km
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 text-center my-2">
        <ScrollWheelColumn label="km" value={wholeKm} min={0} max={200} onChange={setWholeKm} />
        <ScrollWheelColumn label=".x" value={tenths} min={0} max={9} onChange={setTenths} />
        <ScrollWheelColumn label=".0x" value={hundredths} min={0} max={9} onChange={setHundredths} />
      </div>

      <PrimaryButton
        label="OK"
        onClick={() => {
          onConfirm(wholeKm * 1000 + tenths * 100 + hundredths * 10);
          onClose();
        }}
      />
    </SheetWrapper>
  );
}

export function PacePickerModal({ initialPaceSec, onConfirm, onClear, onClose }) {
  const safeSec = initialPaceSec || 360;
  const [mins, setMins] = useState(Math.floor(safeSec / 60));
  const [secs, setSecs] = useState(safeSec % 60);

  return (
    <SheetWrapper title="Pace (/km)" onClose={onClose}>
      <div className="grid grid-cols-2 gap-4 text-center my-2">
        <ScrollWheelColumn label="m" value={mins} min={1} max={59} onChange={setMins} />
        <ScrollWheelColumn label="s" value={secs} min={0} max={59} onChange={setSecs} pad />
      </div>
      <div className="flex gap-2.5 mt-3">
        <button
          type="button"
          onClick={() => {
            onClear();
            onClose();
          }}
          className="flex-1 py-3 rounded-full border border-orange-500 text-orange-500 font-bold text-sm"
        >
          Auto
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm(mins * 60 + secs);
            onClose();
          }}
          className="flex-1 py-3 rounded-full bg-orange-500 text-white dark:text-zinc-950 font-bold text-sm"
        >
          OK
        </button>
      </div>
    </SheetWrapper>
  );
}

export function TagPickerModal({ selectedTags = [], onConfirm, onClose }) {
  const initialArray = Array.isArray(selectedTags)
    ? selectedTags
    : selectedTags
    ? [selectedTags]
    : [];
  const [tags, setTags] = useState(initialArray);

  const toggleTag = (item) => {
    setTags((prev) =>
      prev.includes(item) ? prev.filter((t) => t !== item) : [...prev, item]
    );
  };

  return (
    <SheetWrapper title="Activity tags" onClose={onClose}>
      <p className="text-xs text-zinc-500">Select one or more tags for this activity.</p>
      <div className="flex flex-wrap gap-2 my-3">
        {ACTIVITY_TAGS.map((item) => {
          const active = tags.includes(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => toggleTag(item)}
              className={`px-4 py-2 rounded-full text-xs font-semibold border transition ${
                active
                  ? 'bg-orange-500 border-orange-500 text-white dark:text-zinc-950'
                  : 'bg-zinc-100 dark:bg-zinc-950 border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2.5">
        {tags.length > 0 && (
          <button
            type="button"
            onClick={() => setTags([])}
            className="px-5 py-3.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-bold"
          >
            Clear
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onConfirm(tags);
            onClose();
          }}
          className="flex-1 py-3.5 rounded-full bg-orange-500 text-white dark:text-zinc-950 font-bold text-sm shadow-lg shadow-orange-500/20"
        >
          Done {tags.length > 0 ? `(${tags.length})` : ''}
        </button>
      </div>
    </SheetWrapper>
  );
}

export function EffortPickerModal({ initialEffort, onConfirm, onClose }) {
  const [effort, setEffort] = useState(initialEffort || 0);

  const labelForEffort = (val) => {
    if (!val) return 'Not rated';
    if (val <= 3) return `${val}/10 • Easy`;
    if (val <= 7) return `${val}/10 • Moderate`;
    return `${val}/10 • Hard`;
  };

  return (
    <SheetWrapper title="Perceived Effort" onClose={onClose}>
      <div className="flex items-center gap-3 my-2">
        <div className="p-2.5 rounded-full bg-orange-500/15 text-orange-500">
          <Gauge className="w-6 h-6" />
        </div>
        <div>
          <p className="text-sm font-bold">How hard was this activity?</p>
          <p className="text-xs text-zinc-500">{labelForEffort(effort)}</p>
        </div>
      </div>

      <div className="py-4 px-1">
        <input
          type="range"
          min="0"
          max="10"
          step="1"
          value={effort}
          onChange={(e) => setEffort(Number(e.target.value))}
          className="w-full accent-orange-500 cursor-pointer h-2 bg-zinc-200 dark:bg-zinc-800 rounded-lg"
        />
        <div className="flex justify-between text-[11px] text-zinc-500 mt-2 font-medium">
          <span>Easy</span>
          <span>Moderate</span>
          <span>Hard</span>
        </div>
      </div>

      <div className="flex gap-3 mt-2">
        <button
          type="button"
          onClick={() => {
            onConfirm(null);
            onClose();
          }}
          className="flex-1 py-3 rounded-full border border-orange-500 text-orange-500 font-bold text-sm"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm(effort > 0 ? effort : null);
            onClose();
          }}
          className="flex-1 py-3 rounded-full bg-orange-500 text-white dark:text-zinc-950 font-bold text-sm"
        >
          Done
        </button>
      </div>
    </SheetWrapper>
  );
}

function SheetWrapper({ title, onClose, children }) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-md p-5 space-y-3"
      >
        <div className="w-10 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-1" />
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ScrollWheelColumn({ label, value, min, max, onChange, pad = false }) {
  const touchStartY = useRef(null);
  const fmt = (n) => (pad ? String(n).padStart(2, '0') : String(n));

  const step = (delta) => {
    const range = max - min + 1;
    const nextVal = ((((value - min + delta) % range) + range) % range) + min;
    onChange(nextVal);
  };

  const prev = value > min ? value - 1 : max;
  const next = value < max ? value + 1 : min;

  const handleTouchStart = (e) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    if (touchStartY.current === null) return;
    const diff = touchStartY.current - e.touches[0].clientY;
    if (Math.abs(diff) >= 18) {
      step(diff > 0 ? 1 : -1);
      touchStartY.current = e.touches[0].clientY;
    }
  };

  const handleDirectInput = (e) => {
    const raw = parseInt(e.target.value, 10);
    if (Number.isNaN(raw)) {
      onChange(min);
      return;
    }
    onChange(Math.min(max, Math.max(min, raw)));
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => {
        touchStartY.current = null;
      }}
      className="flex flex-col items-center bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl py-2 px-1 touch-none select-none"
    >
      <button
        type="button"
        onClick={() => step(-1)}
        className="text-zinc-400 text-sm py-1.5 w-full active:text-orange-500"
      >
        {fmt(prev)}
      </button>
      <div className="w-full py-2 border-y border-zinc-200 dark:border-zinc-800 flex items-baseline justify-center gap-1">
        <input
          type="number"
          inputMode="numeric"
          value={value}
          onChange={handleDirectInput}
          className="w-12 text-center bg-transparent text-2xl font-bold focus:outline-none focus:text-orange-500"
        />
        <span className="text-xs text-zinc-500 font-medium">{label}</span>
      </div>
      <button
        type="button"
        onClick={() => step(1)}
        className="text-zinc-400 text-sm py-1.5 w-full active:text-orange-500"
      >
        {fmt(next)}
      </button>
    </div>
  );
}

function PrimaryButton({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-3.5 rounded-full bg-orange-500 text-white dark:text-zinc-950 font-bold text-sm shadow-lg shadow-orange-500/20 mt-2"
    >
      {label}
    </button>
  );
}
