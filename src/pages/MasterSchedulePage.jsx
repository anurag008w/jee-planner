import { useState, useMemo, useEffect } from 'react';
import useStore from '../store/useStore';
import { shiftLecturesToStartDate } from '../store/scheduleDateUtils';
import LectureCard from '../components/LectureCard';
import LectureAdjustModal from '../components/LectureAdjustModal';
import { formatDate } from '../utils/helpers';
import { buildExtras } from '../store/extras';
import { dayCountLabel, dayCountPhrase, isPracticeItem } from '../utils/dayCount';
import { Filter, Search, X, Inbox, SlidersHorizontal, ChevronRight } from 'lucide-react';

const weekdayOf = (dateStr) => {
  const d = new Date(`${dateStr}T00:00:00`);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
};

export default function MasterSchedulePage() {
  const { lectures, completions, filters, setFilters, resetFilters, schedule, settings, markAttended } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState('resolved');
  const [adjustingLecture, setAdjustingLecture] = useState(null);
  const [openDates, setOpenDates] = useState(null);
  const [allOpen, setAllOpen] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [dayLimit, setDayLimit] = useState(10);

  // The Sunday mock papers and the 7:30-9:00 revision blocks. Not lectures: they
  // never count toward lecture totals, progress or the backlog.
  const extras = useMemo(() => buildExtras(schedule.dayMap, settings), [schedule.dayMap, settings]);
  const extrasFor = (date) => (extras.byDate && extras.byDate[date]) || [];

  const batchOriginalStartDate = useMemo(() => {
    const dates = [...new Set(lectures.map((l) => l.newStudyDate))].filter(Boolean).sort();
    return dates[0] || '2026-09-11';
  }, [lectures]);

  const viewBaseLectures = useMemo(() => {
    if (view === 'original') return lectures;
    return shiftLecturesToStartDate(lectures, batchOriginalStartDate, settings.startDate || batchOriginalStartDate);
  }, [lectures, view, settings.startDate, batchOriginalStartDate]);

  const uniquePhases = [...new Set(viewBaseLectures.map((l) => l.phase))];
  const uniqueSubjects = [...new Set(viewBaseLectures.map((l) => l.subject))];
  const uniqueBranches = [...new Set(viewBaseLectures.filter((l) => l.chemistryBranch).map((l) => l.chemistryBranch))];
  const uniqueChapters = [...new Set(viewBaseLectures.map((l) => l.chapterName))].sort();
  const uniqueFaculty = [...new Set(viewBaseLectures.map((l) => l.facultyName))].sort();

  const filteredLectures = useMemo(() => {
    let result = [...viewBaseLectures];
    if (filters.date) result = result.filter((l) => l.newStudyDate === filters.date);
    if (filters.phase) result = result.filter((l) => l.phase === filters.phase);
    if (filters.subject) result = result.filter((l) => l.subject === filters.subject);
    if (filters.chemistryBranch) result = result.filter((l) => l.chemistryBranch === filters.chemistryBranch);
    if (filters.chapter) result = result.filter((l) => l.chapterName === filters.chapter);
    if (filters.faculty) result = result.filter((l) => l.facultyName === filters.faculty);
    if (filters.status === 'completed') result = result.filter((l) => completions[l.id] === 'completed');
    else if (filters.status === 'pending') result = result.filter((l) => completions[l.id] !== 'completed');

    if (searchQuery.length >= 2) {
      const q = searchQuery.toLowerCase();
      result = result.filter((l) =>
        l.chapterName.toLowerCase().includes(q) ||
        l.topic.toLowerCase().includes(q) ||
        l.facultyName.toLowerCase().includes(q) ||
        l.subject.toLowerCase().includes(q) ||
        (l.chemistryBranch || '').toLowerCase().includes(q) ||
        String(l.lectureNumber).includes(q)
      );
    }
    return result;
  }, [viewBaseLectures, filters, searchQuery, completions]);

  const viewLectures = useMemo(() => {
    if (view === 'original') return filteredLectures.map((l) => ({ ...l, isBacklog: false }));
    return filteredLectures.map((l) => {
      const r = schedule.resolved[l.id];
      if (r) return { ...l, isBacklog: r.isBacklog, resolvedDate: r.resolvedDate };
      if (completions[l.id] === 'completed') return { ...l, isBacklog: false, resolvedDate: l.newStudyDate };
      return { ...l, isBacklog: false };
    });
  }, [filteredLectures, view, completions, schedule.resolved]);

  const groupedByDate = useMemo(() => {
    const map = {};
    viewLectures.forEach((l) => {
      const key = l.resolvedDate || l.newStudyDate;
      if (!map[key]) map[key] = [];
      map[key].push(l);
    });
    return map;
  }, [viewLectures]);

  const sortedDates = useMemo(
    () => Array.from(new Set([...Object.keys(groupedByDate), ...Object.keys(extras.byDate || {})])).sort(),
    [groupedByDate, extras]
  );
  const activeFilterCount = Object.values(filters).filter((v) => v).length;
  const overdueCount = sortedDates.filter((d) => d < schedule.today).length;
  const backlogItems = viewLectures.filter((l) => l.isBacklog).length;
  const searching = searchQuery.length >= 2 || activeFilterCount > 0;

  const pastDates = sortedDates.filter((d) => d < schedule.today);
  const futureDates = sortedDates.filter((d) => d >= schedule.today);
  const pastLectureCount = pastDates.reduce((n, d) => n + (groupedByDate[d] || []).filter((l) => (l.kind || "lecture") === "lecture").length, 0);

  const defaultOpen = useMemo(() => {
    const set = new Set();
    const todayIdx = sortedDates.indexOf(schedule.today);
    if (todayIdx >= 0) {
      [0, 1, 2].forEach((n) => { if (sortedDates[todayIdx + n]) set.add(sortedDates[todayIdx + n]); });
    } else {
      const next = sortedDates.find((d) => d >= schedule.today);
      if (next) set.add(next);
    }
    return set;
  }, [sortedDates, schedule.today]);

  useEffect(() => { setOpenDates(null); setAllOpen(false); setPastOpen(false); }, [view]);

  const isOpen = (date) => {
    if (searching || allOpen) return true;
    if (openDates) return openDates.has(date);
    return defaultOpen.has(date);
  };

  const toggleDate = (date) => {
    const base = openDates ? new Set(openDates) : new Set(defaultOpen);
    if (base.has(date)) base.delete(date);
    else base.add(date);
    setOpenDates(base);
  };

  const renderDay = (date) => {
    const rows = groupedByDate[date] || [];
    const dayExtras = extrasFor(date);
    const open = isOpen(date);
    const doneAll = rows.length > 0 && rows.every((l) => completions[l.id] === 'completed');
    const isToday = date === schedule.today;
    const missed = date < schedule.today && rows.some((l) => l.isBacklog);
    const doneCount = rows.filter((l) => completions[l.id] === 'completed').length;
    const dayBacklog = rows.filter((l) => l.isBacklog).length;
    const pendingRows = rows.filter((l) => completions[l.id] !== 'completed');
    const dayLabel = dayCountLabel(rows) || (dayExtras.length ? 'Mock test day' : 'No lectures');
    return (
      <div key={date} className={`card-surface overflow-hidden ${isToday ? 'border-[var(--accent-line)]' : ''}`}>
        <div className="day-head">
        <button
          onClick={() => toggleDate(date)}
          aria-expanded={open}
          className="day-head-main"
        >
          <span className={`w-[3px] self-stretch my-2 rounded-full ${isToday ? 'bg-[var(--accent)]' : missed ? 'bg-[var(--bad)]' : 'bg-transparent'}`} />
          <span className="text-[12.5px] font-semibold text-[var(--text)] tnum shrink-0">{formatDate(date)}</span>
          <span className="text-[10.5px] text-[var(--text-3)] shrink-0">{weekdayOf(date)}</span>
          {isToday && <span className="pill !bg-[var(--accent-soft)] !text-[var(--accent-ink)]">Today</span>}
          {dayExtras.some((x) => x.kind === 'mock') && <span className="pill">Mock test</span>}
          {dayBacklog > 0 && <span className="day-overdue text-[10.5px] font-semibold text-[var(--bad)] tnum">{dayBacklog} overdue</span>}
          {doneAll && rows.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-[var(--ok)] shrink-0" />}
          <span className="ml-auto flex items-center gap-2 min-w-0">
            <span className="day-count text-[10.5px] text-[var(--text-3)] tnum">
              {dayLabel}{doneCount > 0 ? ` · ${doneCount} done` : ''}
            </span>
            <ChevronRight size={14} className={`shrink-0 text-[var(--text-3)] transition-transform ${open ? 'rotate-90' : ''}`} />
          </span>
        </button>
        {rows.length > 0 && !doneAll && (
          <button
            onClick={() => markAttended(pendingRows.map((l) => l.id), `Marked ${dayCountPhrase(pendingRows)} attended on ${formatDate(date)}`)}
            className="day-mark"
            title="Mark every lecture on this day as attended"
          >
            Mark day
          </button>
        )}
        </div>
        <div className="ui-detail" data-open={open}>
          <div>
            <div className="px-2.5 pb-2.5 pt-0.5 space-y-1.5 border-t border-[var(--line)]">
              {rows.map((lecture) => (
                <LectureCard
                  key={lecture.id}
                  lecture={lecture}
                  compact
                  showTimeline
                  showDate={false}
                  showOriginal={view === 'resolved'}
                  onAdjust={(lec) => setAdjustingLecture(lec)}
                />
              ))}
              {dayExtras.map((x) => (
                <div
                  key={x.id}
                  className="rounded-[var(--r-sm)] border border-dashed border-[var(--line)] px-2.5 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="pill !text-[10px]">{x.kind === 'mock' ? 'Mock' : 'Revision'}</span>
                    <span className="text-[11.5px] font-semibold text-[var(--text)]">{x.title}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-3)]">{x.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fadeIn space-y-4">
      <div className="ui-head ms-head !mb-0">
        <div className="min-w-0">
          <h1 className="ui-title">Master Schedule</h1>
          <div className="ui-meta">
            <span className="tnum">{filteredLectures.length} lectures</span>
            {activeFilterCount > 0 && <span className="tnum">of {lectures.length}</span>}
            {backlogItems > 0 && view === 'resolved' && (
              <span className="tnum font-semibold text-[var(--bad)]">{backlogItems} overdue</span>
            )}
            {overdueCount > 0 && view === 'resolved' && <span className="tnum">{overdueCount} missed days</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="ui-seg">
            <button onClick={() => setView('resolved')} data-active={view === 'resolved'} aria-pressed={view === 'resolved'}>Current</button>
            <button onClick={() => setView('original')} data-active={view === 'original'} aria-pressed={view === 'original'}>Original</button>
          </div>
          <button
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={`btn btn-secondary !h-8 !px-2.5 !text-[11.5px] ${activeFilterCount ? '!border-[var(--accent-line)] !text-[var(--accent-ink)]' : ''}`}
          >
            <Filter size={13} />
            Filters
            {activeFilterCount > 0 && <span className="tnum">{activeFilterCount}</span>}
          </button>
          {!searching && sortedDates.length > 1 && (
            <button
              onClick={() => { setAllOpen((v) => !v); setOpenDates(null); }}
              className="btn btn-secondary !h-8 !px-2.5 !text-[11.5px] shrink-0"
            >
              {allOpen ? 'Fold all' : 'Open all'}
            </button>
          )}
        </div>
      </div>

      <div className="ms-search-row flex items-center gap-2">
        <div className="ms-search-field flex-1 flex items-center gap-2 h-9 px-3 rounded-[var(--r-sm)] border border-[var(--line)] bg-[var(--surface)] focus-within:border-[var(--accent)] transition-colors">
          <Search size={15} className="text-[var(--text-3)] shrink-0" />
          <input
            type="text"
            placeholder="Chapter, topic, faculty, lecture…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-[12.5px] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} aria-label="Clear search" className="text-[var(--text-3)] hover:text-[var(--text)]">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {showFilters && (
        <div className="card-surface p-3 animate-scaleIn">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            <FilterSelect label="Phase" value={filters.phase} onChange={(v) => setFilters({ phase: v })} options={uniquePhases.map((p) => ({ value: p, label: p }))} />
            <FilterSelect label="Subject" value={filters.subject} onChange={(v) => setFilters({ subject: v, chemistryBranch: '' })} options={uniqueSubjects.map((s) => ({ value: s, label: s }))} />
            {filters.subject === 'Chemistry' && (
              <FilterSelect label="Branch" value={filters.chemistryBranch} onChange={(v) => setFilters({ chemistryBranch: v })} options={uniqueBranches.map((b) => ({ value: b, label: b }))} />
            )}
            <FilterSelect label="Faculty" value={filters.faculty} onChange={(v) => setFilters({ faculty: v })} options={uniqueFaculty.map((f) => ({ value: f, label: f }))} />
            <FilterSelect label="Chapter" value={filters.chapter} onChange={(v) => setFilters({ chapter: v })} options={uniqueChapters.map((c) => ({ value: c, label: c }))} />
            <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilters({ status: v })} options={[
              { value: 'completed', label: 'Completed' },
              { value: 'pending', label: 'Pending' },
            ]} />
          </div>
          {activeFilterCount > 0 && (
            <button onClick={resetFilters} className="mt-2.5 text-[11.5px] font-semibold text-[var(--bad)] hover:underline">
              Clear all filters
            </button>
          )}
        </div>
      )}

      {sortedDates.length === 0 ? (
        <div className="card-surface ui-empty animate-fadeIn">
          <div className="ic"><Inbox size={20} /></div>
          <p className="text-[13px] font-semibold text-[var(--text)]">No lectures match</p>
          <p className="text-[11.5px] mt-1">Clear filters or try another search.</p>
          <button onClick={() => { resetFilters(); setSearchQuery(''); }} className="btn btn-primary mt-3 mx-auto">
            <SlidersHorizontal size={13} /> Clear filters
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          {!searching && !allOpen && pastDates.length > 0 && (
            <div className="card-surface overflow-hidden">
              <button
                onClick={() => setPastOpen((v) => !v)}
                aria-expanded={pastOpen}
                className="w-full flex items-center gap-2.5 px-3 h-10 text-left hover:bg-[var(--surface-2)] transition-colors"
              >
                <span className="text-[12px] font-medium text-[var(--text-2)]">Earlier</span>
                <span className="text-[10.5px] text-[var(--text-3)] tnum">{pastDates.length} days · {pastLectureCount} lectures</span>
                <ChevronRight size={14} className={`ml-auto text-[var(--text-3)] transition-transform ${pastOpen ? 'rotate-90' : ''}`} />
              </button>
              <div className="ui-detail" data-open={pastOpen}>
                <div>
                  <div className="px-2 pb-2 pt-2 space-y-1.5 border-t border-[var(--line)]">
                    {pastDates.map((date) => renderDay(date))}
                  </div>
                </div>
              </div>
            </div>
          )}
          {(searching || allOpen ? sortedDates : futureDates.slice(0, dayLimit)).map((date) => renderDay(date))}
          {!searching && !allOpen && futureDates.length > dayLimit && (
            <button
              onClick={() => setDayLimit((n) => n + 14)}
              className="btn btn-secondary w-full justify-center !h-9 !text-[11.5px]"
            >
              Show more days ({futureDates.length - dayLimit} left)
            </button>
          )}
        </div>
      )}

      {adjustingLecture && (
        <LectureAdjustModal lecture={adjustingLecture} onClose={() => setAdjustingLecture(null)} />
      )}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <label className="block min-w-0">
      <span className="block text-[9.5px] font-bold text-[var(--text-3)] uppercase tracking-[.07em] mb-1">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-8 px-2 bg-[var(--surface-2)] border border-[var(--line)] rounded-[8px] text-[12px] text-[var(--text)] outline-none focus:border-[var(--accent)] transition-colors cursor-pointer"
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
