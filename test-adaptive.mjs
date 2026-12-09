import { logStatus, buildTimeline, buildRoutineForHours, buildSundayRoutineForHours, DEFAULT_ROUTINE, DEFAULT_SUNDAY_ROUTINE, fitBlocksToDay, enrichRoutine, removeAutoClassBlock } from './src/store/routine.js';
import { analyzeBehavior, practiceMinutes, honestFinishDate, DEFAULT_ADAPTIVE } from './src/store/adaptive.js';

let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${extra ? ' | ' + extra : ''}`);
  if (!ok) failures++;
};

const TODAY = '2026-12-09';
const day = (n) => { // n days before today
  const d = new Date(`${TODAY}T00:00:00`);
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// --- logStatus shapes ---
check('logStatus reads legacy string', logStatus('done') === 'done');
check('logStatus reads object', logStatus({ status: 'missed', at: '2026-12-08T10:00:00Z' }) === 'missed');
check('logStatus null-safe', logStatus(undefined) === null && logStatus(null) === null);

// --- buildTimeline override ---
const tl = buildTimeline(DEFAULT_ROUTINE, '13:30');
check('day-start override shifts timeline', tl[0].start === '13:30', `first block starts ${tl[0].start}`);
const tlBase = buildTimeline(DEFAULT_ROUTINE);
check('no override uses wake time', tlBase[0].start === '08:00');
check('default routine has a practice block', DEFAULT_ROUTINE.blocks.some(b => b.type === 'practice'));

// --- buildRoutineForHours / buildSundayRoutineForHours ---
const studyMin = (r) => r.blocks.filter(b => b.type === 'study').reduce((a, b) => a + b.minutes, 0);
const dayMin = (r) => r.blocks.reduce((a, b) => a + b.minutes, 0);
check('3h -> ~3h study', studyMin(buildRoutineForHours('09:00', 3)) === 180, `${studyMin(buildRoutineForHours('09:00', 3))} min`);
check('6h -> ~6h study', studyMin(buildRoutineForHours('09:00', 6)) === 360, `${studyMin(buildRoutineForHours('09:00', 6))} min`);
check('8h -> ~8.5h study', studyMin(buildRoutineForHours('09:00', 8)) === 510, `${studyMin(buildRoutineForHours('09:00', 8))} min`);
check('10h -> 10h study', studyMin(buildRoutineForHours('09:00', 10)) === 600, `${studyMin(buildRoutineForHours('09:00', 10))} min`);
check('every bucket fits before midnight from 8 AM', [3, 6, 8, 10].every((h) => 480 + dayMin(buildRoutineForHours('08:00', h)) < 1440));
check('heavier days shrink support blocks', dayMin(buildRoutineForHours('08:00', 10)) - studyMin(buildRoutineForHours('08:00', 10)) < dayMin(buildRoutineForHours('08:00', 3)) - studyMin(buildRoutineForHours('08:00', 3)));
check('wizard template keeps wake time', buildRoutineForHours('11:15', 6).wakeTime === '11:15');
const sundayMin = (r) => r.blocks.filter(b => b.type === 'revision' || b.type === 'practice').reduce((a, b) => a + b.minutes, 0);
check('sunday scales with choice', sundayMin(buildSundayRoutineForHours('08:00', 3)) === 135 && sundayMin(buildSundayRoutineForHours('08:00', 10)) === 390);
check('sunday has no study blocks', buildSundayRoutineForHours('08:00', 10).blocks.every(b => b.type !== 'study'));
check('sunday wakes one hour later', buildSundayRoutineForHours('08:00', 6).wakeTime === '09:00');
check('sunday fits before midnight', [3, 6, 8, 10].every((h) => 540 + dayMin(buildSundayRoutineForHours('08:00', h)) < 1440));
check('wizard template always has practice', buildRoutineForHours('09:00', 3).blocks.some(b => b.type === 'practice'));

// --- analyzeBehavior: inactive days ---
const none = analyzeBehavior({ routine: DEFAULT_ROUTINE, routineLog: {}, completionDates: {}, settings: { offDays: [] }, today: TODAY });
check('empty history -> 30-day inactive streak (capped)', none.inactiveDays === 30, `got ${none.inactiveDays}`);

const activeYesterday = analyzeBehavior({
  routine: DEFAULT_ROUTINE,
  routineLog: { [day(1)]: { wake: { status: 'done', at: `${day(1)}T09:00:00` } } },
  completionDates: {},
  settings: { offDays: [] },
  today: TODAY,
});
check('block done yesterday breaks inactivity', activeYesterday.inactiveDays === 0);

const lectureDone = analyzeBehavior({
  routine: DEFAULT_ROUTINE,
  routineLog: {},
  completionDates: { L1: day(2) },
  settings: { offDays: [] },
  today: TODAY,
});
check('lecture completed 2 days ago -> 1 inactive day', lectureDone.inactiveDays === 1, `got ${lectureDone.inactiveDays}`);

const offSkipped = analyzeBehavior({
  routine: DEFAULT_ROUTINE,
  routineLog: {},
  completionDates: { L1: day(4) },
  settings: { offDays: [day(2)] },
  today: TODAY,
});
check('off days not counted as inactive', offSkipped.inactiveDays === 2, `got ${offSkipped.inactiveDays}`);

// --- practice missed detection ---
const practiceMissed = analyzeBehavior({
  routine: DEFAULT_ROUTINE,
  routineLog: { [day(1)]: { wake: 'done' }, [day(2)]: { 'practice-1': 'done' } },
  completionDates: {},
  settings: { offDays: [] },
  today: TODAY,
});
check('practice missed counts consecutive days', practiceMissed.practiceMissedDays === 1, `got ${practiceMissed.practiceMissedDays}`);
check('practice block detected in default routine', practiceMissed.hasPracticeBlock === true);

const noPractice = analyzeBehavior({
  routine: { wakeTime: '08:00', blocks: [{ id: 'a', label: 'A', type: 'study', minutes: 60 }] },
  routineLog: {},
  completionDates: {},
  settings: { offDays: [] },
  today: TODAY,
});
check('routine without practice block flags it', noPractice.hasPracticeBlock === false && noPractice.practiceMissedDays === 0);

// --- learned start time (3+ samples) ---
const mkLog = (days) => {
  const log = {};
  days.forEach(([n, hhmm]) => {
    log[day(n)] = { wake: { status: 'done', at: `${day(n)}T${hhmm}:00` } };
  });
  return log;
};
const learned = analyzeBehavior({
  routine: DEFAULT_ROUTINE,
  routineLog: mkLog([[1, '12:30'], [2, '12:45'], [3, '12:15']]),
  completionDates: {},
  settings: { offDays: [] },
  today: TODAY,
});
check('learned start time = median of first marks', learned.learnedStartMin === 12 * 60 + 30, `got ${learned.learnedStartMin}`);
const tooFew = analyzeBehavior({
  routine: DEFAULT_ROUTINE,
  routineLog: mkLog([[1, '12:30'], [2, '12:45']]),
  completionDates: {},
  settings: { offDays: [] },
  today: TODAY,
});
check('2 samples not enough to learn start time', tooFew.learnedStartMin === null);

// --- average pace ---
const pace = analyzeBehavior({
  routine: DEFAULT_ROUTINE,
  routineLog: {},
  completionDates: { a: day(1), b: day(1), c: day(3) },
  settings: { offDays: [] },
  today: TODAY,
});
check('avg pace = completions per study day (3/14)', Math.abs(pace.avgPerDay - 3 / 14) < 1e-9, `got ${pace.avgPerDay}`);

// --- practiceMinutes ladder ---
// Unlogged days count as missed, so fixtures fill all 14 lookback days.
const fullLog = (practiceDoneDays) => {
  const log = {};
  for (let n = 1; n <= 14; n++) {
    log[day(n)] = practiceDoneDays.includes(n) ? { 'practice-1': 'done' } : { wake: 'done' };
  }
  return log;
};
const allDone = [...Array(14)].map((_, i) => i + 1);
check('all practice done -> 60 min ceiling', practiceMinutes(DEFAULT_ROUTINE, fullLog(allDone), [], TODAY) === 60, `got ${practiceMinutes(DEFAULT_ROUTINE, fullLog(allDone), [], TODAY)}`);
check('all practice missed -> 20 min floor', practiceMinutes(DEFAULT_ROUTINE, fullLog([]), [], TODAY) === 20, `got ${practiceMinutes(DEFAULT_ROUTINE, fullLog([]), [], TODAY)}`);
check('2 recent misses after done history -> one step down (45)', practiceMinutes(DEFAULT_ROUTINE, fullLog(allDone.filter(n => n > 2)), [], TODAY) === 45, `got ${practiceMinutes(DEFAULT_ROUTINE, fullLog(allDone.filter(n => n > 2)), [], TODAY)}`);
check('2 recent dones after missed history -> one step up (30)', practiceMinutes(DEFAULT_ROUTINE, fullLog([1, 2]), [], TODAY) === 30, `got ${practiceMinutes(DEFAULT_ROUTINE, fullLog([1, 2]), [], TODAY)}`);

// --- honestFinishDate ---
const fin = honestFinishDate(10, 1, [], TODAY);
check('10 remaining at 1/day finishes in 10 days', fin === '2026-12-18', `got ${fin}`);
check('zero pace -> no honest date', honestFinishDate(10, 0, [], TODAY) === null);
check('nothing remaining -> no honest date', honestFinishDate(0, 1, [], TODAY) === null);
const finOff = honestFinishDate(2, 1, [day(-1)], TODAY); // tomorrow off
check('off day skipped in honest finish', finOff === '2026-12-11', `got ${finOff}`);

// --- whole-day slots: work slot, no class/coaching slot (he has coaching elsewhere) ---
check('default template has no class/coaching slot', !DEFAULT_ROUTINE.blocks.some(b => b.type === 'class'));
check('default template has a work slot', DEFAULT_ROUTINE.blocks.some(b => b.type === 'work'));
check('wizard template has work and no class', ['3', '6', '9'].every(h => { const r = buildRoutineForHours('09:00', Number(h)); return !r.blocks.some(b => b.type === 'class') && r.blocks.some(b => b.type === 'work'); }));

const oldRoutine = {
  wakeTime: '09:30',
  blocks: [
    { id: 'wake', label: 'Wake up', type: 'morning', minutes: 30 },
    { id: 'study-1', label: 'Study Block 1', type: 'study', minutes: 150, slot: 1 },
    { id: 'lunch', label: 'Lunch & rest', type: 'meal', minutes: 60 },
    { id: 'study-2', label: 'Study Block 2', type: 'study', minutes: 150, slot: 2 },
    { id: 'evening-break', label: 'Evening break', type: 'break', minutes: 45 },
    { id: 'sleep', label: 'Wind down', type: 'sleep', minutes: 20 },
  ],
};
const enriched = enrichRoutine(oldRoutine);
check('enrich adds work and no class', !enriched.blocks.some(b => b.type === 'class') && enriched.blocks.some(b => b.type === 'work'));
check('enrich keeps wake time', enriched.wakeTime === '09:30');
check('enrich keeps existing blocks in order', enriched.blocks.filter(b => ['wake','study-1','lunch','study-2','evening-break','sleep'].includes(b.id)).map(b=>b.id).join(',') === 'wake,study-1,lunch,study-2,evening-break,sleep');
check('enrich puts work after the break', enriched.blocks.findIndex(b => b.type === 'work') === enriched.blocks.findIndex(b => b.id === 'evening-break') + 1);
check('enrich is idempotent', enrichRoutine(enriched).blocks.length === enriched.blocks.length);

// One-time cleanup: only the enrichment's own class block goes, his stays.
const withAutoClass = {
  ...oldRoutine,
  blocks: [
    ...oldRoutine.blocks.slice(0, 3),
    { id: 'class-1', label: 'Class / Coaching', type: 'class', minutes: 120 },
    { id: 'my-coaching', label: 'Allen coaching', type: 'class', minutes: 180 },
    ...oldRoutine.blocks.slice(3),
  ],
};
const cleaned = removeAutoClassBlock(withAutoClass);
check('cleanup removes the auto class block', !cleaned.blocks.some(b => b.id === 'class-1'));
check('cleanup keeps his own class block', cleaned.blocks.some(b => b.id === 'my-coaching'));
check('cleanup keeps block count otherwise', cleaned.blocks.length === withAutoClass.blocks.length - 1);

const enrichedLate = buildTimeline(enriched, '17:00', true);
check('enriched 5 PM start still fits before midnight', Math.max(...enrichedLate.map(b => b.endMin)) <= 1440);

// --- fitBlocksToDay: late starts never wrap past midnight ---
const endOf = (tl) => Math.max(...tl.map(b => b.endMin));
const totalOf = (blocks) => blocks.reduce((a, b) => a + (Number(b.minutes) || 0), 0);

const normal = buildTimeline(DEFAULT_ROUTINE, undefined, true);
check('8 AM start unchanged by fitting', endOf(normal) === 8 * 60 + totalOf(DEFAULT_ROUTINE.blocks), `ends ${endOf(normal)}`);

const late = buildTimeline(DEFAULT_ROUTINE, '17:00', true);
check('5 PM start fits before midnight', endOf(late) <= 1440, `ends ${endOf(late)}`);
check('5 PM start drops free time', !late.some(b => b.type === 'free'));
check('5 PM start keeps study blocks', late.filter(b => b.type === 'study').length >= 1);
check('5 PM start keeps wind down last', late[late.length - 1].type === 'sleep');
check('5 PM start dinner before wind down', late.findIndex(b => b.id === 'dinner') < late.findIndex(b => b.type === 'sleep'));

const veryLate = buildTimeline(DEFAULT_ROUTINE, '23:00', true);
check('11 PM start still fits in 60 min', endOf(veryLate) <= 1440, `ends ${endOf(veryLate)}`);
check('11 PM start keeps at least one study/practice', veryLate.some(b => b.type === 'study' || b.type === 'practice'));

const noFit = buildTimeline(DEFAULT_ROUTINE, '17:00', false);
check('without fitting flag, 5 PM start still wraps (feature is opt-in)', endOf(noFit) > 1440, `ends ${endOf(noFit)}`);

// --- defaults ---
check('adaptive defaults: master + all five on', DEFAULT_ADAPTIVE.enabled && DEFAULT_ADAPTIVE.rescueDay && DEFAULT_ADAPTIVE.practiceAutoSize && DEFAULT_ADAPTIVE.honestPacing && DEFAULT_ADAPTIVE.timelineLearning && DEFAULT_ADAPTIVE.sundayRoutine);

// --- Sunday template: revision + practice only, no lecture slots ---
check('Sunday template has no study blocks', !DEFAULT_SUNDAY_ROUTINE.blocks.some(b => b.type === 'study'));
check('Sunday template has revision and practice', DEFAULT_SUNDAY_ROUTINE.blocks.some(b => b.type === 'revision') && DEFAULT_SUNDAY_ROUTINE.blocks.some(b => b.type === 'practice'));
check('Sunday template is shorter than weekday', DEFAULT_SUNDAY_ROUTINE.blocks.reduce((a, b) => a + b.minutes, 0) < DEFAULT_ROUTINE.blocks.reduce((a, b) => a + b.minutes, 0));
const sunTl = buildTimeline(DEFAULT_SUNDAY_ROUTINE, undefined, false);
check('Sunday template builds a valid timeline', sunTl.length === DEFAULT_SUNDAY_ROUTINE.blocks.length && sunTl[0].start === '09:00');


// --- backup round-trip covers adaptive state ---
const { default: useStore } = await import('./src/store/useStore.js');
const bk = useStore.getState().exportBackup();
check(
  'backup includes routine, log, adaptive toggles and setup flags',
  !!bk.routine && bk.routineLog !== undefined && !!bk.adaptive &&
    bk.setupDone !== undefined && bk.dayStartOverrides !== undefined &&
    bk.routineEnriched !== undefined && bk.routineClassRemoved !== undefined &&
    !!bk.routineSunday
);
const before = useStore.getState().routine;
const beforeSunday = useStore.getState().routineSunday;
useStore.getState().importBackup(JSON.stringify({ ...bk, routine: { ...bk.routine, wakeTime: '07:15' }, routineSunday: { ...bk.routineSunday, wakeTime: '10:30' } }));
check('restore applies the backup routine', useStore.getState().routine.wakeTime === '07:15');
check('restore applies the backup Sunday routine', useStore.getState().routineSunday.wakeTime === '10:30');
useStore.getState().importBackup(JSON.stringify(bk));
check('restore round-trips back', useStore.getState().routine.wakeTime === before.wakeTime);
check('Sunday routine round-trips back', useStore.getState().routineSunday.wakeTime === beforeSunday.wakeTime);

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
