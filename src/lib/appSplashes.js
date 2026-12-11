// Splash variants. Each one is the artwork he named, shipped as a photograph in
// public/splash/ and painted by the boot splash in index.html before React
// loads. The composition on top (crown, RANKUP, tagline, loading bar) is the
// app's own layer, so no variant bakes a wordmark or an icon into the image.
export const APP_SPLASHES = [
  { id: 'embers', label: 'Embers', desc: 'Warm glow from below', thumb: 'splash/embers-thumb.jpg' },
  { id: 'mountain', label: 'Mountain', desc: 'Climber on the peak', thumb: 'splash/mountain-thumb.jpg' },
  { id: 'chess', label: 'Chess', desc: 'Gold king, red halo', thumb: 'splash/chess-thumb.jpg' },
];

export const getAppSplash = (id) => APP_SPLASHES.find((s) => s.id === id) || APP_SPLASHES[0];
