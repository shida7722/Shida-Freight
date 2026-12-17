import { LAND_DOTS } from './landDots.js';
import { PORT_HUBS, ROUTE_CORRIDORS } from './freightContent.js';
import { buildArcPoints, clamp01, latLonToVec, rotatePoint } from './kvMath.js';

const DOTS = [];
for (let i = 0; i < LAND_DOTS.length; i += 3) {
  const lon = LAND_DOTS[i] / 10;
  const lat = LAND_DOTS[i + 1] / 10;
  const coast = LAND_DOTS[i + 2] === 1;
  const [vx, vy, vz] = latLonToVec(lat, lon);
  DOTS.push({ vx, vy, vz, coast });
}

const ARCS = ROUTE_CORRIDORS.map((c) => {
  const from = PORT_HUBS[c.from];
  const to = PORT_HUBS[c.to];
  return buildArcPoints([from.lat, from.lon], [to.lat, to.lon], 56);
});

const PIN_VECS = PORT_HUBS.map((h) => ({
  name: h.name,
  code: h.code,
  vec: latLonToVec(h.lat, h.lon),
}));

export function createGlobeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { resize: () => {}, render: () => {}, dispose: () => {} };
  }

  let gw = 0;
  let gh = 0;
  let gdpr = 1;
  let gCx = 0;
  let gCy = 0;
  let gR = 0;
  let staticBgCanvas = null;
  let staticBgKey = '';

  const rebuildStaticBg = (w, h, dpr, cx, cy, r) => {
    const key = `${w}x${h}@${dpr}:${cx.toFixed(1)},${cy.toFixed(1)},${r.toFixed(1)}`;
    if (staticBgCanvas && staticBgKey === key) return;
    staticBgKey = key;
    if (!staticBgCanvas) staticBgCanvas = document.createElement('canvas');
    staticBgCanvas.width = Math.max(1, Math.round(w * dpr));
    staticBgCanvas.height = Math.max(1, Math.round(h * dpr));
    const bctx = staticBgCanvas.getContext('2d');
    if (!bctx) return;

    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.clearRect(0, 0, w, h);

    // Subtle Harbor Teal atmospheric halo
    const haze = bctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.18);
    haze.addColorStop(0, 'rgba(19, 78, 74, 0.14)');
    haze.addColorStop(0.55, 'rgba(200, 62, 27, 0.05)');
    haze.addColorStop(1, 'rgba(246, 244, 239, 0)');
    bctx.fillStyle = haze;
    bctx.beginPath();
    bctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    bctx.fill();

    // Warm architectural stone sphere body
    const bodyGrad = bctx.createRadialGradient(
      cx - r * 0.34,
      cy - r * 0.28,
      r * 0.08,
      cx + r * 0.08,
      cy + r * 0.1,
      r * 1.06
    );
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.58, '#f0ece2');
    bodyGrad.addColorStop(0.86, '#e2ddd0');
    bodyGrad.addColorStop(1, '#d3cdc0');
    bctx.fillStyle = bodyGrad;
    bctx.beginPath();
    bctx.arc(cx, cy, r, 0, Math.PI * 2);
    bctx.fill();

    // Fine rim + inner limb shading
    const rimGrad = bctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r);
    rimGrad.addColorStop(0, 'rgba(16, 23, 29, 0)');
    rimGrad.addColorStop(0.84, 'rgba(19, 78, 74, 0.07)');
    rimGrad.addColorStop(1, 'rgba(16, 23, 29, 0.16)');
    bctx.fillStyle = rimGrad;
    bctx.beginPath();
    bctx.arc(cx, cy, r, 0, Math.PI * 2);
    bctx.fill();

    bctx.strokeStyle = 'rgba(16, 23, 29, 0.14)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.arc(cx, cy, r, 0, Math.PI * 2);
    bctx.stroke();
  };

  const resize = () => {
    const rect = canvas.parentElement?.getBoundingClientRect();
    gw = Math.max(1, Math.round(rect?.width || canvas.clientWidth || window.innerWidth));
    gh = Math.max(1, Math.round(rect?.height || canvas.clientHeight || window.innerHeight));
    gdpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(gw * gdpr);
    canvas.height = Math.round(gh * gdpr);

    const root = document.documentElement;
    const isPort = root.classList.contains('m-port');
    const isLand = root.classList.contains('m-land');

    if (isPort) {
      gR = Math.min(gw * 0.41, gh * 0.42);
      gCx = gw * 0.5;
      gCy = gh * 0.5;
    } else if (isLand) {
      gR = Math.min(gh * 0.72, gw * 0.34);
      gCx = gw - gR * 0.85;
      gCy = gh * 0.52;
    } else {
      const heroR = 0.52 * gh;
      gR = Math.min(heroR, (0.64 * gw) / 2);
      gCx = gw * 0.76;
      gCy = gh * 0.53;
    }

    rebuildStaticBg(gw, gh, gdpr, gCx, gCy, gR);
  };

  const render = (elapsedSec) => {
    if (!gw || !gh) return;

    const viewLonDeg = -14 - elapsedSec * 2.2;
    const viewLonRad = (viewLonDeg * Math.PI) / 180;
    const tiltRad = (10 * Math.PI) / 180;

    ctx.setTransform(gdpr, 0, 0, gdpr, 0, 0);
    ctx.clearRect(0, 0, gw, gh);

    if (staticBgCanvas) {
      ctx.drawImage(staticBgCanvas, 0, 0, gw, gh);
    }

    // Subtle spherical parallel lines inside the circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(gCx, gCy, gR - 0.5, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(19, 78, 74, 0.08)';
    ctx.lineWidth = 0.75;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 6) {
        const [vx, vy, vz] = latLonToVec(lat, lon);
        const [rx, ry, rz] = rotatePoint(vx, vy, vz, viewLonRad, tiltRad);
        if (rz > 0) {
          const sx = gCx + rx * gR;
          const sy = gCy - ry * gR;
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }

    // Batch land dots into 4 opacity buckets
    const dotSize = Math.max(1.25, gR * 0.0052);
    const buckets = [[], [], [], []];
    for (let i = 0; i < DOTS.length; i++) {
      const d = DOTS[i];
      const [rx, ry, rz] = rotatePoint(d.vx, d.vy, d.vz, viewLonRad, tiltRad);
      if (rz <= 0.02) continue;

      const fade = clamp01((rz - 0.02) / 0.25);
      const sx = gCx + rx * gR;
      const sy = gCy - ry * gR;
      const rDot = dotSize * (d.coast ? 1.15 : 0.85) * (0.65 + 0.35 * rz);
      const bucketIdx = d.coast ? (fade > 0.65 ? 0 : 1) : (fade > 0.65 ? 2 : 3);
      buckets[bucketIdx].push([sx, sy, rDot]);
    }

    const bucketStyles = [
      'rgba(16, 23, 29, 0.88)',
      'rgba(16, 23, 29, 0.42)',
      'rgba(19, 78, 74, 0.54)',
      'rgba(19, 78, 74, 0.24)',
    ];
    for (let b = 0; b < 4; b++) {
      const pts = buckets[b];
      if (!pts.length) continue;
      ctx.fillStyle = bucketStyles[b];
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [sx, sy, rDot] = pts[i];
        ctx.moveTo(sx + rDot, sy);
        ctx.arc(sx, sy, rDot, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();

    // Raised great-circle trade route arcs
    for (let aIdx = 0; aIdx < ARCS.length; aIdx++) {
      const pts = ARCS[aIdx];
      let lastVisible = false;
      let prevX = 0;
      let prevY = 0;

      for (let i = 0; i < pts.length; i++) {
        const [vx, vy, vz] = pts[i];
        const [rx, ry, rz] = rotatePoint(vx, vy, vz, viewLonRad, tiltRad);
        const sx = gCx + rx * gR;
        const sy = gCy - ry * gR;
        const visible = rz > -0.08;

        if (visible && lastVisible) {
          const t = i / (pts.length - 1);
          const alpha = clamp01((rz + 0.08) / 0.32);
          ctx.strokeStyle =
            t < 0.5
              ? `rgba(19, 78, 74, ${(0.82 * alpha).toFixed(3)})`
              : `rgba(200, 62, 27, ${(0.92 * alpha).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.6, gR * 0.0058);
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
        prevX = sx;
        prevY = sy;
        lastVisible = visible;
      }

      // Transit beacon moving smoothly along the arc
      const pulseT = ((elapsedSec * 0.24 + aIdx * 0.31) % 1 + 1) % 1;
      const idxFloat = pulseT * (pts.length - 1);
      const i0 = Math.floor(idxFloat);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const frac = idxFloat - i0;
      const p0 = pts[i0];
      const p1 = pts[i1];
      const vx = p0[0] + (p1[0] - p0[0]) * frac;
      const vy = p0[1] + (p1[1] - p0[1]) * frac;
      const vz = p0[2] + (p1[2] - p0[2]) * frac;
      const [rx, ry, rz] = rotatePoint(vx, vy, vz, viewLonRad, tiltRad);
      if (rz > 0.04) {
        const px = gCx + rx * gR;
        const py = gCy - ry * gR;
        ctx.fillStyle = '#c83e1b';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2.6, gR * 0.009), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Port hub pins + mono city labels
    const labelSize = Math.max(10, Math.round(gR * 0.036));
    ctx.font = `500 ${labelSize}px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'middle';

    for (let i = 0; i < PIN_VECS.length; i++) {
      const pin = PIN_VECS[i];
      const [rx, ry, rz] = rotatePoint(pin.vec[0], pin.vec[1], pin.vec[2], viewLonRad, tiltRad);
      if (rz <= 0.06) continue;

      const fade = clamp01((rz - 0.06) / 0.25);
      const sx = gCx + rx * gR;
      const sy = gCy - ry * gR;
      const pinR = Math.max(3.6, gR * 0.013);

      // Outer ring
      ctx.strokeStyle = `rgba(200, 62, 27, ${(0.55 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy, pinR * 2.1, 0, Math.PI * 2);
      ctx.stroke();

      // Pin core
      ctx.fillStyle = `rgba(200, 62, 27, ${fade.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, pinR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${fade.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, pinR * 0.42, 0, Math.PI * 2);
      ctx.fill();

      const label = `${pin.name} · ${pin.code}`;
      const tx = sx + pinR * 2.8;
      const ty = sy;
      ctx.fillStyle = `rgba(16, 23, 29, ${(0.92 * fade).toFixed(3)})`;
      ctx.fillText(label, tx, ty);
    }
  };

  return {
    resize,
    render,
    dispose: () => {
      staticBgCanvas = null;
    },
  };
}
