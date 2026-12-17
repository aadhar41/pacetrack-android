import React, { useState, useMemo } from 'react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  Clock,
  MapPin,
  Gauge,
  Footprints,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { ACTIVITY_TYPES } from '../db/database';
import { formatDuration, formatPace } from '../domain/metrics';

function getMonthKey(dateStr) {
  if (!dateStr || dateStr.length < 7) return 'unknown';
  return dateStr.slice(0, 7); // YYYY-MM
}

function formatMonthLabel(monthKey) {
  if (monthKey === 'unknown') return 'OTHER';
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1)
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    .toUpperCase();
}

export default function ActivityLogTab({
  activities = [],
  gear = [],
  onEditActivity,
  onDeleteActivity,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSport, setSelectedSport] = useState('all');
  const [expandedMonths, setExpandedMonths] = useState(() => {
    const latest = activities[0]?.activityDate ? getMonthKey(activities[0].activityDate) : null;
    return latest ? new Set([latest]) : new Set();
  });
  const [showAllInMonth, setShowAllInMonth] = useState({});

  const gearMap = useMemo(() => {
    const map = {};
    gear.forEach((g) => {
      map[g.uuid] = g.name.replace(/\s*Walking Shoes$/i, '').replace(/\s*Running Shoes$/i, '');
    });
    return map;
  }, [gear]);

  // Count per sport for pill badges
  const sportCounts = useMemo(() => {
    const counts = { all: activities.length };
    activities.forEach((a) => {
      counts[a.type] = (counts[a.type] || 0) + 1;
    });
    return counts;
  }, [activities]);

  // Filter + search
  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities.filter((a) => {
      if (selectedSport !== 'all' && a.type !== selectedSport) return false;
      if (!q) return true;
      const gearName = a.gearId ? gearMap[a.gearId] || '' : '';
      const tagsStr = Array.isArray(a.tags) ? a.tags.join(' ') : a.tag || '';
      const haystack = `${a.title || ''} ${a.activityDate || ''} ${a.type || ''} ${tagsStr} ${gearName}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [activities, selectedSport, searchQuery, gearMap]);

  // Group filtered activities by YYYY-MM
  const monthlyGroups = useMemo(() => {
    const map = new Map();
    filteredActivities.forEach((act) => {
      const key = getMonthKey(act.activityDate);
      if (!map.has(key)) {
        map.set(key, { key, label: formatMonthLabel(key), items: [], totalDistKm: 0 });
      }
      const group = map.get(key);
      group.items.push(act);
      group.totalDistKm += (act.distanceMeters || 0) / 1000;
    });
    return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [filteredActivities]);

  const toggleMonth = (key) => {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="space-y-3 pb-6">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={`Search ${activities.length} logs, tags, gear...`}
          className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/40"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Sport Filter Pills with Counts */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedSport('all')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
            selectedSport === 'all'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
          }`}
        >
          All ({sportCounts.all || 0})
        </button>
        {Object.entries(ACTIVITY_TYPES).map(([key, meta]) => {
          const count = sportCounts[key] || 0;
          if (count === 0) return null;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedSport(key)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                selectedSport === key
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {meta.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {monthlyGroups.length === 0 && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-zinc-500">No logs match your search.</p>
        </div>
      )}

      {/* Collapsible Monthly Accordions */}
      <div className="space-y-3">
        {monthlyGroups.map((group, gIdx) => {
          const isExpanded = isSearching || expandedMonths.has(group.key) || (expandedMonths.size === 0 && gIdx === 0);
          const isShowingAll = isSearching || Boolean(showAllInMonth[group.key]);
          const visibleItems = isShowingAll ? group.items : group.items.slice(0, 5);
          const hiddenCount = group.items.length - visibleItems.length;

          return (
            <div
              key={group.key}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs"
            >
              {/* Accordion Header */}
              <button
                type="button"
                onClick={() => toggleMonth(group.key)}
                className="w-full px-4 py-3 flex items-center justify-between bg-zinc-50/80 dark:bg-zinc-800/40 border-b border-zinc-100 dark:border-zinc-800 text-left"
              >
                <div className="min-w-0">
                  <span className="text-xs font-extrabold tracking-wide">{group.label}</span>
                  <span className="text-[11px] text-zinc-500 ml-2 tabular-nums">
                    ({group.items.length} logs • {group.totalDistKm.toFixed(1)} km)
                  </span>
                </div>
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                )}
              </button>

              {/* Compact Log Rows */}
              {isExpanded && (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {visibleItems.map((act) => {
                    const meta = ACTIVITY_TYPES[act.type] || { label: act.type };
                    const tags = Array.isArray(act.tags) && act.tags.length > 0 ? act.tags : act.tag ? [act.tag] : [];
                    const gearName = act.gearId ? gearMap[act.gearId] : null;
                    const distKm = act.distanceMeters ? (act.distanceMeters / 1000).toFixed(2) : null;

                    return (
                      <div key={act.id || act.uuid} className="px-4 py-3 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold truncate">{act.title}</span>
                              <span className="text-[11px] text-zinc-400 shrink-0">
                                • {act.activityDate?.slice(5)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              {tags.map((t) => (
                                <span
                                  key={t}
                                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400"
                                >
                                  {t}
                                </span>
                              ))}
                              {gearName && (
                                <span className="text-[11px] text-zinc-400 flex items-center gap-1 truncate max-w-[170px]">
                                  <Footprints className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{gearName}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onEditActivity?.(act)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                              aria-label="Edit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteActivity?.(act)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500"
                              aria-label="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-zinc-400" />
                            {formatDuration(act.durationSeconds || 0)}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                            {distKm ? `${distKm} km` : '--'}
                          </span>
                          <span className="flex items-center gap-1">
                            <Gauge className="w-3.5 h-3.5 text-zinc-400" />
                            {act.paceSecondsPerKm ? `${formatPace(act.paceSecondsPerKm)} /km` : '--'}
                          </span>
                          <span className="ml-auto text-[10px] font-semibold text-zinc-400">
                            {meta.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setShowAllInMonth((prev) => ({ ...prev, [group.key]: true }))
                      }
                      className="w-full py-2.5 text-xs font-bold text-orange-500 hover:bg-orange-500/5 transition-colors"
                    >
                      Show {hiddenCount} more in {group.label.split(' ')[0]}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
