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
  const dayCompressed = fitToDay && plannedMinutes > 1440 - startMin;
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
    const yesterday = chapterLines((schedule.dayMap || {})[addDays(today, -1)]);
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
    <div className="space-y-6 pb-4">
      {/* Header */}
      <div className="animate-fadeIn">
        <div className="flex items-center gap-2 mb-1">
          <Sunrise size={22} className="text-amber-500 shrink-0" />
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white truncate">Daily Routine</h1>
        </div>
        <p className="text-[14px] text-gray-500 dark:text-gray-400 ml-[34px]">
          {formatDateFull(today)} — day starts at {formatTime12(dayStart || baseRoutine.wakeTime)}
          {timeline.length > 0 ? ` · ends ${formatTime12(timeline[timeline.length - 1].end)}` : ''}
        </p>
        <div className="ml-[34px] mt-2 flex items-center gap-2 flex-wrap">
          {/* Batch chip: the pace numbers below belong to this batch. */}
          <span className="text-[10.5px] font-bold px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
            {batches?.[activeBatchId]?.name || 'Schedule'}
          </span>
          {dayStart ? (
            <>
              <span className="text-[10.5px] font-bold px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                Day started at {formatTime12(dayStart)}
              </span>
              <button onClick={() => clearDayStart(today)} className="text-[10.5px] font-semibold text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                Reset to {formatTime12(baseRoutine.wakeTime)}
              </button>
            </>
          ) : (
            <button
              onClick={() => startDayNow(today)}
              className="btn btn-secondary px-3 py-1.5 text-[11px] flex items-center gap-1.5"
            >
              <Play size={11} /> Start my day now
            </button>
          )}
        </div>
      </div>

      {/* Next up: the one action that matters right now. Hidden when it is
          the same lecture already shown inside Study Block 1. */}
      {nextLecture && !(adaptiveOn && isOffDay) && nextLecture.id !== lectureBySlot[1]?.id && (
        <button
          onClick={() => setSelectedLecture(nextLecture)}
          className="animate-fadeIn stagger-1 w-full text-left card-surface p-4 flex items-center gap-3 hover:shadow-md transition-shadow duration-200 ring-1 ring-indigo-100 dark:ring-indigo-500/20"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white grid place-items-center shadow-lg shrink-0">
            <Play size={16} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">Next up</p>
            <p className="text-[13px] font-semibold text-gray-900 dark:text-white truncate">
              {nextLecture.subject}{nextLecture.chapterName ? ` — ${nextLecture.chapterName}` : ''}{nextLecture.lectureNumber ? ` · L${nextLecture.lectureNumber}` : ''}
            </p>
            <p className="text-[10.5px] text-gray-400 mt-0.5">Backlog first, oldest pending lecture. No deciding needed.</p>
          </div>
          <ChevronRight size={16} className="text-indigo-400 shrink-0" />
        </button>
      )}

      {/* Stat cards: the two numbers that decide the day. Wake time lives in
          the header + settings, marked-count lives on the blocks heading. */}
      <div className="grid grid-cols-2 gap-3 animate-fadeIn stagger-1">
        <StatCard icon={<Flame size={18} />} label="Behind" value={pace.backlog} sub={pace.backlog === 1 ? 'lecture pending' : 'lectures pending'} color={pace.backlog > 0 ? 'from-red-500 to-rose-500' : 'from-gray-400 to-gray-500'} />
        <StatCard icon={<Gauge size={18} />} label="Needed pace" value={pace.remaining === 0 ? 'Done' : `${pace.requiredPace.toFixed(1)}/day`} sub={`your pace ${pace.currentPace.toFixed(1)}/day`} color="from-blue-500 to-cyan-500" />
      </div>

      {/* Today's blocks */}
      <div className="animate-fadeIn stagger-2">
        <h3 className="text-[14px] font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
          <Target size={16} className="text-indigo-500" />
          Today's Blocks
          <span className="ml-auto text-[10.5px] font-bold px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-300 whitespace-nowrap">
            {doneCount + missedCount} of {visibleTimeline.length} marked{rescueActive && !showFullDay ? ' · comeback day' : ''}
          </span>
        </h3>
        {adaptiveOn && isOffDay ? (
          <div className="mb-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[.04] px-3 py-2.5 flex items-center gap-2 flex-wrap">
            <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed flex-1 min-w-[180px]">
              {sundayMode
                ? 'Sunday is your lighter day: revision and practice only, no lectures. Nothing counts as missed today.'
                : 'Planned off day in your schedule. Nothing counts as missed today — the blocks are here only if you feel like them.'}
            </p>
            {rescueActive && !showFullDay && (
              <button onClick={() => setShowFullDay(true)} className="btn btn-secondary px-3 py-1.5 text-[11px] whitespace-nowrap">
                Show the full day
              </button>
            )}
          </div>
        ) : rescueActive && !showFullDay && (
          <div className="mb-3 rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/[.07] px-3 py-2.5 flex items-center gap-2 flex-wrap">
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed flex-1 min-w-[180px]">
              Comeback day: only your first study block and a short practice are shown. The rest of the day is hidden, not deleted.
            </p>
            <button onClick={() => setShowFullDay(true)} className="btn btn-secondary px-3 py-1.5 text-[11px] whitespace-nowrap">
              Show the full day
            </button>
          </div>
        )}
        <div className="space-y-3">
          {visibleTimeline.map((block, idx) => {
            const meta = TYPE_META[block.type] || TYPE_META.custom;
            const Icon = meta.icon;
            const status = statusOf(block.id);
            const isNow = !isPreview && nowMin >= block.startMin && nowMin < block.endMin;
            const lecture = block.type === 'study' && block.slot ? lectureBySlot[Number(block.slot)] : null;
            return (
              <div key={block.id} className="relative pl-8">
                {idx < visibleTimeline.length - 1 && (
                  <div className="absolute left-[11px] top-12 bottom-0 w-0.5 bg-gray-200 dark:bg-white/10" />
                )}
                <div className={`absolute left-0 top-4 w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                  status === 'done'
                    ? 'bg-green-500 border-green-500 text-white'
                    : status === 'missed'
                    ? 'bg-red-500 border-red-500 text-white'
                    : isNow
                    ? 'bg-indigo-500 border-indigo-500 text-white'
                    : 'bg-white dark:bg-[#1a1c2b] border-indigo-300 dark:border-indigo-600 text-indigo-600 dark:text-indigo-400'
                }`}>
                  {status === 'done' ? <Check size={13} /> : status === 'missed' ? <X size={13} /> : <Icon size={12} />}
                </div>
                <div className={`card-surface p-4 transition-shadow duration-200 ${isNow ? 'ring-2 ring-indigo-500/60' : ''}`}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13.5px] font-bold text-gray-900 dark:text-white">{block.label}</span>
                        <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wide ${meta.chip}`}>{TYPE_LABEL[block.type] || 'Custom'}</span>
                        {isNow && <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-600 text-white uppercase tracking-wide">Now</span>}
                      </div>
                      <p className="text-[11.5px] text-gray-500 dark:text-gray-400 mt-1">
                        {formatTime12(block.start)} – {formatTime12(block.end)} · {block.minutes} min
                      </p>
                      {lecture && (
                        <button
                          onClick={() => setSelectedLecture(lecture)}
                          className="mt-2 w-full text-left flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-500/20 hover:border-indigo-300 dark:hover:border-indigo-400/40 transition-colors"
                        >
                          <BookOpen size={13} className="text-indigo-500 shrink-0" />
                          <span className="flex-1 min-w-0 text-[11.5px] font-medium text-indigo-700 dark:text-indigo-300 truncate">
                            Slot {block.slot}: {lecture.subject}{lecture.chapterName ? ` — ${lecture.chapterName}` : ''}{lecture.lectureNumber ? ` · L${lecture.lectureNumber}` : ''}
                          </span>
                          <ChevronRight size={13} className="text-indigo-400 shrink-0" />
                        </button>
                      )}
                      {block.type === 'study' && block.slot && !lecture && (
                        <p className="mt-2 text-[10.5px] text-gray-400 dark:text-gray-500 italic">No lecture in slot {block.slot} today — use this block for revision or backlog.</p>
                      )}
                      {block.type === 'practice' && practiceChapters.length > 0 && (
                        <div className="mt-2 px-3 py-2 rounded-xl bg-cyan-50 dark:bg-cyan-500/[.07] border border-cyan-100 dark:border-cyan-500/20">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-300 mb-1">Drill today's chapters</p>
                          {practiceChapters.slice(0, 3).map((line) => (
                            <p key={line} className="text-[11px] text-cyan-800 dark:text-cyan-200 truncate">• {line}</p>
                          ))}
                        </div>
                      )}
                      {block.id === 'library-free' && backlogChapters.length > 0 && (
                        <div className="mt-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/[.07] border border-amber-100 dark:border-amber-500/20">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300 mb-1">Clear the backlog here</p>
                          {backlogChapters.map((line) => (
                            <p key={line} className="text-[11px] text-amber-800 dark:text-amber-200 truncate">• {line}</p>
                          ))}
                        </div>
                      )}
                      {block.type === 'revision' && revisionChapters.length > 0 && (
                        <div className="mt-2 px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-500/[.07] border border-purple-100 dark:border-purple-500/20">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300 mb-1">Revise: yesterday + last week</p>
                          {revisionChapters.slice(0, 3).map((line) => (
                            <p key={line} className="text-[11px] text-purple-800 dark:text-purple-200 truncate">• {line}</p>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => cycleRoutineBlockStatus(today, block.id)}
                      aria-label={`Mark ${block.label}`}
                      className={`shrink-0 w-10 h-10 rounded-xl border-2 flex items-center justify-center transition-all duration-150 ${
                        status === 'done'
                          ? 'bg-green-500 border-green-500 text-white'
                          : status === 'missed'
                          ? 'bg-red-500 border-red-500 text-white'
                          : 'border-gray-200 dark:border-white/10 text-gray-300 dark:text-gray-600 hover:border-green-400 hover:text-green-500'
                      }`}
                    >
                      {status === 'done' ? <Check size={18} /> : status === 'missed' ? <X size={18} /> : <Check size={18} />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {nextComebackBlock && (
          <button
            onClick={() => setExtraReveals((n) => n + 1)}
            className="mt-3 w-full btn btn-secondary justify-center px-3 py-2 text-[12px]"
          >
            Next block: {nextComebackBlock.label}
          </button>
        )}
        <p className="text-[10.5px] text-gray-400 dark:text-gray-500 mt-3 px-1">Tap the circle to mark a block done, again for missed, once more to clear.</p>
        {dayCompressed && !(rescueActive && !showFullDay) && (
          <p className="text-[10.5px] text-indigo-400 dark:text-indigo-300 mt-1 px-1">
            Late start: the day was compressed so everything fits before midnight. Free time dropped, breaks and meals shortened, study kept.
          </p>
        )}
      </div>

      {/* Learned start time: one-tap suggestion, his call */}
      {wakeTip && (
        <div className="animate-fadeIn stagger-3 rounded-2xl border border-indigo-200 dark:border-indigo-500/25 bg-indigo-50 dark:bg-indigo-500/[.07] p-4">
          <div className="flex items-start gap-2.5">
            <Lightbulb size={15} className="text-indigo-500 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] text-indigo-800 dark:text-indigo-200 leading-relaxed">
                Your marks say you usually start around <b>{formatTime12(wakeTip)}</b>. Move the day start there so the timeline matches your real day?
              </p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  onClick={() => { setRoutineWakeTime(wakeTip); setDismissedWakeTip(true); }}
                  className="btn btn-primary px-3 py-1.5 text-[11px]"
                >
                  Yes, move it
                </button>
                <button
                  onClick={() => setDismissedWakeTip(true)}
                  className="btn btn-ghost px-3 py-1.5 text-[11px]"
                >
                  Not now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Honest pacing: plan vs the pace he actually keeps */}
      {honestFinish && (
        <div className="animate-fadeIn stagger-3 rounded-2xl border border-blue-200 dark:border-blue-500/25 bg-blue-50 dark:bg-blue-500/[.07] p-4">
          <div className="flex items-start gap-2.5">
            <Gauge size={15} className="text-blue-500 shrink-0 mt-0.5" />
            <p className="text-[12px] text-blue-800 dark:text-blue-200 leading-relaxed">
              The plan asks <b>{pace.requiredPace.toFixed(1)} lectures/day</b>, your real pace is <b>{behavior.avgPerDay.toFixed(1)}/day</b>. At your real pace you finish around <b>{formatDateShort(honestFinish)}</b>. A steady one-a-day beats a perfect plan that never starts.
            </p>
          </div>
        </div>
      )}

      {/* Practice block missing: one-tap add, his call */}
      {adaptiveOn && !behavior.hasPracticeBlock && (
        <div className="animate-fadeIn stagger-3 rounded-2xl border border-cyan-200 dark:border-cyan-500/25 bg-cyan-50 dark:bg-cyan-500/[.07] p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] text-cyan-800 dark:text-cyan-200 leading-relaxed">
              No practice block in your routine yet. Daily practice is what converts lectures into marks.
            </p>
            <button onClick={addPracticeBlock} className="btn btn-primary px-3 py-1.5 text-[11px] shrink-0">
              <Plus size={12} /> Add practice
            </button>
          </div>
        </div>
      )}

      {/* Recovery options: point at the planner's existing catch-up tools */}
      {pace.backlog > 0 && !rescueActive && (
        <div className="animate-fadeIn stagger-3 rounded-2xl border border-amber-200 dark:border-amber-500/25 bg-amber-50 dark:bg-amber-500/[.07] p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="text-[11.5px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
              Backlog first: the planner already shifts missed lectures forward, oldest first. Clearing about 1 extra lecture per study day erases {pace.backlog} backlog lecture{pace.backlog === 1 ? '' : 's'} in ~{pace.backlog} study day{pace.backlog === 1 ? '' : 's'}.
            </p>
          </div>
          <button onClick={() => setPage('today')} className="mt-2.5 flex items-center gap-2 px-3 py-2 rounded-lg bg-white/70 dark:bg-white/5 border border-amber-200 dark:border-amber-500/20 text-left hover:border-amber-400 transition-colors w-full sm:w-auto">
            <ChevronRight size={12} className="text-amber-500 shrink-0" />
            <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">Open the backlog pool on Today's Plan</span>
          </button>
        </div>
      )}

      {/* Routine settings */}
      <div className="animate-fadeIn stagger-4 card-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-[14px] font-semibold text-gray-900 dark:text-white flex items-center gap-2 whitespace-nowrap">
            <Pencil size={15} className="text-indigo-500" /> Routine Settings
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
          <div>
            <div className="text-xs font-semibold">Wake-up time</div>
            <p className="text-[10.5px] text-gray-400 mt-0.5">Every block is timed from here. Saved on this device.</p>
          </div>
          <input
            type="time"
            value={editRoutine.wakeTime}
            onChange={(e) => editActions.setWake(e.target.value || '08:00')}
            className="field text-xs"
          />
        </div>
        {editActions.setTimes && (
          <>
            {[
              { key: 'lectureStart', title: 'Lectures start', hint: 'Fixed anchor: study and practice always come after this.' },
              { key: 'lectureEnd', title: 'Lectures end', hint: 'The library session. Study blocks fill the time in between.' },
              { key: 'dinnerTime', title: 'Dinner', hint: 'The evening fills up to this, then revision follows.' },
            ].map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-4 py-3 border-b border-gray-100 dark:border-white/5">
                <div>
                  <div className="text-xs font-semibold">{row.title}</div>
                  <p className="text-[10.5px] text-gray-400 mt-0.5">{row.hint}</p>
                </div>
                <input
                  type="time"
                  value={editRoutine[row.key] || ROUTINE_TIMES[row.key]}
                  onChange={(e) => e.target.value && editActions.setTimes({ [row.key]: e.target.value })}
                  className="field text-xs"
                />
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 py-3 border-b border-gray-100 dark:border-white/5">
              <div>
                <div className="text-xs font-semibold">One lecture is</div>
                <p className="text-[10.5px] text-gray-400 mt-0.5">Minutes per lecture. Each lecture on the plan gets a block this long.</p>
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
          <p className="text-[10.5px] text-gray-400 mt-3">
            {editingSunday ? editRoutine.blocks.length : dayRoutine.blocks.length} blocks · {Math.round((editingSunday ? editRoutine.blocks.reduce((a, b) => a + (Number(b.minutes) || 0), 0) : plannedMinutes) / 60)}h planned per {editingSunday ? 'Sunday' : 'day'}. Tap Edit blocks to rename, retime or re-order your day.
          </p>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div className="card-surface rounded-xl p-4 card-hover transition-shadow duration-200">
      <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center text-white mb-3 shadow-lg`}>{icon}</div>
      <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider mb-0.5">{label}</p>
      <p className="text-xl font-bold text-gray-900 dark:text-white">{value}</p>
      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{sub}</p>
    </div>
  );
}
