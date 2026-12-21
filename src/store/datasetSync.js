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
// ---------------------------------------------------------------------------
// Yalgaar batch. Its planner prints a date and a lecture number, never a
// video range, so the board sitting key (chapter + startSec + endSec) would
// collapse every lecture of a chapter into one sitting and carry ticks onto
// the wrong lecture. The Yalgaar key is the printed identity instead: chapter,
// lecture number, topic and the date the planner gives it. Ids are not part of
// it, so a re-cut that renumbers the plan still matches the same sittings.
export const YALGAAR_PLAN_BATCH_ID = 'yalgaar-hsc12-2027';

export const yalgaarSittingKey = (item) => {
  if (!item || !item.chapterName) return '';
  const date = item.newStudyDate || item.originalDate || '';
  if (item.kind === 'lecture') {
    return `lecture|${item.chapterName}|${item.lectureNumber ?? ''}|${item.topic || ''}|${date}`;
  }
  return `${item.kind || 'practice'}|${item.chapterName}|${date}`;
};

// The board signature reads id|startSec|endSec|chapter|kind, which cannot see a
// Yalgaar date or topic change (it has no video range, and ids may survive a
// re-cut). This one hashes the sittings themselves, so a planner that moves a
// lecture to another date still counts as new data even if nobody bumps the
// version.
export const yalgaarContentSignature = (dataset) => {
  if (!dataset || !Array.isArray(dataset.lectures)) return '';
  const parts = dataset.lectures
    .map((l) => `${l.id}|${yalgaarSittingKey(l)}|${l.slot ?? ''}|${l.subject ?? ''}`)
    .sort();
  return `${parts.length}:${contentHash(parts.join(';'))}`;
};

const yalgaarIdsBySitting = (lectures = []) => {
  const map = new Map();
  lectures.forEach((lecture) => {
    const key = yalgaarSittingKey(lecture);
    if (key) map.set(key, String(lecture.id));
  });
  return map;
};

const yalgaarSittingById = (lectures = []) => {
  const map = new Map();
  lectures.forEach((lecture) => {
    const key = yalgaarSittingKey(lecture);
    if (key) map.set(String(lecture.id), key);
  });
  return map;
};

// A planner re-cut can re-case a chapter ("Halogen Derivatives" becomes
// "halogen derivatives") without touching the lecture. That is the same
// sitting, so ticks must not fall off it: the exact key is tried first, then
// this case- and space-insensitive one, used only when it is unambiguous on
// both sides.
const normaliseSittingKey = (key) => String(key || '').toLowerCase().replace(/[,\s]+/g, ' ').trim();

const yalgaarSittingByNormalisedKey = (lectures = []) => {
  const map = new Map();
  const ambiguous = new Set();
  lectures.forEach((lecture) => {
    const key = yalgaarSittingKey(lecture);
    if (!key) return;
    const normalised = normaliseSittingKey(key);
    if (map.has(normalised)) ambiguous.add(normalised);
    else map.set(normalised, String(lecture.id));
  });
  ambiguous.forEach((key) => map.delete(key));
  return map;
};

const yalgaarNormalisedKeyById = (lectures = []) => {
  const map = new Map();
  lectures.forEach((lecture) => {
    const key = yalgaarSittingKey(lecture);
    if (key) map.set(String(lecture.id), normaliseSittingKey(key));
  });
  return map;
};

export const rekeyYalgaarCompletions = (batch, builtIn) => {
  const oldLectures = batch.lectures || [];
  const newLectures = builtIn.lectures || [];
  const oldSitting = yalgaarSittingById(oldLectures);
  const newId = yalgaarIdsBySitting(newLectures);
  const oldNormalised = yalgaarNormalisedKeyById(oldLectures);
  const newIdNormalised = yalgaarSittingByNormalisedKey(newLectures);
  const mapId = (id) => {
    const key = oldSitting.get(String(id));
    const exact = key ? newId.get(key) : undefined;
    if (exact) return exact;
    const normalised = oldNormalised.get(String(id));
    return normalised ? newIdNormalised.get(normalised) : undefined;
  };
  const kept = {};
  const keptDates = {};
  let dropped = 0;
  Object.entries(batch.completions || {}).forEach(([id, value]) => {
    const mapped = mapId(id);
    if (!mapped) { dropped += 1; return; }
    kept[mapped] = value;
  });
  Object.entries(batch.completionDates || {}).forEach(([id, date]) => {
    const mapped = mapId(id);
    if (mapped) keptDates[mapped] = date;
  });
  return { completions: kept, completionDates: keptDates, dropped };
};

// Replacing the Yalgaar plan: ticks follow the sitting they were earned on,
// anything whose sitting is gone is dropped, and the plan's own dates and
// holidays come from the shipped dataset. Everything else the student chose
// (auto-shift, chapter order, manual overrides) is left alone.
export const reconcileYalgaarDatasetChange = (batch, builtIn, builtInBatch) => {
  if (!batch || !builtIn || !Array.isArray(builtIn.lectures)) {
    return { batch, changed: false, dropped: 0, stamp: '' };
  }
  const stamp = datasetStamp(builtIn);
  const signature = yalgaarContentSignature(builtIn);
  if (batch.datasetVersion === builtIn.datasetVersion
      && batch.datasetStamp === stamp
      && batch.contentSignature === signature) {
    return { batch, changed: false, dropped: 0, stamp };
  }
  const { completions, completionDates, dropped } = rekeyYalgaarCompletions(batch, builtIn);
  const shipped = (builtInBatch && builtInBatch.settings) || {};
  // The plan's name carries its date range, so a re-cut renames it - unless the
  // student renamed the batch himself, in which case his name stays.
  const nameIsGenerated = !batch.name || /^yalgaar hsc 12th/i.test(batch.name);
  const nextName = nameIsGenerated && builtIn.name ? builtIn.name : batch.name;
  const next = {
    ...batch,
    name: nextName,
    datasetVersion: builtIn.datasetVersion,
    datasetStamp: stamp,
    contentSignature: signature,
    lectures: builtIn.lectures.map((lecture) => ({ ...lecture })),
    dashboard: { ...((builtInBatch && builtInBatch.dashboard) || batch.dashboard || {}), title: nextName },
    chapterProgress: (builtInBatch && builtInBatch.chapterProgress) || batch.chapterProgress,
    completions,
    completionDates,
    settings: {
      ...(batch.settings || {}),
      // The plan's own range and holidays belong to the plan, not to the user.
      startDate: shipped.startDate ?? batch.settings?.startDate,
      offDays: Array.isArray(shipped.offDays) ? shipped.offDays : batch.settings?.offDays,
    },
    // Anything derived from the old plan goes, for the same reason the board
    // reconcile drops it: a resolution for an id that still exists is the
    // dangerous case.
    todayAssignments: null,
    resolved: undefined,
    dayMap: undefined,
    backlogList: undefined,
    missedDates: undefined,
  };
  return { batch: next, changed: true, dropped, stamp };
};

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
