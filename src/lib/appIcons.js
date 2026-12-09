// Cinematic app icons. Picking one in Settings swaps the in-app logo,
// favicon, PWA install icon and (on the Android app) the launcher icon.
import { Capacitor, registerPlugin } from '@capacitor/core';

const IconSwitcher = Capacitor.isNativePlatform() ? registerPlugin('IconSwitcher') : null;

export const APP_ICONS = [
  { id: 'monogram', label: 'Crowned R', desc: 'Silver R, gold crown, crimson ribbon' },
  { id: 'climber', label: 'Summit', desc: 'Lone climber under the moon' },
  { id: 'chess', label: 'Grandmaster', desc: 'Golden king with a red halo' },
  { id: 'crown', label: 'Crown', desc: 'Royal gold crown with ruby gems' },
  { id: 'hourglass', label: 'Timekeeper', desc: 'Golden hourglass over an ancient book' },
  { id: 'target', label: 'Target', desc: 'Golden target, arrow and rising bars' },
];

export const getAppIcon = (id) => APP_ICONS.find((i) => i.id === id) || APP_ICONS[0];

export const iconUrl = (id, size = 192) =>
  `${import.meta.env.BASE_URL}icons/${getAppIcon(id).id}-${size}.png`;

export function applyAppIcon(id) {
  const icon = getAppIcon(id);
  let link = document.querySelector("link[rel='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.type = 'image/png';
  link.href = iconUrl(icon.id, 32);
  const apple = document.querySelector("link[rel='apple-touch-icon']");
  if (apple) apple.href = iconUrl(icon.id, 180);
  const manifest = document.querySelector("link[rel='manifest']");
  if (manifest) manifest.href = `${import.meta.env.BASE_URL}manifest-${icon.id}.webmanifest`;
  if (IconSwitcher) IconSwitcher.setIcon({ id: icon.id }).catch(() => {});
}
