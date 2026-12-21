import useStore from '../store/useStore';
import { getSubjectColor, getBranchColor, getPhaseColor, formatDateFull, formatDateShort } from '../utils/helpers';
import { computePace } from '../store/pace';
import { differenceInDays, parseISO, subDays, format } from 'date-fns';
import ProgressBar from '../components/ProgressBar';
import { BarChart3, Target, Calendar, BookOpen, Zap, TrendingUp, Clock, CheckCircle2, AlertTriangle, PartyPopper } from 'lucide-react';

export default function StatisticsPage() {
  const { lectures, completions, chapterProgress, schedule, settings, batches, activeBatchId } = useStore();

  const totalLectures = lectures.length;
  const totalCompleted = Object.values(completions).filter(v => v === 'completed').length;
  const totalRemaining = totalLectures - totalCompleted;
  const overallPct = totalLectures ? Math.round((totalCompleted / totalLectures) * 100) : 0;

  const pace = computePace(lectures, completions, schedule, settings);

  const allDates = [...new Set(lectures.map(l => l.newStudyDate))];
  const totalStudyDays = allDates.length;
  const daysUntilFinal = schedule.estimatedEndDate
    ? Math.max(0, differenceInDays(parseISO(schedule.estimatedEndDate), parseISO(schedule.today)))
    : 0;

  const backlogCount = (schedule.backlogList || []).length;
  const missedDays = (schedule.missedDates || []).length;
  const offDaysCount = (settings.offDays || []).length;

  const distinctSubjectNames = [...new Set(lectures.map(l => l.subject).filter(Boolean))];
  const subjectList = distinctSubjectNames.length > 0 ? distinctSubjectNames : ['Physics', 'Mathematics', 'Chemistry'];

  const subjects = subjectList.map(s => {
    const sLectures = lectures.filter(l => l.subject === s);
    const sCompleted = sLectures.filter(l => completions[l.id] === 'completed').length;
    return {
      name: s,
      total: sLectures.length,
      completed: sCompleted,
      remaining: sLectures.length - sCompleted,
      pct: sLectures.length ? Math.round((sCompleted / sLectures.length) * 100) : 0,
      color: getSubjectColor(s),
    };
  });

  const distinctBranchNames = [...new Set(lectures.map(l => l.chemistryBranch || l.branch).filter(Boolean))];
  const branches = distinctBranchNames.map(b => {
    const bLectures = lectures.filter(l => l.chemistryBranch === b || l.branch === b);
    const bCompleted = bLectures.filter(l => completions[l.id] === 'completed').length;
    return {
      name: b,
      shortName: b.replace(/ Chemistry$/i, ''),
      total: bLectures.length,
      completed: bCompleted,
      pct: bLectures.length ? Math.round((bCompleted / bLectures.length) * 100) : 0,
      color: getBranchColor(b),
    };
  });

  const phaseNames = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'];
  const phaseStats = phaseNames.map(p => {
    const pLectures = lectures.filter(l => l.phase === p);
    const pCompleted = pLectures.filter(l => completions[l.id] === 'completed').length;
    const pDates = [...new Set(pLectures.map(l => l.newStudyDate))];
    return {
      name: p,
      total: pLectures.length,
      completed: pCompleted,
      pct: pLectures.length ? Math.round((pCompleted / pLectures.length) * 100) : 0,
      studyDays: pDates.length,
      color: getPhaseColor(p),
    };
  });

  const facultyMap = {};
  lectures.forEach(l => {
    if (!facultyMap[l.facultyName]) facultyMap[l.facultyName] = { total: 0, completed: 0 };
    facultyMap[l.facultyName].total++;
    if (completions[l.id] === 'completed') facultyMap[l.facultyName].completed++;
  });
  const facultyList = Object.entries(facultyMap)
    .map(([name, data]) => ({ name, ...data, pct: Math.round((data.completed / data.total) * 100) }))
    .sort((a, b) => b.total - a.total);

  const totalChapters = chapterProgress.length;
  const completedChapters = chapterProgress.filter(cp => {
    const cl = lectures.filter(l => l.chapterName === cp.chapter);
    if (!cl.length) return false; // a chapter taught from the book has no lectures to finish
    return cl.every(l => completions[l.id] === 'completed');
  }).length;

  const completionDates = (batches && activeBatchId && batches[activeBatchId] && batches[activeBatchId].completionDates) || {};

  // completionDates is keyed by the string form of the id (object keys), so the
  // set has to hold strings too - otherwise the 70-day strip never sees a tick.
  const lectureIds = new Set(lectures.filter((l) => l.kind !== 'practice').map((l) => String(l.id)));
  const heat = (() => {
    const counts = {};
    Object.entries(completionDates).forEach(([id, d]) => {
      if (d && lectureIds.has(String(id))) counts[d] = (counts[d] || 0) + 1;
    });
    const todayStr = schedule.today || new Date().toISOString().slice(0, 10);
    let base;
    try { base = parseISO(todayStr); } catch (e) { base = new Date(); }
    const startDay = subDays(base, 69);
    const out = [];
    for (let i = 0; i < startDay.getDay(); i++) out.push({ date: `pad-${i}`, n: 0, blank: true });
    for (let i = 69; i >= 0; i--) {
      const key = format(subDays(base, i), 'yyyy-MM-dd');
      out.push({ date: key, n: counts[key] || 0 });
    }
    return out;
  })();
  const activeDays = heat.filter((h) => h.n > 0).length;

  return (
    <div className="animate-fadeIn st-page">
      <header className="td-greet">
        <div className="min-w-0">
          <h1 className="td-hello">Statistics</h1>
          <p className="td-sub">
            <span className="tnum">{totalLectures} lectures</span>
            <span className="td-dot" />
            <span className="tnum">{totalChapters} chapters</span>
            <span className="td-dot" />
            <span>{totalStudyDays} study days</span>
          </p>
        </div>
      </header>

      {/* the one loud element: where he actually stands and what it takes */}
      <section className="td-next st-hero">
        <div className="td-next-top">
          <span className="td-kicker">Where you stand</span>
          <span className="td-next-lecture tnum">{totalCompleted}/{totalLectures}</span>
        </div>
        <p className="st-hero-pct tnum">{overallPct}<span>%</span></p>
        <p className="st-hero-line">
          {totalRemaining === 0
            ? 'Every lecture done.'
            : `${totalRemaining} lectures left${pace.daysLeft ? ` · ${pace.requiredPace.toFixed(1)} a day clears them by ${schedule.estimatedEndDate ? formatDateShort(schedule.estimatedEndDate) : 'the plan date'}` : ''}`}
        </p>
        <div className="st-hero-split">
          <div>
            <span className="td-pace-k">Needed pace</span>
            <span className="st-hero-n tnum">{totalRemaining === 0 ? 'Done' : `${pace.requiredPace.toFixed(1)}/day`}</span>
          </div>
          <div>
            <span className="td-pace-k">Your pace</span>
            <span className="st-hero-n tnum">{pace.currentPace.toFixed(1)}/day</span>
          </div>
          <div>
            <span className="td-pace-k">Study days</span>
            <span className="st-hero-n tnum">{pace.daysLeft}</span>
          </div>
        </div>
      </section>

      {/* the single alarm moment, only when there is something overdue */}
      {backlogCount > 0 && (
        <section className="td-panel td-backlog">
          <div className="td-backlog-head">
            <span className="td-backlog-num tnum">{backlogCount}</span>
            <span className="td-backlog-text">
              <span className="td-backlog-title">overdue lectures</span>
              <span className="td-backlog-sub tnum">
                {missedDays} missed day{missedDays === 1 ? '' : 's'} · {offDaysCount} off days taken
              </span>
            </span>
          </div>
        </section>
      )}

      {/* consistency: a sentence and one number until there is real history */}
      <section className="td-panel">
        <div className="td-panel-head">
          <h2 className="td-panel-title">Consistency</h2>
          <span className="td-panel-meta tnum">{activeDays} active day{activeDays === 1 ? '' : 's'} in 70</span>
        </div>
        {activeDays === 0 ? (
          <p className="st-note">
            No completed lectures yet in the last 70 days, so there is nothing to plot. Mark a lecture done and this
            becomes a 70-day strip of what you actually did.
          </p>
        ) : (
          <div className="heat">
            {heat.map((h) => (
              <span
                key={h.date}
                className="heat-cell"
                data-blank={h.blank ? '1' : undefined}
                data-l={h.blank ? undefined : h.n === 0 ? 0 : h.n <= 2 ? 1 : h.n <= 4 ? 2 : 3}
                title={h.blank ? undefined : `${h.date} · ${h.n} lecture${h.n === 1 ? '' : 's'}`}
              />
            ))}
          </div>
        )}
      </section>

      {/* quiet facts: words, not empty dials */}
      <section className="td-panel">
        <div className="td-panel-head">
          <h2 className="td-panel-title">The plan</h2>
        </div>
        <div className="st-facts">
          <div><span className="td-pace-k">Chapters done</span><span className="st-fact tnum">{completedChapters}/{totalChapters}</span></div>
          <div><span className="td-pace-k">Estimated finish</span><span className="st-fact tnum">{schedule.estimatedEndDate ? formatDateShort(schedule.estimatedEndDate) : '—'}</span></div>
          <div><span className="td-pace-k">Days to final</span><span className="st-fact tnum">{daysUntilFinal}</span></div>
          <div><span className="td-pace-k">Off days</span><span className="st-fact tnum">{offDaysCount}</span></div>
        </div>
      </section>

      <section className="td-panel">
        <div className="td-panel-head">
          <h2 className="td-panel-title">Lectures by subject</h2>
        </div>
        <div className="st-rows">
          {subjects.map((s2) => (
            <div key={s2.name} className="st-row">
              <span className="st-row-dot" style={{ background: s2.color.hex }} />
              <span className="st-row-name">{s2.name}</span>
              <span className="st-row-n tnum">{s2.completed}/{s2.total}</span>
              <span className="st-row-left tnum">{s2.remaining} left</span>
            </div>
          ))}
        </div>
      </section>

      {branches.length > 0 && (
        <section className="td-panel">
          <div className="td-panel-head">
            <h2 className="td-panel-title">{branches.some((b) => b.name.includes('Chemistry')) ? 'Chemistry branches' : 'Subject branches'}</h2>
          </div>
          <div className="st-branches">
            {branches.map((b) => (
              <div key={b.name} className="st-branch">
                <span className="st-branch-dot" style={{ background: b.color.hex }} />
                <span className="st-branch-name">{b.shortName}</span>
                <span className="st-branch-n tnum">{b.completed}/{b.total}</span>
                <span className="st-branch-pct tnum">{b.pct}%</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="td-panel">
        <div className="td-panel-head">
          <h2 className="td-panel-title">Phases</h2>
          <span className="td-panel-meta tnum">{phaseStats.reduce((a, p2) => a + p2.total, 0)} lectures</span>
        </div>
        <div className="st-phases">
          {phaseStats.map((p2) => (
            <div key={p2.name} className="st-phase">
              <div className="st-phase-bar">
                <div className="st-phase-fill" style={{ width: `${Math.max(p2.pct, 2)}%`, background: p2.color.hex }} />
              </div>
              <span className="st-phase-name">{p2.name.replace('Phase ', 'P')}</span>
              <span className="st-phase-n tnum">{p2.total}</span>
              <span className="st-phase-pct tnum">{p2.pct}%</span>
            </div>
          ))}
        </div>
      </section>

      <section className="td-panel">
        <div className="td-panel-head">
          <h2 className="td-panel-title">Faculty</h2>
        </div>
        <div className="st-faculty">
          {facultyList.map(f => (
            <div key={f.name} className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/5 flex items-center justify-center text-[11px] font-bold text-gray-500 dark:text-gray-400 flex-shrink-0">
                {f.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[12.5px] font-medium text-gray-700 dark:text-gray-300 truncate">{f.name}</span>
                  <span className="text-[11px] text-gray-400 dark:text-gray-500 flex-shrink-0 ml-2">{f.completed}/{f.total}</span>
                </div>
                <div className="w-full h-1.5 bg-gray-100 dark:bg-white/5 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full transition-all duration-500" style={{ width: `${f.pct}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function StatCard({ icon, label, value, sub }) {
  return (
    <div className="card-surface px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[.07em] text-[var(--text-3)]">
        <span className="[&>svg]:w-[12px] [&>svg]:h-[12px]">{icon}</span>
        {label}
      </p>
      <p className="text-[19px] font-bold text-[var(--text)] mt-1 tnum leading-none">{value}</p>
      <p className="text-[10.5px] text-[var(--text-3)] mt-1 truncate">{sub}</p>
    </div>
  );
}
