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
import { reconcileDatasetChange, datasetStamp } from './src/store/datasetSync.js';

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

// A second pass with the same dataset changes nothing.
assert.strictEqual(reconcileDatasetChange(batch, current).changed, false, 'reconciling twice must be a no-op');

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
