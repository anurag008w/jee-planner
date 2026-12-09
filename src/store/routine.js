// Daily routine template + helpers.
// The routine is device-local: a list of time blocks anchored to a wake-up time.
// Blocks flow one after another from the wake-up time; a block can also be
// pinned to a fixed clock time. Study blocks can point at a lecture slot so
// today's plan shows inside the block.

export const ROUTINE_TYPES = [
  { id: 'morning', label: 'Morning' },
  { id: 'study', label: 'Study' },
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
    { id: 'evening-break', label: 'Evening break / walk', type: 'break', minutes: 45 },
    { id: 'revision', label: 'Revision & backlog catch-up', type: 'revision', minutes: 90 },
    { id: 'dinner', label: 'Dinner', type: 'meal', minutes: 45 },
    { id: 'free', label: 'Free time / chill', type: 'free', minutes: 60 },
    { id: 'sleep', label: 'Wind down & plan tomorrow', type: 'sleep', minutes: 20 },
  ],
};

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

// Resolve each block to a clock range. A pinned block starts at its pinned
// time; every other block starts where the previous one ended.
export function buildTimeline(routine) {
  const blocks = routine && routine.blocks && routine.blocks.length
    ? routine.blocks
    : DEFAULT_ROUTINE.blocks;
  let cursor = timeToMinutes(routine && routine.wakeTime ? routine.wakeTime : DEFAULT_ROUTINE.wakeTime);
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
