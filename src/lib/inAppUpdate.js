import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

const ApkUpdater = Capacitor.isNativePlatform() ? registerPlugin('ApkUpdater') : null;

export const isNativeApp = () => Capacitor.isNativePlatform();

export const normalizeVersion = (value) => String(value || '').trim().replace(/^v/i, '');

const versionParts = (value) => normalizeVersion(value)
  .split(/[.+-]/)
  .slice(0, 3)
  .map((part) => parseInt(part, 10) || 0);

/** 1 when a is newer than b, -1 when older, 0 when equal. */
export const compareVersions = (a, b) => {
  const left = versionParts(a);
  const right = versionParts(b);
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
};

/**
 * Mirrors for the release APK. The CDN copy is the same signed file published
 * under apk/ in the repo; GitHub stays as the fallback and as the source of
 * truth for the release itself.
 */
export const apkMirrors = (asset, releaseTag) => {
  if (!asset?.browser_download_url) return [];
  const name = String(asset.name || '').trim();
  const list = [];
  const tag = String(releaseTag || '').trim();
  if (name && tag) list.push(`https://cdn.jsdelivr.net/gh/anurag008w/jee-planner@apk-${tag}/apk/${name}`);
  list.push(asset.browser_download_url);
  return list;
};

export const shaFromAsset = (asset) => {
  const digest = String(asset?.digest || '');
  return digest.startsWith('sha256:') ? digest.slice(7) : '';
};

export const pickApkAsset = (release) => {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  return assets.find((asset) => /\.apk$/i.test(asset?.name || '')) || null;
};

export const formatBytes = (bytes) => {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
};

/**
 * Drives the in-app update: download the release APK inside the app with
 * progress, then hand it to the Android installer. Everything is a no-op on
 * the web build, where the caller keeps the browser link.
 */
export function useInAppUpdate({ latest, installedVersion }) {
  const [info, setInfo] = useState(null);
  const [phase, setPhase] = useState('idle');
  const [percent, setPercent] = useState(0);
  const [received, setReceived] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [storage, setStorage] = useState(null);
  const [saved, setSaved] = useState(null);
  const listenerRef = useRef(null);

  const native = isNativeApp();
  const version = info?.versionName || installedVersion || '';
  const asset = pickApkAsset(latest);
  const available = native && !!asset && compareVersions(latest?.tag_name, version) > 0;

  useEffect(() => {
    if (!native || !ApkUpdater) return;
    let alive = true;
    ApkUpdater.getInfo()
      .then((res) => {
        if (!alive) return;
        setInfo(res);
        if (res?.storage) setStorage(res.storage);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [native]);

  useEffect(() => () => {
    if (listenerRef.current) {
      listenerRef.current.remove?.();
      listenerRef.current = null;
    }
  }, []);

  const detach = useCallback(() => {
    if (listenerRef.current) {
      listenerRef.current.remove?.();
      listenerRef.current = null;
    }
  }, []);

  const installDownloaded = useCallback(async (name) => {
    setPhase('installing');
    setError('');
    try {
      const res = await ApkUpdater.install({ fileName: name });
      if (res?.needsPermission) {
        setPhase('permission');
        return;
      }
      setPhase('done');
    } catch (err) {
      setPhase('error');
      setError(err?.message || 'Installer could not be opened.');
    }
  }, []);

  const start = useCallback(async () => {
    if (!native || !ApkUpdater || !asset) return;
    detach();
    setError('');
    setPercent(0);
    setReceived(0);
    setTotal(asset.size || 0);
    setPhase('downloading');
    const name = `JEE-Planner-${latest?.tag_name ? latest.tag_name.replace(/^v/i, 'v') : 'update'}.apk`;
    setFileName(name);
    try {
      listenerRef.current = await ApkUpdater.addListener('progress', (data) => {
        if (typeof data?.percent === 'number' && data.percent >= 0) setPercent(data.percent);
        if (typeof data?.received === 'number') setReceived(data.received);
        if (typeof data?.total === 'number' && data.total > 0) setTotal(data.total);
      });
      const sources = apkMirrors(asset, latest?.tag_name);
      const res = await ApkUpdater.download({
        url: sources[0] || asset.browser_download_url,
        mirrors: sources.slice(1),
        fileName: name,
        size: asset.size || 0,
        sha256: shaFromAsset(asset),
      });
      detach();
      setPercent(100);
      setSaved(res && res.saved ? {
        name: res.savedName || name,
        label: res.savedLabel || 'Downloads',
        path: res.savedPath || '',
        mode: res.savedMode || 'default',
        error: '',
      } : (res ? { name, label: '', path: '', mode: 'cache', error: res.saveError || 'Copy to your folder failed' } : null));
      await installDownloaded(name);
    } catch (err) {
      detach();
      setPhase('error');
      setError(err?.message || 'Download failed.');
    }
  }, [asset, detach, installDownloaded, latest, native]);

  const retryInstall = useCallback(() => {
    if (fileName) installDownloaded(fileName);
  }, [fileName, installDownloaded]);

  const grantPermission = useCallback(async () => {
    if (!ApkUpdater) return;
    try {
      await ApkUpdater.openInstallSettings();
      setPhase('permission');
    } catch (err) {
      setPhase('error');
      setError(err?.message || 'Could not open the Android settings screen.');
    }
  }, []);

  const cancel = useCallback(async () => {
    try { await ApkUpdater?.cancelDownload(); } catch { /* ignore */ }
    detach();
    setPhase('idle');
  }, [detach]);

  const chooseFolder = useCallback(async () => {
    if (!ApkUpdater) return null;
    try {
      const res = await ApkUpdater.chooseStorage();
      setStorage(res);
      return res;
    } catch (err) {
      if (String(err?.message || '').toLowerCase().includes('cancel')) return null;
      setError(err?.message || 'Could not change the save folder.');
      return null;
    }
  }, []);

  const resetFolder = useCallback(async () => {
    if (!ApkUpdater) return null;
    try {
      const res = await ApkUpdater.useDefaultStorage();
      setStorage(res);
      return res;
    } catch {
      return null;
    }
  }, []);

  const refreshPermission = useCallback(async () => {
    if (!ApkUpdater) return false;
    try {
      const res = await ApkUpdater.canInstall();
      setInfo((prev) => ({ ...(prev || {}), canInstall: !!res?.canInstall }));
      return !!res?.canInstall;
    } catch {
      return false;
    }
  }, []);

  return {
    native,
    info,
    version,
    available,
    asset,
    phase,
    percent,
    received,
    total,
    error,
    fileName,
    storage,
    saved,
    chooseFolder,
    resetFolder,
    start,
    cancel,
    retryInstall,
    grantPermission,
    refreshPermission,
  };
}
