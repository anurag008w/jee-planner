// A dataset change must not leave an old resolution behind.
//
// Run: node test-dataset-swap.mjs
//
// Lecture ids are stable across dataset versions, so a resolved map built for an
// older plan keeps applying to the new one: cards move off the day the dataset
// put them on, some days lose a card, and a future day can be labelled overdue.
// This test builds that exact situation - an older plan, its resolution, then
// the new dataset - and asserts the swap clears it.
import fs from 'node:fs';
import assert from 'node:assert';
import { computeResolvedSchedule } from './src/store/scheduleEngine.js';
import { reconcileDatasetChange, datasetStamp, consolidateBoardBatches } from './src/store/datasetSync.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const current = read('./src/data/mhBoard34Dataset.json');
const TODAY = '2026-12-15';

// Stand-in for an older plan: same lecture ids, every date two days earlier.
const shiftDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
const older = {
  ...current,
  datasetVersion: 'board-v13-2026-12-15',
  lectures: current.lectures.map((l) => ({ ...l, newStudyDate: shiftDays(l.newStudyDate, -2) })),
};

const staleResolved = computeResolvedSchedule({
  lectures: older.lectures,
  completions: {},
  today: TODAY,
  offDays: older.settings.offDays,
  autoShift: true,
  adaptivePhases: true,
}).resolved;

// The stale map really does disagree with the new dataset, otherwise the test
// would pass without proving anything.
const movedByStaleMap = current.lectures.filter(
  (l) => staleResolved[l.id] && staleResolved[l.id].resolvedDate !== l.newStudyDate,
);
assert.ok(movedByStaleMap.length > 0, 'stale map should re-date cards');

const persistedBatch = {
  id: 'mhboard34',
  datasetVersion: older.datasetVersion,
  lectures: older.lectures,
  planItems: older.planItems,
  completions: { 9001: 'completed', 'pi-1': 'completed', 'gone-1': 'completed' },
  todayAssignments: { date: TODAY, lectureIds: [9001, 9002] },
  resolved: staleResolved,
  dayMap: {},
  backlogList: [],
};

const { batch, changed } = reconcileDatasetChange(persistedBatch, current);
assert.strictEqual(changed, true, 'a dataset change must be detected');
assert.strictEqual(batch.datasetVersion, current.datasetVersion);
assert.strictEqual(batch.datasetStamp, datasetStamp(current));
assert.strictEqual(batch.todayAssignments, null, 'today assignments from the old plan must go');
assert.strictEqual(batch.resolved, undefined, 'the old resolution must go');
assert.deepStrictEqual(Object.keys(batch.completions).sort(), ['9001', 'pi-1'], 'only completions for lectures that still exist survive');

// The state the broken build left on the phone: the batch already claims the
// current dataset stamp and still carries the older plan's cards. Stamping
// without replacing the plan is what kept a 26-minute lecture on screen, so the
// content decides, not only the stamp.
const v18Stuck = {
  ...current,
  datasetVersion: 'board-v18-2026-12-14',
  lectures: current.lectures.map((l) => ({ ...l, id: l.id + 1000, timings: '0:00:00 to 0:26:31' })),
};
const stuck = {
  id: 'mhboard34',
  datasetStamp: datasetStamp(current),
  datasetVersion: current.datasetVersion,
  lectures: v18Stuck.lectures,
  planItems: v18Stuck.planItems,
  completions: {},
};
const healedStuck = reconcileDatasetChange(stuck, current);
assert.strictEqual(healedStuck.changed, true, 'a batch stamped as current but holding an older plan must still heal');
assert.deepStrictEqual(healedStuck.batch.lectures.map((l) => l.id), current.lectures.map((l) => l.id), 'the healed batch must carry the shipped lectures');
assert.ok(!JSON.stringify(healedStuck.batch.lectures).includes('0:26:31'), 'no sitting from the old plan may survive');
assert.strictEqual(reconcileDatasetChange(healedStuck.batch, current).changed, false, 'the healed batch is stable');

// The device state that shipped: the inbuilt plan plus three copies of it, all
// carrying the older plan, with a tick in one copy. After the heal there is one
// board batch, named for the current plan, holding that tick, and the other
// named plans are untouched.
const v18Like = {
  ...current,
  datasetVersion: 'board-v18-2026-12-14',
  lectures: current.lectures.map((l) => ({ ...l, id: l.id + 1000, timings: '0:00:00 to 0:26:31' })),
};
const otherPlans = {
  default: { id: 'default', name: 'JEE Master 2026', isInbuilt: true, lectures: current.lectures.map((l) => ({ ...l, id: l.id + 500 })), completions: {} },
  'mission-100-2027': { id: 'mission-100-2027', name: 'Mission 100 JEE 2027', isInbuilt: true, lectures: [], completions: {} },
  'mh-board-12th-dec-2026': { id: 'mh-board-12th-dec-2026', name: 'MH Board 12th (8 Dec - 25 Jan)', isInbuilt: true, lectures: [], completions: {} },
};
const copyOf = (id, name) => ({
  id, name, isInbuilt: false,
  lectures: v18Like.lectures,
  planItems: v18Like.planItems,
  settings: { ...current.settings },
  completions: {},
  createdAt: '2026-12-14',
});
const tickedCopy = copyOf('batch-1765000000001', 'MH Board 12th - 3-4 day plan (16 Dec - 28 Jan) (Copy)');
tickedCopy.completions = { [v18Like.lectures[3].id]: 'completed' };
tickedCopy.completionDates = { [v18Like.lectures[3].id]: '2026-12-14' };
const device = {
  ...otherPlans,
  'mh-board-34day-2026': {
    id: 'mh-board-34day-2026',
    name: 'MH Board 12th - 3-4 day plan (16 Dec - 28 Jan)',
    isInbuilt: true,
    lectures: v18Like.lectures,
    planItems: v18Like.planItems,
    completions: {},
    createdAt: '2026-12-08',
  },
  'batch-1765000000002': copyOf('batch-1765000000002', 'MH Board 12th - 3-4 day plan (16 Dec - 28 Jan) (Copy) (Copy)'),
  'batch-1765000000003': copyOf('batch-1765000000003', 'MH Board 12th - 3-4 day plan (16 Dec - 28 Jan) (Copy) (Copy) (Copy)'),
  'batch-1765000000001': tickedCopy,
};
const consolidated = consolidateBoardBatches(device, current);
assert.deepStrictEqual(Object.keys(consolidated.batches).sort(), ['default', 'mh-board-12th-dec-2026', 'mh-board-34day-2026', 'mission-100-2027'], 'exactly one board batch survives, next to the other plans');
assert.strictEqual(consolidated.report.merged, 3, 'three copies are folded in');
const survivor = consolidated.batches['mh-board-34day-2026'];
assert.strictEqual(survivor.lectures.length, current.lectures.length, 'the survivor carries the shipped plan');
assert.strictEqual(survivor.name, current.name, 'the survivor is named for the current plan range');
const carriedIds = Object.keys(survivor.completions);
assert.strictEqual(carriedIds.length, 1, 'the tick from the copy is carried over');
const carriedLecture = current.lectures.find((l) => String(l.id) === carriedIds[0]);
assert.strictEqual(carriedLecture.chapterName, v18Like.lectures[3].chapterName, 'the tick stays on the sitting it was earned on');
assert.strictEqual(survivor.completionDates[carriedIds[0]], '2026-12-14', 'its date comes with it');
assert.strictEqual(consolidated.batches['default'].lectures.length, current.lectures.length, 'the other named plans keep their lectures');
assert.strictEqual(consolidated.batches['default'].name, 'JEE Master 2026', 'the other named plans keep their names');

// A second pass with the same dataset changes nothing.
assert.strictEqual(reconcileDatasetChange(batch, current).changed, false, 'reconciling twice must be a no-op');

// Ticks follow the sitting, not the id. Build the case that broke on the phone:
// the same id numbers, reassigned to different sittings.
const rotated = {
  ...current,
  datasetVersion: 'board-v20-renumbered',
  lectures: current.lectures.map((l, i, all) => ({ ...l, id: all[(i + 1) % all.length].id })),
  planItems: current.planItems.map((p, i, all) => ({ ...p, id: all[(i + 1) % all.length].id })),
};
const before = current.lectures[0];              // sitting S under id 9001
const afterSameId = rotated.lectures.find((l) => l.id === before.id);
assert.notStrictEqual(afterSameId.chapterName + afterSameId.startSec, before.chapterName + before.startSec, 'the rotation must move a different sitting onto that id');

const ticked = {
  id: 'mhboard34',
  datasetStamp: datasetStamp(current),
  datasetVersion: current.datasetVersion,
  lectures: current.lectures,
  planItems: current.planItems,
  completions: { [before.id]: 'completed', 9002: 'completed' },
  todayAssignments: { date: TODAY, lectureIds: [before.id] },
};
const swap = reconcileDatasetChange(ticked, rotated);
assert.strictEqual(swap.changed, true);
const keptIds = Object.keys(swap.batch.completions).map(String);
const keptSittings = rotated.lectures
  .filter((l) => keptIds.includes(String(l.id)))
  .map((l) => `${l.chapterName}|${l.startSec}|${l.endSec}`);
const originalSittings = current.lectures
  .filter((l) => [before.id, 9002].map(String).includes(String(l.id)))
  .map((l) => `${l.chapterName}|${l.startSec}|${l.endSec}`);
assert.deepStrictEqual(keptSittings.sort(), originalSittings.sort(), 'a tick must stay on the sitting it was earned on');
assert.ok(!keptIds.includes(String(before.id)) || keptSittings.includes(originalSittings[0]), 'the old id must not carry a tick onto a different sitting');

// A tick on a sitting that no longer exists is dropped, not guessed.
const gone = { ...ticked, completions: { 99999: 'completed' } };
const goneSwap = reconcileDatasetChange(gone, rotated);
assert.deepStrictEqual(goneSwap.batch.completions, {}, 'a completion that matches nothing is dropped');
assert.strictEqual(goneSwap.dropped, 1);

// Recompute from the new dataset: every card sits on the day the dataset gives it.
const fresh = computeResolvedSchedule({
  lectures: current.lectures,
  completions: batch.completions,
  today: TODAY,
  offDays: current.settings.offDays,
  autoShift: false,
  adaptivePhases: false,
});
const doneIds = new Set(Object.keys(batch.completions));
const wrongDate = current.lectures.filter((l) => !doneIds.has(String(l.id)) && fresh.resolved[l.id] && fresh.resolved[l.id].resolvedDate !== l.newStudyDate);
assert.deepStrictEqual(wrongDate.map((l) => l.id), [], 'every resolved date must equal the dataset date');

// With the stale map gone and a plan that starts tomorrow, nothing is overdue.
const futureBacklog = Object.entries(fresh.resolved).filter(
  ([, r]) => r.resolvedDate >= TODAY && r.isBacklog,
);
assert.deepStrictEqual(futureBacklog, [], 'a fresh plan has nothing overdue on or after today');

// A re-flow must also cover every lecture exactly once.
const reflowed = computeResolvedSchedule({
  lectures: current.lectures,
  completions: batch.completions,
  today: TODAY,
  offDays: current.settings.offDays,
  autoShift: true,
  adaptivePhases: true,
});
const missing = current.lectures.filter((l) => !doneIds.has(String(l.id)) && !reflowed.resolved[l.id]);
assert.deepStrictEqual(missing.map((l) => l.id), [], 'every lecture is resolved exactly once');

console.log(`ok - stale map moved ${movedByStaleMap.length} cards, swap cleared it`);
console.log(`ok - ${current.lectures.length} lectures resolved on their dataset dates`);
