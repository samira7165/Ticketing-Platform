'use client';

// First visit only: a one-line tip over the dock and one over the map. Dismissed together; remembered on this device.
import { useEffect, useState } from 'react';

const KEY = 'gpc-hud-tips';

export function FirstTips() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem(KEY) !== '1') setShow(true); } catch {}
  }, []);
  if (!show) return null;
  const close = () => {
    setShow(false);
    try { localStorage.setItem(KEY, '1'); } catch {}
  };
  return (
    <>
      <div className="hud-tip hud-tip-dock" role="note">
        Tap a zone to visit it
        <button type="button" onClick={close} aria-label="Dismiss tips">Got it</button>
      </div>
      <div className="hud-tip hud-tip-map" role="note">Your festival map</div>
    </>
  );
}
