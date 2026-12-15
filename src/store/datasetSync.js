// A dataset change must never leave an old resolution behind, and it must never
// carry a tick onto a different sitting.
//
// Lecture ids are stable numbers but they are not stable identities: a re-cut
// plan renumbers them, so the same id can mean a different chapter. A completion
// therefore belongs to the sitting it was earned on - chapter name plus start and
// end seconds for a lecture, chapter name plus kind for a practice, textbook or
// revision block - and is dropped when that sitting no longer exists.

export const sittingKey = (item) => {
  if (!item || !item.chapterName) return '';
  if (item.kind === 'lecture') {
    return `lecture|${item.chapterName}|${item.startSec}|${item.endSec}`;
  }
  return `${item.kind || 'practice'}|${item.chapterName}`;
};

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

const idsBySitting = (lectures = [], planItems = []) => {
  const map = new Map();
  lectures.forEach((lecture) => map.set(sittingKey(lecture), String(lecture.id)));
  (planItems || []).forEach((item) => map.set(sittingKey(item), String(item.id)));
  return map;
};

const sittingById = (lectures = [], planItems = []) => {
  const map = new Map();
  lectures.forEach((lecture) => map.set(String(lecture.id), sittingKey(lecture)));
  (planItems || []).forEach((item) => map.set(String(item.id), sittingKey(item)));
  return map;
};

export const rekeyCompletions = (batch, builtIn) => {
  const oldSitting = sittingById(batch.lectures || [], batch.planItems || []);
  const newId = idsBySitting(builtIn.lectures || [], builtIn.planItems || []);
  const kept = {};
  let dropped = 0;
  Object.entries(batch.completions || {}).forEach(([id, value]) => {
    const key = oldSitting.get(String(id));
    const mapped = key ? newId.get(key) : undefined;
    if (!mapped) { dropped += 1; return; }
    kept[mapped] = value;
  });
  return { completions: kept, dropped };
};

export const reconcileDatasetChange = (batch, builtIn) => {
  if (!batch || !builtIn || !Array.isArray(builtIn.lectures)) {
    return { batch, changed: false, stamp: '', dropped: 0 };
  }
  const stamp = datasetStamp(builtIn);
  if (batch.datasetStamp === stamp) return { batch, changed: false, stamp, dropped: 0 };

  const { completions, dropped } = rekeyCompletions(batch, builtIn);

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
  return { batch: next, changed: true, stamp, dropped };
};
