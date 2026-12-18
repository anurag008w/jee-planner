import { useState, useMemo, useEffect } from 'react';
import useStore from '../store/useStore';
import { getSubjectColor, getBranchColor, formatDateShort } from '../utils/helpers';
import { getChapterStrategy } from '../data/chapterStrategy';
import { getChapterPairing, SUBJECT_FOUNDATIONS } from '../data/chapterPairing';
import { ArrowUpDown, ChevronDown, ChevronUp, GraduationCap, Inbox, SlidersHorizontal, RotateCcw } from 'lucide-react';

const STRATEGY_FILTERS = ['All', 'FULL', 'ONE SHOT', 'ONE SHOT + PYQ', 'ONE SHOT + NCERT + PYQ'];

const SortIcon = ({ field, sortBy, sortDir }) => (
  <span className="ml-1 inline-flex">
    {sortBy === field
      ? (sortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)
      : <ArrowUpDown size={12} className="opacity-30" />}
  </span>
);

export default function ChapterProgressPage() {
  const {
    lectures, completions, chapterProgress, settings,
    setChapterPhase, resetChapterPhases, moveChapter, resetChapterOrder,
    chapterPairing: batchPairings, foundations: batchFoundations,
    batches, activeBatchId
  } = useStore();
  // A batch built only from 12th-class planners has no 11th pairing to show, so
  // the 11th Foundation card is left out for it. Other batches keep it.
  const activeBatch = (batches && activeBatchId && batches[activeBatchId]) || null;
  const showFoundationPlan = !(activeBatch && activeBatch.hideFoundationPlan);
  const [sortBy, setSortBy] = useState('current');
  const [sortDir, setSortDir] = useState('asc');
  const [filterSubject, setFilterSubject] = useState('All');
  const [filterClass, setFilterClass] = useState('All');
  const [filterStrategy, setFilterStrategy] = useState('All');
  const [foundationOpen, setFoundationOpen] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);

  const distinctSubjects = useMemo(() => {
    const set = new Set();
    lectures.forEach(l => { if (l.subject) set.add(l.subject); });
    return Array.from(set);
  }, [lectures]);

  const planSummary = useMemo(() => {
    const full = chaptersOnly().filter(c => c.strategy?.label === 'FULL');
    const one = chaptersOnly().filter(c => c.strategy?.label === 'ONE SHOT');
    const pyq = chaptersOnly().filter(c => c.strategy?.label?.includes('PYQ'));
    return {
      fullLec: full.reduce((n, c) => n + c.total, 0),
      oneLec: one.reduce((n, c) => n + c.total, 0),
      pyqLec: pyq.reduce((n, c) => n + c.total, 0),
    };
    function chaptersOnly() {
      return chapterProgress.map(cp => {
        const chL = lectures.filter(l => l.chapterName === cp.chapter);
        return { ...cp, total: chL.length, strategy: getChapterStrategy(cp.chapter) };
      });
    }
  }, [chapterProgress, lectures]);

  const chapters = useMemo(() => {
    return chapterProgress.map(cp => {
      const chapterLectures = lectures.filter(l => l.chapterName === cp.chapter);
      const completed = chapterLectures.filter(l => completions[l.id] === 'completed').length;
      const remaining = chapterLectures.length - completed;
      const pct = chapterLectures.length ? Math.round((completed / chapterLectures.length) * 100) : 0;
      const isAllDone = completed === chapterLectures.length;

      const sorted = [...chapterLectures].sort((a, b) => a.lectureNumber - b.lectureNumber);
      const currentLecture = sorted.find(l => completions[l.id] !== 'completed');
      const startDate = cp.startDate || (sorted[0]?.newStudyDate || '');

      const pairing = cp.base || cp.pairing
        ? { base: cp.base || cp.pairing?.base, treatment: cp.treatment || cp.pairing?.treatment || '' }
        : getChapterPairing(cp.chapter, batchPairings);

      return {
        ...cp,
        classLevel: cp.classLevel || '',
        total: chapterLectures.length,
        completed,
        remaining,
        pct,
        isAllDone,
        currentLecture,
        startDate,
        sortOrder: startDate,
        strategy: getChapterStrategy(cp.chapter),
        pairing,
      };
    });
  }, [chapterProgress, lectures, completions, batchPairings]);

  const classCounts = useMemo(() => {
    let c11 = 0;
    let c12 = 0;
    chapters.forEach(c => {
      if (c.classLevel === '11th') c11++;
      else if (c.classLevel === '12th') c12++;
    });
    return { c11, c12, hasBoth: c11 > 0 && c12 > 0 };
  }, [chapters]);

  const filtered = useMemo(() => {
    let arr = chapters;
    if (filterSubject !== 'All') {
      arr = filterSubject === 'Chemistry'
        ? arr.filter(c => c.subject === 'Chemistry')
        : arr.filter(c => c.subject === filterSubject);
    }
    if (filterClass !== 'All') {
      arr = arr.filter(c => c.classLevel === filterClass);
    }
    if (filterStrategy !== 'All') {
      arr = arr.filter(c => c.strategy?.label === filterStrategy);
    }
    return arr;
  }, [chapters, filterSubject, filterClass, filterStrategy]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    if (reorderMode) {
      const customList = (settings.chapterOrder && settings.chapterOrder[filterSubject]) || [];
      if (customList.length > 0) {
        const rank = new Map(customList.map((name, i) => [name, i]));
        arr.sort((a, b) => {
          const ra = rank.has(a.chapter) ? rank.get(a.chapter) : 9999;
          const rb = rank.has(b.chapter) ? rank.get(b.chapter) : 9999;
          if (ra !== rb) return ra - rb;
          return a.sortOrder.localeCompare(b.sortOrder);
        });
        return arr;
      }
      arr.sort((a, b) => a.sortOrder.localeCompare(b.sortOrder));
      return arr;
    }

    switch (sortBy) {
      case 'current':
        arr.sort((a, b) => (a.isAllDone ? 1 : 0) - (b.isAllDone ? 1 : 0) || a.sortOrder.localeCompare(b.sortOrder));
        break;
      case 'completion':
        arr.sort((a, b) => sortDir === 'asc' ? a.pct - b.pct : b.pct - a.pct);
        break;
      case 'name':
        arr.sort((a, b) => sortDir === 'asc' ? a.chapter.localeCompare(b.chapter) : b.chapter.localeCompare(a.chapter));
        break;
      case 'subject':
        arr.sort((a, b) => a.subject.localeCompare(b.subject) || a.sortOrder.localeCompare(b.sortOrder));
        break;
      default:
        break;
    }
    return arr;
  }, [filtered, sortBy, sortDir, reorderMode, settings.chapterOrder, filterSubject]);

  const toggleSort = (field) => {
    if (sortBy === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(field); setSortDir('asc'); }
  };

  useEffect(() => {
    if (!classCounts.hasBoth && filterClass !== 'All') {
      setFilterClass('All');
    }
  }, [classCounts.hasBoth, filterClass]);

  const totalChapters = filtered.length;
  const completedChapters = filtered.filter(c => c.isAllDone).length;
  const inProgress = filtered.filter(c => !c.isAllDone && c.completed > 0).length;
  const notStarted = filtered.filter(c => c.completed === 0).length;

  const activeFoundations = useMemo(() => {
    if (batchFoundations && Object.keys(batchFoundations).length > 0) {
      return batchFoundations;
    }
    const res = { ...SUBJECT_FOUNDATIONS };
    distinctSubjects.forEach(s => {
      if (!res[s]) {
        const sChapters = chapters.filter(c => c.subject === s).map(c => c.chapter);
        res[s] = {
          title: `11th ${s} Priority`,
          note: `Targeted prerequisite coverage for ${s} curriculum.`,
          lists: [
            { label: 'Key chapters', tone: 'red', items: sChapters.slice(0, 10) },
          ],
        };
      }
    });
    return res;
  }, [batchFoundations, distinctSubjects, chapters]);

  return (
    <div className="animate-fadeIn space-y-4">
      <div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{totalChapters} chapters</h2>
      </div>

      <div className="flex items-center gap-2 flex-wrap text-[10.5px] font-semibold">
        <span className="ui-badge px-2.5 py-1 rounded-md bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">FULL · {planSummary.fullLec} L</span>
        <span className="ui-badge px-2.5 py-1 rounded-md bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">ONE SHOT · {planSummary.oneLec} L</span>
        <span className="ui-badge px-2.5 py-1 rounded-md bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">ONE SHOT + PYQ · {planSummary.pyqLec} L</span>
        <span className="ml-auto flex items-center gap-1.5">
          <span className={`ui-badge px-2.5 py-1 rounded-md border ${Object.keys(settings.chapterPhases || {}).length ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800/40 text-indigo-600 dark:text-indigo-300' : 'bg-white dark:bg-[#1a1c2b] border-gray-100 dark:border-white/10 text-gray-400 dark:text-gray-500'}`}>
            Phase overrides: {Object.keys(settings.chapterPhases || {}).length}
          </span>
          {Object.keys(settings.chapterPhases || {}).length > 0 && (
            <button
              onClick={resetChapterPhases}
              className="px-2.5 py-1 rounded-md bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
            >
              Clear all
            </button>
          )}
        </span>
      </div>

      {showFoundationPlan && (
      <div className="ui-plan-card bg-white dark:bg-[#1a1c2b] rounded-2xl border border-gray-100 dark:border-white/5 overflow-hidden">
        <button
          onClick={() => setFoundationOpen(o => !o)}
          className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
        >
          <div className="ui-plan-icon w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white flex-shrink-0">
            <GraduationCap size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-bold text-gray-900 dark:text-white">11th Foundation Plan</p>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
              {filterSubject === 'All'
                ? `${distinctSubjects.join(' · ')} - how 11th pairs with 12th`
                : `${filterSubject} — 11th priority + base pairing`}
            </p>
          </div>
          {foundationOpen ? <ChevronUp size={16} className="text-gray-400 dark:text-gray-500" /> : <ChevronDown size={16} className="text-gray-400 dark:text-gray-500" />}
        </button>

        {foundationOpen && (
          <div className="px-4 pb-4 space-y-3 animate-fadeIn">
            {classCounts.hasBoth && (
              <div className="ui-plan-note p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/40 text-[11.5px] text-indigo-900 dark:text-indigo-200 flex items-start gap-2">
                <span className="text-sm">💡</span>
                <p className="leading-relaxed">
                  <strong>11th & 12th Dono Included:</strong> In this batch, 11th <strong>{classCounts.c11} chapters</strong> and 12th <strong>{classCounts.c12} chapters</strong> dono shamil hain. 11th ke chapters aapke regular batch schedule me study honge, aur neeche diya gaya plan batata hai ki 12th ke advanced topics shuru karne se pehle kin 11th core chapters par command zaroori hai.
                </p>
              </div>
            )}
            {Object.entries(activeFoundations)
              .filter(([subj]) => filterSubject === 'All' || filterSubject === subj)
              .map(([subj, f]) => (
                <div key={subj} className="ui-plan-row rounded-xl bg-gray-50 dark:bg-white/5 p-3">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${getSubjectColor(subj).badge} ${getSubjectColor(subj).dark}`}>
                      {subj}
                    </span>
                    <p className="text-[11.5px] font-semibold text-gray-700 dark:text-gray-300">{f.title}</p>
                  </div>
                  <div className="space-y-1.5">
                    {f.lists.map((list, i) => (
                      <div key={i} className="flex items-start gap-2 text-[11px]">
                        <span className={`ui-badge flex-shrink-0 mt-px px-1.5 py-0.5 rounded font-bold ${
                          list.tone === 'red'
                            ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                            : list.tone === 'amber'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                            : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                        }`}>
                          {list.label}
                        </span>
                        <span className="text-gray-600 dark:text-gray-300 leading-snug">{list.items.join(', ')}</span>
                      </div>
                    ))}
                    {f.note && (
                      <p className="text-[10.5px] text-gray-400 dark:text-gray-500 italic pl-0.5 leading-snug">{f.note}</p>
                    )}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
      )}

      <div className="ui-metrics">
        <div className="ui-metric">
          <div className="k">Completed</div>
          <div className="v">{completedChapters}</div>
        </div>
        <div className="ui-metric">
          <div className="k">In progress</div>
          <div className="v">{inProgress}</div>
        </div>
        <div className="ui-metric">
          <div className="k">Not started</div>
          <div className="v">{notStarted}</div>
        </div>
      </div>

      <div className="card-surface px-4 py-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[.07em] text-[var(--text-3)]">Chapter spine</p>
          <p className="text-[10.5px] text-[var(--text-3)] tnum">{completedChapters} of {totalChapters} complete</p>
        </div>
        <div className="chapter-spine">
          {sorted.map((c) => {
            const f = c.total ? c.completed / c.total : 0;
            return (
              <span
                key={`${c.subject}-${c.chapter}`}
                className="chapter-spine-seg"
                data-f={c.isAllDone ? 'full' : f > 0 ? 'part' : 'none'}
                title={`${c.chapter} · ${c.completed}/${c.total}`}
              >
                <i style={{ height: `${Math.max(6, Math.round(f * 100))}%` }} data-f={c.isAllDone ? 'full' : f > 0 ? 'part' : 'none'} />
              </span>
            );
          })}
        </div>
        <div className="flex items-center gap-3 mt-2.5 text-[10px] text-[var(--text-3)]">
          <span className="flex items-center gap-1.5"><i className="spine-dot" data-f="full" /> complete</span>
          <span className="flex items-center gap-1.5"><i className="spine-dot" data-f="part" /> in progress</span>
          <span className="flex items-center gap-1.5"><i className="spine-dot" data-f="none" /> not started</span>
        </div>
      </div>

      <div className="ui-chips flex items-center gap-2 flex-wrap">
        <span className="ui-chips-label text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase">Sort:</span>
        {['current', 'completion', 'name', 'subject'].map(f => (
          <button
            key={f}
            onClick={() => toggleSort(f)}
            aria-label={`Sort by ${f === 'current' ? 'current' : f}`}
            aria-pressed={sortBy === f}
            className={`ui-chip px-3 py-1.5 rounded-lg text-[11.5px] font-medium capitalize transition-all flex items-center ${
              sortBy === f
                ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                : 'bg-white dark:bg-[#1a1c2b] text-gray-500 dark:text-gray-400 border border-gray-100 dark:border-white/5 hover:bg-gray-50 dark:hover:bg-white/5'
            }`}
          >
            {f === 'current' ? 'Current First' : f}
            <SortIcon field={f} sortBy={sortBy} sortDir={sortDir} />
          </button>
        ))}

        <button
          onClick={() => {
            const next = !reorderMode;
            setReorderMode(next);
            if (next && filterSubject === 'All') {
              setFilterSubject('Chemistry');
            }
          }}
          aria-pressed={reorderMode}
          className={`ui-chip ui-chip-reorder min-h-[34px] px-3 py-1.5 rounded-lg text-[11.5px] font-bold transition-all flex items-center gap-1.5 border shadow-sm ${
            reorderMode
              ? 'bg-purple-600 text-white border-purple-600 shadow-purple-500/20'
              : 'bg-white dark:bg-[#1a1c2b] text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800/40 hover:bg-purple-50 dark:hover:bg-purple-900/20'
          }`}
          title="Reorder chapters"
        >
          <ArrowUpDown size={13} />
          {reorderMode ? 'Reorder Mode: ON' : '⇅ Reorder'}
        </button>

        <div className="flex items-center gap-2 ml-auto flex-wrap">
          {classCounts.hasBoth && (
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              aria-label="Filter by class"
              className="ui-select px-3 py-1.5 rounded-lg text-[11.5px] font-semibold bg-white dark:bg-[#1a1c2b] text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/40 outline-none cursor-pointer"
            >
              <option value="All">All Classes ({chapters.length})</option>
              <option value="11th">Class 11 ({classCounts.c11})</option>
              <option value="12th">Class 12 ({classCounts.c12})</option>
            </select>
          )}
          <select
            value={filterStrategy}
            onChange={(e) => setFilterStrategy(e.target.value)}
            aria-label="Filter by strategy"
            className="ui-select px-3 py-1.5 rounded-lg text-[11.5px] font-medium bg-white dark:bg-[#1a1c2b] text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-white/10 outline-none cursor-pointer"
          >
            {STRATEGY_FILTERS.map(s => (
              <option key={s} value={s}>{s === 'All' ? 'All Strategies' : s}</option>
            ))}
          </select>
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            aria-label="Filter by subject"
            className={`ui-select px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border outline-none cursor-pointer transition-colors ${
              reorderMode && filterSubject !== 'All'
                ? 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800'
                : 'bg-white dark:bg-[#1a1c2b] text-gray-600 dark:text-gray-400 border-gray-200 dark:border-white/10'
            }`}
          >
            <option value="All">All Subjects</option>
            {distinctSubjects.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {reorderMode && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-950/30 dark:to-indigo-950/30 border border-purple-200/80 dark:border-purple-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold text-base shadow-md shadow-purple-500/20 shrink-0">
              ⇅
            </div>
            <div>
              <p className="text-[13px] font-bold text-purple-950 dark:text-purple-200">
                Chapter Reordering Mode Active {filterSubject !== 'All' && `• ${filterSubject}`}
              </p>
              <p className="text-[11px] text-purple-800/80 dark:text-purple-300/80">
                On every chapter <strong>▲ Up</strong> aur <strong>▼ Down</strong> buttons to change the order. The schedule recalculates instantly.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap sm:ml-auto">
            <div className="flex items-center gap-1 bg-white/70 dark:bg-black/20 p-1 rounded-xl border border-purple-200/50 dark:border-purple-800/30">
              {distinctSubjects.map(s => (
                <button
                  key={s}
                  onClick={() => {
                    setFilterSubject(s);
                    setFilterClass('All');
                    setFilterStrategy('All');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    filterSubject === s
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-purple-700 dark:text-purple-300 hover:bg-purple-100/50 dark:hover:bg-purple-900/30'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            {settings.chapterOrder && Object.keys(settings.chapterOrder).length > 0 && (
              <button
                onClick={() => resetChapterOrder(filterSubject !== 'All' ? filterSubject : null)}
                className="min-h-[32px] px-3 py-1 rounded-xl bg-white dark:bg-white/10 text-red-600 dark:text-red-400 hover:bg-red-50 text-[11px] font-bold border border-red-200 dark:border-red-800/40 flex items-center gap-1.5 shadow-sm transition-all"
              >
                <RotateCcw size={12} />
                Reset Order
              </button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2">
        {sorted.length === 0 && (
          <div className="bg-white dark:bg-[#1a1c2b] rounded-2xl border border-dashed border-gray-200 dark:border-white/10 p-10 text-center animate-fadeIn">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-gray-50 dark:bg-white/5 flex items-center justify-center">
              <Inbox size={26} className="text-gray-400 dark:text-gray-500" />
            </div>
            <h3 className="text-[14px] font-semibold text-gray-900 dark:text-white mb-1">No chapters match your filters</h3>
            <p className="text-[12px] text-gray-400 dark:text-gray-500 max-w-xs mx-auto mb-4">
              No chapter matches this filter.
            </p>
            <button
              onClick={() => { setFilterSubject('All'); setFilterClass('All'); setFilterStrategy('All'); }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
            >
              <SlidersHorizontal size={13} /> Clear Filters
            </button>
          </div>
        )}
        {sorted.map((chapter, idx) => {
          const subjectColor = getSubjectColor(chapter.subject);
          const branchColor = chapter.chemistryBranch ? getBranchColor(chapter.chemistryBranch) : null;

          return (
            <div
              key={chapter.chapter}
              className={`bg-white dark:bg-[#1a1c2b] rounded-xl border p-4 transition-all duration-200 ${
                chapter.isAllDone
                  ? 'border-green-200/60 dark:border-green-800/20'
                  : 'border-gray-100 dark:border-white/5 hover:border-gray-200 dark:hover:border-white/10 hover:shadow-sm'
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${subjectColor.badge} ${subjectColor.dark}`}>
                      {chapter.subject}
                    </span>
                    {chapter.classLevel && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        chapter.classLevel === '11th'
                          ? 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300'
                          : 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'
                      }`}>
                        {chapter.classLevel}
                      </span>
                    )}
                    {chapter.chemistryBranch && (
                      <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md ${branchColor.badge} ${branchColor.dark}`}>
                        {chapter.chemistryBranch.replace(' Chemistry', '')}
                      </span>
                    )}
                    {chapter.strategy && (
                      <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md ${chapter.strategy.badge}`}>
                        {chapter.strategy.label}
                      </span>
                    )}
                    {chapter.isAllDone && (
                      <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300">
                        Done
                      </span>
                    )}
                  </div>
                  <h3 className="text-[13.5px] font-semibold text-gray-900 dark:text-white truncate">{chapter.chapter}</h3>
                </div>
                {reorderMode ? (
                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[11px] font-bold px-2 py-1 rounded-md bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/40">
                      #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveChapter(chapter.subject, chapter.chapter, 'up')}
                        disabled={idx === 0}
                        className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-gray-700 dark:text-gray-200 disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition-all active:scale-90 border border-gray-200 dark:border-white/10"
                        title="Move chapter up"
                        aria-label={`Move ${chapter.chapter} up`}
                      >
                        <ChevronUp size={18} />
                      </button>
                      <button
                        onClick={() => moveChapter(chapter.subject, chapter.chapter, 'down')}
                        disabled={idx === sorted.length - 1}
                        className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-gray-700 dark:text-gray-200 disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition-all active:scale-90 border border-gray-200 dark:border-white/10"
                        title="Move chapter down"
                        aria-label={`Move ${chapter.chapter} down`}
                      >
                        <ChevronDown size={18} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <span className={`text-[14px] font-bold flex-shrink-0 ${chapter.isAllDone ? 'text-green-600 dark:text-green-400' : 'text-gray-700 dark:text-gray-300'}`}>
                    {chapter.pct}%
                  </span>
                )}
              </div>

              <div className="w-full h-2 bg-gray-100 dark:bg-white/5 rounded-full overflow-hidden mb-2">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${chapter.isAllDone ? 'bg-green-500' : 'bg-indigo-500'}`}
                  style={{ width: `${chapter.pct}%` }}
                />
              </div>

              <div className="flex items-center gap-4 text-[11px] text-gray-400 dark:text-gray-500 flex-wrap">
                <span>{chapter.completed}/{chapter.total} lectures</span>
                {chapter.startDate && (
                  <span>{formatDateShort(chapter.startDate)} — {formatDateShort(chapter.endDate)}</span>
                )}
                {chapter.currentLecture && (
                  <span className="text-indigo-500 dark:text-indigo-400 font-medium">
                    Next: L{chapter.currentLecture.lectureNumber}
                  </span>
                )}
              </div>

              {chapter.pairing && chapter.pairing.base && (
                <div className="mt-2.5 pt-2.5 border-t border-gray-100 dark:border-white/5 flex items-start gap-1.5 text-[11px]">
                  <span className="text-gray-400 dark:text-gray-500 font-semibold whitespace-nowrap">
                    {chapter.classLevel === '11th' ? 'Prerequisite base:' : '11th base:'}
                  </span>
                  <span className="text-gray-600 dark:text-gray-300 leading-snug">{chapter.pairing.base}</span>
                  {chapter.pairing.treatment && (
                    <span className="ml-auto flex-shrink-0 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-300 font-semibold whitespace-nowrap">
                      {chapter.pairing.treatment}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-2.5 pt-2.5 border-t border-gray-100 dark:border-white/5 flex items-center gap-2 text-[11px] flex-wrap">
                <span className="text-gray-400 dark:text-gray-500 font-semibold">Phase:</span>
                <select
                  value={settings.chapterPhases?.[chapter.chapter] || 'auto'}
                  onChange={(e) => setChapterPhase(chapter.chapter, e.target.value)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold outline-none border transition-colors cursor-pointer ${
                    settings.chapterPhases?.[chapter.chapter]
                      ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800/40 text-indigo-600 dark:text-indigo-300'
                      : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400'
                  }`}
                  title="Treat this chapter in a phase (that phase's daily capacity) - manual override"
                >
                  <option value="auto">Auto</option>
                  <option value="Phase 1">Phase 1</option>
                  <option value="Phase 2">Phase 2</option>
                  <option value="Phase 3">Phase 3</option>
                  <option value="Phase 4">Phase 4</option>
                </select>
                {settings.chapterPhases?.[chapter.chapter] && (
                  <span className="text-[10px] text-indigo-500 dark:text-indigo-400">
                    runs at this phase's capacity
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}