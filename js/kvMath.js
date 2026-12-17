export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function easeOutCubic(t) {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

export function cubicBezier(t, x1, y1, x2, y2) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let u = t;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  for (let i = 0; i < 6; i++) {
    const x = ((ax * u + bx) * u + cx) * u - t;
    if (Math.abs(x) < 1e-6) break;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(dx) < 1e-6) break;
    u -= x / dx;
  }
  if (u < 0 || u > 1) {
    let lo = 0;
    let hi = 1;
    u = t;
    for (let i = 0; i < 16; i++) {
      const x = ((ax * u + bx) * u + cx) * u;
      if (x < t) lo = u;
      else hi = u;
      u = (lo + hi) * 0.5;
    }
  }
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  return ((ay * u + by) * u + cy) * u;
}

export function computeUnits(vw, vh, heroH) {
  const isPort = vw <= vh;
  const isLand = vw > vh && vh < 500;
  const isHp = isPort || isLand || vw < 768;
  const isSticky = !isPort && !isLand;

  const uc = vh < 520
    ? Math.min(vw / 1440, Math.max(vh / 900, 0.6))
    : Math.min(vw / 1440, vh / 900);
  const effectiveHeroH = heroH ?? vh;
  const uv = Math.max(vw / 1440, effectiveHeroH / 900);
  const us = vw / 1440;
  const u = isLand
    ? vh / 430
    : isHp
      ? Math.min(vw / 430, 1.4)
      : Math.min(vw / 1440, vh / 960);

  return { isPort, isLand, isHp, isSticky, uc, uv, us, u };
}

export function latLonToVec(latDeg, lonDeg) {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  return [
    Math.cos(lat) * Math.sin(lon),
    Math.sin(lat),
    Math.cos(lat) * Math.cos(lon),
  ];
}

export function rotatePoint(vx, vy, vz, viewLonRad, tiltRad) {
  const cosL = Math.cos(viewLonRad);
  const sinL = Math.sin(viewLonRad);
  const x1 = vx * cosL - vz * sinL;
  const z1 = vx * sinL + vz * cosL;

  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);
  const y2 = vy * cosT - z1 * sinT;
  const z2 = vy * sinT + z1 * cosT;
  return [x1, y2, z2];
}

export function buildArcPoints(aDeg, bDeg, segments = 56) {
  const a = latLonToVec(aDeg[0], aDeg[1]);
  const b = latLonToVec(bDeg[0], bDeg[1]);
  const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);
  const liftAmp = 0.07 + 0.42 * (omega / Math.PI);
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    let x;
    let y;
    let z;
    if (sinOmega < 1e-5) {
      x = a[0] * (1 - t) + b[0] * t;
      y = a[1] * (1 - t) + b[1] * t;
      z = a[2] * (1 - t) + b[2] * t;
      const len = Math.hypot(x, y, z) || 1;
      x /= len;
      y /= len;
      z /= len;
    } else {
      const s0 = Math.sin((1 - t) * omega) / sinOmega;
      const s1 = Math.sin(t * omega) / sinOmega;
      x = a[0] * s0 + b[0] * s1;
      y = a[1] * s0 + b[1] * s1;
      z = a[2] * s0 + b[2] * s1;
    }
    const lift = 1 + liftAmp * Math.sin(Math.PI * t);
    pts.push([x * lift, y * lift, z * lift]);
  }
  return pts;
}

export function computeHorizon(hwrapH, scrollY, vh, isSticky) {
  const e = (hwrapH - scrollY) / vh - 0.47;
  const drawnEdge = e > 0.12 ? e : -0.03 + 0.15 * Math.exp((e - 0.12) / 0.15);
  const opacity = 1 - easeInOutQuad(clamp01((-0.12 - e) / 0.4));
  const visible = !(opacity < 0.002 || e > 1.04);
  const k = clamp01((0.95 - e) / 0.42);
  const heroVisible = !isSticky || e >= -0.06;
  return { e, drawnEdge, opacity, visible, k, heroVisible };
}

export function formatStatCount(target, fmt, progress) {
  const eased = 1 - Math.pow(1 - clamp01(progress), 3);
  if (fmt === 'int-space-plus') {
    const val = Math.round(target * eased);
    const s = String(val).replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
    return `${s}+`;
  }
  if (fmt === 'dec1-pct') {
    const val = (target * eased).toFixed(1);
    return `${val}%`;
  }
  if (fmt === 'int-plus') {
    const val = Math.round(target * eased);
    return `${val}+`;
  }
  return String(target);
}

export function computeServicesScroll(
  scrollY,
  trackTop,
  vh,
  vw,
  stripW,
  lettersW,
  duration = 4.04
) {
  const A = 2.4;
  const B = ((stripW + 0.45 * vw) / vw) * 1.1;
  const q = clamp01((scrollY - trackTop) / (A * vh));
  const targetTime = q * Math.max(0, duration - 1 / 48);
  const settled = q >= 0.94;
  const r = clamp01((scrollY - trackTop - A * vh) / (B * vh));
  const stripX = vw - r * (stripW + 0.45 * vw);
  const lettersX = vw - r * (lettersW + vw);
  return { A, B, q, targetTime, settled, r, stripX, lettersX };
}

export function computeServicesRigPose(rawProgress) {
  const p = clamp01(rawProgress);

  // Truck arrives from x=+9.5 and brakes smoothly at x=-0.15 by p=0.44
  const truckArrive = easeOutCubic(smoothstep(0.02, 0.44, p));
  const truckX = 9.5 - truckArrive * 9.65;
  const wheelAngle = (truckArrive * 9.65) / 0.52;

  // Reach-stacker starts angled toward container stack (-0.68 rad) at x=-4.25,
  // pivots smoothly toward truck centerline, then retreats slightly left after release
  const swingToTruck = smoothstep(0.08, 0.45, p);
  const clearOut = smoothstep(0.68, 0.92, p);
  const stackerYaw = -0.68 + swingToTruck * 0.82 - clearOut * 0.34;
  const stackerX = -4.25 + swingToTruck * 0.45 - clearOut * 2.15;

  // Boom raises during pick (0..0.26), lowers to seat container onto flatbed (0.35..0.60),
  // then lifts high & retracts top-left (0.64..0.88)
  const liftPick = smoothstep(0.0, 0.26, p);
  const lowerLoad = smoothstep(0.35, 0.60, p);
  const liftClear = smoothstep(0.64, 0.88, p);

  const boomPitch = 0.24 + liftPick * 0.22 - lowerLoad * 0.28 + liftClear * 0.38;
  const boomExtend = 0.25 + liftPick * 0.32 + lowerLoad * 0.16 - liftClear * 0.58;

  // Container seating height on flatbed: y=1.34
  const containerAttached = p < 0.61;
  const pullback = easeInOutQuad(smoothstep(0.74, 0.94, p));
  const bandTopRatio = 0.829 - pullback * (0.829 - 0.448);

  const dropSettle = smoothstep(0.56, 0.62, p);
  const trailerFlatbedY = 1.34;
  const trailerCenterOffsetX = 0.92;

  const carryT = smoothstep(0.10, 0.58, p);
  const carryArcY = Math.sin(Math.PI * carryT) * 1.45;
  const startX = -4.6;
  const startY = 2.45;
  const startZ = -2.6;
  const targetX = truckX + trailerCenterOffsetX;
  const targetY = trailerFlatbedY;
  const targetZ = 0;

  const containerX = containerAttached
    ? startX + (targetX - startX) * carryT
    : targetX;
  const containerY = containerAttached
    ? startY + (targetY - startY) * carryT + carryArcY * (1 - dropSettle * 0.85)
    : targetY;
  const containerZ = containerAttached
    ? startZ + (targetZ - startZ) * carryT
    : targetZ;
  const containerYaw = containerAttached ? -0.45 * (1 - carryT) : 0;

  return {
    p,
    truckX,
    wheelAngle,
    stackerYaw,
    stackerX,
    boomPitch,
    boomExtend,
    containerX,
    containerY,
    containerZ,
    containerYaw,
    containerAttached,
    pullback,
    bandTopRatio,
  };
}
