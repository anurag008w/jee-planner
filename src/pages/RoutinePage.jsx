import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../store/useStore';
import { getToday, formatDateFull, formatDateShort } from '../utils/helpers';
import { buildTimeline, buildDayForLectures, formatTime12, ROUTINE_TYPES, logStatus, DEFAULT_SUNDAY_ROUTINE, ROUTINE_TIMES } from '../store/routine';
import { computePace } from '../store/pace';
import { analyzeBehavior, practiceMinutes, honestFinishDate, DEFAULT_ADAPTIVE } from '../store/adaptive';
import {
  Sunrise, BookOpen, Brain, UtensilsCrossed, Coffee, Sparkles, BedDouble, Zap,
  Check, X, Plus, Trash2, RotateCcw, Target, Flame, PenLine,
  AlertTriangle, ChevronRight, ChevronUp, ChevronDown, GripVertical, MoreVertical, Pencil, Gauge, Play, Lightbulb,
  GraduationCap, Briefcase,
} from 'lucide-react';

const TYPE_META = {
  morning: { icon: Sunrise, chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  study: { icon: BookOpen, chip: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
  practice: { icon: PenLine, chip: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300' },
  class: { icon: GraduationCap, chip: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' },
  work: { icon: Briefcase, chip: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300' },
  revision: { icon: Brain, chip: 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300' },
  meal: { icon: UtensilsCrossed, chip: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' },
  break: { icon: Coffee, chip: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  free: { icon: Sparkles, chip: 'bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300' },
  sleep: { icon: BedDouble, chip: 'bg-slate-200 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300' },
  custom: { icon: Zap, chip: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300' },
};

const TYPE_LABEL = Object.fromEntries(ROUTINE_TYPES.map(t => [t.id, t.label]));

const addDays = (dateStr, n) => {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Unique "Subject — Chapter" lines from a day's planned lectures.
function chapterLines(dayLectures) {
  const seen = new Set();
  const lines = [];
  (dayLectures || []).forEach((l) => {
    const key = `${l.subject}|${l.chapterName || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    lines.push(`${l.subject}${l.chapterName ? ` — ${l.chapterName}` : ''}`);
  });
  return lines;
}

export default function RoutinePage() {
  const {
    routine, routineLog, schedule, settings, lectures, completions,
    batches, activeBatchId, adaptive, dayStartOverrides, routineSunday,
    setSelectedLecture, setPage,
    setRoutineWakeTime, setRoutineTimes, updateRoutineBlock, addRoutineBlock, addPracticeBlock, removeRoutineBlock, moveRoutineBlock, moveRoutineBlockTo, duplicateRoutineBlock, restoreRoutineBlock,
    resetRoutine, cycleRoutineBlockStatus, startDayNow, clearDayStart,
    setSundayWakeTime, updateSundayBlock, addSundayBlock, removeSundayBlock, moveSundayBlock, moveSundayBlockTo, duplicateSundayBlock, restoreSundayBlock, resetSundayRoutine,
  } = useStore();
  const [editOpen, setEditOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({ morning: true, study: true, evening: false });
  const [lastDeleted, setLastDeleted] = useState(null);
  // Drag to reorder: the grip picks a block up, the card under the finger is
  // the drop target, and letting go moves it there.
  const [dragId, setDragId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const dragRef = useRef({ id: null, over: null });
  // One card open at a time; the row itself is a compact line.
  const [openBlockId, setOpenBlockId] = useState(null);
  const [menuId, setMenuId] = useState(null);
  const [pinId, setPinId] = useState(null);
  const [editTarget, setEditTarget] = useState('weekday');
  const [showFullDay, setShowFullDay] = useState(false);
  const [extraReveals, setExtraReveals] = useState(0);
  const [dismissedWakeTip, setDismissedWakeTip] = useState(false);

  const today = schedule.today || getToday();
  const completionDates = batches?.[activeBatchId]?.completionDates || {};
  const adaptiveCfg = { ...DEFAULT_ADAPTIVE, ...(adaptive || {}) };
  const adaptiveOn = adaptiveCfg.enabled !== false;

  const behavior = useMemo(
    () => analyzeBehavior({ routine, routineLog, completionDates, settings, today }),
    [routine, routineLog, completionDates, settings, today]
  );

  // Sunday's own template: revision + practice only, no lecture blocks.
  const isSunday = new Date(`${today}T00:00:00`).getDay() === 0;
  const sundayMode = adaptiveOn && adaptiveCfg.sundayRoutine !== false && isSunday;
  const baseRoutine = sundayMode
    ? (routineSunday && routineSunday.blocks && routineSunday.blocks.length ? routineSunday : DEFAULT_SUNDAY_ROUTINE)
    : routine;

  // Effective routine: practice blocks take the auto-sized length when that
  // feature is on; the stored template itself is never rewritten.
  const effectiveRoutine = useMemo(() => {
    if (!adaptiveOn || !adaptiveCfg.practiceAutoSize) return baseRoutine;
    const mins = practiceMinutes(baseRoutine, routineLog, settings.offDays || [], today);
    return {
      ...baseRoutine,
      blocks: (baseRoutine.blocks || []).map((b) =>
        b.type === 'practice' ? { ...b, minutes: mins } : b
      ),
    };
  }, [adaptiveOn, adaptiveCfg.practiceAutoSize, baseRoutine, routineLog, settings.offDays, today]);

  const dayStart = (dayStartOverrides || {})[today] || '';
  // Day fitting (part of "Learns your start time"): whenever the remaining
  // hours are shorter than the plan, blocks compress or drop so nothing
  // flows past midnight.
  const fitToDay = adaptiveOn && adaptiveCfg.timelineLearning;
  const startMin = (() => {
    const [h, m] = String(dayStart || baseRoutine.wakeTime || '08:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  })();
  const todayPlan = (schedule.dayMap && schedule.dayMap[today]) || [];
  // The day follows the plan: one study block per lecture today, each as long
  // as a lecture really runs. A 3- or 5-lecture day therefore always has a
  // block for every lecture, and the study time grows with the plan.
  const dayRoutine = useMemo(() => {
    if (!adaptiveOn || sundayMode) return effectiveRoutine;
    return buildDayForLectures(effectiveRoutine, todayPlan.length);
  }, [effectiveRoutine, todayPlan.length, adaptiveOn, sundayMode]);
  const plannedMinutes = (dayRoutine.blocks || []).reduce((a, b) => a + (Number(b.minutes) || 0), 0);
  // A day that does not fit is not compressed and no lecture is shortened: it
  // runs to its real end and the header says so.
  const dayOverfull = plannedMinutes + startMin > 1440;
  const timeline = useMemo(
    () => buildTimeline(dayRoutine, dayStart || undefined, fitToDay && !dayOverfull),
    [dayRoutine, dayStart, fitToDay, dayOverfull]
  );
  const dayLog = (routineLog && routineLog[today]) || {};
  const statusOf = (id) => logStatus(dayLog[id]);
  const timelineOverrun = timeline.length > 0 && timeline[timeline.length - 1].endMin > 1440;

  // The day's lectures are taken in plan order: the first lecture of the day
  // fills slot 1, the second fills slot 2, and so on. The lecture's own slot
  // field repeats across chapters, so it cannot be used as the block key.
  const lectureBySlot = useMemo(() => {
    const map = {};
    todayPlan.forEach((l, i) => { map[i + 1] = l; });
    return map;
  }, [todayPlan]);
  const pace = useMemo(
    () => computePace(lectures, completions, schedule, settings),
    [lectures, completions, schedule, settings]
  );

  // Rescue / comeback mode: 2+ fully inactive days and the feature is on.
  const rescueActive = adaptiveOn && adaptiveCfg.rescueDay && behavior.inactiveDays >= 2;

  // Next up: oldest backlog lecture first, else today's first unfinished one.
  const nextLecture = useMemo(() => {
    const backlog = (schedule.backlogList || [])[0];
    if (backlog) return backlog;
    return todayPlan.find((l) => completions[l.id] !== 'completed') || null;
  }, [schedule.backlogList, todayPlan, completions]);

  // Practice content: drill today's chapters. Revision: yesterday + last week.
  const practiceChapters = useMemo(() => chapterLines(todayPlan), [todayPlan]);
  // What the library block is actually for: the lectures still pending.
  const backlogChapters = useMemo(
    () => chapterLines((schedule.backlogList || []).filter((l) => completions[l.id] !== 'completed')).slice(0, 3),
    [schedule.backlogList, completions]
  );
  const revisionChapters = useMemo(() => {
    // Previous study day, not the previous calendar day: Monday reaches back
    // past the Sunday off day to Saturday.
    const prevDate = Object.keys(schedule.dayMap || {}).filter((d) => d < today && (schedule.dayMap[d] || []).length).sort().pop();
    const yesterday = chapterLines(prevDate ? schedule.dayMap[prevDate] : []);
    const lastWeek = chapterLines((schedule.dayMap || {})[addDays(today, -7)]);
    return [...new Set([...yesterday, ...lastWeek])];
  }, [schedule.dayMap, today]);

  // Honest pacing: real pace far below the plan's required pace.
  const honestFinish = useMemo(() => {
    if (!adaptiveOn || !adaptiveCfg.honestPacing) return null;
    if (behavior.avgPerDay <= 0) return null;
    if (pace.remaining <= 0) return null;
    if (pace.requiredPace <= behavior.avgPerDay * 1.3) return null;
    return honestFinishDate(pace.remaining, behavior.avgPerDay, settings.offDays || [], today);
  }, [adaptiveOn, adaptiveCfg.honestPacing, behavior.avgPerDay, pace.remaining, pace.requiredPace, settings.offDays, today]);

  // Learned start time suggestion (needs 3+ days of marked blocks).
  const wakeTip = useMemo(() => {
    if (!adaptiveOn || !adaptiveCfg.timelineLearning || dismissedWakeTip || sundayMode) return null;
    if (behavior.learnedStartMin == null) return null;
    const current = (() => {
      const [h, m] = String(routine.wakeTime || '08:00').split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    })();
    if (Math.abs(behavior.learnedStartMin - current) < 45) return null;
    const hh = String(Math.floor(behavior.learnedStartMin / 60)).padStart(2, '0');
    const mm = String(behavior.learnedStartMin % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }, [adaptiveOn, adaptiveCfg.timelineLearning, dismissedWakeTip, sundayMode, behavior.learnedStartMin, routine.wakeTime]);

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Off days come from the engine's own offDays list (Sundays, holidays,
  // custom). Preview mode = Settings preview date is simulating another day.
  const isOffDay = (settings.offDays || []).includes(today);
  const isPreview = !!settings.previewDate;

  const visibleTimeline = useMemo(() => {
    if (!rescueActive || showFullDay) return timeline;
    // Comeback starts small: first study block + short practice. Only
    // meaningful work blocks (study, revision, practice, work) can join the
    // view - rest, meals, breaks and free time never appear as reveal steps.
    const isMeaningful = (b) => ['study', 'practice', 'revision', 'work', 'class'].includes(b.type);
    const chain = timeline.filter(isMeaningful);
    const base = timeline.filter((b) => (b.type === 'study' && Number(b.slot) === 1) || b.type === 'practice');
    const extras = chain.filter((b) => !base.includes(b)).slice(0, extraReveals);
    const core = [...base, ...extras].sort((a, b) => timeline.indexOf(a) - timeline.indexOf(b));
    return core.length ? core : timeline;
  }, [rescueActive, showFullDay, timeline, extraReveals]);

  // The next hidden meaningful block, offered one deliberate tap at a time
  // once everything visible is handled (done or missed) - never auto-popped.
  const nextComebackBlock = useMemo(() => {
    if (!rescueActive || showFullDay) return null;
    const isMeaningful = (b) => ['study', 'practice', 'revision', 'work', 'class'].includes(b.type);
    const chain = timeline.filter(isMeaningful);
    const hidden = chain.filter((b) => !visibleTimeline.includes(b));
    if (!hidden.length) return null;
    const allHandled = visibleTimeline
      .filter(isMeaningful)
      .every((b) => statusOf(b.id) === 'done' || statusOf(b.id) === 'missed');
    return allHandled ? hidden[0] : null;
  }, [rescueActive, showFullDay, timeline, visibleTimeline, dayLog]);

  // The editor shows the same clock times the day view does, so the shape of
  // the day stays visible while he edits it.
  const rowById = useMemo(() => {
    const map = {};
    (timeline || []).forEach((row) => { map[row.id] = row; });
    return map;
  }, [timeline]);

  const doneCount = visibleTimeline.filter(b => statusOf(b.id) === 'done').length;
  const missedCount = visibleTimeline.filter(b => statusOf(b.id) === 'missed').length;

  // Routine Settings: edit either the weekday or the Sunday template.
  const sundayTemplateOn = adaptiveOn && adaptiveCfg.sundayRoutine !== false;
  const editingSunday = sundayTemplateOn && editTarget === 'sunday';
  const editRoutine = editingSunday
    ? (routineSunday && routineSunday.blocks && routineSunday.blocks.length ? routineSunday : DEFAULT_SUNDAY_ROUTINE)
    : routine;
  // The editor's clock times come from the routine being edited, so the
  // Sunday template shows Sunday times instead of the weekday day's.
  const editRowById = useMemo(() => {
    const rows = editingSunday
      ? buildTimeline(editRoutine, editRoutine.wakeTime || '09:00', false)
      : timeline;
    const map = {};
    (rows || []).forEach((row) => { map[row.id] = row; });
    return map;
  }, [editingSunday, editRoutine, timeline]);

  const editActions = editingSunday
    ? { setWake: setSundayWakeTime, setTimes: null, update: updateSundayBlock, add: addSundayBlock, remove: removeSundayBlock, move: moveSundayBlock, moveTo: moveSundayBlockTo, duplicate: duplicateSundayBlock, restore: restoreSundayBlock, reset: resetSundayRoutine }
    : { setWake: setRoutineWakeTime, setTimes: setRoutineTimes, update: updateRoutineBlock, add: addRoutineBlock, remove: removeRoutineBlock, move: moveRoutineBlock, moveTo: moveRoutineBlockTo, duplicate: duplicateRoutineBlock, restore: restoreRoutineBlock, reset: resetRoutine };

  // Finger/mouse dragging: while the grip is held, the row under the finger
  // is the drop target and letting go moves the block there. Hit-testing is by
  // the finger's Y against each row, which works the same for touch and mouse.
  useEffect(() => {
    if (!dragId) return undefined;
    const rowUnder = (y) => {
      const rows = [...document.querySelectorAll('[data-block-id]')];
      for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (y >= rect.top && y <= rect.bottom) return row.getAttribute('data-block-id');
      }
      return null;
    };
    const onMove = (e) => {
      const over = rowUnder(e.clientY);
      dragRef.current.over = over && over !== dragId ? over : null;
      setDragOverId(dragRef.current.over);
      if (e.cancelable) e.preventDefault();
    };
    const finish = () => {
      const { id, over } = dragRef.current;
      if (id && over && id !== over) editActions.moveTo(id, over);
      dragRef.current = { id: null, over: null };
      setDragId(null);
      setDragOverId(null);
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, [dragId, editActions]);

  return (
    <div className="space-y-5 pb-4">
      <div className="ui-head animate-fadeIn">
        <div className="min-w-0">
          <h1 className="ui-title">Daily Routine</h1>
          <div className="ui-meta">
            <span>{formatDateFull(today)}</span>
            <span className="w-1 h-1 rounded-full bg-[var(--text-3)]" />
            <span className="tnum">
              {formatTime12(dayStart || baseRoutine.wakeTime)}
              {timeline.length > 0 ? ` – ${formatTime12(timeline[timeline.length - 1].end)}` : ''}
            </span>
            {dayStart && <span className="pill !bg-[var(--ok-soft)] !text-[var(--ok)]">Started {formatTime12(dayStart)}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {dayStart ? (
            <button onClick={() => clearDayStart(today)} className="btn btn-secondary" title={`Reset to ${formatTime12(baseRoutine.wakeTime)}`}>
              <RotateCcw size={13} /> Reset start
            </button>
          ) : (
            <button onClick={() => startDayNow(today)} className="btn btn-primary">
              <Play size={13} /> Start now
            </button>
          )}
        </div>
      </div>

      <div className="ui-metrics routine-facts animate-fadeIn">
        <div className="ui-metric" data-tone={pace.backlog > 0 ? 'bad' : undefined}>
          <p className="k">Behind</p>
          <p className="v">{pace.backlog}</p>
          <p className="s">lectures pending</p>
        </div>
        <div className="ui-metric">
          <p className="k">Needed</p>
          <p className="v">{pace.remaining === 0 ? 'Done' : pace.requiredPace.toFixed(1)}</p>
          <p className="s">per day</p>
        </div>
        <div className="ui-metric">
          <p className="k">Your pace</p>
          <p className="v">{pace.currentPace.toFixed(1)}</p>
          <p className="s">per day</p>
        </div>
        <div className="ui-metric">
          <p className="k">Blocks</p>
          <p className="v">{doneCount}<span className="text-[13px] font-semibold text-[var(--text-3)]">/{visibleTimeline.length}</span></p>
          <p className="s">{missedCount ? `${missedCount} missed` : 'marked today'}</p>
        </div>
      </div>

      {/* Next up: the one action that matters right now. */}
      {nextLecture && !(adaptiveOn && isOffDay) && nextLecture.id !== lectureBySlot[1]?.id && (
        <button
          onClick={() => setSelectedLecture(nextLecture)}
          className="ui-row routine-next w-full text-left animate-fadeIn"
        >
          <span className="w-8 h-8 rounded-[9px] grid place-items-center bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
            <Play size={14} />
          </span>
          <span className="ui-row-main">
            <span className="block text-[9.5px] font-bold uppercase tracking-[.08em] text-[#C4C4FF]">Next up</span>
            <span className="ui-row-title">
              {nextLecture.subject}{nextLecture.chapterName ? ` — ${nextLecture.chapterName}` : ''}{nextLecture.lectureNumber ? ` · Lecture ${nextLecture.lectureNumber}` : ''}
            </span>
          </span>
          <ChevronRight size={15} className="text-[var(--text-3)] shrink-0" />
        </button>
      )}

      <section className="animate-fadeIn">
        <div className="flex items-center gap-2 mb-2.5">
          <h2 className="text-[13.5px] font-semibold text-[var(--text)]">Today's blocks</h2>
          {rescueActive && !showFullDay && <span className="pill !bg-[var(--ok-soft)] !text-[var(--ok)]">Comeback day</span>}
          <span className="ml-auto hidden sm:block text-[11px] text-[var(--text-3)]">Tap the circle: done → missed → clear</span>
        </div>

        {adaptiveOn && isOffDay ? (
          <div className="mb-2 flex items-center gap-2 rounded-[var(--r)] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
            <p className="text-[11.5px] text-[var(--text-2)] leading-snug flex-1 min-w-0">
              {sundayMode ? 'Sunday: revision and practice only.' : 'Off day. Nothing counts as missed.'}
            </p>
            {rescueActive && !showFullDay && (
              <button onClick={() => setShowFullDay(true)} className="btn btn-secondary !h-7 !text-[11px]">Full day</button>
            )}
          </div>
        ) : rescueActive && !showFullDay && (
          <div className="mb-2 flex items-center gap-2 rounded-[var(--r)] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
            <p className="text-[11.5px] text-[var(--text-2)] leading-snug flex-1 min-w-0">Only your first study block and a short practice. The rest is hidden, not deleted.</p>
            <button onClick={() => setShowFullDay(true)} className="btn btn-secondary !h-7 !text-[11px]">Full day</button>
          </div>
        )}

        <div className="tl space-y-2">
          {visibleTimeline.map((block) => {
            const meta = TYPE_META[block.type] || TYPE_META.custom;
            const status = statusOf(block.id);
            const isNow = !isPreview && nowMin >= block.startMin && nowMin < block.endMin;
            const lecture = block.type === 'study' && block.slot ? lectureBySlot[Number(block.slot)] : null;
            const hints = [];
            if (block.type === 'practice' && practiceChapters.length > 0) {
              hints.push({ label: "Drill today's chapters", items: practiceChapters.slice(0, 3), tone: 'var(--subj-chem)' });
            }
            if (block.id === 'library-free' && backlogChapters.length > 0) {
              hints.push({ label: 'Clear backlog here', items: backlogChapters, tone: 'var(--warn)' });
            }
            if (block.type === 'revision' && revisionChapters.length > 0) {
              hints.push({ label: 'Revise: yesterday + last week', items: revisionChapters.slice(0, 3), tone: 'var(--accent)' });
            }
            return (
              <div
                key={block.id}
                className={`card-surface transition-colors ${isNow ? 'border-[var(--accent-line)]' : ''}`}
                data-state={status === 'done' ? 'done' : status === 'missed' ? 'missed' : isNow ? 'now' : 'idle'}
              >
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <div className="w-[64px] shrink-0 text-right">
                    <p className="text-[11.5px] font-semibold tnum text-[var(--text)] leading-tight whitespace-nowrap">{formatTime12(block.start)}</p>
                    <p className="text-[10px] tnum text-[var(--text-3)] leading-tight whitespace-nowrap">to {formatTime12(block.end)}</p>
                  </div>
                  <span
                    className="tl-node"
                    data-state={status === 'done' ? 'done' : status === 'missed' ? 'missed' : isNow ? 'now' : 'idle'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className={`text-[13px] font-semibold truncate ${status === 'done' ? 'text-[var(--text-3)] line-through' : 'text-[var(--text)]'}`}>{block.label}</p>
                      {isNow && <span className="pill !bg-[var(--accent)] !text-white shrink-0">Now</span>}
                    </div>
                    <p className="text-[10.5px] text-[var(--text-3)] tnum truncate">
                      {TYPE_LABEL[block.type] || 'Custom'} · {block.minutes} min
                    </p>
                  </div>
                  <button
                    onClick={() => cycleRoutineBlockStatus(today, block.id)}
                    aria-label={`Mark ${block.label}`}
                    className={`shrink-0 grid place-items-center w-8 h-8 rounded-full border transition-all active:scale-90 ${
                      status === 'done'
                        ? 'bg-[var(--ok)] border-[var(--ok)] text-white'
                        : status === 'missed'
                        ? 'bg-[var(--bad)] border-[var(--bad)] text-white'
                        : 'border-[var(--line-strong)] text-[var(--text-3)] hover:border-[var(--ok)] hover:text-[var(--ok)]'
                    }`}
                  >
                    {status === 'missed' ? <X size={14} /> : <Check size={14} strokeWidth={3} />}
                  </button>
                </div>
                {(lecture || hints.length > 0) && (
                  <div className="px-3 pb-2.5 pl-[81px] space-y-1.5">
                    {lecture && (
                      <button
                        onClick={() => setSelectedLecture(lecture)}
                        className="w-full flex items-center gap-2 h-8 px-2.5 rounded-[8px] bg-[var(--accent-soft)] text-[11.5px] font-medium text-[var(--accent-ink)] hover:brightness-[.98] transition"
                      >
                        <BookOpen size={12} className="shrink-0" />
                        <span className="flex-1 min-w-0 truncate text-left">
                          Slot {block.slot}: {lecture.subject}{lecture.chapterName ? ` — ${lecture.chapterName}` : ''}{lecture.lectureNumber ? ` · L${lecture.lectureNumber}` : ''}
                        </span>
                        <ChevronRight size={12} className="shrink-0 opacity-60" />
                      </button>
                    )}
                    {block.type === 'study' && block.slot && !lecture && (
                      <p className="text-[10.5px] text-[var(--text-3)]">No lecture in slot {block.slot} today — revision or backlog.</p>
                    )}
                    {hints.map((h) => (
                      <div key={h.label}>
                        <p className="text-[9.5px] font-bold uppercase tracking-[.07em]" style={{ color: h.tone }}>{h.label}</p>
                        {h.items.map((line) => (
                          <p key={line} className="text-[11px] text-[var(--text-2)] truncate">• {line}</p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {nextComebackBlock && (
          <button onClick={() => setExtraReveals((n) => n + 1)} className="btn btn-secondary w-full justify-center mt-2">
            Next block: {nextComebackBlock.label}
          </button>
        )}
      </section>

      {/* Suggestions: one line each, the reasoning behind a tap. */}
      {(wakeTip || honestFinish || (adaptiveOn && !behavior.hasPracticeBlock) || (pace.backlog > 0 && !rescueActive)) && (
        <section className="animate-fadeIn">
          <h2 className="text-[13.5px] font-semibold text-[var(--text)] mb-2.5">Suggestions</h2>
          <div className="card-surface divide-y divide-[var(--line)] overflow-hidden">
            {wakeTip && (
              <Notice
                icon={Lightbulb}
                title={`Start around ${formatTime12(wakeTip)}`}
                body="Your marks say you usually start later than the routine does. Move the day start there so the timeline matches your real day?"
                actions={[
                  { label: 'Move it', primary: true, onClick: () => { setRoutineWakeTime(wakeTip); setDismissedWakeTip(true); } },
                  { label: 'Not now', onClick: () => setDismissedWakeTip(true) },
                ]}
              />
            )}
            {honestFinish && (
              <Notice
                icon={Gauge}
                title={`At your real pace you finish ${formatDateShort(honestFinish)}`}
                body={`The plan asks ${pace.requiredPace.toFixed(1)}/day, you keep ${behavior.avgPerDay.toFixed(1)}/day. A steady one-a-day beats a perfect plan that never starts.`}
              />
            )}
            {adaptiveOn && !behavior.hasPracticeBlock && (
              <Notice
                icon={PenLine}
                title="No practice block yet"
                body="Daily practice is what converts lectures into marks."
                actions={[{ label: 'Add practice', primary: true, onClick: addPracticeBlock }]}
              />
            )}
            {pace.backlog > 0 && !rescueActive && (
              <Notice
                icon={AlertTriangle}
                title={`${pace.backlog} backlog lectures`}
                body={`One extra lecture per study day clears them in about ${pace.backlog} days. The planner already shifts missed lectures forward, oldest first.`}
                actions={[{ label: "Backlog pool", onClick: () => setPage('today') }]}
              />
            )}
          </div>
        </section>
      )}

      {/* Routine settings */}
      <div className="animate-fadeIn card-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-[13.5px] font-semibold text-[var(--text)] flex items-center gap-2 whitespace-nowrap">
            <Pencil size={14} className="text-[var(--text-3)]" /> Routine settings
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            {sundayTemplateOn && (
              <div className="flex items-center p-0.5 rounded-lg bg-gray-100 dark:bg-white/5 text-[10.5px] font-bold">
                <button
                  onClick={() => setEditTarget('weekday')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${!editingSunday ? 'bg-white dark:bg-white/10 text-indigo-600 dark:text-indigo-300 shadow-sm' : 'text-gray-400'}`}
                >
                  Weekday
                </button>
                <button
                  onClick={() => setEditTarget('sunday')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${editingSunday ? 'bg-white dark:bg-white/10 text-indigo-600 dark:text-indigo-300 shadow-sm' : 'text-gray-400'}`}
                >
                  Sunday
                </button>
              </div>
            )}
            <button onClick={editActions.reset} className="btn btn-secondary px-3 py-1.5 text-[11px]"><RotateCcw size={12} /> Reset</button>
            <button onClick={() => setEditOpen(o => !o)} className="btn btn-primary px-3 py-1.5 text-[11px]">
              {editOpen ? 'Done editing' : 'Edit blocks'}
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 py-3 border-b border-gray-100 dark:border-white/5">
          <div className="min-w-0">
            <div className="text-xs font-semibold">Wake-up time</div>
          </div>
          <input
            type="time"
            value={editRoutine.wakeTime}
            onChange={(e) => editActions.setWake(e.target.value || '08:00')}
            className="field text-xs !w-[136px] shrink-0"
          />
        </div>
        {editActions.setTimes && (
          <>
            {[
              { key: 'lectureStart', title: 'Lectures start' },
              { key: 'lectureEnd', title: 'Lectures end' },
              { key: 'dinnerTime', title: 'Dinner' },
            ].map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-4 py-3 border-b border-gray-100 dark:border-white/5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold">{row.title}</div>
                </div>
                <input
                  type="time"
                  value={editRoutine[row.key] || ROUTINE_TIMES[row.key]}
                  onChange={(e) => e.target.value && editActions.setTimes({ [row.key]: e.target.value })}
                  className="field text-xs !w-[136px] shrink-0"
                />
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 border-b border-gray-100 dark:border-white/5">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold">One lecture is</div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="15"
                  step="5"
                  value={editRoutine.lectureMinutes || 120}
                  onChange={(e) => editActions.setTimes({ lectureMinutes: Math.max(15, Number(e.target.value) || 120) })}
                  className="field text-xs w-20"
                />
                <span className="text-[11px] text-gray-400">min</span>
              </div>
            </div>
          </>
        )}

        {editOpen && (
          <div className="mt-4 space-y-3">
            {(() => {
              const blocks = editRoutine.blocks;
              const firstStudy = blocks.findIndex((b) => b.type === 'study');
              const lastStudy = blocks.reduce((acc, b, i) => (b.type === 'study' ? i : acc), -1);
              const idxs = blocks.map((b, i) => ({ b, i }));
              const groups = [
                { key: 'morning', title: 'Morning', items: firstStudy === -1 ? idxs : idxs.filter(({ i }) => i < firstStudy) },
                { key: 'study', title: 'Lectures & study', items: firstStudy === -1 ? [] : idxs.filter(({ i }) => i >= firstStudy && i <= lastStudy) },
                { key: 'evening', title: 'Evening', items: lastStudy === -1 ? [] : idxs.filter(({ i }) => i > lastStudy) },
              ].filter((g) => g.items.length);
              return groups.map((g) => (
                <div key={g.key} className="space-y-1.5">
                  <button
                    onClick={() => setOpenGroups((prev) => ({ ...prev, [g.key]: !prev[g.key] }))}
                    aria-expanded={!!openGroups[g.key]}
                    className="w-full flex items-center gap-2 pt-1 text-left"
                  >
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">{g.title}</span>
                    <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500">{g.items.length}</span>
                    <ChevronDown size={14} className={`ml-auto text-gray-400 transition-transform ${openGroups[g.key] ? 'rotate-180' : ''}`} />
                  </button>
                  {openGroups[g.key] && g.items.map(({ b }) => {
                    const row = editRowById[b.id];
                    const meta = TYPE_META[b.type] || TYPE_META.custom;
                    const Icon = meta.icon;
                    const isOpen = openBlockId === b.id;
                    return (
                      <div
                        key={b.id}
                        data-block-id={b.id}
                        className={`rounded-xl bg-white dark:bg-white/[.035] transition-all duration-150 border ${
                          dragId === b.id
                            ? 'border-indigo-400 ring-2 ring-indigo-400/50 shadow-lg scale-[1.02] opacity-95'
                            : dragOverId === b.id
                            ? 'border-indigo-300 ring-2 ring-indigo-200/60 dark:ring-indigo-500/30'
                            : isOpen
                            ? 'border-indigo-200 dark:border-indigo-500/30 shadow-sm'
                            : 'border-gray-100 dark:border-white/[.06]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 pl-1 pr-1.5 py-2">
                          <button
                            aria-label={`Drag ${b.label} to reorder`}
                            className="touch-none cursor-grab active:cursor-grabbing shrink-0 w-7 h-9 grid place-items-center rounded-lg text-gray-300 dark:text-gray-600 hover:text-gray-500 dark:hover:text-gray-300"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              dragRef.current = { id: b.id, over: null };
                              setDragId(b.id);
                              setDragOverId(null);
                            }}
                          >
                            <GripVertical size={15} />
                          </button>
                          <span className={`shrink-0 w-7 h-7 rounded-lg grid place-items-center ${meta.chip}`}>
                            <Icon size={13} />
                          </span>
                          <button
                            onClick={() => setOpenBlockId(isOpen ? null : b.id)}
                            aria-expanded={isOpen}
                            className="min-w-0 flex-1 text-left py-0.5"
                          >
                            <span className="block text-[12.5px] font-semibold text-gray-900 dark:text-white truncate">{b.label}</span>
                            <span className="block text-[10.5px] text-gray-400 dark:text-gray-500 mt-0.5 tabular-nums truncate">
                              {row ? `${formatTime12(row.start)} – ${formatTime12(row.end)}` : '—'}{b.type === 'study' && b.slot ? ` · slot ${b.slot}` : ''}{b.pinned ? ' · pinned' : ''}
                            </span>
                          </button>
                          <button
                            onClick={() => setMenuId(b.id)}
                            aria-label={`More options for ${b.label}`}
                            className="shrink-0 w-7 h-7 grid place-items-center rounded-md text-gray-300 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                          >
                            <MoreVertical size={15} />
                          </button>
                        </div>
                        {isOpen && (
                          <div className="px-3 pb-3 pt-2 space-y-2 border-t border-gray-100 dark:border-white/[.06]">
                            <input
                              type="text"
                              value={b.label}
                              onChange={(e) => editActions.update(b.id, { label: e.target.value })}
                              className="field text-[12.5px] font-medium w-full"
                              aria-label="Block name"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <label className="text-[10px] font-medium text-gray-400">
                                Minutes
                                <input
                                  type="number"
                                  min="5"
                                  step="5"
                                  value={b.minutes}
                                  onChange={(e) => editActions.update(b.id, { minutes: Math.max(5, Number(e.target.value) || 5) })}
                                  className="field text-xs mt-1 w-full"
                                />
                              </label>
                              <label className="text-[10px] font-medium text-gray-400">
                                Type
                                <select
                                  value={b.type}
                                  onChange={(e) => editActions.update(b.id, { type: e.target.value })}
                                  className="field text-xs mt-1 w-full"
                                >
                                  {ROUTINE_TYPES.map(rt => <option key={rt.id} value={rt.id}>{rt.label}</option>)}
                                </select>
                              </label>
                              {b.type === 'study' && (
                                <label className="text-[10px] font-medium text-gray-400">
                                  Lecture slot
                                  <input
                                    type="number"
                                    min="1"
                                    max="12"
                                    value={b.slot || ''}
                                    placeholder="1"
                                    onChange={(e) => editActions.update(b.id, { slot: e.target.value ? Number(e.target.value) : undefined })}
                                    className="field text-xs mt-1 w-full"
                                  />
                                </label>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10.5px] text-gray-400 dark:text-gray-500 flex-1 min-w-0 truncate">
                                {b.pinned ? `Starts at ${b.pinned} · pinned` : `Starts at ${row ? formatTime12(row.start) : 'auto'} · auto`}
                              </span>
                              {b.pinned ? (
                                <button onClick={() => editActions.update(b.id, { pinned: undefined })} className="text-[10.5px] font-semibold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 shrink-0">Unpin</button>
                              ) : (
                                <button onClick={() => setPinId(pinId === b.id ? null : b.id)} className="text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-300 shrink-0">Pin a time</button>
                              )}
                            </div>
                            {pinId === b.id && (
                              <input
                                type="time"
                                value={b.pinned || ''}
                                onChange={(e) => editActions.update(b.id, { pinned: e.target.value || undefined })}
                                className="field text-xs w-full"
                                aria-label={`Start time for ${b.label}`}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ));
            })()}
            {lastDeleted && (
              <div className="flex items-center gap-2 rounded-xl bg-gray-50 dark:bg-white/[.05] px-3 py-2">
                <span className="text-[11px] text-gray-600 dark:text-gray-300 flex-1 min-w-0 truncate">Deleted “{lastDeleted.block.label}”</span>
                <button
                  onClick={() => { editActions.restore(lastDeleted.block, lastDeleted.index); setLastDeleted(null); }}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 shrink-0"
                >
                  Undo
                </button>
              </div>
            )}
            <button onClick={() => editActions.add()} className="btn btn-secondary px-3 py-2 text-xs w-full justify-center"><Plus size={13} /> Add a block at the end</button>
          </div>
        )}
        {menuId && (() => {
          const target = editRoutine.blocks.find((x) => x.id === menuId);
          if (!target) return null;
          // Portalled to the body so the sheet sits over the whole screen
          // instead of inside a transformed card.
          return createPortal(
            <div className="fixed inset-0 z-[60] bg-black/30 flex items-end" onClick={() => setMenuId(null)}>
              <div className="w-full rounded-t-2xl bg-white dark:bg-[#1a1c2b] p-3 space-y-1.5 animate-fadeIn" onClick={(e) => e.stopPropagation()}>
                <p className="px-2 pb-1 text-[10.5px] text-gray-400 truncate">{target.label}</p>
                <button
                  onClick={() => { editActions.add(target.id); setMenuId(null); }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-[12.5px] font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5"
                >
                  Add a block below
                </button>
                <button
                  onClick={() => { editActions.duplicate(target.id); setMenuId(null); }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-[12.5px] font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5"
                >
                  Duplicate block
                </button>
                <button
                  onClick={() => {
                    const idx = editRoutine.blocks.findIndex((x) => x.id === target.id);
                    editActions.remove(target.id);
                    setLastDeleted({ block: target, index: idx });
                    window.setTimeout(() => setLastDeleted(null), 7000);
                    setMenuId(null);
                    setOpenBlockId(null);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-[12.5px] font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  Delete block
                </button>
                <button onClick={() => setMenuId(null)} className="w-full text-center px-3 py-2.5 rounded-xl text-[12.5px] font-semibold text-gray-400">Cancel</button>
              </div>
            </div>,
            document.body
          );
        })()}
        {!editOpen && (
          <p className="text-[10.5px] text-[var(--text-3)] mt-3 tnum">
            {editingSunday ? editRoutine.blocks.length : dayRoutine.blocks.length} blocks · {Math.round((editingSunday ? editRoutine.blocks.reduce((a, b) => a + (Number(b.minutes) || 0), 0) : plannedMinutes) / 60)}h per {editingSunday ? 'Sunday' : 'day'}
          </p>
        )}
      </div>
    </div>
  );
}

function Notice({ icon: Icon, title, body, actions = [] }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center gap-2.5 px-3.5 h-11 text-left hover:bg-[var(--surface-2)] transition-colors"
      >
        <Icon size={14} className="text-[var(--text-3)] shrink-0" />
        <span className="flex-1 min-w-0 text-[12.5px] font-medium text-[var(--text)] truncate">{title}</span>
        <ChevronRight size={14} className={`text-[var(--text-3)] shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      <div className="ui-detail" data-open={open}>
        <div>
          <div className="px-3.5 pb-3 -mt-0.5 pl-[38px]">
            <p className="text-[11.5px] text-[var(--text-2)] leading-relaxed">{body}</p>
            {actions.length > 0 && (
              <div className="mt-2 flex items-center gap-2">
                {actions.map((a) => (
                  <button
                    key={a.label}
                    onClick={a.onClick}
                    className={`${a.primary ? 'btn btn-primary' : 'btn btn-secondary'} !h-7 !text-[11px]`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
