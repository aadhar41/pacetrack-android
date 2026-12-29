import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Clock,
  MapPin,
  Gauge,
  Footprints,
  Pencil,
  Trash2,
  X,
  LayoutList,
  Rows3,
  CalendarDays,
} from 'lucide-react';
import { ACTIVITY_TYPES, db } from '../db/database';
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

function safeFormatPace(paceSecondsPerKm) {
  if (!paceSecondsPerKm) return '--';
  const formatted = formatPace(paceSecondsPerKm);
  return formatted.includes('/km') ? formatted : `${formatted} /km`;
}

function buildCalendarDays(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const startWeekday = firstDay.getDay(); // 0 = Sun, 6 = Sat

  const cells = [];
  for (let i = 0; i < startWeekday; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  return cells;
}

function shiftMonthKey(monthKey, delta) {
  const [y, m] = monthKey.split('-').map(Number);
  const next = new Date(y, m - 1 + delta, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export default function ActivityLogTab({
  activities = [],
  gear = [],
  onEditActivity,
  onDeleteActivity,
  onBulkDelete,
  onOpenActivity,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedSport, setSelectedSport] = useState('all');
  const [viewMode, setViewMode] = useState('compact'); // 'compact' | 'detailed' | 'calendar'
  const [sortBy, setSortBy] = useState('date_desc'); // 'date_desc' | 'date_asc' | 'distance_desc' | 'duration_desc'

  const latestMonthKey = useMemo(() => {
    const firstValid = activities.find((a) => a.activityDate && a.activityDate.length >= 7);
    if (firstValid) return getMonthKey(firstValid.activityDate);
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, [activities]);

  const [expandedMonths, setExpandedMonths] = useState(() => new Set([latestMonthKey]));
  const [showAllInMonth, setShowAllInMonth] = useState({});
  const [calendarMonth, setCalendarMonth] = useState(latestMonthKey);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [isDeleting, setIsDeleting] = useState(false);

  // Debounce search input (200ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim().toLowerCase());
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const validIds = new Set(activities.map((activity) => activity.id));
    setSelectedIds((previous) => {
      const next = new Set([...previous].filter((id) => validIds.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [activities]);

  const gearMap = useMemo(() => {
    const map = {};
    gear.forEach((g) => {
      map[g.uuid] = g.name
        .replace(/\s*Walking Shoes$/i, '')
        .replace(/\s*Running Shoes$/i, '');
    });
    return map;
  }, [gear]);

  const sportCounts = useMemo(() => {
    const counts = { all: activities.length };
    activities.forEach((a) => {
      counts[a.type] = (counts[a.type] || 0) + 1;
    });
    return counts;
  }, [activities]);

  // Filter + debounced search + sort
  const filteredActivities = useMemo(() => {
    const filtered = activities.filter((a) => {
      if (selectedSport !== 'all' && a.type !== selectedSport) return false;
      if (!debouncedQuery) return true;
      const gearName = a.gearId ? gearMap[a.gearId] || '' : '';
      const tagsStr = Array.isArray(a.tags) ? a.tags.join(' ') : a.tag || '';
      const haystack = `${a.title || ''} ${a.activityDate || ''} ${a.type || ''} ${tagsStr} ${gearName} ${a.notes || ''}`.toLowerCase();
      return haystack.includes(debouncedQuery);
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'date_asc':
          return (a.activityDate || '').localeCompare(b.activityDate || '');
        case 'distance_desc':
          return (b.distanceMeters || 0) - (a.distanceMeters || 0);
        case 'duration_desc':
          return (b.durationSeconds || 0) - (a.durationSeconds || 0);
        case 'date_desc':
        default:
          return (b.activityDate || '').localeCompare(a.activityDate || '');
      }
    });
  }, [activities, selectedSport, debouncedQuery, gearMap, sortBy]);

  // Group filtered activities by YYYY-MM (for Compact & Detailed views)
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
    const groups = Array.from(map.values());
    return sortBy === 'date_asc'
      ? groups.sort((a, b) => a.key.localeCompare(b.key))
      : groups.sort((a, b) => b.key.localeCompare(a.key));
  }, [filteredActivities, sortBy]);

  // Index filtered activities by YYYY-MM-DD (for Calendar view)
  const activitiesByDate = useMemo(() => {
    const map = {};
    filteredActivities.forEach((act) => {
      if (!act.activityDate) return;
      if (!map[act.activityDate]) map[act.activityDate] = [];
      map[act.activityDate].push(act);
    });
    return map;
  }, [filteredActivities]);

  const calendarDays = useMemo(() => buildCalendarDays(calendarMonth), [calendarMonth]);

  const toggleMonth = (key) => {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isSearching = debouncedQuery.length > 0;

  const toggleSelection = (id) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredActivities.map((activity) => activity.id);
    const allSelected = filteredIds.every((id) => selectedIds.has(id));
    setSelectedIds((previous) => {
      const next = new Set(previous);
      filteredIds.forEach((id) => {
        if (allSelected) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const selectedActivities = activities.filter((activity) => selectedIds.has(activity.id));
    if (
      selectedActivities.length === 0 ||
      !window.confirm(`Delete ${selectedActivities.length} selected workout(s)?`)
    ) {
      return;
    }
    setIsDeleting(true);
    try {
      const ids = selectedActivities.map((a) => a.id).filter((id) => id !== undefined);
      const uuids = selectedActivities.map((a) => a.uuid).filter(Boolean);
      await db.transaction('rw', db.activities, db.gpsPoints, async () => {
        await db.activities.bulkDelete(ids);
        if (uuids.length) await db.gpsPoints.where('activityUuid').anyOf(uuids).delete();
      });
      await onBulkDelete?.(selectedActivities);
      setSelectedIds(new Set());
      setSelectionMode(false);
    } catch (error) {
      console.error('Bulk delete failed', error);
    } finally {
      setIsDeleting(false);
    }
  };

  const renderActivityRow = (act, forceDetailed = false) => {
    const meta = ACTIVITY_TYPES[act.type] || { label: act.type };
    const tags =
      Array.isArray(act.tags) && act.tags.length > 0
        ? act.tags
        : act.tag
          ? [act.tag]
          : [];
    const gearName = act.gearId ? gearMap[act.gearId] : null;
    const distKm = act.distanceMeters ? (act.distanceMeters / 1000).toFixed(2) : null;
    const showDetails = forceDetailed || viewMode === 'detailed';

    return (
      <div key={act.id || act.uuid} onClick={() => selectionMode ? toggleSelection(act.id) : onOpenActivity?.(act)} className="px-4 py-3 space-y-1.5 cursor-pointer">
        <div className="flex items-start justify-between gap-2">
          {selectionMode && (
            <input
              type="checkbox"
              checked={selectedIds.has(act.id)}
              onChange={() => toggleSelection(act.id)}
              className="mt-1 h-4 w-4 accent-orange-500 shrink-0"
              aria-label={`Select ${act.title || meta.label}`}
            />
          )}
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
          <span className="flex items-center gap-1 whitespace-nowrap">
            <Gauge className="w-3.5 h-3.5 text-zinc-400" />
            {safeFormatPace(act.paceSecondsPerKm)}
          </span>
          <span className="ml-auto text-[10px] font-semibold text-zinc-400">{meta.label}</span>
        </div>

        {showDetails && (
          <div className="pt-1.5 space-y-1 text-[11px] text-zinc-500 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800/60">
            <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
              {act.steps > 0 && <span>Steps: {act.steps.toLocaleString()}</span>}
              {act.elevationGainMeters > 0 && <span>Elev: +{act.elevationGainMeters} m</span>}
              {act.source && (
                <span className="uppercase text-[10px] font-semibold text-zinc-400">
                  Source: {act.source}
                </span>
              )}
            </div>
            {act.notes && <p className="text-zinc-500 dark:text-zinc-400">{act.notes}</p>}
          </div>
        )}
      </div>
    );
  };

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

      {/* View Mode Switcher & Sort Dropdown */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-900 p-1 border border-zinc-200/70 dark:border-zinc-800">
          {[
            { id: 'compact', label: 'Compact', Icon: Rows3 },
            { id: 'detailed', label: 'Detailed', Icon: LayoutList },
            { id: 'calendar', label: 'Calendar', Icon: CalendarDays },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                viewMode === id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {viewMode !== 'calendar' && (
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort activities"
            className="text-[11px] font-semibold rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 py-1.5 text-zinc-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
          >
            <option value="date_desc">Newest</option>
            <option value="date_asc">Oldest</option>
            <option value="distance_desc">Distance</option>
            <option value="duration_desc">Duration</option>
          </select>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={activities.length === 0}
          onClick={() => {
            setSelectionMode((current) => !current);
            setSelectedIds(new Set());
          }}
          className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-bold"
        >
          {selectionMode ? 'Cancel' : 'Select'}
        </button>
        {selectionMode && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-bold"
            >
              {filteredActivities.every((activity) => selectedIds.has(activity.id))
                ? 'Clear all'
                : 'Select all'}
            </button>
          </div>
        )}
      </div>

      {selectionMode && (
        <div className="fixed left-3 right-3 max-w-md mx-auto z-40 rounded-2xl bg-zinc-900 text-white shadow-xl px-4 py-3 flex items-center justify-between" style={{ bottom: 'calc(76px + env(safe-area-inset-bottom, 16px))' }}>
          <span className="text-xs font-bold">{selectedIds.size} selected</span>
          <button type="button" disabled={selectedIds.size === 0 || isDeleting} onClick={handleBulkDelete} className="px-4 py-2 rounded-xl bg-red-500 text-white text-xs font-bold disabled:opacity-40">{isDeleting ? 'Deleting…' : 'Delete Selected'}</button>
        </div>
      )}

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

      {/* CALENDAR VIEW */}
      {viewMode === 'calendar' ? (
        <div className="space-y-3">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setCalendarMonth((prev) => shiftMonthKey(prev, -1));
                  setSelectedDate(null);
                }}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-extrabold tracking-wide">
                {formatMonthLabel(calendarMonth)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCalendarMonth((prev) => shiftMonthKey(prev, 1));
                  setSelectedDate(null);
                }}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-zinc-400">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((dateStr, idx) => {
                if (!dateStr) return <div key={`empty-${idx}`} className="h-10" />;
                const dayItems = activitiesByDate[dateStr] || [];
                const isSelected = selectedDate === dateStr;
                const dayNum = Number(dateStr.slice(8));

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDate(isSelected ? null : dateStr)}
                    className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs tabular-nums transition ${
                      isSelected
                        ? 'bg-orange-500 text-white font-extrabold shadow-xs'
                        : dayItems.length > 0
                          ? 'bg-orange-500/10 text-zinc-900 dark:text-zinc-100 font-bold hover:bg-orange-500/20'
                          : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span>{dayNum}</span>
                    {dayItems.length > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                          isSelected ? 'bg-white' : 'bg-orange-500'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDate && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-800/40 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-xs font-extrabold tracking-wide">{selectedDate}</span>
                <span className="text-[11px] text-zinc-500">
                  {(activitiesByDate[selectedDate] || []).length} log(s)
                </span>
              </div>
              {(activitiesByDate[selectedDate] || []).length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  No workouts logged on this date.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {(activitiesByDate[selectedDate] || []).map((act) =>
                    renderActivityRow(act, true)
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* COMPACT & DETAILED LIST VIEWS */
        <>
          {monthlyGroups.length === 0 && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-zinc-500">No logs match your search.</p>
            </div>
          )}

          <div className="space-y-3">
            {monthlyGroups.map((group, gIdx) => {
              const isExpanded =
                isSearching ||
                expandedMonths.has(group.key) ||
                (expandedMonths.size === 0 && gIdx === 0);
              const isShowingAll = isSearching || Boolean(showAllInMonth[group.key]);
              const visibleItems = isShowingAll ? group.items : group.items.slice(0, 5);
              const hiddenCount = group.items.length - visibleItems.length;

              return (
                <div
                  key={group.key}
                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs"
                >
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

                  {isExpanded && (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                      {visibleItems.map((act) => renderActivityRow(act))}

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
        </>
      )}
    </div>
  );
}
