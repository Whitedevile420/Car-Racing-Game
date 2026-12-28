import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeTouchDragInput } from './touchDrive.ts';

describe('computeTouchDragInput', () => {
  it('returns neutral input inside the deadzone', () => {
    const res = computeTouchDragInput(100, 100, 104, 96, { deadzonePx: 8, maxRadiusPx: 56 });
    assert.equal(res.steer, 0);
    assert.equal(res.throttle, 0);
    assert.equal(res.brake, 0);
  });

  it('maps dragging up to throttle and dragging down to brake', () => {
    const gas = computeTouchDragInput(100, 100, 100, 44, { deadzonePx: 8, maxRadiusPx: 56 });
    assert.equal(gas.throttle, 1);
    assert.equal(gas.brake, 0);
    assert.equal(gas.steer, 0);

    const brk = computeTouchDragInput(100, 100, 100, 156, { deadzonePx: 8, maxRadiusPx: 56 });
    assert.equal(brk.throttle, 0);
    assert.equal(brk.brake, 1);
    assert.equal(brk.steer, 0);
  });

  it('maps dragging left to +steer and right to -steer (matching car physics)', () => {
    const left = computeTouchDragInput(200, 200, 144, 200, { deadzonePx: 8, maxRadiusPx: 56 });
    assert.equal(left.steer, 1);

    const right = computeTouchDragInput(200, 200, 256, 200, { deadzonePx: 8, maxRadiusPx: 56 });
    assert.equal(right.steer, -1);
  });

  it('supports diagonal speed + steer simultaneously and clamps visual knob radius', () => {
    const diag = computeTouchDragInput(100, 100, 220, -40, { deadzonePx: 8, maxRadiusPx: 56 });
    assert.equal(diag.throttle, 1);
    assert.equal(diag.steer, -1);
    assert.ok(Math.hypot(diag.knobX, diag.knobY) <= 56.01);
  });

  it('scales proportionally midway through the drag range', () => {
    const mid = computeTouchDragInput(100, 100, 100, 68, { deadzonePx: 8, maxRadiusPx: 56 });
    assert.equal(mid.throttle, 0.5);
    assert.equal(mid.brake, 0);
  });
});
