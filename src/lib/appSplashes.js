// Splash frames. Each one is a CSS gradient painted by the boot splash in
// index.html, so the picker shows the same gradient as its swatch and the app
// ships no splash bitmaps at all. The boot splash reads the saved choice
// straight from localStorage before React loads.
export const APP_SPLASHES = [
  { id: 'crimson-moon', label: 'Crimson Moon', desc: 'Crimson glow over ink', swatch: 'radial-gradient(120% 85% at 78% 12%, rgba(224,71,92,.55) 0%, transparent 58%), radial-gradient(100% 70% at 12% 88%, rgba(91,91,214,.45) 0%, transparent 60%), linear-gradient(160deg,#14101A,#0A0B10)' },
  { id: 'embers', label: 'Embers', desc: 'Warm glow from below', swatch: 'radial-gradient(80% 60% at 50% 100%, rgba(214,122,40,.6) 0%, transparent 62%), linear-gradient(180deg,#0B0A0C,#12100F)' },
  { id: 'grandmaster', label: 'Grandmaster', desc: 'Violet halo, centre stage', swatch: 'radial-gradient(95% 70% at 50% 24%, rgba(123,123,247,.5) 0%, transparent 62%), linear-gradient(200deg,#101018,#08080C)' },
  { id: 'study-desk', label: 'Study Desk', desc: 'Desk light, late night', swatch: 'radial-gradient(70% 55% at 24% 22%, rgba(123,123,247,.4) 0%, transparent 60%), radial-gradient(90% 70% at 80% 90%, rgba(43,34,82,.7) 0%, transparent 65%), linear-gradient(180deg,#0C0D16,#08080E)' },
  { id: 'math-board', label: 'Math Board', desc: 'Chalk lines on slate', swatch: 'repeating-linear-gradient(115deg, rgba(255,255,255,.06) 0 2px, transparent 2px 26px), radial-gradient(90% 70% at 50% 30%, rgba(52,74,92,.6) 0%, transparent 65%), linear-gradient(180deg,#0A0E10,#07090B)' },
  { id: 'mountain-dawn', label: 'Mountain Dawn', desc: 'First light, cool sky', swatch: 'radial-gradient(120% 70% at 50% 100%, rgba(233,174,92,.45) 0%, transparent 58%), radial-gradient(90% 60% at 50% 8%, rgba(123,123,247,.35) 0%, transparent 62%), linear-gradient(180deg,#0B0C14,#0A0B10)' },
  { id: 'red-moon', label: 'Red Moon', desc: 'A single red moon', swatch: 'radial-gradient(46% 34% at 72% 24%, rgba(226,58,74,.6) 0%, rgba(226,58,74,.12) 60%, transparent 72%), radial-gradient(120% 90% at 20% 92%, rgba(60,20,40,.7) 0%, transparent 60%), linear-gradient(170deg,#0D070C,#08060A)' },
  { id: 'aurora', label: 'Aurora', desc: 'Soft colour waves', swatch: 'radial-gradient(120% 90% at 15% 10%, rgba(123,123,247,.5) 0%, transparent 55%), radial-gradient(100% 80% at 85% 15%, rgba(62,207,158,.3) 0%, transparent 50%), radial-gradient(120% 100% at 80% 90%, rgba(169,140,255,.35) 0%, transparent 55%), #0A0B10' },
  { id: 'minimal', label: 'Midnight', desc: 'Almost black', swatch: 'radial-gradient(90% 55% at 50% 38%, rgba(123,123,247,.28) 0%, transparent 65%), #08080C' },
];

export const getAppSplash = (id) => APP_SPLASHES.find((s) => s.id === id) || APP_SPLASHES[0];

