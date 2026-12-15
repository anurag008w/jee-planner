// Daily routine template + helpers.
// The routine is device-local: a list of time blocks anchored to a wake-up time.
// Blocks flow one after another from the wake-up time; a block can also be
// pinned to a fixed clock time. Study blocks can point at a lecture slot so
// today's plan shows inside the block.
//
// His real day (his own words, Dec 9-10): lectures/coaching run 12:00-19:30 at
// the library, the library is open ~6 AM to 10:30-11 PM, he cannot wake before
// 8 AM, he cannot study at home except in the morning, and dinner is at 9 PM.
// So the day is built around a 12:00 start for study and practice: nothing
// study-shaped sits in the morning, and there is no separate class slot
// (coaching is tracked by the lecture plan itself).

// His day, as he stated it. These are defaults only: every one of them is a
// field on the routine, editable in the app, and the day rebuilds around
// whatever he sets.
export const ROUTINE_TIMES = { lectureStart: '12:00', lectureEnd: '19:30', dinnerTime: '21:00' };
export const LIB_START = ROUTINE_TIMES.lectureStart;
export const LIB_END = ROUTINE_TIMES.lectureEnd;
export const LIB_BREAK_MIN = 15;
export const PRACTICE_MIN = 45;
export const REVISION_MIN = 45;
export const MORNING_READY_MIN = 30;
export const EVENING_FREE_MIN = 45;
export const DEFAULT_STUDY_MINUTES = 345;
// One study block per lecture slot: the busiest day in his batch decides how
// many the template holds, so a 3- or 5-lecture day always has a block for
// every lecture.
export const DEFAULT_SLOTS = 5;
// One lecture is two hours unless he says otherwise; this is his to edit.
export const DEFAULT_LECTURE_MINUTES = 120;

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

const LUNCH_MIN = 45;
const REVISION_AM_START = 7 * 60 + 30;
const REVISION_AM_END = 9 * 60;
// The day has to be usable: last block (wind-down) ends by 23:30.
const DAY_END_MIN = 23 * 60 + 30;

const FIT_FLOORS = { morning: 15, study: 30, practice: 15, class: 30, work: 15, revision: 30, meal: 20, break: 15, free: 0, sleep: 15, custom: 10 };
const DROP_RANK = { morning: 0, break: 1, meal: 2, custom: 3, revision: 4, work: 4, sleep: 5, practice: 6, study: 7, class: 8 };

const DINNER_AT = '21:00';

const isStudyBlock = (b) => b && b.type === 'study';
const blockMinutes = (b) => Number(b && b.minutes) || 0;
const sumMinutes = (list) => list.reduce((a, b) => a + blockMinutes(b), 0);

// The morning: wake, breakfast, the time before the library, and getting
// there. Sized from his wake time so the 12:00 session starts on the hour,
// and nothing study-shaped sits in it (he cannot study at home after the
// morning, and his study happens from 12:00).
function morningBlocks(wakeMin, lectureStart = LIB_START) {
  const window = timeToMinutes(lectureStart) - wakeMin;
  const blocks = [
    { id: 'wake', label: 'Wake up & freshen up', type: 'morning', minutes: 30 },
    { id: 'breakfast', label: 'Breakfast', type: 'meal', minutes: 30 },
  ];
  const left = window - 60;
  if (left <= 0) return blocks.slice(0, window > 30 ? 2 : 1);
  // Lunch belongs to the morning, before the lectures start (his rule, 10 Dec).
  // The library session after the start runs study blocks with short breaks.
  const lunch = Math.min(LUNCH_MIN, Math.max(0, left - MORNING_READY_MIN));
  const ready = Math.min(MORNING_READY_MIN, Math.max(0, left - lunch));
  const free = Math.max(0, left - lunch - ready);
  // His standing request: revision sits at 7:30-9:00. The free morning time is
  // split around that window so the timeline carries a real revision block.
  const freeStart = wakeMin + 60;
  const revFrom = Math.max(freeStart, REVISION_AM_START);
  const revTo = Math.min(freeStart + free, REVISION_AM_END);
  if (revTo - revFrom >= 30) {
    const before = revFrom - freeStart;
    const after = freeStart + free - revTo;
    if (before >= 15) blocks.push({ id: 'morning-free', label: 'Morning — free', type: 'free', minutes: before });
    blocks.push({ id: 'morning-revision', label: 'Morning revision 7:30-9:00', type: 'revision', minutes: revTo - revFrom });
    if (after >= 15) blocks.push({ id: 'morning-free-2', label: 'Morning — free', type: 'free', minutes: after });
  } else if (free >= 20) {
    blocks.push({ id: 'morning-free', label: 'Morning — free / light revision', type: 'free', minutes: free });
  }
  if (lunch >= 15) blocks.push({ id: 'lunch', label: 'Lunch & rest', type: 'meal', minutes: lunch });
  if (ready > 0) blocks.push({ id: 'get-ready', label: 'Get ready & leave for the library', type: 'custom', minutes: ready });
  return blocks;
}

// How the study minutes of a fresh plan split into blocks: 100-minute pieces
// at most, in 5-minute steps, so each block is one lecture slot.
function studySplit(totalMinutes, slots = DEFAULT_SLOTS) {
  const total = Math.min(Math.max(45, Number(totalMinutes) || DEFAULT_STUDY_MINUTES), 345);
  const count = Math.max(1, Math.min(Number(slots) || DEFAULT_SLOTS, Math.ceil(total / 45)));
  const per = Math.max(20, Math.floor(total / count / 5) * 5);
  return Array.from({ length: count }, (_, i) => (
    i === count - 1 ? Math.max(20, total - per * (count - 1)) : per
  ));
}

// The 12:00-19:30 library session: one study block per lecture slot with
// short breaks and lunch inside the window, then whatever time is left as
// library/backlog time. The first study block is pinned to 12:00, so the
// session starts on the hour however the morning went.
function librarySession(study, lectureStart = LIB_START, lectureEnd = LIB_END) {
  const blocks = [];
  study.forEach((piece, i) => {
    blocks.push({
      id: `study-${i + 1}`,
      label: piece.label || (i === 0 ? 'Study Block 1 — hardest lecture' : `Study Block ${i + 1}`),
      type: 'study',
      minutes: blockMinutes(piece),
      slot: Number(piece.slot) || i + 1,
      ...(i === 0 ? { pinned: lectureStart } : {}),
    });
    if (i < study.length - 1) {
      blocks.push({ id: `break-${i + 1}`, label: 'Short break', type: 'break', minutes: LIB_BREAK_MIN });
    }
  });
  const fill = (timeToMinutes(lectureEnd) - timeToMinutes(lectureStart)) - sumMinutes(blocks);
  if (fill >= 20) {
    blocks.push({ id: 'library-free', label: 'Library — backlog / free', type: 'free', minutes: fill });
  }
  return blocks;
}

// Practice right after the library session (his daily practice slot), then the
// evening filled up to his 9 PM dinner, then dinner, revision and wind-down.
// The practice and the evening fill are placed by the clock; dinner, revision,
// work, free time and wind-down are what give way when the day is long.
function eveningParts(libraryMinutes, lectureStart = LIB_START, opts = {}) {
  const practice = { id: 'practice-1', label: 'Practice — PYQs & DPP', type: 'practice', minutes: opts.practice || PRACTICE_MIN };
  const placed = [practice];
  const toDinner = timeToMinutes(opts.dinnerTime || DINNER_AT) - (timeToMinutes(lectureStart) + libraryMinutes + practice.minutes);
  if (toDinner >= 15) placed.push({ id: 'evening-free', label: 'Free / travel home', type: 'free', minutes: toDinner });
  const tail = [
    { id: 'dinner', label: 'Dinner', type: 'meal', minutes: opts.dinner || 45 },
    { id: 'revision', label: 'Revision & backlog catch-up', type: 'revision', minutes: opts.revision || REVISION_MIN },
    ...(opts.work ? [opts.work] : []),
    ...(opts.carry || []),
    ...(opts.free ? [opts.free] : []),
    { id: 'sleep', label: 'Wind down & plan tomorrow', type: 'sleep', minutes: opts.sleep || 20 },
  ];
  return { placed, tail };
}

// Assemble the day: morning, library session, practice and the evening fill
// stay where the clock puts them; only the tail is trimmed if the day would
// run past midnight.
function assembleDay(wakeMin, study, times, opts = {}) {
  const lectureStart = times.lectureStart || LIB_START;
  const lectureEnd = times.lectureEnd || LIB_END;
  const morning = morningBlocks(wakeMin, lectureStart);
  const library = librarySession(study, lectureStart, lectureEnd);
  const { placed, tail } = eveningParts(sumMinutes(library), lectureStart, { ...opts, dinnerTime: times.dinnerTime || DINNER_AT });
  const head = [...morning, ...library, ...placed];
  const startOfTail = wakeMin + sumMinutes(head);
  const endOfDay = startOfTail + sumMinutes(tail);
  // A long lecture day never shortens a lecture: the optional evening blocks
  // give way instead, and the day's floor (practice, dinner, wind-down) stays.
  const kept = endOfDay > 1440
    ? tail.filter((b) => b.type === 'practice' || b.type === 'meal' || b.type === 'sleep')
    : tail;
  return [...head, ...kept];
}

// A weekday built around the real day. studyMinutes decides how much of the
// library session becomes study blocks; the rest is practice and free time.
export function buildWeekdayRoutine(wakeTime, studyMinutes, times = ROUTINE_TIMES, slots = DEFAULT_SLOTS) {
  const wake = wakeTime || '08:00';
  const wakeMin = timeToMinutes(wake);
  const perLecture = DEFAULT_LECTURE_MINUTES;
  const study = Array.from({ length: Math.max(1, Number(slots) || DEFAULT_SLOTS) }, () => ({ minutes: perLecture }));
  const t = { ...ROUTINE_TIMES, ...times, lectureMinutes: perLecture, lectureSlots: study.length };
  return { wakeTime: wake, ...t, blocks: assembleDay(wakeMin, study, t) };
}

// Ids the rebuild owns. Anything else in a saved routine is his own block and
// is carried through untouched.
const GENERATED_IDS = new Set([
  'wake', 'breakfast', 'morning-free', 'morning-free-2', 'morning-revision', 'get-ready', 'lunch', 'library-free',
  'practice-1', 'evening-free', 'dinner', 'revision', 'work-1', 'free', 'sleep',
]);

// Rebuild the day around the routine's own lecture window, dinner time and
// wake time: his study minutes, practice, revision, work and any block of his
// own are kept, but the layout follows the times he set. Study and practice
// always sit after the lecture start, never in the morning. Class/coaching
// blocks are dropped (his rule, 9 Dec: coaching is handled separately, the app
// keeps no class slot).
export function rebuildAroundLectures(routine) {
  return buildDayForLectures(routine, Number(routine && routine.lectureSlots) || DEFAULT_SLOTS);
}

// The day as it actually is: one study block per lecture on the plan, each as
// long as a lecture really runs (two hours by default, his to change). This is
// what the timetable renders, so a 3- or 5-lecture day can never run out of
// blocks, and the study time follows the lectures instead of a fixed total.
export function buildDayForLectures(routine, slots) {
  const blocks = [...((routine && routine.blocks) || [])];
  if (!blocks.length) return routine;
  const times = { ...ROUTINE_TIMES };
  ['lectureStart', 'lectureEnd', 'dinnerTime'].forEach((k) => {
    if (routine && routine[k]) times[k] = routine[k];
  });
  const wake = (routine && routine.wakeTime) || '08:00';
  const keep = blocks.filter((b) => b.type !== 'class');
  const studies = keep.filter(isStudyBlock);
  const practice = keep.filter((b) => b.type === 'practice');
  const find = (id, type) => keep.find((b) => b.id === id) || [...keep].reverse().find((b) => b.type === type);
  const isGenerated = (b) => GENERATED_IDS.has(b.id) || /^study-\d+$/.test(b.id) || /^break-\d+$/.test(b.id);

  const dinner = find('dinner', 'meal');
  const revision = find('revision', 'revision');
  const work = find('work-1', 'work');
  const free = find('free', 'free');
  const sleep = find('sleep', 'sleep');
  // Blocks of his own survive a rebuild; the day's own meals and breaks are
  // regenerated, so leftovers of those types are not carried twice.
  const carry = keep.filter((b) => !isGenerated(b) && !['study', 'practice', 'break', 'meal', 'class'].includes(b.type)
    && b !== revision && b !== work && b !== free && b !== sleep);

  // His study blocks keep their labels and slots. Past the window cap they
  // shrink together instead of being dropped.
  const hisStudy = (studies.length ? studies : DEFAULT_ROUTINE.blocks.filter(isStudyBlock))
    .map((b, i) => ({ ...b, slot: Number(b.slot) || i + 1 }));
  const perLecture = Math.max(15, Number((routine && routine.lectureMinutes) || DEFAULT_LECTURE_MINUTES));
  // Every lecture on today's plan gets a block today (his rule, 10 Dec): a
  // lecture is never pushed to the next day and never dropped. If that runs
  // the day past dinner or past midnight, the day simply ends later and the
  // page shows the real end time.
  const requested = Math.max(0, Math.min(Number(slots) || 0, 12));
  const count = requested;
  const study = Array.from({ length: count }, (_, i) => ({
    id: `study-${i + 1}`,
    label: hisStudy[i] ? hisStudy[i].label : (i === 0 ? 'Study Block 1 — hardest lecture' : `Study Block ${i + 1}`),
    type: 'study',
    minutes: perLecture,
    slot: i + 1,
  }));

  const opts = {
    // Practice is the block that decides his marks, so it never drops below
    // the real 45-minute slot even if an older routine saved a shorter one.
    practice: Math.max(PRACTICE_MIN, practice.length ? sumMinutes(practice) : PRACTICE_MIN),
    ...(dinner ? { dinner: blockMinutes(dinner) || 45 } : {}),
    ...(revision ? { revision: blockMinutes(revision) || REVISION_MIN } : {}),
    ...(work ? { work: { ...work, minutes: blockMinutes(work) || 30 } } : {}),
    ...(carry.length ? { carry } : {}),
    ...(free ? { free: { ...free, minutes: blockMinutes(free) || 30 } } : {}),
    ...(sleep ? { sleep: blockMinutes(sleep) || 20 } : {}),
  };
  return {
    ...routine,
    wakeTime: wake,
    ...times,
    blocks: assembleDay(timeToMinutes(wake), study, times, opts),
  };
}

export const DEFAULT_ROUTINE = buildWeekdayRoutine('08:00', DEFAULT_STUDY_MINUTES);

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
// How much of the 12:00-19:30 library session becomes study blocks. The
// window caps the rest: with no morning study and no study at home after the
// library, roughly 6.5h of study blocks is the honest maximum here, so the
// heavier choices stop at the cap and keep the leftover time as library time.
const PLAN_BUCKETS = [
  { max: 4, study: 240 },
  { max: 7, study: 330 },
  { max: 9, study: DEFAULT_STUDY_MINUTES },
  { max: Infinity, study: DEFAULT_STUDY_MINUTES },
];

const planBucket = (hours) => PLAN_BUCKETS.find((b) => (Number(hours) || 6) <= b.max);

export function buildRoutineForHours(wakeTime, hours) {
  return buildWeekdayRoutine(wakeTime || DEFAULT_ROUTINE.wakeTime, planBucket(hours).study);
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
// Two rules keep a pinned appointment honest: a pin that is already behind the
// day lets its block flow normally (starting late must not jump backwards),
// and a flowing block is cut at the next pin instead of running over it.
export function buildTimeline(routine, startOverride, fitToDay) {
  let blocks = routine && routine.blocks && routine.blocks.length
    ? routine.blocks
    : DEFAULT_ROUTINE.blocks;
  const base = startOverride || (routine && routine.wakeTime) || DEFAULT_ROUTINE.wakeTime;
  let cursor = timeToMinutes(base);
  if (fitToDay) blocks = fitBlocksToDay(blocks, cursor);
  const pins = blocks.map((b) => (b.pinned ? timeToMinutes(b.pinned) : null));
  return blocks.map((b, i) => {
    const pin = pins[i];
    const start = pin != null && pin >= cursor ? pin : cursor;
    let end = start + blockMinutes(b);
    const nextPin = pins.slice(i + 1).find((p) => p != null && p > start);
    if (pin == null && nextPin != null && end > nextPin) end = nextPin;
    cursor = end;
    return {
      ...b,
      minutes: end - start,
      startMin: start,
      endMin: end,
      start: minutesToTime(start),
      end: minutesToTime(end),
    };
  });
}
