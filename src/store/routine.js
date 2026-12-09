// Daily routine template + helpers.
// The routine is device-local: a list of time blocks anchored to a wake-up time.
// Blocks flow one after another from the wake-up time; a block can also be
// pinned to a fixed clock time. Study blocks can point at a lecture slot so
// today's plan shows inside the block.

export const ROUTINE_TYPES = [
  { id: 'morning', label: 'Morning' },
  { id: 'study', label: 'Study' },
  { id: 'practice', label: 'Practice' },
  { id: 'work', label: 'Work / Tasks' },
  { id: 'revision', label: 'Revision' },
  { id: 'meal', label: 'Meal' },
  { id: 'break', label: 'Break' },
  { id: 'free', label: 'Free time' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'custom', label: 'Custom' },
];

export const DEFAULT_ROUTINE = {
  wakeTime: '08:00',
  blocks: [
    { id: 'wake', label: 'Wake up & freshen up', type: 'morning', minutes: 30 },
    { id: 'breakfast', label: 'Breakfast', type: 'meal', minutes: 30 },
    { id: 'study-1', label: 'Study Block 1 — hardest lecture', type: 'study', minutes: 150, slot: 1 },
    { id: 'lunch', label: 'Lunch & rest', type: 'meal', minutes: 60 },
    { id: 'study-2', label: 'Study Block 2', type: 'study', minutes: 150, slot: 2 },
    { id: 'practice-1', label: 'Practice — PYQs & DPP', type: 'practice', minutes: 45 },
    { id: 'evening-break', label: 'Evening break / walk', type: 'break', minutes: 45 },
    { id: 'work-1', label: 'Work / pending tasks', type: 'work', minutes: 60 },
    { id: 'revision', label: 'Revision & backlog catch-up', type: 'revision', minutes: 90 },
    { id: 'dinner', label: 'Dinner', type: 'meal', minutes: 45 },
    { id: 'free', label: 'Free time / chill', type: 'free', minutes: 60 },
    { id: 'sleep', label: 'Wind down & plan tomorrow', type: 'sleep', minutes: 20 },
  ],
};

// Sunday's own template (his rule, 7 Dec: "Sunday sirf revision aur
// practice, lecture Mon-Sat"). No study/lecture slots, a shorter day,
// revision and practice at the centre. Editable like the weekday one.
export const DEFAULT_SUNDAY_ROUTINE = {
  wakeTime: '09:00',
  blocks: [
    { id: 'wake', label: 'Wake up & freshen up', type: 'morning', minutes: 30 },
    { id: 'breakfast', label: 'Breakfast', type: 'meal', minutes: 30 },
    { id: 'revision', label: 'Revision - this week', type: 'revision', minutes: 150 },
    { id: 'lunch', label: 'Lunch & rest', type: 'meal', minutes: 60 },
    { id: 'practice-1', label: 'Practice - PYQs & 20-Q test', type: 'practice', minutes: 120 },
    { id: 'evening-break', label: 'Evening break / walk', type: 'break', minutes: 45 },
    { id: 'free', label: 'Free time / chill', type: 'free', minutes: 90 },
    { id: 'sleep', label: 'Wind down & plan the week', type: 'sleep', minutes: 20 },
  ],
};

// One-time upgrade for routines saved before the work slot existed:
// insert only the missing slot type at a sensible position. Existing
// blocks, order, minutes and wake time are kept as they are.
export function enrichRoutine(routine) {
  const blocks = [...(routine?.blocks || [])];
  if (!blocks.length) return routine;
  const has = (t) => blocks.some((b) => b.type === t);
  const insertAfterLast = (pred, block) => {
    let idx = -1;
    blocks.forEach((b, i) => { if (pred(b)) idx = i; });
    if (idx >= 0) blocks.splice(idx + 1, 0, block);
    else blocks.push(block);
  };
  if (!has('work')) {
    insertAfterLast((b) => b.type === 'break', { id: 'work-1', label: 'Work / pending tasks', type: 'work', minutes: 60 });
  }
  return { ...(routine || {}), blocks };
}

// One-time cleanup: remove the auto-inserted "Class / Coaching" block (he
// already has coaching in his own setup). Only the exact block the
// enrichment added is touched; a block he made himself stays.
export function removeAutoClassBlock(routine) {
  const blocks = (routine?.blocks || []).filter((b) => !(b.id === 'class-1' && b.type === 'class' && b.label === 'Class / Coaching'));
  return { ...(routine || {}), blocks };
}

export function timeToMinutes(t) {
  const parts = String(t || '08:00').split(':').map(Number);
  const h = isNaN(parts[0]) ? 8 : parts[0];
  const m = isNaN(parts[1]) ? 0 : parts[1];
  return h * 60 + m;
}

export function minutesToTime(totalMin) {
  const wrapped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12(t) {
  const mins = timeToMinutes(t);
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
}

// Routine log entries are { status: 'done' | 'missed', at: ISO string } so the
// adaptive plan can learn real start times. Older entries are plain status
// strings; logStatus reads both shapes.
export function logStatus(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') return entry;
  return entry.status || null;
}

// Build a starter routine for the quick setup: the chosen study hours decide
// the study blocks. Each bucket's study blocks actually total its hours
// (2-4 -> ~3h, 5-7 -> ~6h, 8-9 -> ~8.5h, 10+ -> 10h), support blocks scale
// down on heavier days, and every bucket fits before midnight from 8 AM.
const PLAN_BUCKETS = [
  { max: 4, study: [90, 90], practice: 45, revision: 90, work: 60, free: 60, eveBreak: 45, tea: 0 },
  { max: 7, study: [180, 180], practice: 45, revision: 90, work: 60, free: 60, eveBreak: 45, tea: 0 },
  { max: 9, study: [180, 180, 150], practice: 45, revision: 60, work: 30, free: 30, eveBreak: 30, tea: 15 },
  { max: Infinity, study: [150, 150, 150, 150], practice: 30, revision: 60, work: 15, free: 15, eveBreak: 30, tea: 15 },
];

const planBucket = (hours) => PLAN_BUCKETS.find((b) => (Number(hours) || 6) <= b.max);

export function buildRoutineForHours(wakeTime, hours) {
  const t = planBucket(hours);
  const study = t.study.map((minutes, i) => ({
    id: `study-${i + 1}`,
    label: i === 0 ? 'Study Block 1 — hardest lecture' : `Study Block ${i + 1}`,
    type: 'study',
    minutes,
    slot: i + 1,
  }));
  const afterLunch = [];
  study.slice(1).forEach((b, i) => {
    afterLunch.push(b);
    if (t.tea && i === 0 && study.length > 2) {
      afterLunch.push({ id: `tea-${i + 1}`, label: 'Tea break', type: 'break', minutes: t.tea });
    }
  });
  const blocks = [
    { id: 'wake', label: 'Wake up & freshen up', type: 'morning', minutes: 30 },
    { id: 'breakfast', label: 'Breakfast', type: 'meal', minutes: 30 },
    study[0],
    { id: 'lunch', label: 'Lunch & rest', type: 'meal', minutes: 60 },
    ...afterLunch,
    { id: 'practice-1', label: 'Practice — PYQs & DPP', type: 'practice', minutes: t.practice },
    { id: 'evening-break', label: 'Evening break / walk', type: 'break', minutes: t.eveBreak },
    { id: 'work-1', label: 'Work / pending tasks', type: 'work', minutes: t.work },
    { id: 'revision', label: 'Revision & backlog catch-up', type: 'revision', minutes: t.revision },
    { id: 'dinner', label: 'Dinner', type: 'meal', minutes: 45 },
    { id: 'free', label: 'Free time / chill', type: 'free', minutes: t.free },
    { id: 'sleep', label: 'Wind down & plan tomorrow', type: 'sleep', minutes: 20 },
  ];
  return { wakeTime: wakeTime || DEFAULT_ROUTINE.wakeTime, blocks };
}

// Sunday scales with the same choice but stays the lighter day: revision and
// practice only, no lecture blocks, one hour later wake.
const SUNDAY_STUDY = { light: [90, 45], normal: [150, 120], heavy: [180, 150], extreme: [210, 180] };

export function buildSundayRoutineForHours(wakeTime, hours) {
  const h = Number(hours) || 6;
  const key = h <= 4 ? 'light' : h <= 7 ? 'normal' : h <= 9 ? 'heavy' : 'extreme';
  const [revision, practice] = SUNDAY_STUDY[key];
  const base = timeToMinutes(wakeTime || DEFAULT_ROUTINE.wakeTime) + 60;
  const blocks = [
    { id: 'wake', label: 'Wake up & freshen up', type: 'morning', minutes: 30 },
    { id: 'breakfast', label: 'Breakfast', type: 'meal', minutes: 30 },
    { id: 'revision', label: 'Revision - this week', type: 'revision', minutes: revision },
    { id: 'lunch', label: 'Lunch & rest', type: 'meal', minutes: 60 },
    { id: 'practice-1', label: 'Practice - PYQs & 20-Q test', type: 'practice', minutes: practice },
    { id: 'evening-break', label: 'Evening break / walk', type: 'break', minutes: 45 },
    { id: 'free', label: 'Free time / chill', type: 'free', minutes: 90 },
    { id: 'sleep', label: 'Wind down & plan the week', type: 'sleep', minutes: 20 },
  ];
  return { wakeTime: minutesToTime(base), blocks };
}

// Fit a day into the hours left before midnight. Full-length blocks started
// late in the day would otherwise flow past midnight (dinner at 2 AM).
// Compression order: drop free time, shrink low-priority blocks toward
// sensible floors, and only then shrink study/practice. Wind down and
// dinner keep their place at the end of the day.
const FIT_FLOORS = { morning: 15, study: 30, practice: 15, class: 30, work: 15, revision: 30, meal: 20, break: 15, free: 0, sleep: 15, custom: 10 };
const DROP_RANK = { morning: 0, break: 1, meal: 2, custom: 3, revision: 4, work: 4, sleep: 5, practice: 6, study: 7, class: 8 };

export function fitBlocksToDay(blocks, startMin) {
  const available = 1440 - startMin;
  let list = (blocks || []).map((b) => ({ ...b }));
  const total = () => list.reduce((a, b) => a + (Number(b.minutes) || 0), 0);
  if (total() <= available) return list;

  // 1. Free time goes first on a short day.
  list = list.filter((b) => b.type !== 'free');

  // 2. Shrink toward floors, lowest priority first; study and practice last.
  const shrinkOrder = ['break', 'revision', 'work', 'meal', 'morning', 'custom', 'sleep', 'practice', 'study', 'class'];
  for (const type of shrinkOrder) {
    if (total() <= available) break;
    for (const b of list) {
      if (b.type !== type) continue;
      const over = total() - available;
      if (over <= 0) break;
      const floor = FIT_FLOORS[b.type] ?? 10;
      const cut = Math.min((Number(b.minutes) || 0) - floor, over);
      if (cut > 0) b.minutes -= cut;
    }
  }

  // 3. Extreme late start: drop whole blocks, lowest priority first, but
  // always keep at least one study/practice block when the routine has one.
  while (total() > available && list.length > 1) {
    const ranked = list
      .map((b, i) => ({ b, i, rank: DROP_RANK[b.type] ?? 3 }))
      .sort((x, y) => (x.rank - y.rank) || (y.i - x.i));
    const victim = ranked.find((r) => list.length > 1 && !(r.rank >= 6 && list.filter((b) => (DROP_RANK[b.type] ?? 3) >= 6).length === 1));
    if (!victim) break;
    list = list.filter((b) => b.id !== victim.b.id);
  }
  return list;
}

// Resolve each block to a clock range. A pinned block starts at its pinned
// time; every other block starts where the previous one ended. startOverride
// (HH:MM) replaces the wake time for one day ("start my day now").
export function buildTimeline(routine, startOverride, fitToDay) {
  let blocks = routine && routine.blocks && routine.blocks.length
    ? routine.blocks
    : DEFAULT_ROUTINE.blocks;
  const base = startOverride || (routine && routine.wakeTime) || DEFAULT_ROUTINE.wakeTime;
  let cursor = timeToMinutes(base);
  if (fitToDay) blocks = fitBlocksToDay(blocks, cursor);
  return blocks.map((b) => {
    const start = b.pinned ? timeToMinutes(b.pinned) : cursor;
    const end = start + (Number(b.minutes) || 0);
    cursor = end;
    return {
      ...b,
      startMin: start,
      endMin: end,
      start: minutesToTime(start),
      end: minutesToTime(end),
    };
  });
}
