import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import dataset from '../data/dataset.json' with { type: 'json' };
import mission100Dataset from '../data/mission100Dataset.json' with { type: 'json' };
import mhBoardDataset from '../data/mhBoardDataset.json' with { type: 'json' };
import mhBoard34Dataset from '../data/mhBoard34Dataset.json' with { type: 'json' };
import yalgaarDataset from '../data/yalgaarDataset.json' with { type: 'json' };
import { computeResolvedSchedule, getSundaysBetween, getSaturdaysBetween, COMMON_HOLIDAYS } from './scheduleEngine.js';
import { getToday, detectChapterClass } from '../utils/helpers.js';
import { datasetStamp, reconcileDatasetChange, reconcileYalgaarDatasetChange, consolidateBoardBatches, isBoardFamilyBatch } from './datasetSync.js';
import { DEFAULT_ROUTINE, DEFAULT_SUNDAY_ROUTINE, buildRoutineForHours, buildSundayRoutineForHours, enrichRoutine, removeAutoClassBlock, rebuildAroundLectures } from './routine.js';
import { DEFAULT_ADAPTIVE } from './adaptive.js';
import { shiftLecturesToStartDate, shiftSundayOffDays, getNextStudyDate } from './scheduleDateUtils.js';
import {
  buildLecturesWithExtras,
  compareLectureIds,
  getExtraLectureSeriesKey,
  normalizeExtraLectureCounts,
  pruneExtraCompletions,
} from './extraLectures.js';

const seriesKey = getExtraLectureSeriesKey;

// Every batch must end up with a complete settings object. Imported batches and
// older synced data can carry a partial one (for example { startDate, holidays }),
// which used to blank the whole app on switch or add.
export function normalizeBatchSettings(raw, startDate, endDate) {
  const defaults = getDefaultBatchSettings(startDate, endDate);
  const given = raw && typeof raw === 'object' ? raw : {};
  const offDays = Array.isArray(given.offDays) ? given.offDays : defaults.offDays;
  return {
    ...defaults,
    ...given,
    offDays: Array.isArray(offDays) ? offDays : [],
    startDate: given.startDate || defaults.startDate,
    autoShift: given.autoShift !== undefined ? given.autoShift : defaults.autoShift,
    adaptivePhases:
      given.adaptivePhases !== undefined ? given.adaptivePhases : defaults.adaptivePhases,
    chapterPhases: given.chapterPhases && typeof given.chapterPhases === 'object' ? given.chapterPhases : {},
    chapterOrder: given.chapterOrder && typeof given.chapterOrder === 'object' ? given.chapterOrder : {},
    manualOverrides:
      given.manualOverrides && typeof given.manualOverrides === 'object' ? given.manualOverrides : {},
  };
}

function parseLocalDate(dateStr) {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return new Date(dateStr.getTime());
  const parts = String(dateStr).split('T')[0].split('-').map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
  }
  return new Date(dateStr);
}

export function getBatchOriginalDates(lectures) {
  if (!lectures || !lectures.length) {
    return { startDate: '2026-09-11', endDate: '2026-12-25' };
  }
  const dates = [...new Set(lectures.map((l) => l.newStudyDate))].filter(Boolean).sort();
  return {
    startDate: dates[0] || '2026-09-11',
    endDate: dates[dates.length - 1] || '2026-12-25',
  };
}

export function getDefaultBatchSettings(startDate, endDate) {
  const defaultSundays = getSundaysBetween(startDate, endDate);
  const commonHolidays = COMMON_HOLIDAYS.map((h) => h.date).filter(
    (d) => d >= startDate && d <= endDate
  );
  const defaultOffDays = [...new Set([...defaultSundays, ...commonHolidays])].sort();
  return {
    offDays: defaultOffDays,
    startDate,
    previewDate: '',
    autoShift: true,
    adaptivePhases: true,
    dailyCap: null,
    phaseRanges: null,
    chapterPhases: {},
    chapterOrder: {},
    manualOverrides: {},
  };
}

export function deriveDashboard(name, lectures) {
  const { startDate, endDate } = getBatchOriginalDates(lectures);
  const physicsLectures = lectures.filter((l) => l.subject === 'Physics').length;
  const mathematicsLectures = lectures.filter((l) => l.subject === 'Mathematics').length;
  const chemistryLectures = lectures.filter((l) => l.subject === 'Chemistry').length;
  const physicalChemistryLectures = lectures.filter(
    (l) => l.chemistryBranch === 'Physical Chemistry'
  ).length;
  const organicChemistryLectures = lectures.filter(
    (l) => l.chemistryBranch === 'Organic Chemistry'
  ).length;
  const inorganicChemistryLectures = lectures.filter(
    (l) => l.chemistryBranch === 'Inorganic Chemistry'
  ).length;

  return {
    title: name || 'JEE Study Planner',
    startDate,
    endDate,
    totalLectures: lectures.length,
    physicsLectures,
    mathematicsLectures,
    chemistryLectures,
    physicalChemistryLectures,
    organicChemistryLectures,
    inorganicChemistryLectures,
    phases: [
      { phase: 'Phase 1', lecturesPerDay: 2 },
      { phase: 'Phase 2', lecturesPerDay: 3 },
      { phase: 'Phase 3', lecturesPerDay: 4 },
      { phase: 'Phase 4', lecturesPerDay: 5 },
    ],
  };
}

export function deriveChapterProgress(lectures) {
  const chaptersMap = new Map();
  lectures.forEach((l) => {
    if (!l.chapterName) return;
    const rawClass = l.class || l.standard || l.grade || l.classLevel || '';
    const classLevel = detectChapterClass(l.chapterName, rawClass);
    if (!chaptersMap.has(l.chapterName)) {
      chaptersMap.set(l.chapterName, {
        chapter: l.chapterName,
        subject: l.subject,
        chemistryBranch: l.chemistryBranch || l.branch || '',
        classLevel,
        totalLectures: 0,
        startDate: l.newStudyDate,
        endDate: l.newStudyDate,
        base: l.base || l.prerequisite || (l.pairing && l.pairing.base) || '',
        treatment: l.treatment || (l.pairing && l.pairing.treatment) || '',
        sessions: l.sessions || (l.pairing && l.pairing.sessions) || '',
      });
    }
    const item = chaptersMap.get(l.chapterName);
    item.totalLectures += 1;
    if (classLevel && !item.classLevel) item.classLevel = classLevel;
    const lBase = l.base || l.prerequisite || (l.pairing && l.pairing.base);
    const lTreatment = l.treatment || (l.pairing && l.pairing.treatment);
    const lSessions = l.sessions || (l.pairing && l.pairing.sessions);
    if (lBase && !item.base) item.base = lBase;
    if (lTreatment && !item.treatment) item.treatment = lTreatment;
    if (lSessions && !item.sessions) item.sessions = lSessions;
    if (l.newStudyDate && l.newStudyDate < item.startDate) item.startDate = l.newStudyDate;
    if (l.newStudyDate && l.newStudyDate > item.endDate) item.endDate = l.newStudyDate;
  });
  return Array.from(chaptersMap.values());
}

// Final integrity pass: a lecture can never resolve before an earlier lecture
// in the same subject/chapter series. This protects the displayed schedule from
// ordering regressions caused by backlog/adaptive-capacity calculations.
const enforceLectureOrder = (schedule, lectures, completions) => {
  const bySeries = {};
  lectures.forEach((lecture) => {
    if (completions[lecture.id] === 'completed') return;
    const key = seriesKey(lecture);
    if (!bySeries[key]) bySeries[key] = [];
    bySeries[key].push(lecture);
  });

  Object.values(bySeries).forEach((series) => {
    series.sort((a, b) => {
      const an = Number(a.lectureNumber) || Number.MAX_SAFE_INTEGER;
      const bn = Number(b.lectureNumber) || Number.MAX_SAFE_INTEGER;
      return (
        an - bn ||
        a.newStudyDate.localeCompare(b.newStudyDate) ||
        (Number(a.slot) || 0) - (Number(b.slot) || 0) ||
        compareLectureIds(a.id, b.id)
      );
    });

    let previousDate = null;
    series.forEach((lecture) => {
      const current = schedule.resolved[lecture.id];
      if (!current) return;
      if (previousDate && current.resolvedDate < previousDate) {
        current.resolvedDate = previousDate;
        current.isBacklog = lecture.newStudyDate < previousDate;
      }
      previousDate = current.resolvedDate;
    });
  });

  // Rebuild dayMap from the corrected resolved dates so the UI can never show
  // a later lecture on an earlier day than its own previous lecture.
  const rebuilt = {};
  const lectureMap = new Map(lectures.map((l) => [String(l.id), l]));
  const oldItemMap = new Map();
  Object.values(schedule.dayMap).forEach((dayList) => {
    dayList.forEach((item) => oldItemMap.set(String(item.id), item));
  });

  Object.entries(schedule.resolved).forEach(([id, meta]) => {
    const lecture = lectureMap.get(String(id));
    if (!lecture) return;
    const oldItem = oldItemMap.get(String(lecture.id));
    const item = {
      ...lecture,
      phase: oldItem?.phase || lecture.phase,
      isBacklog: meta.isBacklog,
      resolvedDate: meta.resolvedDate,
    };
    if (!rebuilt[meta.resolvedDate]) rebuilt[meta.resolvedDate] = [];
    rebuilt[meta.resolvedDate].push(item);
  });

  Object.values(rebuilt).forEach((items) => {
    items.sort((a, b) => {
      const ak = seriesKey(a);
      const bk = seriesKey(b);
      if (ak === bk) {
        return (
          (Number(a.lectureNumber) || 0) - (Number(b.lectureNumber) || 0) ||
          (Number(a.slot) || 0) - (Number(b.slot) || 0)
        );
      }
      return (Number(a.slot) || 0) - (Number(b.slot) || 0) || compareLectureIds(a.id, b.id);
    });
  });

  schedule.dayMap = rebuilt;
  return schedule;
};

export function applyChapterOrderToLectures(lectures = [], chapterOrder = {}) {
  if (!chapterOrder || Object.keys(chapterOrder).length === 0) return lectures;

  let result = [...lectures];
  Object.entries(chapterOrder).forEach(([subject, customChapters]) => {
    if (!Array.isArray(customChapters) || customChapters.length === 0) return;

    const subjectLectures = result.filter((l) => l.subject === subject);
    if (subjectLectures.length === 0) return;

    const sortedOriginal = [...subjectLectures].sort(
      (a, b) =>
        a.newStudyDate.localeCompare(b.newStudyDate) ||
        (Number(a.slot) || 0) - (Number(b.slot) || 0) ||
        compareLectureIds(a.id, b.id)
    );
    const slots = sortedOriginal.map((l) => ({
      newStudyDate: l.newStudyDate,
      day: l.day,
      slot: l.slot,
      phase: l.phase,
      originalDate: l.originalDate,
      timings: l.timings,
    }));

    const chapterRank = new Map(customChapters.map((c, i) => [c, i]));
    const reordered = [...subjectLectures].sort((a, b) => {
      const ra = chapterRank.has(a.chapterName) ? chapterRank.get(a.chapterName) : 9999;
      const rb = chapterRank.has(b.chapterName) ? chapterRank.get(b.chapterName) : 9999;
      if (ra !== rb) return ra - rb;
      return (
        (Number(a.lectureNumber) || 0) - (Number(b.lectureNumber) || 0) ||
        compareLectureIds(a.id, b.id)
      );
    });

    const reorderedWithSlots = reordered.map((l, i) => ({
      ...l,
      ...(slots[i] || {}),
    }));

    const reorderedMap = new Map(reorderedWithSlots.map((l) => [String(l.id), l]));
    result = result.map((l) => reorderedMap.get(String(l.id)) || l);
  });

  return result;
}

export function applyManualOverrides(schedule, manualOverrides = {}, lectures = []) {
  if (!manualOverrides || Object.keys(manualOverrides).length === 0) return schedule;

  const lectureMap = new Map(lectures.map((l) => [String(l.id), l]));
  const today = schedule.today || getToday();

  Object.entries(manualOverrides).forEach(([idStr, override]) => {
    if (!override || !override.resolvedDate) return;
    const lecture = lectureMap.get(String(idStr));
    if (!lecture) return;

    const oldMeta = schedule.resolved[lecture.id];
    const oldDate = oldMeta?.resolvedDate;

    if (oldDate && schedule.dayMap[oldDate]) {
      schedule.dayMap[oldDate] = schedule.dayMap[oldDate].filter(
        (l) => String(l.id) !== String(lecture.id)
      );
    }

    const isBacklog = override.resolvedDate < today;
    schedule.resolved[lecture.id] = {
      resolvedDate: override.resolvedDate,
      isBacklog,
    };

    if (!schedule.dayMap[override.resolvedDate]) {
      schedule.dayMap[override.resolvedDate] = [];
    }

    const item = {
      ...lecture,
      resolvedDate: override.resolvedDate,
      slot: override.slot !== undefined ? override.slot : lecture.slot,
      isBacklog,
    };

    const existingIdx = schedule.dayMap[override.resolvedDate].findIndex(
      (l) => String(l.id) === String(lecture.id)
    );
    if (existingIdx >= 0) {
      schedule.dayMap[override.resolvedDate][existingIdx] = item;
    } else {
      schedule.dayMap[override.resolvedDate].push(item);
    }
  });

  Object.values(schedule.dayMap).forEach((items) => {
    items.sort(
      (a, b) =>
        (Number(a.slot) || 0) - (Number(b.slot) || 0) ||
        (Number(a.lectureNumber) || 0) - (Number(b.lectureNumber) || 0) ||
        compareLectureIds(a.id, b.id)
    );
  });

  return schedule;
}

// Non-lecture plan items (practice, textbook session, mixed set) live on the batch as planItems.
// They are merged into the day map so the day shows them, but they are NOT lectures:
// `lectures` comes from batch.lectures only, so totals, progress and pace never count them.
const withPlanChapters = (progress, datasetLike) => {
  const have = new Set(progress.map((p) => p.chapter));
  const extra = ((datasetLike && datasetLike.chapters) || [])
    .filter((c) => !have.has(c.chapter))
    .map((c) => ({
      chapter: c.chapter,
      subject: c.subject,
      chemistryBranch: '',
      classLevel: '12th',
      totalLectures: 0,
      startDate: '',
      endDate: '',
      base: '',
      treatment: '',
      sessions: '',
      planOnly: true,
      marks: c.marks,
    }));
  return [...progress, ...extra];
};

const mergePlanItems = (schedule, batch) => {
  const items = (batch && batch.planItems) || [];
  if (!items.length || !schedule || !schedule.dayMap) return schedule;
  const today = schedule.today || getToday();
  const dayMap = schedule.dayMap;
  const resolved = { ...(schedule.resolved || {}) };
  items.forEach((it) => {
    const date = it.newStudyDate;
    if (!date) return;
    if (!dayMap[date]) dayMap[date] = [];
    const isBacklog = date < today;
    dayMap[date].push({
      ...it,
      kind: it.kind || 'practice',
      isPlanItem: true,
      resolvedDate: date,
      isBacklog,
      phase: it.phase || 'Phase 1',
    });
    resolved[it.id] = { resolvedDate: date, isBacklog };
  });
  const rank = (x) => (x.kind && x.kind !== 'lecture' ? 1 : 0);
  Object.values(dayMap).forEach((list) => list.sort((a, b) => (rank(a) - rank(b)) || ((Number(a.slot) || 0) - (Number(b.slot) || 0))));
  let lastPlanDate = schedule.estimatedEndDate || '';
  items.forEach((it) => { if (it.newStudyDate > lastPlanDate) lastPlanDate = it.newStudyDate; });
  return { ...schedule, dayMap, resolved, estimatedEndDate: lastPlanDate || schedule.estimatedEndDate };
};

const computeBatchSchedule = (
  batch,
  completions = {},
  settings = {},
  extraLectureCounts = {}
) => {
  const batchLectures = batch.lectures || [];
  const { startDate: origStart } = getBatchOriginalDates(batchLectures);
  const startDate = settings.startDate || origStart;
  const today = settings.previewDate || getToday();
  const combinedLectures = buildLecturesWithExtras(batchLectures, extraLectureCounts);
  const chapterOrderedLectures = applyChapterOrderToLectures(combinedLectures, settings.chapterOrder);
  const scheduledLectures = shiftLecturesToStartDate(chapterOrderedLectures, origStart, startDate);

  const isAdaptivePhases = settings.adaptivePhases !== false && (batch.adaptivePhases !== false);
  const targetDailyCap = (settings.dailyCap && Number(settings.dailyCap) > 0)
    ? Number(settings.dailyCap)
    : (batch.dailyCap || null);

  // 1. Determine or retrieve Today's assigned lectures for this batch.
  // This guarantees that Today's study plan is 100% stable regardless of completions,
  // page reloads, or mobile pull-to-refresh across all batches.
  let assignedTodayIds = new Set();
  if (
    batch.todayAssignments &&
    batch.todayAssignments.date === today &&
    Array.isArray(batch.todayAssignments.lectureIds) &&
    batch.todayAssignments.lectureIds.length > 0
  ) {
    assignedTodayIds = new Set(batch.todayAssignments.lectureIds);
  } else {
    // Brand new day or initial compute: discover Today's official scheduled plan
    const baselineSchedule = computeResolvedSchedule({
      lectures: scheduledLectures,
      completions,
      today,
      offDays: settings.offDays || [],
      autoShift: settings.autoShift !== false,
      adaptivePhases: isAdaptivePhases,
      dailyCap: targetDailyCap,
      phaseRanges: settings.phaseRanges || null,
      chapterPhases: settings.chapterPhases || {},
    });
    const discoveredIds = (baselineSchedule.dayMap[today] || []).map((l) => l.id);

    // Also include any lectures completed today (either via completionDates or scheduled on today)
    const completedTodayList = scheduledLectures.filter(
      (l) =>
        completions[l.id] === 'completed' &&
        ((batch.completionDates && batch.completionDates[l.id] === today) || l.newStudyDate === today)
    );
    const completedTodayIds = completedTodayList.map((l) => l.id);

    const mergedTodayIds = [...new Set([...completedTodayIds, ...discoveredIds])];
    assignedTodayIds = new Set(mergedTodayIds);
    batch.todayAssignments = {
      date: today,
      lectureIds: mergedTodayIds,
    };
  }

  // 2. Prepare scheduler completions:
  // Any lecture assigned to Today must occupy its slot on Today, whether completed or not.
  // It must NOT be treated as a vacancy that pulls future/tomorrow lectures into Today.
  const schedulerCompletions = { ...completions };
  assignedTodayIds.forEach((id) => {
    delete schedulerCompletions[id];
  });

  const schedule = computeResolvedSchedule({
    lectures: scheduledLectures,
    completions: schedulerCompletions,
    today,
    offDays: settings.offDays || [],
    autoShift: settings.autoShift !== false,
    adaptivePhases: isAdaptivePhases,
    dailyCap: targetDailyCap,
    phaseRanges: settings.phaseRanges || null,
    chapterPhases: settings.chapterPhases || {},
  });

  const enforced = enforceLectureOrder(schedule, scheduledLectures, completions);

  // 3. For any lecture completed on or before today that isn't in enforced.resolved,
  // ensure it has its resolved date recorded on its completion date or scheduled date
  scheduledLectures.forEach((l) => {
    if (completions[l.id] === 'completed' && !enforced.resolved[l.id]) {
      const completionDate =
        (batch.completionDates && batch.completionDates[l.id]) ||
        (l.newStudyDate <= today ? l.newStudyDate : today);
      const date = completionDate <= today ? completionDate : today;
      enforced.resolved[l.id] = { resolvedDate: date, isBacklog: false };
      if (!enforced.dayMap[date]) enforced.dayMap[date] = [];
      if (!enforced.dayMap[date].some((item) => String(item.id) === String(l.id))) {
        enforced.dayMap[date].push({
          ...l,
          resolvedDate: date,
          isBacklog: false,
        });
      }
    }
  });

  applyManualOverrides(enforced, settings.manualOverrides, scheduledLectures);

  return enforced;
};

// Built-in initial default batches
export const DEFAULT_BATCH_ID = 'default';
export const MISSION100_BATCH_ID = 'mission-100-2027';
export const MHBOARD_BATCH_ID = 'mh-board-12th-dec-2026';
export const MHBOARD34_BATCH_ID = 'mh-board-34day-2026';
export const YALGAAR_BATCH_ID = 'yalgaar-hsc12-2027';

const defaultDates = getBatchOriginalDates(dataset.lectures);
const initialDefaultBatch = {
  id: DEFAULT_BATCH_ID,
  name: 'JEE Master 2026',
  isInbuilt: true,
  dashboard: dataset.dashboard,
  lectures: dataset.lectures,
  chapterProgress: dataset.chapterProgress,
  completions: {},
  extraLectureCounts: {},
  settings: getDefaultBatchSettings(defaultDates.startDate, defaultDates.endDate),
  createdAt: '2026-09-11',
};

const mission100Dates = getBatchOriginalDates(mission100Dataset.lectures);
const initialMission100Batch = {
  id: MISSION100_BATCH_ID,
  name: 'Mission 100 JEE 2027',
  isInbuilt: true,
  dailyCap: 3,
  dashboard: mission100Dataset.dashboard,
  lectures: mission100Dataset.lectures,
  chapterProgress: deriveChapterProgress(mission100Dataset.lectures),
  completions: {},
  extraLectureCounts: {},
  settings: {
    ...getDefaultBatchSettings(mission100Dates.startDate, mission100Dates.endDate),
    adaptivePhases: false,
    dailyCap: 3,
  },
  createdAt: '2026-09-28',
};

const mhBoardDates = getBatchOriginalDates(mhBoardDataset.lectures);
const initialMhBoardBatch = {
  id: MHBOARD_BATCH_ID,
  name: mhBoardDataset.name,
  isInbuilt: true,
  dashboard: deriveDashboard(mhBoardDataset.name, mhBoardDataset.lectures),
  lectures: mhBoardDataset.lectures,
  chapterProgress: deriveChapterProgress(mhBoardDataset.lectures),
  completions: {},
  extraLectureCounts: {},
  settings: {
    ...getDefaultBatchSettings(mhBoardDates.startDate, mhBoardDates.endDate),
    offDays: mhBoardDataset.settings.offDays,
  },
  createdAt: '2026-12-08',
};

const mhBoard34Dates = getBatchOriginalDates(mhBoard34Dataset.lectures);
const initialMhBoard34Batch = {
  id: MHBOARD34_BATCH_ID,
  name: mhBoard34Dataset.name,
  isInbuilt: true,
  // 12th-class plan only: the Chapters page's "11th Foundation Plan" card has
  // nothing to pair here, so it is not drawn for this batch either.
  hideFoundationPlan: true,
  datasetVersion: mhBoard34Dataset.datasetVersion,
  datasetStamp: datasetStamp(mhBoard34Dataset),
  planItems: mhBoard34Dataset.planItems,
  chapters: mhBoard34Dataset.chapters,
  dashboard: deriveDashboard(mhBoard34Dataset.name, mhBoard34Dataset.lectures),
  lectures: mhBoard34Dataset.lectures,
  chapterProgress: withPlanChapters(deriveChapterProgress(mhBoard34Dataset.lectures), mhBoard34Dataset),
  completions: {},
  extraLectureCounts: {},
  settings: {
    ...getDefaultBatchSettings(mhBoard34Dates.startDate, mhBoard34Dates.endDate),
    offDays: mhBoard34Dataset.settings.offDays,
    autoShift: false,
    adaptivePhases: false,
  },
  createdAt: '2026-12-16',
};

const yalgaarDates = getBatchOriginalDates(yalgaarDataset.lectures);
const initialYalgaarBatch = {
  id: YALGAAR_BATCH_ID,
  name: yalgaarDataset.name,
  isInbuilt: true,
  // The planner is shipped data, and a re-cut can be shorter than what came
  // before (21 Dec - 1 Feb is fewer lectures than 15 Dec - 1 Feb). Replacement
  // is decided by this version and the lecture stamp, never by lecture count.
  datasetVersion: yalgaarDataset.datasetVersion,
  datasetStamp: datasetStamp(yalgaarDataset),
  dashboard: deriveDashboard(yalgaarDataset.name, yalgaarDataset.lectures),
  lectures: yalgaarDataset.lectures,
  chapterProgress: deriveChapterProgress(yalgaarDataset.lectures),
  completions: {},
  extraLectureCounts: {},
  settings: {
    ...getDefaultBatchSettings(yalgaarDates.startDate, yalgaarDates.endDate),
    offDays: yalgaarDataset.settings.offDays,
    // The planners print the date of every lecture, and some days carry four or
    // five. Both switches stay off so nothing is moved or spread: each lecture
    // sits on the date its planner gives it.
    autoShift: false,
    adaptivePhases: false,
  },
  // The Chapters page shows an "11th Foundation Plan" card. This batch is 12th
  // only, so that card has nothing to pair and is not drawn for it.
  hideFoundationPlan: true,
  createdAt: '2026-12-18',
};

const useStore = create(
  persist(
    (set, get) => {
      const initialSchedule = mergePlanItems(computeBatchSchedule(
        initialDefaultBatch,
        initialDefaultBatch.completions,
        initialDefaultBatch.settings,
        initialDefaultBatch.extraLectureCounts
      ), initialDefaultBatch);

      return {
        // Which dataset version the stored batches were last consolidated against.
        boardConsolidatedFor: null,
        boardConsolidationReport: null,
        // Multi-batch state
        batches: {
          [DEFAULT_BATCH_ID]: initialDefaultBatch,
          [MISSION100_BATCH_ID]: initialMission100Batch,
          [MHBOARD_BATCH_ID]: initialMhBoardBatch,
          [MHBOARD34_BATCH_ID]: initialMhBoard34Batch,
          [YALGAAR_BATCH_ID]: initialYalgaarBatch,
        },
        activeBatchId: MHBOARD34_BATCH_ID,
        defaultBatchId: MHBOARD34_BATCH_ID,
        batchModalOpen: false,

        // Active batch projection for direct backwards compatibility
        lectures: buildLecturesWithExtras(initialDefaultBatch.lectures, {}),
        extraLectureCounts: {},
        chapterProgress: initialDefaultBatch.chapterProgress,
        dashboard: initialDefaultBatch.dashboard,
        foundations: null,
        chapterPairing: null,
        commonHolidays: COMMON_HOLIDAYS,

        currentPage: 'today',
        theme: 'light',
        designDefault: 'aurora',
        toast: null,
        undoState: null,
        designByPage: {},
        searchOpen: false,
        selectedDate: null,
        selectedLecture: null,
        adjustLecture: null,
        sidebarOpen: false,
        syncOpen: false,

        // GitHub manual sync
        sync: {
          token: '',
          owner: 'anurag008w',
          repo: 'jee-planner-data',
          branch: 'main',
          path: 'planner-data.json',
          lastRemoteSha: '',
          lastSyncedAt: '',
          lastSnapshot: '',
        },
        setSyncOpen: (open) => set({ syncOpen: open }),
        setSyncConfig: (patch) => set((s) => ({ sync: { ...s.sync, ...patch } })),
        markSynced: ({ sha, snapshot }) =>
          set((s) => ({
            sync: {
              ...s.sync,
              lastRemoteSha: sha || s.sync.lastRemoteSha,
              lastSyncedAt: new Date().toISOString(),
              lastSnapshot: snapshot || s.sync.lastSnapshot,
            },
          })),

        filters: {
          date: '',
          phase: '',
          subject: '',
          chemistryBranch: '',
          chapter: '',
          faculty: '',
          status: '',
        },

        completions: {},
        settings: initialDefaultBatch.settings,

        // Device-local daily routine (adjustable schedule: blocks reflow from wake time)
        routine: DEFAULT_ROUTINE,
        // Sunday's own template (revision + practice only, shorter day)
        routineSunday: DEFAULT_SUNDAY_ROUTINE,
        routineLog: {},
        // Adaptive plan (learns from real behavior; every piece is toggleable)
        adaptive: DEFAULT_ADAPTIVE,
        // Chosen cinematic app icon (see Settings -> App icon)
        appIcon: 'monogram',
        // Chosen cinematic splash screen (see Settings -> Splash screen)
        appSplash: 'embers',
        // Titles the student typed for a lecture, keyed by lecture id
        lectureTitles: {},
        // First-time quick setup: runs once on a fresh install only
        setupDone: false,
        // One-day "start my day now" overrides: { 'YYYY-MM-DD': 'HH:MM' }
        dayStartOverrides: {},
        // One-time upgrade flag: saved routines gain a Work slot once
        routineEnriched: false,
        // One-time cleanup flag: auto-inserted Class / Coaching block removed once
        routineClassRemoved: false,
        // One-time upgrade flag: the day rebuilt around the 12:00 library session
        routineAnchoredTwelve: false,
        // One-time upgrade flag: lunch moved to the morning, before the lectures
        routineLunchMorning: false,
        setAdaptive: (patch) =>
          set((s) => ({ adaptive: { ...DEFAULT_ADAPTIVE, ...(s.adaptive || {}), ...patch } })),
        setAppIcon: (id) => set({ appIcon: id }),
        setAppSplash: (id) => set({ appSplash: id }),
        setLectureTitle: (id, title) =>
          set((s) => {
            const next = { ...(s.lectureTitles || {}) };
            const t = String(title || '').trim();
            if (t) next[String(id)] = t;
            else delete next[String(id)];
            return { lectureTitles: next };
          }),
        setSetupDone: (done) => set({ setupDone: !!done }),
        startDayNow: (date) =>
          set((s) => {
            const n = new Date();
            const hhmm = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
            return { dayStartOverrides: { ...(s.dayStartOverrides || {}), [date]: hhmm } };
          }),
        clearDayStart: (date) =>
          set((s) => {
            const next = { ...(s.dayStartOverrides || {}) };
            delete next[date];
            return { dayStartOverrides: next };
          }),
        // Quick setup: pick the batch and seed the routine from wake time + hours
        applyQuickSetup: ({ batchId, wakeTime, studyHours }) => {
          set({
            routine: buildRoutineForHours(wakeTime, studyHours),
            routineSunday: buildSundayRoutineForHours(wakeTime, studyHours),
            setupDone: true,
          });
          const s = get();
          if (batchId && s.batches && s.batches[batchId]) {
            if (!s.defaultBatchId || !s.batches[s.defaultBatchId]) set({ defaultBatchId: batchId });
            get().setActiveBatch(batchId);
          }
        },
        setRoutineWakeTime: (wakeTime) =>
          set((s) => ({ routine: rebuildAroundLectures({ ...s.routine, wakeTime }) })),
        // Lecture window and dinner are his to change; the day rebuilds
        // around whatever he sets (study and practice stay after the start).
        setRoutineTimes: (patch) =>
          set((s) => ({ routine: rebuildAroundLectures({ ...s.routine, ...patch }) })),
        updateRoutineBlock: (id, patch) =>
          set((s) => ({
            routine: {
              ...s.routine,
              blocks: (s.routine?.blocks || []).map((b) => (b.id === id ? { ...b, ...patch } : b)),
            },
          })),
        // afterId: insert the new block right after that block, so it lands
        // where he is working instead of at the end of the day.
        addRoutineBlock: (afterId) =>
          set((s) => {
            const blocks = [...(s.routine?.blocks || [])];
            const block = { id: `block-${Date.now()}`, label: 'New block', type: 'custom', minutes: 30 };
            const idx = blocks.findIndex((b) => b.id === afterId);
            if (idx >= 0) blocks.splice(idx + 1, 0, block);
            else blocks.push(block);
            return { routine: { ...s.routine, blocks } };
          }),
        addPracticeBlock: () =>
          set((s) => {
            const blocks = [...(s.routine?.blocks || [])];
            const block = { id: `practice-${Date.now()}`, label: 'Practice — PYQs & DPP', type: 'practice', minutes: 45 };
            // Insert right after the last study block, not at the end of the day.
            let idx = -1;
            blocks.forEach((b, i) => { if (b.type === 'study') idx = i; });
            if (idx >= 0) blocks.splice(idx + 1, 0, block);
            else blocks.push(block);
            return { routine: { ...s.routine, blocks } };
          }),
        removeRoutineBlock: (id) =>
          set((s) => ({
            routine: { ...s.routine, blocks: (s.routine?.blocks || []).filter((b) => b.id !== id) },
          })),
        // Drag and drop: move one block to another block's place.
        moveRoutineBlockTo: (id, targetId) =>
          set((s) => {
            const blocks = [...(s.routine?.blocks || [])];
            const from = blocks.findIndex((b) => b.id === id);
            const to = blocks.findIndex((b) => b.id === targetId);
            if (from < 0 || to < 0 || from === to) return {};
            const [moved] = blocks.splice(from, 1);
            blocks.splice(to, 0, moved);
            return { routine: { ...s.routine, blocks } };
          }),
        moveSundayBlockTo: (id, targetId) =>
          set((s) => {
            const cur = s.routineSunday || DEFAULT_SUNDAY_ROUTINE;
            const blocks = [...(cur.blocks || [])];
            const from = blocks.findIndex((b) => b.id === id);
            const to = blocks.findIndex((b) => b.id === targetId);
            if (from < 0 || to < 0 || from === to) return {};
            const [moved] = blocks.splice(from, 1);
            blocks.splice(to, 0, moved);
            return { routineSunday: { ...cur, blocks } };
          }),
        // Duplicate: a copy of the block right under the original.
        duplicateRoutineBlock: (id) =>
          set((s) => {
            const blocks = [...(s.routine?.blocks || [])];
            const idx = blocks.findIndex((b) => b.id === id);
            if (idx < 0) return {};
            const src = blocks[idx];
            const copy = { ...src, id: `block-${Date.now()}`, label: `${src.label} (copy)`, pinned: undefined };
            blocks.splice(idx + 1, 0, copy);
            return { routine: { ...s.routine, blocks } };
          }),
        duplicateSundayBlock: (id) =>
          set((s) => {
            const cur = s.routineSunday || DEFAULT_SUNDAY_ROUTINE;
            const blocks = [...(cur.blocks || [])];
            const idx = blocks.findIndex((b) => b.id === id);
            if (idx < 0) return {};
            const src = blocks[idx];
            const copy = { ...src, id: `block-${Date.now()}`, label: `${src.label} (copy)`, pinned: undefined };
            blocks.splice(idx + 1, 0, copy);
            return { routineSunday: { ...cur, blocks } };
          }),
        // Undo for delete: put the exact block back where it was.
        restoreRoutineBlock: (block, index) =>
          set((s) => {
            const blocks = [...(s.routine?.blocks || [])];
            blocks.splice(Math.max(0, Math.min(Number(index) || 0, blocks.length)), 0, block);
            return { routine: { ...s.routine, blocks } };
          }),
        restoreSundayBlock: (block, index) =>
          set((s) => {
            const cur = s.routineSunday || DEFAULT_SUNDAY_ROUTINE;
            const blocks = [...(cur.blocks || [])];
            blocks.splice(Math.max(0, Math.min(Number(index) || 0, blocks.length)), 0, block);
            return { routineSunday: { ...cur, blocks } };
          }),
        // Reorder: move a block one place up or down in his own order.
        moveRoutineBlock: (id, dir) =>
          set((s) => {
            const blocks = [...(s.routine?.blocks || [])];
            const i = blocks.findIndex((b) => b.id === id);
            const j = i + dir;
            if (i < 0 || j < 0 || j >= blocks.length) return {};
            [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
            return { routine: { ...s.routine, blocks } };
          }),
        resetRoutine: () => set({ routine: DEFAULT_ROUTINE }),
        // Sunday template editing (same shape, separate state)
        setSundayWakeTime: (wakeTime) =>
          set((s) => ({ routineSunday: { ...(s.routineSunday || DEFAULT_SUNDAY_ROUTINE), wakeTime } })),
        updateSundayBlock: (id, patch) =>
          set((s) => {
            const cur = s.routineSunday || DEFAULT_SUNDAY_ROUTINE;
            return {
              routineSunday: {
                ...cur,
                blocks: (cur.blocks || []).map((b) => (b.id === id ? { ...b, ...patch } : b)),
              },
            };
          }),
        addSundayBlock: (afterId) =>
          set((s) => {
            const cur = s.routineSunday || DEFAULT_SUNDAY_ROUTINE;
            const blocks = [...(cur.blocks || [])];
            const block = { id: `block-${Date.now()}`, label: 'New block', type: 'custom', minutes: 30 };
            const idx = blocks.findIndex((b) => b.id === afterId);
            if (idx >= 0) blocks.splice(idx + 1, 0, block);
            else blocks.push(block);
            return { routineSunday: { ...cur, blocks } };
          }),
        removeSundayBlock: (id) =>
          set((s) => {
            const cur = s.routineSunday || DEFAULT_SUNDAY_ROUTINE;
            return { routineSunday: { ...cur, blocks: (cur.blocks || []).filter((b) => b.id !== id) } };
          }),
        moveSundayBlock: (id, dir) =>
          set((s) => {
            const cur = s.routineSunday || DEFAULT_SUNDAY_ROUTINE;
            const blocks = [...(cur.blocks || [])];
            const i2 = blocks.findIndex((b) => b.id === id);
            const j2 = i2 + dir;
            if (i2 < 0 || j2 < 0 || j2 >= blocks.length) return {};
            [blocks[i2], blocks[j2]] = [blocks[j2], blocks[i2]];
            return { routineSunday: { ...cur, blocks } };
          }),
        resetSundayRoutine: () => set({ routineSunday: DEFAULT_SUNDAY_ROUTINE }),
        cycleRoutineBlockStatus: (date, blockId) =>
          set((s) => {
            const dayLog = { ...((s.routineLog || {})[date] || {}) };
            const cur = dayLog[blockId];
            const curStatus = !cur ? null : typeof cur === 'string' ? cur : cur.status;
            const at = new Date().toISOString();
            if (!curStatus) dayLog[blockId] = { status: 'done', at };
            else if (curStatus === 'done') dayLog[blockId] = { status: 'missed', at };
            else delete dayLog[blockId];
            return { routineLog: { ...(s.routineLog || {}), [date]: dayLog } };
          }),
        schedule: { ...initialSchedule, today: getToday() },

        // UI & Navigation
        setPage: (page) => set({ currentPage: page, sidebarOpen: false }),
        toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
        setDesignDefault: (id) => set(() => ({ designDefault: id })),
        setPageDesign: (page, id) => set((s) => {
          const next = { ...(s.designByPage || {}) };
          if (!id || id === 'default') delete next[page];
          else next[page] = id;
          return { designByPage: next };
        }),
        setSearchOpen: (open) => set({ searchOpen: open }),
        setSelectedDate: (date) => set({ selectedDate: date }),
        setSelectedLecture: (lecture) => set({ selectedLecture: lecture }),
        setAdjustLecture: (lecture) => set({ adjustLecture: lecture }),
        setSidebarOpen: (open) => set({ sidebarOpen: open }),
        setBatchModalOpen: (open) => set({ batchModalOpen: open }),
        setFilters: (filters) => set((s) => ({ filters: { ...s.filters, ...filters } })),
        resetFilters: () =>
          set({
            filters: {
              date: '',
              phase: '',
              subject: '',
              chemistryBranch: '',
              chapter: '',
              faculty: '',
              status: '',
            },
          }),

        // -------------------------------------------------------------------
        // Batch Management
        // -------------------------------------------------------------------
        setActiveBatch: (batchId) => {
          const s = get();
          if (!s.batches[batchId]) return;
          set({ activeBatchId: batchId });
          get().recompute();
        },

        setDefaultBatch: (batchId) => {
          const s = get();
          if (!s.batches[batchId]) return;
          set({ defaultBatchId: batchId });
        },

        addBatch: (batchInput, makeActive = true) => {
          const s = get();
          let id = batchInput.id || `batch-${Date.now()}`;
          if (id === DEFAULT_BATCH_ID || id === MISSION100_BATCH_ID) {
            id = `batch-${Date.now()}`;
          }
          const lectures = Array.isArray(batchInput.lectures) ? batchInput.lectures : [];
          if (!lectures.length) {
            throw new Error('Batch lectures are empty. Provide a valid lecture list.');
          }

          const { startDate, endDate } = getBatchOriginalDates(lectures);
          const name = batchInput.name || 'New JEE Batch';
          const dashboard = batchInput.dashboard || deriveDashboard(name, lectures);
          const chapterProgress =
            batchInput.chapterProgress || deriveChapterProgress(lectures);
          // Merge over the defaults: an imported batch may ship a partial settings
          // object (the JSON schema only carries startDate and holidays), and a
          // settings without offDays crashes every page that reads settings.offDays.
          const settings = normalizeBatchSettings(
            batchInput.settings,
            startDate,
            endDate
          );
          const completions = batchInput.completions || {};
          const extraLectureCounts = batchInput.extraLectureCounts || {};

          const foundations = batchInput.foundations || batchInput.subjectFoundations || null;
          const chapterPairing = batchInput.chapterPairing || batchInput.chapterPairings || null;

          const newBatch = {
            id,
            name,
            isInbuilt: false,
            dashboard,
            lectures,
            chapterProgress,
            foundations,
            chapterPairing,
            completions,
            extraLectureCounts,
            settings,
            createdAt: batchInput.createdAt || new Date().toISOString().slice(0, 10),
          };

          const nextBatches = { ...s.batches, [id]: newBatch };
          set({
            batches: nextBatches,
            ...(makeActive ? { activeBatchId: id } : {}),
          });

          if (makeActive) {
            get().recompute();
          }
        },

        duplicateBatch: (batchId, newName) => {
          const s = get();
          const source = s.batches[batchId];
          if (!source) return;
          const newId = `batch-${Date.now()}`;
          const name = newName || `${source.name} (Copy)`;
          const newBatch = {
            ...source,
            id: newId,
            name,
            isInbuilt: false,
            dashboard: { ...source.dashboard, title: name },
            foundations: source.foundations || null,
            chapterPairing: source.chapterPairing || null,
            completions: {}, // Start fresh progress for duplicate batch
            extraLectureCounts: { ...(source.extraLectureCounts || {}) },
            settings: JSON.parse(JSON.stringify(source.settings)),
            createdAt: new Date().toISOString().slice(0, 10),
          };

          set({
            batches: { ...s.batches, [newId]: newBatch },
            activeBatchId: newId,
          });
          get().recompute();
        },

        renameBatch: (batchId, newName) => {
          if (!newName || !newName.trim()) return;
          set((s) => {
            const batch = s.batches[batchId];
            if (!batch) return {};
            const updated = {
              ...batch,
              name: newName.trim(),
              dashboard: { ...batch.dashboard, title: newName.trim() },
            };
            return {
              batches: { ...s.batches, [batchId]: updated },
              ...(s.activeBatchId === batchId
                ? { dashboard: { ...s.dashboard, title: newName.trim() } }
                : {}),
            };
          });
        },

        deleteBatch: (batchId) => {
          const s = get();
          if (
            batchId === DEFAULT_BATCH_ID ||
            batchId === MISSION100_BATCH_ID ||
            s.batches[batchId]?.isInbuilt
          ) {
            throw new Error('The built-in batch cannot be deleted.');
          }
          const batchKeys = Object.keys(s.batches);
          if (batchKeys.length <= 1) {
            throw new Error('The last batch cannot be deleted.');
          }

          const nextBatches = { ...s.batches };
          delete nextBatches[batchId];

          const remainingIds = Object.keys(nextBatches);
          let nextActive = s.activeBatchId;
          let nextDefault = s.defaultBatchId;

          if (nextActive === batchId) {
            nextActive = remainingIds.includes(s.defaultBatchId)
              ? s.defaultBatchId
              : remainingIds[0];
          }
          if (nextDefault === batchId) {
            nextDefault = nextActive;
          }

          set({
            batches: nextBatches,
            activeBatchId: nextActive,
            defaultBatchId: nextDefault,
          });
          get().recompute();
        },

        // -------------------------------------------------------------------
        // Active Batch State Mutator Helper
        // -------------------------------------------------------------------
        updateActiveBatchState: (updater, freezeToday = false) => {
          const s = get();
          const activeBatch = s.batches[s.activeBatchId] || s.batches[DEFAULT_BATCH_ID];
          if (!activeBatch) return;

          const updatedBatch = updater(activeBatch);
          set({
            batches: {
              ...s.batches,
              [activeBatch.id]: updatedBatch,
            },
          });
          get().recompute({ freezeToday });
        },

        // -------------------------------------------------------------------
        // Schedule Engine Recomputation
        // -------------------------------------------------------------------
        recompute: (opts = {}) => {
          const s = get();
          let batches = s.batches;
          let consolidationReport = s.boardConsolidationReport || null;
          let survivorId = null;

          // One plan, one batch, one dataset. This runs on every recompute, not
          // only on rehydrate, so a device that already stored the old plan and
          // its duplicate copies heals on its next render instead of needing a
          // fresh install. Every tab reads the projection built below.
          if (s.boardConsolidatedFor !== mhBoard34Dataset.datasetVersion) {
            const consolidated = consolidateBoardBatches(batches, mhBoard34Dataset, initialMhBoard34Batch);
            batches = consolidated.batches;
            survivorId = consolidated.survivorId;
            consolidationReport = consolidated.report;
          }

          const activeId = batches[s.activeBatchId] ? s.activeBatchId : survivorId;
          const defaultId = batches[s.defaultBatchId] ? s.defaultBatchId : activeId;
          let activeBatch =
            batches[activeId] ||
            batches[defaultId] ||
            Object.values(batches)[0] ||
            initialDefaultBatch;

          // A batch that still carries an older plan must never be drawn.
          if (isBoardFamilyBatch(activeBatch)) {
            const healed = reconcileDatasetChange(activeBatch, mhBoard34Dataset, initialMhBoard34Batch);
            if (healed.changed) {
              activeBatch = healed.batch;
              batches = { ...batches, [activeBatch.id]: activeBatch };
            }
          }

          const today = activeBatch.settings?.previewDate || getToday();
          const schedule = mergePlanItems(computeBatchSchedule(
            activeBatch,
            activeBatch.completions,
            activeBatch.settings,
            activeBatch.extraLectureCounts
          ), activeBatch);
          const baseLectures = buildLecturesWithExtras(
            activeBatch.lectures || [],
            activeBatch.extraLectureCounts || {}
          );
          const lectures = applyChapterOrderToLectures(
            baseLectures,
            activeBatch.settings?.chapterOrder
          );
          const chapterProgress = withPlanChapters(deriveChapterProgress(lectures), activeBatch);

          if (opts.freezeToday) {
            const prevPlan =
              (s.schedule &&
                s.schedule.today === today &&
                s.schedule.dayMap &&
                s.schedule.dayMap[today]) ||
              [];
            if (prevPlan.length > 0) {
              const frozen = prevPlan;
              schedule.dayMap[today] = frozen;
              frozen.forEach((l) => {
                schedule.resolved[l.id] = {
                  resolvedDate: today,
                  isBacklog: l.newStudyDate < today,
                };
              });
            }
          }

          set({
            batches: {
              ...batches,
              [activeBatch.id]: {
                ...activeBatch,
                todayAssignments: activeBatch.todayAssignments,
              },
            },
            activeBatchId: activeBatch.id,
            defaultBatchId: defaultId,
            boardConsolidatedFor: mhBoard34Dataset.datasetVersion,
            boardConsolidationReport: consolidationReport,
            schedule: { ...schedule, today },
            lectures,
            dashboard: activeBatch.dashboard,
            chapterProgress,
            foundations: activeBatch.foundations || activeBatch.subjectFoundations || null,
            chapterPairing: activeBatch.chapterPairing || activeBatch.chapterPairings || null,
            completions: activeBatch.completions,
            settings: activeBatch.settings,
            extraLectureCounts: activeBatch.extraLectureCounts,
          });
        },

        // -------------------------------------------------------------------
        // Completion actions (applied to active batch)
        // -------------------------------------------------------------------
        markComplete: (id) => {
          const s = get();
          const today = s.schedule?.today || getToday();
          s.updateActiveBatchState((batch) => {
            const todayAssignments =
              batch.todayAssignments && batch.todayAssignments.date === today
                ? { ...batch.todayAssignments }
                : {
                    date: today,
                    lectureIds: (s.schedule?.dayMap?.[today] || []).map((l) => l.id),
                  };
            if (!todayAssignments.lectureIds.includes(id)) {
              todayAssignments.lectureIds = [...todayAssignments.lectureIds, id];
            }
            return {
              ...batch,
              completions: { ...batch.completions, [id]: 'completed' },
              completionDates: { ...(batch.completionDates || {}), [id]: today },
              todayAssignments,
            };
          }, true);
        },
        markIncomplete: (id) => {
          get().updateActiveBatchState((batch) => {
            const completions = { ...batch.completions, [id]: 'not_started' };
            const completionDates = { ...(batch.completionDates || {}) };
            delete completionDates[id];
            return {
              ...batch,
              completions,
              completionDates,
            };
          }, true);
        },
        // One tap for one lecture, one call for a whole day. Always undoable.
        markAttended: (ids, label) => {
          const list = (ids || []).filter(Boolean);
          if (!list.length) return;
          const s = get();
          const today = s.schedule?.today || getToday();
          const prev = {};
          s.updateActiveBatchState((batch) => {
            const completions = { ...batch.completions };
            const completionDates = { ...(batch.completionDates || {}) };
            list.forEach((id) => {
              prev[id] = completions[id] || 'not_started';
              completions[id] = 'completed';
              completionDates[id] = today;
            });
            let todayAssignments = batch.todayAssignments;
            if (todayAssignments && todayAssignments.date === today) {
              const merged = [...new Set([...todayAssignments.lectureIds, ...list])];
              todayAssignments = { date: today, lectureIds: merged };
            } else {
              const currentTodayIds = (s.schedule?.dayMap?.[today] || []).map((l) => l.id);
              todayAssignments = { date: today, lectureIds: [...new Set([...currentTodayIds, ...list])] };
            }
            return { ...batch, completions, completionDates, todayAssignments };
          }, true);
          set({ undoState: { prev, label: label || (list.length === 1 ? 'Lecture marked attended' : `${list.length} lectures marked attended`) } });
        },
        undoMark: () => {
          const undo = get().undoState;
          if (!undo) return;
          get().updateActiveBatchState((batch) => {
            const completions = { ...batch.completions };
            const completionDates = { ...(batch.completionDates || {}) };
            Object.entries(undo.prev).forEach(([id, status]) => {
              if (status === 'not_started') {
                delete completions[id];
                delete completionDates[id];
              } else {
                completions[id] = status;
              }
            });
            return { ...batch, completions, completionDates };
          }, true);
          set({ undoState: null });
        },
        dismissUndo: () => set({ undoState: null }),
        toggleComplete: (id) => {
          const s = get();
          const today = s.schedule?.today || getToday();
          s.updateActiveBatchState((batch) => {
            const isComp = batch.completions?.[id] === 'completed';
            const completions = {
              ...batch.completions,
              [id]: isComp ? 'not_started' : 'completed',
            };
            const completionDates = { ...(batch.completionDates || {}) };
            let todayAssignments = batch.todayAssignments;

            if (isComp) {
              delete completionDates[id];
            } else {
              completionDates[id] = today;
              if (todayAssignments && todayAssignments.date === today) {
                if (!todayAssignments.lectureIds.includes(id)) {
                  todayAssignments = {
                    date: today,
                    lectureIds: [...todayAssignments.lectureIds, id],
                  };
                }
              } else {
                const currentTodayIds = (s.schedule?.dayMap?.[today] || []).map((l) => l.id);
                todayAssignments = {
                  date: today,
                  lectureIds: currentTodayIds.includes(id) ? currentTodayIds : [...currentTodayIds, id],
                };
              }
            }
            return {
              ...batch,
              completions,
              completionDates,
              todayAssignments,
            };
          }, true);
        },
        completeMany: (ids) => {
          const s = get();
          const today = s.schedule?.today || getToday();
          s.updateActiveBatchState((batch) => {
            const completions = { ...batch.completions };
            const completionDates = { ...(batch.completionDates || {}) };
            ids.forEach((id) => {
              completions[id] = 'completed';
              completionDates[id] = today;
            });
            let todayAssignments = batch.todayAssignments;
            if (todayAssignments && todayAssignments.date === today) {
              const merged = [...new Set([...todayAssignments.lectureIds, ...ids])];
              todayAssignments = { date: today, lectureIds: merged };
            }
            return { ...batch, completions, completionDates, todayAssignments };
          }, true);
        },

        // -------------------------------------------------------------------
        // Schedule Settings (applied to active batch)
        // -------------------------------------------------------------------
        toggleOffDay: (date) => {
          get().updateActiveBatchState((batch) => {
            const has = (batch.settings.offDays || []).includes(date);
            const offDays = has
              ? batch.settings.offDays.filter((d) => d !== date)
              : [...(batch.settings.offDays || []), date].sort();
            return {
              ...batch,
              settings: { ...batch.settings, offDays },
            };
          });
        },

        setSundaysOff: (on) => {
          get().updateActiveBatchState((batch) => {
            const { startDate, endDate } = getBatchOriginalDates(batch.lectures);
            const start = batch.settings?.startDate || startDate;
            const defaultSundays = getSundaysBetween(start, endDate);
            const offDays = on
              ? [...new Set([...(batch.settings.offDays || []), ...defaultSundays])].sort()
              : (batch.settings.offDays || []).filter((d) => parseLocalDate(d).getDay() !== 0);
            return {
              ...batch,
              settings: { ...batch.settings, offDays },
            };
          });
        },

        setSaturdaysOff: (on) => {
          get().updateActiveBatchState((batch) => {
            const { startDate, endDate } = getBatchOriginalDates(batch.lectures);
            const start = batch.settings?.startDate || startDate;
            const defaultSaturdays = getSaturdaysBetween(start, endDate);
            const offDays = on
              ? [...new Set([...(batch.settings.offDays || []), ...defaultSaturdays])].sort()
              : (batch.settings.offDays || []).filter((d) => parseLocalDate(d).getDay() !== 6);
            return {
              ...batch,
              settings: { ...batch.settings, offDays },
            };
          });
        },

        setAdaptivePhases: (on) => {
          get().updateActiveBatchState((batch) => ({
            ...batch,
            settings: { ...batch.settings, adaptivePhases: on },
          }));
        },

        setAllCommonHolidays: (on) => {
          get().updateActiveBatchState((batch) => {
            const { startDate, endDate } = getBatchOriginalDates(batch.lectures);
            const commonHolidays = COMMON_HOLIDAYS.map((h) => h.date).filter(
              (d) => d >= startDate && d <= endDate
            );
            const offDays = on
              ? [...new Set([...(batch.settings.offDays || []), ...commonHolidays])].sort()
              : (batch.settings.offDays || []).filter((d) => !commonHolidays.includes(d));
            return {
              ...batch,
              settings: { ...batch.settings, offDays },
            };
          });
        },

        setPreviewDate: (date) => {
          get().updateActiveBatchState((batch) => ({
            ...batch,
            settings: { ...batch.settings, previewDate: date },
          }));
        },

        setStartDate: (date) => {
          if (!date) return;
          get().updateActiveBatchState((batch) => {
            const { startDate: origStart, endDate: origEnd } = getBatchOriginalDates(batch.lectures);
            const previousStartDate = batch.settings.startDate || origStart;
            const offDays = shiftSundayOffDays(
              batch.settings.offDays || [],
              origStart,
              origEnd,
              previousStartDate,
              date
            );
            return {
              ...batch,
              settings: {
                ...batch.settings,
                startDate: date,
                offDays,
              },
            };
          });
        },

        setAutoShift: (value) => {
          get().updateActiveBatchState((batch) => ({
            ...batch,
            settings: { ...batch.settings, autoShift: value },
          }));
        },

        setPhaseRanges: (ranges) => {
          get().updateActiveBatchState((batch) => ({
            ...batch,
            settings: { ...batch.settings, phaseRanges: ranges },
          }));
        },

        resetPhaseRanges: () => {
          get().updateActiveBatchState((batch) => ({
            ...batch,
            settings: { ...batch.settings, phaseRanges: null },
          }));
        },

        setChapterPhase: (chapter, phase) => {
          get().updateActiveBatchState((batch) => {
            const cp = { ...(batch.settings.chapterPhases || {}) };
            if (phase === '' || phase === 'auto') delete cp[chapter];
            else cp[chapter] = phase;
            return {
              ...batch,
              settings: { ...batch.settings, chapterPhases: cp },
            };
          });
        },

        resetChapterPhases: () => {
          get().updateActiveBatchState((batch) => ({
            ...batch,
            settings: { ...batch.settings, chapterPhases: {} },
          }));
        },

        // -------------------------------------------------------------------
        // Chapter Reordering Actions
        // -------------------------------------------------------------------
        moveChapter: (subject, chapterName, direction) => {
          get().updateActiveBatchState((batch) => {
            const subjectLectures = (batch.lectures || []).filter(
              (l) => l.subject === subject
            );
            if (subjectLectures.length === 0) return batch;

            const existingOrder = batch.settings?.chapterOrder?.[subject];
            let chapters = Array.isArray(existingOrder) && existingOrder.length > 0
              ? [...existingOrder]
              : [];

            if (chapters.length === 0) {
              const seen = new Set();
              const sorted = [...subjectLectures].sort(
                (a, b) =>
                  a.newStudyDate.localeCompare(b.newStudyDate) ||
                  (Number(a.slot) || 0) - (Number(b.slot) || 0) ||
                  compareLectureIds(a.id, b.id)
              );
              sorted.forEach((l) => {
                if (l.chapterName && !seen.has(l.chapterName)) {
                  seen.add(l.chapterName);
                  chapters.push(l.chapterName);
                }
              });
            }

            const index = chapters.indexOf(chapterName);
            if (index < 0) return batch;

            if (direction === 'up' && index > 0) {
              const temp = chapters[index];
              chapters[index] = chapters[index - 1];
              chapters[index - 1] = temp;
            } else if (direction === 'down' && index < chapters.length - 1) {
              const temp = chapters[index];
              chapters[index] = chapters[index + 1];
              chapters[index + 1] = temp;
            } else {
              return batch;
            }

            return {
              ...batch,
              settings: {
                ...batch.settings,
                chapterOrder: {
                  ...(batch.settings?.chapterOrder || {}),
                  [subject]: chapters,
                },
              },
            };
          });
        },

        resetChapterOrder: (subject) => {
          get().updateActiveBatchState((batch) => {
            if (!batch.settings?.chapterOrder) return batch;
            const newOrder = { ...batch.settings.chapterOrder };
            if (subject) {
              delete newOrder[subject];
            } else {
              Object.keys(newOrder).forEach((k) => delete newOrder[k]);
            }
            return {
              ...batch,
              settings: {
                ...batch.settings,
                chapterOrder: newOrder,
              },
            };
          });
        },

        // -------------------------------------------------------------------
        // Lecture Adjust / Swap Actions
        // -------------------------------------------------------------------
        shiftLectureToTomorrow: (lectureId) => {
          const s = get();
          const today = s.schedule?.today || getToday();
          const nextDate = getNextStudyDate(today, s.settings?.offDays || []);
          if (!nextDate) return;

          get().updateActiveBatchState((batch) => {
            const manualOverrides = { ...(batch.settings?.manualOverrides || {}) };
            manualOverrides[lectureId] = {
              resolvedDate: nextDate,
            };
            let todayAssignments = batch.todayAssignments;
            if (
              todayAssignments &&
              todayAssignments.date === today &&
              Array.isArray(todayAssignments.lectureIds)
            ) {
              todayAssignments = {
                date: today,
                lectureIds: todayAssignments.lectureIds.filter(
                  (id) => String(id) !== String(lectureId)
                ),
              };
            }
            return {
              ...batch,
              todayAssignments,
              settings: {
                ...batch.settings,
                manualOverrides,
              },
            };
          });
        },

        swapLectures: (sourceId, targetId) => {
          const s = get();
          const schedule = s.schedule;
          if (!schedule || !sourceId || !targetId || sourceId === targetId) return;

          const sourceMeta = schedule.resolved?.[sourceId];
          const targetMeta = schedule.resolved?.[targetId];
          if (!sourceMeta || !targetMeta) return;

          const findLectureItem = (id, date) => {
            const list = schedule.dayMap?.[date] || [];
            return list.find((l) => String(l.id) === String(id));
          };

          const sourceItem = findLectureItem(sourceId, sourceMeta.resolvedDate);
          const targetItem = findLectureItem(targetId, targetMeta.resolvedDate);

          const sourceSlot = sourceItem?.slot;
          const targetSlot = targetItem?.slot;

          get().updateActiveBatchState((batch) => {
            const manualOverrides = { ...(batch.settings?.manualOverrides || {}) };
            manualOverrides[sourceId] = {
              resolvedDate: targetMeta.resolvedDate,
              slot: targetSlot,
            };
            manualOverrides[targetId] = {
              resolvedDate: sourceMeta.resolvedDate,
              slot: sourceSlot,
            };
            let todayAssignments = batch.todayAssignments;
            const currentToday = schedule.today || getToday();
            if (
              todayAssignments &&
              todayAssignments.date === currentToday &&
              Array.isArray(todayAssignments.lectureIds)
            ) {
              const ids = [...todayAssignments.lectureIds];
              const sIdx = ids.indexOf(sourceId);
              const tIdx = ids.indexOf(targetId);
              if (sIdx >= 0 && tIdx >= 0) {
                ids[sIdx] = targetId;
                ids[tIdx] = sourceId;
              }
              todayAssignments = {
                date: currentToday,
                lectureIds: ids,
              };
            }
            return {
              ...batch,
              todayAssignments,
              settings: {
                ...batch.settings,
                manualOverrides,
              },
            };
          });
        },

        reorderTodayLectures: (sourceId, targetId) => {
          get().swapLectures(sourceId, targetId);
        },

        resetLectureAdjustment: (lectureId) => {
          get().updateActiveBatchState((batch) => {
            if (!batch.settings?.manualOverrides?.[lectureId]) return batch;
            const manualOverrides = { ...batch.settings.manualOverrides };
            delete manualOverrides[lectureId];
            return {
              ...batch,
              settings: {
                ...batch.settings,
                manualOverrides,
              },
            };
          });
        },

        resetAllManualAdjustments: () => {
          get().updateActiveBatchState((batch) => ({
            ...batch,
            settings: {
              ...batch.settings,
              manualOverrides: {},
            },
          }));
        },

        setExtraLectureCount: (lectureOrSeriesKey, count) => {
          const key =
            typeof lectureOrSeriesKey === 'string'
              ? lectureOrSeriesKey
              : seriesKey(lectureOrSeriesKey);
          const nextCount = normalizeExtraLectureCounts({ [key]: count })[key] || 0;
          get().updateActiveBatchState((batch) => {
            const extraLectureCounts = { ...(batch.extraLectureCounts || {}) };
            if (nextCount > 0) extraLectureCounts[key] = nextCount;
            else delete extraLectureCounts[key];
            return {
              ...batch,
              extraLectureCounts,
              completions: pruneExtraCompletions(batch.completions, extraLectureCounts),
            };
          });
        },

        isCompleted: (id) => get().completions[id] === 'completed',
        getCompletionCount: () =>
          Object.values(get().completions).filter((v) => v === 'completed').length,
        getDateLectures: (date) => get().lectures.filter((l) => l.newStudyDate === date),

        // -------------------------------------------------------------------
        // Backup / Restore
        // -------------------------------------------------------------------
        exportBackup: (batchId = null) => {
          const s = get();
          if (batchId && s.batches[batchId]) {
            return {
              app: 'jee-planner-batch',
              version: 1,
              exportedAt: new Date().toISOString(),
              batch: s.batches[batchId],
            };
          }
          return {
            app: 'jee-planner',
            version: 8,
            exportedAt: new Date().toISOString(),
            batches: s.batches,
            activeBatchId: s.activeBatchId,
            defaultBatchId: s.defaultBatchId,
            theme: s.theme,
            designDefault: s.designDefault,
            designByPage: s.designByPage,
            completions: s.completions,
            settings: s.settings,
            extraLectureCounts: s.extraLectureCounts,
            // Adaptive plan state: routine template, marks, toggles, setup.
            routine: s.routine,
            routineSunday: s.routineSunday,
            routineLog: s.routineLog,
            adaptive: s.adaptive,
            setupDone: s.setupDone,
            dayStartOverrides: s.dayStartOverrides,
            routineEnriched: s.routineEnriched,
            routineClassRemoved: s.routineClassRemoved,
          };
        },

        importBackup: (data) => {
          const parsed = typeof data === 'string' ? JSON.parse(data) : data;
          if (
            !parsed ||
            (parsed.app !== 'jee-planner' && parsed.app !== 'jee-planner-batch')
          ) {
            throw new Error('Invalid backup - this is not a JEE Planner backup file');
          }

          const s = get();

          // Single batch file
          if (parsed.app === 'jee-planner-batch' && parsed.batch) {
            s.addBatch(parsed.batch, true);
            return;
          }

          // Full multi-batch backup (v7)
          if (parsed.batches && typeof parsed.batches === 'object') {
            const batches = {};
            Object.entries(parsed.batches).forEach(([id, b]) => {
              batches[id] = {
                ...b,
                completions: b.completions || {},
                extraLectureCounts: normalizeExtraLectureCounts(b.extraLectureCounts || {}),
                settings: b.settings || getDefaultBatchSettings('2026-09-11', '2026-12-25'),
              };
            });
            const activeBatchId =
              parsed.activeBatchId && batches[parsed.activeBatchId]
                ? parsed.activeBatchId
                : Object.keys(batches)[0];
            const defaultBatchId =
              parsed.defaultBatchId && batches[parsed.defaultBatchId]
                ? parsed.defaultBatchId
                : activeBatchId;

            set({
              batches,
              activeBatchId,
              defaultBatchId,
              theme: parsed.theme === 'dark' ? 'dark' : 'light',
              // Adaptive plan state rides along when the backup has it;
              // older backups simply leave the current values in place.
              ...(parsed.routine ? { routine: parsed.routine } : {}),
              ...(parsed.routineSunday ? { routineSunday: parsed.routineSunday } : {}),
              ...(parsed.routineLog ? { routineLog: parsed.routineLog } : {}),
              ...(parsed.adaptive ? { adaptive: parsed.adaptive } : {}),
              ...(parsed.setupDone !== undefined ? { setupDone: !!parsed.setupDone } : {}),
              ...(parsed.dayStartOverrides ? { dayStartOverrides: parsed.dayStartOverrides } : {}),
              ...(parsed.routineEnriched !== undefined ? { routineEnriched: !!parsed.routineEnriched } : {}),
              ...(parsed.routineClassRemoved !== undefined ? { routineClassRemoved: !!parsed.routineClassRemoved } : {}),
            });
            get().recompute();
            return;
          }

          // Legacy single-batch backup (v6 or earlier): restore into default batch
          const extraLectureCounts = normalizeExtraLectureCounts(parsed.extraLectureCounts || {});
          const currentBatch = s.batches[s.activeBatchId] || initialDefaultBatch;
          const { startDate: origStart, endDate: origEnd } = getBatchOriginalDates(currentBatch.lectures);
          const initialOff = getDefaultBatchSettings(origStart, origEnd).offDays;
          const offDays = Array.isArray(parsed.settings?.offDays)
            ? parsed.settings.offDays
            : initialOff;

          const updatedBatch = {
            ...currentBatch,
            completions: pruneExtraCompletions(
              typeof parsed.completions === 'object' ? parsed.completions : {},
              extraLectureCounts
            ),
            extraLectureCounts,
            settings: {
              offDays: [...new Set(offDays)].sort(),
              startDate: parsed.settings?.startDate || origStart,
              previewDate: parsed.settings?.previewDate || '',
              autoShift: parsed.settings?.autoShift !== false,
              phaseRanges: parsed.settings?.phaseRanges || null,
              chapterPhases: parsed.settings?.chapterPhases || {},
            },
          };

          set({
            batches: { ...s.batches, [currentBatch.id]: updatedBatch },
            theme: parsed.theme === 'dark' ? 'dark' : 'light',
          });
          get().recompute();
        },
      };
    },
    {
      name: 'jee-planner-storage',
      partialize: (state) => ({
        batches: state.batches,
        activeBatchId: state.activeBatchId,
        defaultBatchId: state.defaultBatchId,
        theme: state.theme,
        designDefault: state.designDefault,
        designByPage: state.designByPage,
        currentPage: state.currentPage,
        sync: state.sync,
        routine: state.routine,
        routineSunday: state.routineSunday,
        routineLog: state.routineLog,
        routineEnriched: state.routineEnriched,
        routineClassRemoved: state.routineClassRemoved,
        adaptive: state.adaptive,
        appIcon: state.appIcon,
        appSplash: state.appSplash,
        lectureTitles: state.lectureTitles,
        setupDone: state.setupDone,
        boardConsolidatedFor: state.boardConsolidatedFor,
        boardConsolidationReport: state.boardConsolidationReport,
        dayStartOverrides: state.dayStartOverrides,
        routineAnchoredTwelve: state.routineAnchoredTwelve,
        routineLunchMorning: state.routineLunchMorning,
      }),
      version: 11,
      // Runs on every rehydrate, not only when the persist version bumps: a
      // dataset change is not a storage-version change, and the old plan's
      // resolution must never survive one.
      merge: (persisted, current) => {
        const base = { ...current, ...(persisted || {}) };
        if (base.batches && typeof base.batches === 'object' && base.batches[MHBOARD34_BATCH_ID]) {
          const reconciled = reconcileDatasetChange(base.batches[MHBOARD34_BATCH_ID], mhBoard34Dataset);
          if (reconciled.changed) {
            base.batches = { ...base.batches, [MHBOARD34_BATCH_ID]: reconciled.batch };
          }
        }
        return base;
      },
      migrate: (persisted) => {
        const base = persisted || {};
        // v11: flat icon ids replaced by the cinematic set
        if (!['monogram', 'climber', 'chess', 'crown', 'hourglass', 'target'].includes(base.appIcon)) base.appIcon = 'monogram';
        if (!base.lectureTitles || typeof base.lectureTitles !== 'object') base.lectureTitles = {};
        // Anyone with stored data has already used the app: never show setup.
        if (base.setupDone === undefined) base.setupDone = true;
        // If persisted data already has batches, retain them and ensure inbuilt batches exist
        if (base.batches && typeof base.batches === 'object') {
          if (base.batches[DEFAULT_BATCH_ID]) {
            base.batches[DEFAULT_BATCH_ID].isInbuilt = true;
          } else {
            base.batches[DEFAULT_BATCH_ID] = initialDefaultBatch;
          }
          if (base.batches[MISSION100_BATCH_ID]) {
            const mBatch = base.batches[MISSION100_BATCH_ID];
            mBatch.isInbuilt = true;
            mBatch.dailyCap = 3;
            if (!mBatch.settings) mBatch.settings = initialMission100Batch.settings;
            mBatch.settings.adaptivePhases = false;
            mBatch.settings.dailyCap = 3;
            if (
              !mBatch.lectures ||
              mBatch.lectures.length < 209
            ) {
              mBatch.lectures = initialMission100Batch.lectures;
              mBatch.dashboard = initialMission100Batch.dashboard;
              mBatch.chapterProgress = initialMission100Batch.chapterProgress;
            }
          } else {
            base.batches[MISSION100_BATCH_ID] = initialMission100Batch;
          }
          if (base.batches[MHBOARD_BATCH_ID]) {
            const mhBatch = base.batches[MHBOARD_BATCH_ID];
            mhBatch.isInbuilt = true;
            if (!mhBatch.settings) mhBatch.settings = initialMhBoardBatch.settings;
            if (!mhBatch.lectures || mhBatch.lectures.length < 70) {
              mhBatch.lectures = initialMhBoardBatch.lectures;
              mhBatch.dashboard = initialMhBoardBatch.dashboard;
              mhBatch.chapterProgress = initialMhBoardBatch.chapterProgress;
            }
          } else {
            base.batches[MHBOARD_BATCH_ID] = initialMhBoardBatch;
          }
          if (base.batches[MHBOARD34_BATCH_ID]) {
            const mh34 = base.batches[MHBOARD34_BATCH_ID];
            mh34.isInbuilt = true;
            mh34.hideFoundationPlan = true;
            if (!mh34.settings) mh34.settings = initialMhBoard34Batch.settings;
            if (!mh34.datasetVersion || mh34.datasetVersion !== initialMhBoard34Batch.datasetVersion) {
              mh34.datasetVersion = initialMhBoard34Batch.datasetVersion;
              mh34.lectures = initialMhBoard34Batch.lectures;
              mh34.planItems = initialMhBoard34Batch.planItems;
              mh34.dashboard = initialMhBoard34Batch.dashboard;
              mh34.chapterProgress = initialMhBoard34Batch.chapterProgress;
            }
            if (!mh34.lectures || mh34.lectures.length < initialMhBoard34Batch.lectures.length) {
              mh34.lectures = initialMhBoard34Batch.lectures;
              mh34.dashboard = initialMhBoard34Batch.dashboard;
              mh34.chapterProgress = initialMhBoard34Batch.chapterProgress;
            }
          } else {
            base.batches[MHBOARD34_BATCH_ID] = initialMhBoard34Batch;
          }
          if (base.batches[YALGAAR_BATCH_ID]) {
            const stored = base.batches[YALGAAR_BATCH_ID];
            if (!stored.settings) stored.settings = initialYalgaarBatch.settings;
            const reconciled = reconcileYalgaarDatasetChange(stored, yalgaarDataset, initialYalgaarBatch);
            base.batches[YALGAAR_BATCH_ID] = { ...reconciled.batch, isInbuilt: true };
          } else {
            base.batches[YALGAAR_BATCH_ID] = initialYalgaarBatch;
          }
          // Repair any batch whose settings came in partial (imported or older sync data).
          Object.values(base.batches).forEach((b) => {
            if (!b || !Array.isArray(b.lectures) || !b.lectures.length) return;
            const range = getBatchOriginalDates(b.lectures);
            b.settings = normalizeBatchSettings(b.settings, range.startDate, range.endDate);
          });
          return {
            ...base,
            activeBatchId: base.activeBatchId || DEFAULT_BATCH_ID,
            defaultBatchId: base.defaultBatchId || DEFAULT_BATCH_ID,
          };
        }

        // Migrate legacy store (v6 or earlier) into the default batch
        const extraLectureCounts = normalizeExtraLectureCounts(base.extraLectureCounts || {});
        const legacyOffDays = base.settings?.offDays || (defaultDates ? initialDefaultBatch.settings.offDays : []);
        const mergedSettings = {
          offDays: legacyOffDays,
          startDate: base.settings?.startDate || defaultDates.startDate,
          previewDate: base.settings?.previewDate || '',
          autoShift: base.settings?.autoShift !== false,
          adaptivePhases: true,
          dailyCap: null,
          phaseRanges: base.settings?.phaseRanges || null,
          chapterPhases: base.settings?.chapterPhases || {},
        };

        const migratedDefaultBatch = {
          id: DEFAULT_BATCH_ID,
          name: 'JEE Master 2026',
          isInbuilt: true,
          dashboard: dataset.dashboard,
          lectures: dataset.lectures,
          chapterProgress: dataset.chapterProgress,
          completions: pruneExtraCompletions(base.completions || {}, extraLectureCounts),
          extraLectureCounts,
          settings: mergedSettings,
          createdAt: '2026-09-11',
        };

        return {
          theme: base.theme || 'light',
          currentPage: base.currentPage || 'today',
          batches: {
            [DEFAULT_BATCH_ID]: migratedDefaultBatch,
            [MISSION100_BATCH_ID]: initialMission100Batch,
            [MHBOARD_BATCH_ID]: initialMhBoardBatch,
            [YALGAAR_BATCH_ID]: initialYalgaarBatch,
          },
          activeBatchId: DEFAULT_BATCH_ID,
          defaultBatchId: DEFAULT_BATCH_ID,
          sync: {
            token: '',
            owner: 'anurag008w',
            repo: 'jee-planner-data',
            branch: 'main',
            path: 'planner-data.json',
            lastRemoteSha: '',
            lastSyncedAt: '',
            lastSnapshot: '',
            ...(base.sync || {}),
          },
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          // One-time: older saved routines get a Work slot inserted.
          // Only the missing type is added; his blocks, order and wake time stay.
          if (!state.routineEnriched && state.routine && Array.isArray(state.routine.blocks)) {
            state.routine = enrichRoutine(state.routine);
            state.routineEnriched = true;
          }
          // One-time: the auto-inserted Class / Coaching block is removed (he
          // already has coaching in his own setup). Only the enrichment's own
          // block is touched, never one he made himself.
          if (!state.routineClassRemoved && state.routine && Array.isArray(state.routine.blocks)) {
            state.routine = removeAutoClassBlock(state.routine);
            state.routineClassRemoved = true;
          }
          // One-time: his lectures run 12:00-19:30 at the library, so the day
          // is rebuilt around that - study and practice from 12:00 onward, no
          // class slot, his own blocks, minutes and wake time kept.
          if (!state.routineAnchoredTwelve && state.routine && Array.isArray(state.routine.blocks)) {
            state.routine = rebuildAroundLectures(state.routine);
            state.routineAnchoredTwelve = true;
          }
          // Lunch belongs to the morning now (his rule, 10 Dec), so a routine
          // built with an afternoon lunch is rebuilt once around the new day.
          if (!state.routineLunchMorning && state.routine && Array.isArray(state.routine.blocks)) {
            // The saved routine still carried the old 6 AM template. He cannot
            // wake before 8, and lunch sits before the lectures, so the day is
            // rebuilt once around an 8 AM wake.
            state.routine = { ...rebuildAroundLectures(state.routine), wakeTime: '08:00' };
            state.routineLunchMorning = true;
          }
          if (!state.batches) state.batches = {};
          if (!state.batches[DEFAULT_BATCH_ID]) {
            state.batches[DEFAULT_BATCH_ID] = JSON.parse(JSON.stringify(initialDefaultBatch));
          } else {
            state.batches[DEFAULT_BATCH_ID].isInbuilt = true;
          }
          if (!state.batches[MISSION100_BATCH_ID]) {
            state.batches[MISSION100_BATCH_ID] = JSON.parse(JSON.stringify(initialMission100Batch));
          } else {
            const mBatch = state.batches[MISSION100_BATCH_ID];
            mBatch.isInbuilt = true;
            if (mBatch.dailyCap === undefined) mBatch.dailyCap = 3;
            if (!mBatch.settings) mBatch.settings = JSON.parse(JSON.stringify(initialMission100Batch.settings));
            if (mBatch.settings.adaptivePhases === undefined) mBatch.settings.adaptivePhases = false;
            if (mBatch.settings.dailyCap === undefined) mBatch.settings.dailyCap = 3;
            if (
              !mBatch.lectures ||
              mBatch.lectures.length < 209
            ) {
              mBatch.lectures = initialMission100Batch.lectures;
              mBatch.dashboard = initialMission100Batch.dashboard;
              mBatch.chapterProgress = initialMission100Batch.chapterProgress;
            }
          }
          if (!state.batches[MHBOARD_BATCH_ID]) {
            state.batches[MHBOARD_BATCH_ID] = JSON.parse(JSON.stringify(initialMhBoardBatch));
          } else {
            const mhBatch = state.batches[MHBOARD_BATCH_ID];
            mhBatch.isInbuilt = true;
            if (!mhBatch.settings) mhBatch.settings = JSON.parse(JSON.stringify(initialMhBoardBatch.settings));
            if (!mhBatch.lectures || mhBatch.lectures.length < 70) {
              mhBatch.lectures = initialMhBoardBatch.lectures;
              mhBatch.dashboard = initialMhBoardBatch.dashboard;
              mhBatch.chapterProgress = initialMhBoardBatch.chapterProgress;
            }
          }
          if (!state.batches[MHBOARD34_BATCH_ID]) {
            state.batches[MHBOARD34_BATCH_ID] = JSON.parse(JSON.stringify(initialMhBoard34Batch));
          } else {
            const mh34 = state.batches[MHBOARD34_BATCH_ID];
            mh34.isInbuilt = true;
            mh34.hideFoundationPlan = true;
            if (!mh34.settings) mh34.settings = JSON.parse(JSON.stringify(initialMhBoard34Batch.settings));
            if (!mh34.datasetVersion || mh34.datasetVersion !== initialMhBoard34Batch.datasetVersion) {
              mh34.datasetVersion = initialMhBoard34Batch.datasetVersion;
              mh34.lectures = JSON.parse(JSON.stringify(initialMhBoard34Batch.lectures));
              mh34.planItems = JSON.parse(JSON.stringify(initialMhBoard34Batch.planItems));
              mh34.dashboard = initialMhBoard34Batch.dashboard;
              mh34.chapterProgress = initialMhBoard34Batch.chapterProgress;
            }
            if (!mh34.lectures || mh34.lectures.length < initialMhBoard34Batch.lectures.length) {
              mh34.lectures = initialMhBoard34Batch.lectures;
              mh34.dashboard = initialMhBoard34Batch.dashboard;
              mh34.chapterProgress = initialMhBoard34Batch.chapterProgress;
            }
          }
          if (!state.batches[YALGAAR_BATCH_ID]) {
            state.batches[YALGAAR_BATCH_ID] = JSON.parse(JSON.stringify(initialYalgaarBatch));
          } else {
            const stored = state.batches[YALGAAR_BATCH_ID];
            if (!stored.settings) stored.settings = JSON.parse(JSON.stringify(initialYalgaarBatch.settings));
            const reconciled = reconcileYalgaarDatasetChange(stored, yalgaarDataset, initialYalgaarBatch);
            state.batches[YALGAAR_BATCH_ID] = { ...reconciled.batch, isInbuilt: true };
          }
          // Preview date is a testing switch, not a setting that should survive a
          // restart: a stale one silently holds the whole app on another day.
          // Cleared once per app start, before the schedule is recomputed.
          let previewCleared = false;
          Object.values(state.batches || {}).forEach((b) => {
            if (b && b.settings && b.settings.previewDate) {
              b.settings.previewDate = '';
              previewCleared = true;
            }
          });
          if (state.settings && state.settings.previewDate) {
            state.settings = { ...state.settings, previewDate: '' };
            previewCleared = true;
          }
          if (previewCleared) state.previewClearedOnStart = true;

          // On fresh load, if user set a default batch, open that default batch
          const target = state.defaultBatchId || state.activeBatchId || DEFAULT_BATCH_ID;
          if (state.batches && state.batches[target]) {
            state.activeBatchId = target;
          }
          if (typeof state.recompute === 'function') state.recompute();
        }
      },
    }
  )
);

export default useStore;
