// 8 · Scroll hint above the dock. Hidden after the first scroll and while looking around.
export function ScrollHint() {
  return <p className="hud-hint hud-label" aria-hidden="true">Scroll for the next band <span className="hud-hint-arrow">↓</span></p>;
}
