// ---------------------------------------------------------------------------
// extras.js — the non-lecture items on the plan: the Sunday mock paper and the
// next-morning revision block.
//
// These are deliberately NOT lectures: they are not in the batch JSON, they do
// not count toward lecture totals, progress, pace or the backlog. They are
// derived from the resolved day map so they always sit on the right date even
// when lectures shift.
//
//   buildExtras(dayMap, settings) -> { byDate: { 'YYYY-MM-DD': [item] }, mockDates }
//
// item = { id, kind: 'mock' | 'revision', title, detail }
// ---------------------------------------------------------------------------

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function buildExtras(dayMap, settings) {
  const byDate = {};
  const map = dayMap || {};
  const studyDates = Object.keys(map).sort();
  if (!studyDates.length) return { byDate, mockDates: [] };

  const add = (date, item) => {
    if (!byDate[date]) byDate[date] = [];
    byDate[date].push(item);
  };

  const chaptersOn = (date) => {
    const out = [];
    (map[date] || []).forEach((l) => {
      if (l.chapterName && !out.includes(l.chapterName)) out.push(l.chapterName);
    });
    return out;
  };

  const first = studyDates[0];
  const last = studyDates[studyDates.length - 1];

  // Revision block: the 7:30-9:00 morning slot on each study day, covering the
  // chapters taught on the previous study day.
  const revisionOn = settings && settings.revisionSlot === false ? false : true;
  if (revisionOn) {
    studyDates.forEach((date, i) => {
      if (i === 0) return;
      const prev = studyDates[i - 1];
      const chapters = chaptersOn(prev);
      if (!chapters.length) return;
      add(date, {
        id: `rev-${date}`,
        kind: 'revision',
        title: 'Morning revision 7:30-9:00',
        detail: `Recall yesterday's chapters from memory: ${chapters.join(' · ')}. No notes first, then check.`,
      });
    });
  }

  // Sunday mock papers: one every Sunday inside the span of the plan.
  const mockDates = [];
  const cursor = new Date(`${first}T00:00:00`);
  const end = new Date(`${last}T00:00:00`);
  while (cursor <= end) {
    if (cursor.getDay() === 0) mockDates.push(iso(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  const chaptersSoFar = (date) => {
    const seen = [];
    studyDates.forEach((d) => {
      if (d >= date) return;
      chaptersOn(d).forEach((c) => { if (!seen.includes(c)) seen.push(c); });
    });
    return seen;
  };

  mockDates.forEach((date, i) => {
    const covered = chaptersSoFar(date).length;
    add(date, {
      id: `mock-${date}`,
      kind: 'mock',
      title: `Sunday mock test ${i + 1}`,
      detail: covered
        ? `Full-pattern paper, 3 hours, no notes: Physics, Chemistry, Mathematics. Covers the ${covered} chapter${covered > 1 ? 's' : ''} closed so far.`
        : 'Full-pattern paper, 3 hours, no notes: Physics, Chemistry, Mathematics.',
    });
  });

  return { byDate, mockDates };
}

export default buildExtras;
