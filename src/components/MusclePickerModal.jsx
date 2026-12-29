import React, { useState } from 'react';
import { ArrowLeft, RotateCw, X, SlidersHorizontal } from 'lucide-react';

const MUSCLE_CATALOG = [
  {
    category: 'Arms',
    items: [
      { id: 'biceps', label: 'Biceps', side: 'front', thumb: 'M22 14 L29 14 L28 32 L21 32 Z' },
      { id: 'forearms', label: 'Forearms', side: 'front', thumb: 'M20 26 L27 26 L25 44 L19 44 Z' },
      { id: 'triceps', label: 'Triceps', side: 'back', thumb: 'M22 14 L29 14 L28 32 L21 32 Z' },
    ],
  },
  {
    category: 'Shoulders',
    items: [
      { id: 'shoulders', label: 'Shoulders', side: 'front', thumb: 'M16 14 Q22 10 30 14 L28 24 L16 22 Z' },
    ],
  },
  {
    category: 'Chest',
    items: [
      { id: 'chest', label: 'Chest', side: 'front', thumb: 'M18 16 H29 V27 H18 Z M31 16 H42 V27 H31 Z' },
    ],
  },
  {
    category: 'Back',
    items: [
      { id: 'lats', label: 'Lats', side: 'back', thumb: 'M18 14 Q14 26 20 38 L24 36 Q21 25 22 14 Z M42 14 Q46 26 40 38 L36 36 Q39 25 38 14 Z' },
      { id: 'lower_back', label: 'Lower Back', side: 'back', thumb: 'M24 32 L36 32 L34 44 L26 44 Z' },
      { id: 'traps', label: 'Traps', side: 'back', thumb: 'M22 10 L38 10 L33 28 L27 28 Z' },
    ],
  },
  {
    category: 'Core',
    items: [
      { id: 'abs', label: 'Abs', side: 'front', thumb: 'M25 16 H35 V23 H25 Z M25 25 H35 V32 H25 Z M26 34 H34 V41 H26 Z' },
    ],
  },
  {
    category: 'Legs',
    items: [
      { id: 'abductors', label: 'Abductors', side: 'front', thumb: 'M17 16 Q13 28 17 42 L20 42 Q18 28 21 16 Z M43 16 Q47 28 43 42 L40 42 Q42 28 39 16 Z' },
      { id: 'adductors', label: 'Adductors', side: 'front', thumb: 'M23 18 L28 18 L27 36 L24 36 Z M32 18 L37 18 L36 36 L33 36 Z' },
      { id: 'calves', label: 'Calves', side: 'back', thumb: 'M20 22 Q17 32 21 44 L25 44 Q26 32 24 22 Z M40 22 Q43 32 39 44 L35 44 Q34 32 36 22 Z' },
      { id: 'glutes', label: 'Glutes', side: 'back', thumb: 'M19 16 Q17 26 24 28 L29 28 L29 16 Z M41 16 Q43 26 36 28 L31 28 L31 16 Z' },
      { id: 'hamstrings', label: 'Hamstrings', side: 'back', thumb: 'M19 14 L27 14 L26 38 L20 38 Z M33 14 L41 14 L40 38 L34 38 Z' },
      { id: 'quads', label: 'Quads', side: 'front', thumb: 'M18 14 L27 14 L25 38 L19 38 Z M33 14 L42 14 L41 38 L35 38 Z' },
    ],
  },
];

export default function MusclePickerModal({ selectedMuscles = [], onConfirm, onClose }) {
  const [picked, setPicked] = useState(selectedMuscles);
  const [viewSide, setViewSide] = useState('front'); // 'front' | 'back'
  const [drawerOpen, setDrawerOpen] = useState(false);

  const toggleMuscle = (label) => {
    setPicked((prev) =>
      prev.includes(label) ? prev.filter((m) => m !== label) : [...prev, label]
    );
  };

  const isSelected = (label) => picked.includes(label);
  const fillFor = (label) => (isSelected(label) ? '#f97316' : 'currentColor');
  const classFor = (label) =>
    `cursor-pointer transition-colors ${
      isSelected(label)
        ? 'text-orange-500'
        : 'text-zinc-300 dark:text-zinc-700 hover:text-orange-400/70'
    }`;

  return (
    <div className="muscle-map-modal fixed inset-0 z-50 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold">Muscle map</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            onConfirm(picked);
            onClose();
          }}
          className="text-sm font-bold text-orange-500 px-3 py-1.5 rounded-full hover:bg-orange-500/10"
        >
          Save {picked.length > 0 ? `(${picked.length})` : ''}
        </button>
      </div>

      {/* Interactive Anatomical Body Canvas */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 overflow-y-auto">
        <span className="text-[11px] uppercase tracking-widest font-semibold text-zinc-400 mb-2">
          {viewSide === 'front' ? 'Anterior (Front)' : 'Posterior (Back)'}
        </span>

        <svg viewBox="0 0 220 430" className="w-56 h-80 select-none">
          {/* Body Silhouette Outline */}
          <path
            d="M110 18 C124 18 132 30 132 44 C132 56 124 65 118 68 L122 80 L156 92 C166 96 172 108 174 124 L184 196 L190 236 C191 244 182 246 179 238 L168 194 L156 134 L150 198 L154 298 L148 394 C148 404 134 404 133 394 L126 302 L114 236 L106 236 L94 302 L87 394 C86 404 72 404 72 394 L66 298 L70 198 L64 134 L52 194 L41 238 C38 246 29 244 30 236 L36 196 L46 124 C48 108 54 96 64 92 L98 80 L102 68 C96 65 88 56 88 44 C88 30 96 18 110 18 Z"
            fill="none"
            stroke="#71717a"
            strokeWidth="2.2"
          />

          {viewSide === 'front' ? (
            <>
              {/* Shoulders */}
              <g onClick={() => toggleMuscle('Shoulders')} className={classFor('Shoulders')}>
                <path d="M64 94 Q78 88 86 98 L76 116 L58 112 Z" fill={fillFor('Shoulders')} />
                <path d="M156 94 Q142 88 134 98 L144 116 L162 112 Z" fill={fillFor('Shoulders')} />
              </g>

              {/* Chest */}
              <g onClick={() => toggleMuscle('Chest')} className={classFor('Chest')}>
                <rect x="84" y="96" width="24" height="28" rx="6" fill={fillFor('Chest')} />
                <rect x="112" y="96" width="24" height="28" rx="6" fill={fillFor('Chest')} />
              </g>

              {/* Biceps */}
              <g onClick={() => toggleMuscle('Biceps')} className={classFor('Biceps')}>
                <rect x="53" y="118" width="12" height="36" rx="6" transform="rotate(8 53 118)" fill={fillFor('Biceps')} />
                <rect x="155" y="118" width="12" height="36" rx="6" transform="rotate(-8 155 118)" fill={fillFor('Biceps')} />
              </g>

              {/* Forearms */}
              <g onClick={() => toggleMuscle('Forearms')} className={classFor('Forearms')}>
                <rect x="44" y="160" width="11" height="44" rx="5" transform="rotate(10 44 160)" fill={fillFor('Forearms')} />
                <rect x="165" y="160" width="11" height="44" rx="5" transform="rotate(-10 165 160)" fill={fillFor('Forearms')} />
              </g>

              {/* Abs */}
              <g onClick={() => toggleMuscle('Abs')} className={classFor('Abs')}>
                <rect x="94" y="130" width="14" height="16" rx="4" fill={fillFor('Abs')} />
                <rect x="112" y="130" width="14" height="16" rx="4" fill={fillFor('Abs')} />
                <rect x="94" y="150" width="14" height="16" rx="4" fill={fillFor('Abs')} />
                <rect x="112" y="150" width="14" height="16" rx="4" fill={fillFor('Abs')} />
                <rect x="96" y="170" width="28" height="22" rx="6" fill={fillFor('Abs')} />
              </g>

              {/* Abductors */}
              <g onClick={() => toggleMuscle('Abductors')} className={classFor('Abductors')}>
                <path d="M72 204 Q66 236 73 272 L79 272 Q75 236 79 204 Z" fill={fillFor('Abductors')} />
                <path d="M148 204 Q154 236 147 272 L141 272 Q145 236 141 204 Z" fill={fillFor('Abductors')} />
              </g>

              {/* Quads */}
              <g onClick={() => toggleMuscle('Quads')} className={classFor('Quads')}>
                <rect x="80" y="206" width="17" height="74" rx="8" fill={fillFor('Quads')} />
                <rect x="123" y="206" width="17" height="74" rx="8" fill={fillFor('Quads')} />
              </g>

              {/* Adductors */}
              <g onClick={() => toggleMuscle('Adductors')} className={classFor('Adductors')}>
                <path d="M99 208 L107 208 L104 264 L99 264 Z" fill={fillFor('Adductors')} />
                <path d="M121 208 L113 208 L116 264 L121 264 Z" fill={fillFor('Adductors')} />
              </g>
            </>
          ) : (
            <>
              {/* Traps */}
              <g onClick={() => toggleMuscle('Traps')} className={classFor('Traps')}>
                <path d="M92 84 L128 84 L118 128 L102 128 Z" fill={fillFor('Traps')} />
              </g>

              {/* Lats */}
              <g onClick={() => toggleMuscle('Lats')} className={classFor('Lats')}>
                <path d="M76 106 L96 116 L96 164 L80 152 Z" fill={fillFor('Lats')} />
                <path d="M144 106 L124 116 L124 164 L140 152 Z" fill={fillFor('Lats')} />
              </g>

              {/* Triceps */}
              <g onClick={() => toggleMuscle('Triceps')} className={classFor('Triceps')}>
                <rect x="53" y="118" width="12" height="36" rx="6" transform="rotate(8 53 118)" fill={fillFor('Triceps')} />
                <rect x="155" y="118" width="12" height="36" rx="6" transform="rotate(-8 155 118)" fill={fillFor('Triceps')} />
              </g>

              {/* Lower Back */}
              <g onClick={() => toggleMuscle('Lower Back')} className={classFor('Lower Back')}>
                <rect x="96" y="166" width="28" height="24" rx="6" fill={fillFor('Lower Back')} />
              </g>

              {/* Glutes */}
              <g onClick={() => toggleMuscle('Glutes')} className={classFor('Glutes')}>
                <circle cx="94" cy="212" r="16" fill={fillFor('Glutes')} />
                <circle cx="126" cy="212" r="16" fill={fillFor('Glutes')} />
              </g>

              {/* Hamstrings */}
              <g onClick={() => toggleMuscle('Hamstrings')} className={classFor('Hamstrings')}>
                <rect x="80" y="234" width="18" height="58" rx="8" fill={fillFor('Hamstrings')} />
                <rect x="122" y="234" width="18" height="58" rx="8" fill={fillFor('Hamstrings')} />
              </g>

              {/* Calves */}
              <g onClick={() => toggleMuscle('Calves')} className={classFor('Calves')}>
                <ellipse cx="86" cy="336" rx="9" ry="30" fill={fillFor('Calves')} />
                <ellipse cx="134" cy="336" rx="9" ry="30" fill={fillFor('Calves')} />
              </g>
            </>
          )}
        </svg>

        <p className="text-sm font-bold text-center mt-3 max-w-xs">
          Tap muscle groups to add them to your activity
        </p>

        {picked.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5 mt-3">
            {picked.map((m) => (
              <span
                key={m}
                onClick={() => toggleMuscle(m)}
                className="text-xs px-2.5 py-1 rounded-full bg-orange-500 text-zinc-950 font-bold cursor-pointer"
              >
                {m} ×
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Action Controls: Flip | Muscles | Clear */}
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setViewSide((s) => (s === 'front' ? 'back' : 'front'))}
          className="flex-1 py-3 rounded-full border border-zinc-300 dark:border-zinc-700 font-bold text-sm flex items-center justify-center gap-2"
        >
          <RotateCw className="w-4 h-4" /> Flip
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex-1 py-3 rounded-full border border-zinc-300 dark:border-zinc-700 font-bold text-sm flex items-center justify-center gap-2"
        >
          <SlidersHorizontal className="w-4 h-4" /> Muscles
        </button>
        {picked.length > 0 && (
          <button
            type="button"
            onClick={() => setPicked([])}
            className="col-span-2 px-4 py-3 rounded-full bg-zinc-200 dark:bg-zinc-800 text-xs font-bold"
          >
            Clear
          </button>
        )}
      </div>

      {/* Categorized Muscles Drawer (Arms, Shoulders, Chest, Back, Core, Legs) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center p-2">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-md p-5 space-y-4 max-h-[82vh] overflow-y-auto">
            <div className="w-10 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Muscles</h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5">
              {MUSCLE_CATALOG.map((group) => (
                <div key={group.category} className="space-y-2">
                  <h4 className="text-sm font-bold">{group.category}</h4>
                  <div className="grid grid-cols-3 gap-2.5">
                    {group.items.map((item) => {
                      const active = isSelected(item.label);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            toggleMuscle(item.label);
                            setViewSide(item.side);
                          }}
                          className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1.5 transition ${
                            active
                              ? 'bg-orange-500/15 border-orange-500 text-orange-500'
                              : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <svg viewBox="0 0 60 54" className="w-12 h-11">
                            <rect
                              x="14"
                              y="8"
                              width="32"
                              height="38"
                              rx="10"
                              className="fill-zinc-200 dark:fill-zinc-800"
                            />
                            <path d={item.thumb} fill="#f97316" />
                          </svg>
                          <span className="text-[11px] font-semibold text-center leading-tight">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="w-full py-3.5 rounded-full bg-orange-500 text-zinc-950 font-bold text-sm"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
