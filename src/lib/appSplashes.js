// Cinematic splash screens. The boot splash reads the saved choice straight
// from localStorage before React loads, so this module is only the picker
// metadata + thumbnails used inside the app.
export const APP_SPLASHES = [
  { id: 'crimson-moon', label: 'Crimson Moon', desc: 'Summit climb under a red moon', thumb: 'splash/crimson-moon.png', tint: 'hue-rotate(-18deg) saturate(1.35) brightness(.78) contrast(1.06)' },
  { id: 'embers', label: 'Embers', desc: 'Golden embers rising in the dark', thumb: 'splash/embers.png' },
  { id: 'grandmaster', label: 'Grandmaster', desc: 'Chess king on the board', thumb: 'splash/grandmaster.png' },
  { id: 'study-desk', label: 'Study Desk', desc: 'Purple night desk by the window', thumb: 'splash/study-desk.png' },
  { id: 'math-board', label: 'Math Board', desc: 'Chalk math on a dark board', thumb: 'splash/math-board.png' },
  { id: 'mountain-dawn', label: 'Mountain Dawn', desc: 'First light on the summit trail', thumb: 'splash/mountain-dawn.png' },
  { id: 'red-moon', label: 'Red Moon', desc: 'Anime night under a crimson moon', thumb: 'splash/red-moon.png' },
  { id: 'aurora', label: 'Aurora', desc: 'Soft color waves, pure CSS', thumb: 'splash/thumb-aurora.png' },
  { id: 'minimal', label: 'Midnight', desc: 'Pure black, glowing icon', thumb: 'splash/thumb-minimal.png' },
];

export const getAppSplash = (id) => APP_SPLASHES.find((s) => s.id === id) || APP_SPLASHES[0];

export const splashThumb = (id) => `${import.meta.env.BASE_URL}${getAppSplash(id).thumb}`;
