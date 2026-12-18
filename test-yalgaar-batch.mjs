// test-yalgaar-batch.mjs
// The Yalgaar batch is built only from the four Yalgaar lecture-planner PDFs
// (Chemistry, Physics, Maths, English). This checks the shipped dataset holds
// every lecture those PDFs list, nothing invented, and that it is registered as
// an inbuilt batch the app can switch to.
import assert from 'node:assert';
import yalgaarDataset from './src/data/yalgaarDataset.json' with { type: 'json' };
import { YALGAAR_BATCH_ID } from './src/store/useStore.js';

const lectures = yalgaarDataset.lectures;
const perSubject = lectures.reduce((acc, l) => {
  acc[l.subject] = (acc[l.subject] || 0) + 1;
  return acc;
}, {});

console.log('Testing the Yalgaar batch dataset...');

assert.strictEqual(YALGAAR_BATCH_ID, 'yalgaar-hsc12-2027', 'batch id');
assert.strictEqual(lectures.length, 120, 'every lecture in the four planners');
assert.deepStrictEqual(perSubject, {
  Physics: 30,
  Chemistry: 31,
  Mathematics: 37,
  English: 22,
}, 'lecture counts per subject');

const ids = new Set(lectures.map((l) => l.id));
assert.strictEqual(ids.size, lectures.length, 'lecture ids are unique');

const dates = lectures.map((l) => l.newStudyDate).sort();
assert.strictEqual(dates[0], yalgaarDataset.settings.startDate, 'first lecture on the start date');
assert.strictEqual(dates[dates.length - 1], yalgaarDataset.settings.endDate, 'last lecture on the end date');

const offDays = new Set(yalgaarDataset.settings.offDays);
lectures.forEach((l) => {
  assert.ok(!offDays.has(l.newStudyDate), `no lecture on an off day (${l.newStudyDate})`);
  assert.ok(l.chapterName && l.chapterName.trim(), `chapter on ${l.id}`);
  assert.ok(l.topic && l.topic.trim(), `topic on ${l.id}`);
  assert.ok(l.facultyName && l.facultyName.trim(), `faculty on ${l.id}`);
  assert.ok(l.subject !== 'Biology', 'no subject outside the planners');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(l.newStudyDate), `date shape on ${l.id}`);
  assert.ok(l.lectureNumber >= 1, `lecture number on ${l.id}`);
});

// No chapter is repeated with a different name (one spelling per chapter).
const chapters = new Set(lectures.map((l) => `${l.subject}|${l.chapterName}`));
assert.strictEqual(chapters.size, 70, 'chapter count: Physics 16 + Chemistry 17 + Maths 15 + English 22');

// No chapter name is shared by two subjects: the app groups chapters by name,
// so a shared name would merge two subjects into one chapter card.
const byName = new Map();
lectures.forEach((l) => {
  const seen = byName.get(l.chapterName) || new Set();
  seen.add(l.subject);
  byName.set(l.chapterName, seen);
});
[...byName.entries()].forEach(([name, subjects]) => {
  assert.strictEqual(subjects.size, 1, `chapter "${name}" belongs to one subject only`);
});

// Every lecture sits on a day the planners actually use, and no day is invented.
const dayCounts = lectures.reduce((acc, l) => {
  acc[l.newStudyDate] = (acc[l.newStudyDate] || 0) + 1;
  return acc;
}, {});
assert.strictEqual(Object.keys(dayCounts).length, 39, '39 teaching days in the planners');
assert.strictEqual(Math.max(...Object.values(dayCounts)), 5, 'the busiest day (29 Jan) carries 5 lectures');

console.log(`ok - ${lectures.length} lectures across ${Object.keys(dayCounts).length} days, ${chapters.size} chapters`);
console.log('YALGAAR BATCH TESTS PASSED ✅');
