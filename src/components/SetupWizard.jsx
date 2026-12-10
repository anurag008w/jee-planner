// First-time quick setup. Shows only on a fresh install (no saved data):
// pick a batch, a usual wake time and rough study hours; the routine
// template and active batch are seeded from the answers. Skippable, and it
// never touches existing users (their stored data marks setup as done).
import { useState } from 'react';
import useStore from '../store/useStore';
import InfoSheet from './InfoSheet';
import { Sparkles, Info, Sunrise, Layers, Clock3, ChevronRight } from 'lucide-react';

const HOUR_CHOICES = [
  { value: 3, label: '2-4 hrs' },
  { value: 6, label: '5-7 hrs' },
  { value: 8, label: '8-9 hrs' },
  { value: 10, label: '10+ hrs' },
];

const HELP = {
  batch: {
    title: 'Study batch',
    body: 'Your batch is the lecture plan the app schedules for you. Pick the one you are studying right now. You can switch or add batches later in Settings.',
  },
  wake: {
    title: 'Usual wake time',
    body: 'Every block in your daily routine is timed from when your day starts. Pick your usual time, not your ideal one. You can change it any day with "Start my day now" on the Routine page.',
  },
  hours: {
    title: 'Study hours',
    body: 'A rough honest number is enough. The app uses it to decide how many study blocks your day gets. It learns your real pace as you mark blocks and adjusts from there.',
  },
};

export default function SetupWizard() {
  const { batches, activeBatchId, applyQuickSetup, setSetupDone } = useStore();
  const [batchId, setBatchId] = useState(activeBatchId);
  const [wakeTime, setWakeTime] = useState('08:00');
  const [hours, setHours] = useState(6);
  const [info, setInfo] = useState(null);

  const batchList = Object.values(batches || {});

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative card-surface ui-setup w-full max-w-md p-6 animate-fadeIn max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="ui-setup-badge w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white grid place-items-center shadow-lg">
            <Sparkles size={17} />
          </div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Quick setup</h2>
        </div>
        <p className="text-[12px] text-gray-500 dark:text-gray-400 mb-5">
          Three answers and your plan is ready. Everything can be changed later.
        </p>

        {/* Batch */}
        <div className="mb-5">
          <div className="flex items-center gap-1.5 mb-2">
            <Layers size={13} className="text-indigo-500" />
            <span className="text-[12px] font-semibold text-gray-900 dark:text-white">Which batch are you studying?</span>
            <button onClick={() => setInfo(HELP.batch)} aria-label="About batches" className="text-gray-400 hover:text-indigo-500 transition-colors">
              <Info size={13} />
            </button>
          </div>
          <select value={batchId} onChange={(e) => setBatchId(e.target.value)} className="field text-xs w-full">
            {batchList.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>

        {/* Wake time */}
        <div className="mb-5">
          <div className="flex items-center gap-1.5 mb-2">
            <Sunrise size={13} className="text-amber-500" />
            <span className="text-[12px] font-semibold text-gray-900 dark:text-white">When do you usually start your day?</span>
            <button onClick={() => setInfo(HELP.wake)} aria-label="About wake time" className="text-gray-400 hover:text-indigo-500 transition-colors">
              <Info size={13} />
            </button>
          </div>
          <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value || '08:00')} className="field text-xs" />
        </div>

        {/* Study hours */}
        <div className="mb-6">
          <div className="flex items-center gap-1.5 mb-2">
            <Clock3 size={13} className="text-teal-500" />
            <span className="text-[12px] font-semibold text-gray-900 dark:text-white">How many hours can you study on a normal day?</span>
            <button onClick={() => setInfo(HELP.hours)} aria-label="About study hours" className="text-gray-400 hover:text-indigo-500 transition-colors">
              <Info size={13} />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {HOUR_CHOICES.map((c) => (
              <button
                key={c.value}
                onClick={() => setHours(c.value)}
                className={`px-2 py-2 rounded-xl border text-[11.5px] font-semibold transition-colors ${
                  hours === c.value
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:border-indigo-300'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => applyQuickSetup({ batchId, wakeTime, studyHours: hours })}
          className="btn btn-primary w-full justify-center px-4 py-2.5 text-[13px]"
        >
          Set up my plan <ChevronRight size={14} />
        </button>
        <button
          onClick={() => setSetupDone(true)}
          className="w-full text-center text-[11px] text-gray-400 hover:text-gray-500 mt-3 transition-colors"
        >
          Skip for now, I will set it up myself
        </button>
      </div>
      <InfoSheet info={info} onClose={() => setInfo(null)} />
    </div>
  );
}
