// Pace math shared by the Routine and Statistics pages.
// Everything derives from data the planner already tracks: lecture plan dates,
// completions, the schedule engine's backlog list, and the batch's off days.

const toDateStr = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function computePace(lectures, completions, schedule, settings) {
  const today = (schedule && schedule.today) || toDateStr(new Date());
  const total = lectures.length;
  const done = Object.values(completions).filter((v) => v === 'completed').length;
  const remaining = Math.max(0, total - done);
  const backlog = ((schedule && schedule.backlogList) || []).length;

  const planDates = [...new Set(lectures.map((l) => l.newStudyDate).filter(Boolean))].sort();
  const planStart = planDates[0] || today;
  const planEnd = planDates[planDates.length - 1] || today;
  const off = new Set((settings && settings.offDays) || []);

  const countStudyDays = (from, to) => {
    if (from > to) return 0;
    let n = 0;
    const d = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    while (d <= end) {
      if (!off.has(toDateStr(d))) n += 1;
      d.setDate(d.getDate() + 1);
    }
    return n;
  };

  const daysLeft = countStudyDays(today, planEnd);
  const elapsedEnd = today < planEnd ? today : planEnd;
  const daysElapsed = countStudyDays(planStart, elapsedEnd);
  const requiredPace = daysLeft > 0 ? remaining / daysLeft : 0;
  const currentPace = daysElapsed > 0 ? done / daysElapsed : 0;
  const onTrack = remaining === 0 || (daysLeft > 0 && requiredPace <= Math.max(currentPace, 0.01) * 1.05);

  return {
    today, total, done, remaining, backlog,
    planStart, planEnd, daysLeft, daysElapsed,
    requiredPace, currentPace, onTrack,
    projected: (schedule && schedule.estimatedEndDate) || '',
  };
}
