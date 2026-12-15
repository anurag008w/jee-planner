// A dataset change must never leave an old resolution behind.
//
// Lecture ids stay stable across dataset versions (9001...), so a resolved map
// built against an older plan keeps applying to the new one: it re-dates cards,
// hides them from the day the dataset put them on, and can mark a future day
// overdue. The built-in dataset is the source of truth, so when its stamp moves
// we throw away everything derived from the old plan, keep only completions that
// still point at a lecture that exists, and let the schedule recompute.

export const lectureIdHash = (lectures = []) => {
  const ids = lectures.map((lecture) => String(lecture.id)).sort();
  let hash = 0;
  for (const id of ids) {
    for (let i = 0; i < id.length; i += 1) {
      hash = (hash * 31 + id.charCodeAt(i)) % 2147483647;
    }
    hash = (hash * 31 + 7) % 2147483647;
  }
  return `${ids.length}-${hash}`;
};

export const datasetStamp = (dataset) => {
  if (!dataset || !Array.isArray(dataset.lectures)) return '';
  return `${dataset.datasetVersion || 'unversioned'}:${lectureIdHash(dataset.lectures)}`;
};

export const reconcileDatasetChange = (batch, builtIn) => {
  if (!batch || !builtIn || !Array.isArray(builtIn.lectures)) {
    return { batch, changed: false, stamp: '' };
  }
  const stamp = datasetStamp(builtIn);
  if (batch.datasetStamp === stamp) return { batch, changed: false, stamp };

  const ids = new Set([
    ...builtIn.lectures.map((lecture) => String(lecture.id)),
    ...(builtIn.planItems || []).map((item) => String(item.id)),
  ]);
  const completions = {};
  Object.entries(batch.completions || {}).forEach(([id, value]) => {
    if (ids.has(String(id))) completions[id] = value;
  });

  const next = {
    ...batch,
    datasetVersion: builtIn.datasetVersion,
    datasetStamp: stamp,
    completions,
    // Anything derived from the old plan goes: a resolution for an id that is
    // still in the dataset is the dangerous case, so the whole map is dropped
    // rather than filtered.
    todayAssignments: null,
    resolved: undefined,
    dayMap: undefined,
    backlogList: undefined,
    missedDates: undefined,
  };
  return { batch: next, changed: true, stamp };
};
