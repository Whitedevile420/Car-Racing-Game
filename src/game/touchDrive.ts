export interface TouchDragOptions {
  deadzonePx?: number;
  maxRadiusPx?: number;
}

export interface TouchDragResult {
  steer: number; // +1 = left, -1 = right (matches physics convention)
  throttle: number; // 0..1 forward speed
  brake: number; // 0..1 brake / reverse
  knobX: number; // clamped visual offset in px
  knobY: number; // clamped visual offset in px
  distancePx: number;
}

function normalizeAxis(deltaPx: number, deadzonePx: number, maxRadiusPx: number): number {
  const abs = Math.abs(deltaPx);
  if (abs <= deadzonePx) return 0;
  const span = Math.max(1, maxRadiusPx - deadzonePx);
  const mag = Math.min(1, (abs - deadzonePx) / span);
  return deltaPx >= 0 ? mag : -mag;
}

/**
 * Converts a touch/pointer drag offset relative to the touch anchor point
 * into proportional steering (+1 left, -1 right), throttle (drag up), and
 * brake/reverse (drag down) controls. Pure function for deterministic testing.
 */
export function computeTouchDragInput(
  startX: number,
  startY: number,
  curX: number,
  curY: number,
  opts: TouchDragOptions = {}
): TouchDragResult {
  const deadzonePx = opts.deadzonePx ?? 8;
  const maxRadiusPx = opts.maxRadiusPx ?? 56;

  const dx = curX - startX;
  const dy = curY - startY;
  const distancePx = Math.hypot(dx, dy);

  const clampScale = distancePx > maxRadiusPx && distancePx > 0 ? maxRadiusPx / distancePx : 1;
  const knobX = dx * clampScale;
  const knobY = dy * clampScale;

  // Horizontal: drag left (dx < 0) => positive steer (+1), drag right (dx > 0) => negative steer (-1)
  const horiz = normalizeAxis(dx, deadzonePx, maxRadiusPx);
  const steer = horiz === 0 ? 0 : -horiz;

  // Vertical: drag up (dy < 0) => throttle (0..1), drag down (dy > 0) => brake (0..1)
  const vert = normalizeAxis(dy, deadzonePx, maxRadiusPx);
  const throttle = vert < 0 ? -vert : 0;
  const brake = vert > 0 ? vert : 0;

  return {
    steer,
    throttle,
    brake,
    knobX,
    knobY,
    distancePx,
  };
}
