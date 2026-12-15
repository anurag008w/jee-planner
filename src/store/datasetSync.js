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

const contentHash = (text) => {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) % 2147483647;
  }
  return hash;
};

// The identity of a plan, not only of its ids: a re-cut can keep every id and
// still move a sitting, so the content decides as well as the stamp.
export const contentSignature = (dataset) => {
  if (!dataset || !Array.isArray(dataset.lectures)) return '';
  const parts = dataset.lectures
    .map((l) => `${l.id}|${l.startSec ?? ''}|${l.endSec ?? ''}|${l.chapterName ?? ''}|${l.kind ?? ''}`)
    .sort();
  return `${parts.length}:${contentHash(parts.join(';'))}`;
};

// The inbuilt board plan's batch id, kept as a literal so this module never
// imports the store it is used from.
export const BOARD_PLAN_BATCH_ID = 'mh-board-34day-2026';

// Every batch that carries the board plan: the inbuilt one, a duplicate of it,
// or an import of it. Copies are identified by the plan items only this dataset
// has, so the other inbuilt plans are never touched.
export const isBoardFamilyBatch = (batch) =>
  !!batch &&
  (batch.id === BOARD_PLAN_BATCH_ID ||
    String(batch.datasetVersion || '').startsWith('board-') ||
    (Array.isArray(batch.planItems) && batch.planItems.length > 0));

export const reconcileDatasetChange = (batch, builtIn, builtInBatch) => {
  if (!batch || !builtIn || !Array.isArray(builtIn.lectures)) {
    return { batch, changed: false, stamp: '', dropped: 0 };
  }
  const stamp = datasetStamp(builtIn);
  const signature = contentSignature(builtIn);
  if (batch.datasetStamp === stamp && batch.contentSignature === signature) {
    return { batch, changed: false, stamp, dropped: 0 };
  }

  const { completions, dropped } = rekeyCompletions(batch, builtIn);

  const next = {
    ...batch,
    datasetVersion: builtIn.datasetVersion,
    datasetStamp: stamp,
    contentSignature: signature,
    // The plan itself comes from the shipped dataset. Stamping a batch without
    // replacing its lectures is what left a phone on the new build drawing a
    // 26-minute lecture: the batch said v19 and still held v18's cards.
    lectures: builtIn.lectures,
    planItems: builtIn.planItems,
    chapters: builtIn.chapters,
    dashboard: (builtInBatch && builtInBatch.dashboard) || batch.dashboard,
    chapterProgress: (builtInBatch && builtInBatch.chapterProgress) || batch.chapterProgress,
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

// A stored name that still describes the old plan range, or a copy suffix, is
// replaced by the shipped plan's name. A name the user chose is left alone.
const isGeneratedPlanName = (name) =>
  !name || /mh board 12th/i.test(name) || /\(copy\)/i.test(name) || /3-4 day plan/i.test(name);

// One plan, one batch. Duplicate copies of the board plan are folded into the
// batch that keeps the plan, their ticks carried onto the sitting they were
// earned on, and the copies themselves dropped. Everything else is untouched.
export const consolidateBoardBatches = (batches, builtIn, builtInBatch) => {
  const map = batches || {};
  const family = Object.values(map).filter(isBoardFamilyBatch);
  const report = { survivorId: null, removed: [], carried: 0, renamed: false, merged: 0 };
  if (!family.length) return { batches: map, survivorId: null, report };

  const survivor =
    family.find((b) => b.id === BOARD_PLAN_BATCH_ID) ||
    family.find((b) => b.isInbuilt) ||
    family[0];

  const healed = reconcileDatasetChange(survivor, builtIn, builtInBatch).batch;
  const completions = { ...(healed.completions || {}) };
  const completionDates = { ...(healed.completionDates || {}) };
  const next = { ...map };

  family.forEach((batch) => {
    if (batch.id === survivor.id) return;
    const rekeyed = rekeyCompletions(batch, builtIn);
    let carried = 0;
    Object.entries(rekeyed.completions || {}).forEach(([id, value]) => {
      if (!(id in completions)) {
        completions[id] = value;
        carried += 1;
      }
    });
    const oldSitting = sittingById(batch.lectures || [], batch.planItems || []);
    const newId = idsBySitting(builtIn.lectures || [], builtIn.planItems || []);
    Object.entries(batch.completionDates || {}).forEach(([id, date]) => {
      const key = oldSitting.get(String(id));
      const mapped = key ? newId.get(key) : undefined;
      if (mapped && !completionDates[mapped]) completionDates[mapped] = date;
    });
    report.removed.push({
      id: batch.id,
      name: batch.name || '',
      createdAt: batch.createdAt || '',
      completions: Object.keys(batch.completions || {}).length,
      carried,
      dropped: rekeyed.dropped || 0,
    });
    report.carried += carried;
    report.merged += 1;
    delete next[batch.id];
  });

  const name = isGeneratedPlanName(healed.name) && builtIn.name ? builtIn.name : healed.name;
  report.renamed = !!name && name !== healed.name;
  next[healed.id] = {
    ...healed,
    name,
    dashboard: { ...(healed.dashboard || {}), title: name },
    completions,
    completionDates,
  };
  report.survivorId = healed.id;
  return { batches: next, survivorId: healed.id, report };
};
