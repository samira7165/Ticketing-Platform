// The experience's mute setting, shared by anything that plays sound (none yet). Remembered on this device.
import { useSyncExternalStore } from 'react';

const KEY = 'gpc-muted';
const subs = new Set<() => void>();
let muted: boolean | null = null;

const get = () => {
  if (muted === null) { try { muted = localStorage.getItem(KEY) === '1'; } catch { muted = false; } }
  return muted;
};
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export function setMuted(on: boolean) {
  muted = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
  subs.forEach((f) => f());
}
export const useMuted = () => useSyncExternalStore(subscribe, get, () => false);
