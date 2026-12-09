// Adaptive plan: detectors and plan adjustments derived from data the app
// already records (lecture completion dates, routine block marks, the
// schedule engine's plan). Everything here is pure: no store writes. The
// Routine page renders what these functions return; Settings toggles gate
// each behavior. Backlog-first engine and existing data are never touched.

import { logStatus } from './routine.js';

export const DEFAULT_ADAPTIVE = {
  enabled: true,          // master switch; OFF disables every behavior below
  rescueDay: true,        // after 2+ no-study days, today shrinks to a comeback plan
  practiceAutoSize: true, // practice block shrinks after missed days, grows back
  honestPacing: true,     // day view shows the pace he actually manages
  timelineLearning: true, // learns his real start time and suggests it
  sundayRoutine: true,    // Sunday gets its own shorter revision+practice template
};

const toDateStr = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

// Walk backwards from yesterday counting consecutive study-eligible days
// (not off days) with zero lectures completed and zero blocks done.
function countInactiveDays(completionDates, routineLog, offDays, today) {
  const off = new Set(offDays || []);
  const doneDates = new Set(Object.values(completionDates || {}).filter(Boolean));
  let count = 0;
  let cursor = addDays(today, -1);
  for (let i = 0; i < 30; i++) {
    if (off.has(cursor)) { cursor = addDays(cursor, -1); continue; }
    const dayLog = (routineLog || {})[cursor] || {};
    const blocksDone = Object.values(dayLog).some((v) => logStatus(v) === 'done');
    if (doneDates.has(cursor) || blocksDone) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

// Consecutive recent days where a practice block existed but was not done.
// Days without any practice block in the routine are skipped.
function countPracticeMissed(routine, routineLog, offDays, today) {
  const practiceIds = (routine?.blocks || []).filter((b) => b.type === 'practice').map((b) => b.id);
  if (!practiceIds.length) return { missed: 0, hasPracticeBlock: false };
  const off = new Set(offDays || []);
  let missed = 0;
  let cursor = addDays(today, -1);
  for (let i = 0; i < 14; i++) {
    if (off.has(cursor)) { cursor = addDays(cursor, -1); continue; }
    const dayLog = (routineLog || {})[cursor] || {};
    const done = practiceIds.some((id) => logStatus(dayLog[id]) === 'done');
    if (done) break;
    missed += 1;
    cursor = addDays(cursor, -1);
  }
  return { missed, hasPracticeBlock: true };
}

// Median time-of-day (minutes) of the day's first "done" block mark,
// over recent days. Needs 3+ samples to be trusted.
function learnStartTime(routineLog, today) {
  const samples = [];
  for (let i = 1; i <= 10; i++) {
    const date = addDays(today, -i);
    const dayLog = (routineLog || {})[date] || {};
    const times = Object.values(dayLog)
      .filter((v) => logStatus(v) === 'done' && v && typeof v === 'object' && v.at)
      .map((v) => {
        const d = new Date(v.at);
        return d.getHours() * 60 + d.getMinutes();
      })
      .filter((m) => !isNaN(m));
    if (times.length) samples.push(Math.min(...times));
  }
  if (samples.length < 3) return null;
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)];
}

// Lectures completed per study-eligible day over the last 14 days.
function averagePace(completionDates, offDays, today) {
  const off = new Set(offDays || []);
  const doneDates = Object.values(completionDates || {}).filter(Boolean);
  let days = 0;
  let done = 0;
  for (let i = 1; i <= 14; i++) {
    const date = addDays(today, -i);
    if (off.has(date)) continue;
    days += 1;
    done += doneDates.filter((d) => d === date).length;
  }
  return days > 0 ? done / days : 0;
}

export function analyzeBehavior({ routine, routineLog, completionDates, settings, today }) {
  const offDays = (settings && settings.offDays) || [];
  const practice = countPracticeMissed(routine, routineLog, offDays, today);
  return {
    inactiveDays: countInactiveDays(completionDates, routineLog, offDays, today),
    practiceMissedDays: practice.missed,
    hasPracticeBlock: practice.hasPracticeBlock,
    learnedStartMin: learnStartTime(routineLog, today),
    avgPerDay: averagePace(completionDates, offDays, today),
  };
}

// Practice block length ladder: two consecutive missed days step down,
// two consecutive done days step back up. Deterministic from the log, so
// toggling the feature never leaves stale state.
const PRACTICE_LADDER = [60, 45, 30, 20];

export function practiceMinutes(routine, routineLog, offDays, today) {
  const practiceIds = (routine?.blocks || []).filter((b) => b.type === 'practice').map((b) => b.id);
  if (!practiceIds.length) return 45;
  const off = new Set(offDays || []);
  const outcomes = [];
  for (let i = 14; i >= 1; i--) {
    const date = addDays(today, -i);
    if (off.has(date)) continue;
    const dayLog = (routineLog || {})[date] || {};
    outcomes.push(practiceIds.some((id) => logStatus(dayLog[id]) === 'done'));
  }
  let level = 1; // start at 45
  let streak = 0;
  for (const done of outcomes) {
    if (done) {
      streak = streak > 0 ? streak + 1 : 1;
      if (streak >= 2) { level = Math.max(0, level - 1); streak = 0; }
    } else {
      streak = streak < 0 ? streak - 1 : -1;
      if (streak <= -2) { level = Math.min(PRACTICE_LADDER.length - 1, level + 1); streak = 0; }
    }
  }
  return PRACTICE_LADDER[level];
}

// Honest finish date from his real pace: remaining lectures divided by the
// pace he has actually kept, skipping off days.
export function honestFinishDate(remaining, avgPerDay, offDays, today) {
  if (!remaining || remaining <= 0) return null;
  if (!avgPerDay || avgPerDay <= 0) return null;
  const off = new Set(offDays || []);
  let toGo = remaining;
  let cursor = today;
  let guard = 0;
  while (toGo > 0 && guard < 720) {
    if (!off.has(cursor)) toGo -= avgPerDay;
    if (toGo <= 0) return cursor;
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return null;
}
