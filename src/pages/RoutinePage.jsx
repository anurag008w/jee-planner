import { useMemo, useState } from 'react';
import useStore from '../store/useStore';
import { getToday, formatDateFull } from '../utils/helpers';
import { buildTimeline, formatTime12, ROUTINE_TYPES } from '../store/routine';
import { computePace } from '../store/pace';
import {
  Sunrise, BookOpen, Brain, UtensilsCrossed, Coffee, Sparkles, BedDouble, Zap,
  Check, X, Plus, Trash2, RotateCcw, TrendingUp, Target, Flame,
  AlertTriangle, CheckCircle2, ChevronRight, Pencil, Gauge,
} from 'lucide-react';

const TYPE_META = {
  morning: { icon: Sunrise, chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  study: { icon: BookOpen, chip: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
  revision: { icon: Brain, chip: 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300' },
  meal: { icon: UtensilsCrossed, chip: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' },
  break: { icon: Coffee, chip: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  free: { icon: Sparkles, chip: 'bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300' },
  sleep: { icon: BedDouble, chip: 'bg-slate-200 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300' },
  custom: { icon: Zap, chip: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300' },
};

const TYPE_LABEL = Object.fromEntries(ROUTINE_TYPES.map(t => [t.id, t.label]));

export default function RoutinePage() {
  const {
    routine, routineLog, schedule, settings, lectures, completions,
    setSelectedLecture, setPage,
    setRoutineWakeTime, updateRoutineBlock, addRoutineBlock, removeRoutineBlock,
    resetRoutine, cycleRoutineBlockStatus,
  } = useStore();
  const [editOpen, setEditOpen] = useState(false);

  const today = schedule.today || getToday();
  const timeline = useMemo(() => buildTimeline(routine), [routine]);
  const dayLog = (routineLog && routineLog[today]) || {};
  const todayPlan = (schedule.dayMap && schedule.dayMap[today]) || [];
  const lectureBySlot = useMemo(() => {
    const map = {};
    todayPlan.forEach((l) => {
      const slot = Number(l.slot) || 0;
      if (!map[slot]) map[slot] = l;
    });
    return map;
  }, [todayPlan]);
  const pace = useMemo(
    () => computePace(lectures, completions, schedule, settings),
    [lectures, completions, schedule, settings]
  );

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const doneCount = timeline.filter(b => dayLog[b.id] === 'done').length;
  const missedCount = timeline.filter(b => dayLog[b.id] === 'missed').length;

  return (
    <div className="space-y-6 pb-4">
      {/* Header */}
      <div className="animate-fadeIn">
        <div className="flex items-center gap-2 mb-1">
          <Sunrise size={22} className="text-amber-500 shrink-0" />
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white truncate">Daily Routine</h1>
        </div>
        <p className="text-[14px] text-gray-500 dark:text-gray-400 ml-[34px]">
          {formatDateFull(today)} — day starts at {formatTime12(routine.wakeTime)}
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-fadeIn stagger-1">
        <StatCard icon={<Sunrise size={18} />} label="Wake up" value={formatTime12(routine.wakeTime)} sub="editable below" color="from-amber-500 to-orange-500" />
        <StatCard icon={<CheckCircle2 size={18} />} label="Blocks today" value={`${doneCount}/${timeline.length}`} sub={missedCount ? `${missedCount} missed` : 'tap a block to mark it'} color="from-emerald-500 to-teal-500" />
        <StatCard icon={<Flame size={18} />} label="Behind" value={pace.backlog} sub={pace.backlog === 1 ? 'lecture pending' : 'lectures pending'} color={pace.backlog > 0 ? 'from-red-500 to-rose-500' : 'from-gray-400 to-gray-500'} />
        <StatCard icon={<Gauge size={18} />} label="Needed pace" value={pace.remaining === 0 ? 'Done' : `${pace.requiredPace.toFixed(1)}/day`} sub={`your pace ${pace.currentPace.toFixed(1)}/day`} color="from-blue-500 to-cyan-500" />
      </div>

      {/* Today's blocks */}
      <div className="animate-fadeIn stagger-2">
        <h3 className="text-[14px] font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
          <Target size={16} className="text-indigo-500" />
          Today's Blocks
          <span className="ml-auto text-[10.5px] font-bold px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-300 whitespace-nowrap">
            {doneCount + missedCount} of {timeline.length} marked
          </span>
        </h3>
        <div className="space-y-3">
          {timeline.map((block, idx) => {
            const meta = TYPE_META[block.type] || TYPE_META.custom;
            const Icon = meta.icon;
            const status = dayLog[block.id];
            const isNow = nowMin >= block.startMin && nowMin < block.endMin;
            const lecture = block.type === 'study' && block.slot ? lectureBySlot[Number(block.slot)] : null;
            return (
              <div key={block.id} className="relative pl-8">
                {idx < timeline.length - 1 && (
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
                            Slot {lecture.slot}: {lecture.subject}{lecture.chapterName ? ` — ${lecture.chapterName}` : ''}{lecture.lectureNumber ? ` · L${lecture.lectureNumber}` : ''}
                          </span>
                          <ChevronRight size={13} className="text-indigo-400 shrink-0" />
                        </button>
                      )}
                      {block.type === 'study' && block.slot && !lecture && (
                        <p className="mt-2 text-[10.5px] text-gray-400 dark:text-gray-500 italic">No lecture in slot {block.slot} today — use this block for revision or backlog.</p>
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
        <p className="text-[10.5px] text-gray-400 dark:text-gray-500 mt-3 px-1">Tap the circle to mark a block done, again for missed, once more to clear.</p>
      </div>

      {/* Recovery options: point at the planner's existing catch-up tools */}
      {pace.backlog > 0 && (
        <div className="animate-fadeIn stagger-3 rounded-2xl border border-amber-200 dark:border-amber-500/25 bg-amber-50 dark:bg-amber-500/[.07] p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="text-[11.5px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
              Backlog first: the planner already shifts missed lectures forward, oldest first. Clearing about 1 extra lecture per study day erases {pace.backlog} backlog lecture{pace.backlog === 1 ? '' : 's'} in ~{pace.backlog} study day{pace.backlog === 1 ? '' : 's'}. The app already has the tools for it:
            </p>
          </div>
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button onClick={() => setPage('today')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/70 dark:bg-white/5 border border-amber-200 dark:border-amber-500/20 text-left hover:border-amber-400 transition-colors">
              <ChevronRight size={12} className="text-amber-500 shrink-0" />
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">Backlog pool on Today's Plan - oldest first</span>
            </button>
            <button onClick={() => setPage('calendar')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/70 dark:bg-white/5 border border-amber-200 dark:border-amber-500/20 text-left hover:border-amber-400 transition-colors">
              <ChevronRight size={12} className="text-amber-500 shrink-0" />
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">Off-day catch-up on Calendar - finish backlog on a free day</span>
            </button>
            <button onClick={() => setPage('today')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/70 dark:bg-white/5 border border-amber-200 dark:border-amber-500/20 text-left hover:border-amber-400 transition-colors">
              <ChevronRight size={12} className="text-amber-500 shrink-0" />
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">Shift any lecture to the next study day from its card</span>
            </button>
            <button onClick={() => setPage('stats')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/70 dark:bg-white/5 border border-amber-200 dark:border-amber-500/20 text-left hover:border-amber-400 transition-colors">
              <ChevronRight size={12} className="text-amber-500 shrink-0" />
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">Full pace and progress stats on Statistics</span>
            </button>
          </div>
        </div>
      )}

      {/* Routine settings */}
      <div className="animate-fadeIn stagger-4 card-surface p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[14px] font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Pencil size={15} className="text-indigo-500" /> Routine Settings
          </h3>
          <div className="flex items-center gap-2">
            <button onClick={resetRoutine} className="btn btn-secondary px-3 py-1.5 text-[11px]"><RotateCcw size={12} /> Reset</button>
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
            value={routine.wakeTime}
            onChange={(e) => setRoutineWakeTime(e.target.value || '08:00')}
            className="field text-xs"
          />
        </div>

        {editOpen && (
          <div className="mt-4 space-y-2">
            {routine.blocks.map((b) => (
              <div key={b.id} className="p-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-white/[.03] space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={b.label}
                    onChange={(e) => updateRoutineBlock(b.id, { label: e.target.value })}
                    className="field text-xs flex-1 min-w-0"
                    aria-label="Block name"
                  />
                  <button
                    onClick={() => removeRoutineBlock(b.id)}
                    aria-label={`Delete ${b.label}`}
                    className="shrink-0 w-8 h-8 rounded-lg border border-red-200 dark:border-red-500/30 text-red-500 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="text-[10px] text-gray-400">
                    Minutes
                    <input
                      type="number"
                      min="5"
                      step="5"
                      value={b.minutes}
                      onChange={(e) => updateRoutineBlock(b.id, { minutes: Math.max(5, Number(e.target.value) || 5) })}
                      className="field text-xs mt-1 w-full"
                    />
                  </label>
                  <label className="text-[10px] text-gray-400">
                    Type
                    <select
                      value={b.type}
                      onChange={(e) => updateRoutineBlock(b.id, { type: e.target.value })}
                      className="field text-xs mt-1 w-full"
                    >
                      {ROUTINE_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                    </select>
                  </label>
                  <label className="text-[10px] text-gray-400">
                    Lecture slot
                    <input
                      type="number"
                      min="0"
                      value={b.slot || ''}
                      placeholder="—"
                      onChange={(e) => updateRoutineBlock(b.id, { slot: e.target.value ? Number(e.target.value) : undefined })}
                      className="field text-xs mt-1 w-full"
                    />
                  </label>
                  <label className="text-[10px] text-gray-400">
                    Pin to time
                    <input
                      type="time"
                      value={b.pinned || ''}
                      onChange={(e) => updateRoutineBlock(b.id, { pinned: e.target.value || undefined })}
                      className="field text-xs mt-1 w-full"
                    />
                  </label>
                </div>
              </div>
            ))}
            <button onClick={addRoutineBlock} className="btn btn-secondary px-3 py-2 text-xs w-full justify-center"><Plus size={13} /> Add a block</button>
          </div>
        )}
        {!editOpen && (
          <p className="text-[10.5px] text-gray-400 mt-3">
            {routine.blocks.length} blocks · {Math.round(routine.blocks.reduce((a, b) => a + (Number(b.minutes) || 0), 0) / 60)}h planned per day. Tap Edit blocks to rename, retime or re-order your day.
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
