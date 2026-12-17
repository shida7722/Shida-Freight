import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArcPoints,
  computeHorizon,
  computeServicesRigPose,
  computeServicesScroll,
  computeUnits,
  cubicBezier,
  formatStatCount,
  latLonToVec,
  rotatePoint,
} from '../js/kvMath.js';

test('computeUnits produces expected desktop, portrait, and short landscape scales', () => {
  const desk = computeUnits(1440, 900);
  assert.equal(desk.isPort, false);
  assert.equal(desk.isLand, false);
  assert.equal(desk.isHp, false);
  assert.equal(desk.isSticky, true);
  assert.equal(desk.uc, 1);
  assert.equal(desk.uv, 1);
  assert.equal(desk.us, 1);
  assert.equal(desk.u, 900 / 960);

  const port = computeUnits(390, 844);
  assert.equal(port.isPort, true);
  assert.equal(port.isHp, true);
  assert.equal(port.isSticky, false);
  assert.equal(port.u, 390 / 430);

  const land = computeUnits(812, 375);
  assert.equal(land.isLand, true);
  assert.equal(land.isHp, true);
  assert.equal(land.isSticky, false);
  assert.equal(land.uc, Math.min(812 / 1440, 0.6));
  assert.equal(land.u, 375 / 430);
});

test('globe rotation moves land left-to-right as viewLon decreases', () => {
  const [vx, vy, vz] = latLonToVec(0, -10);
  const [x0, , z0] = rotatePoint(vx, vy, vz, (-10 * Math.PI) / 180, (9 * Math.PI) / 180);
  assert.ok(Math.abs(x0) < 1e-9);
  assert.ok(z0 > 0.9);

  const [x1] = rotatePoint(vx, vy, vz, (-34 * Math.PI) / 180, (9 * Math.PI) / 180);
  assert.ok(x1 > 0.35);
});

test('buildArcPoints has 57 points and rises above unit sphere in the middle', () => {
  const pts = buildArcPoints([51.92, 4.48], [-23.96, -46.33]);
  assert.equal(pts.length, 57);
  const startR = Math.hypot(...pts[0]);
  const midR = Math.hypot(...pts[28]);
  const endR = Math.hypot(...pts[56]);
  assert.ok(Math.abs(startR - 1) < 1e-6);
  assert.ok(Math.abs(endR - 1) < 1e-6);
  assert.ok(midR > 1.25);
});

test('horizon glow starts at e=1.18, decelerates below 0.12, and hides hero at e<-0.06', () => {
  const vh = 900;
  const hwrapH = 1.65 * vh;

  const top = computeHorizon(hwrapH, 0, vh, true);
  assert.ok(Math.abs(top.e - 1.18) < 1e-9);
  assert.equal(top.visible, false);
  assert.equal(top.k, 0);
  assert.equal(top.heroVisible, true);

  const mid = computeHorizon(hwrapH, 0.65 * vh, vh, true);
  assert.ok(Math.abs(mid.e - 0.53) < 1e-9);
  assert.equal(mid.visible, true);
  assert.equal(mid.drawnEdge, mid.e);
  assert.ok(mid.k > 0.99);

  const decel = computeHorizon(hwrapH, 1.3 * vh, vh, true);
  assert.ok(decel.drawnEdge > -0.03 && decel.drawnEdge < 0.12);
  assert.equal(decel.heroVisible, false);

  const faded = computeHorizon(hwrapH, 1.75 * vh, vh, true);
  assert.equal(faded.visible, false);
});

test('formatStatCount formats thin spaces, decimals, and zero states', () => {
  assert.equal(formatStatCount(3400, 'int-space-plus', 0), '0+');
  assert.equal(formatStatCount(3400, 'int-space-plus', 1), '3\u2009400+');
  assert.equal(formatStatCount(99.1, 'dec1-pct', 0), '0.0%');
  assert.equal(formatStatCount(99.1, 'dec1-pct', 1), '99.1%');
  assert.equal(formatStatCount(14, 'int-plus', 1), '14+');
  assert.equal(formatStatCount(74, 'int-plus', 1), '74+');
});

test('computeServicesScroll maps scrub time, settled flag, and strip/letter translation', () => {
  const start = computeServicesScroll(2000, 2000, 900, 1440, 2400, 1800, 4.04);
  assert.equal(start.q, 0);
  assert.equal(start.settled, false);
  assert.equal(start.r, 0);
  assert.equal(start.stripX, 1440);
  assert.equal(start.lettersX, 1440);

  const endClip = computeServicesScroll(2000 + 2.4 * 900, 2000, 900, 1440, 2400, 1800, 4.04);
  assert.equal(endClip.q, 1);
  assert.equal(endClip.settled, true);
  assert.ok(endClip.targetTime > 4.0);
  assert.equal(endClip.r, 0);

  const endStrip = computeServicesScroll(
    2000 + (2.4 + endClip.B) * 900,
    2000,
    900,
    1440,
    2400,
    1800,
    4.04
  );
  assert.ok(Math.abs(endStrip.r - 1) < 1e-9);
  assert.ok(Math.abs(endStrip.stripX - -(2400 + 0.45 * 1440 - 1440)) < 1e-6);
  assert.ok(Math.abs(endStrip.lettersX - -1800) < 1e-6);
});

test('computeServicesRigPose loads container onto stopped truck and pulls band to 0.448', () => {
  const start = computeServicesRigPose(0);
  assert.ok(start.truckX > 9);
  assert.equal(start.containerAttached, true);
  assert.ok(Math.abs(start.bandTopRatio - 0.829) < 1e-6);
  assert.equal(start.pullback, 0);

  const drop = computeServicesRigPose(0.65);
  assert.equal(drop.containerAttached, false);
  assert.ok(Math.abs(drop.truckX - -0.15) < 1e-5);
  assert.ok(Math.abs(drop.containerY - 1.34) < 1e-6);
  assert.equal(drop.containerYaw, 0);

  const end = computeServicesRigPose(1);
  assert.equal(end.containerAttached, false);
  assert.equal(end.pullback, 1);
  assert.ok(Math.abs(end.bandTopRatio - 0.448) < 1e-6);
  assert.ok(end.stackerX < -5);
});

test('cubicBezier recorder curve is monotonic and hits endpoints', () => {
  assert.equal(cubicBezier(0, 0.4, 0.05, 0.55, 0.95), 0);
  assert.equal(cubicBezier(1, 0.4, 0.05, 0.55, 0.95), 1);
  const v1 = cubicBezier(0.25, 0.4, 0.05, 0.55, 0.95);
  const v2 = cubicBezier(0.5, 0.4, 0.05, 0.55, 0.95);
  const v3 = cubicBezier(0.75, 0.4, 0.05, 0.55, 0.95);
  assert.ok(v1 > 0 && v1 < v2 && v2 < v3 && v3 < 1);
});
