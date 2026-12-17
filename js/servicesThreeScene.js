import * as THREE from '../vendor/three.module.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { computeServicesRigPose } from './kvMath.js';

function createContainerMaps(baseHex, stencilText, isoCode, maxAniso) {
  const w = 512;
  const h = 256;

  // Albedo Canvas
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d');

  // Normal Canvas (tangent-space)
  const cNorm = document.createElement('canvas');
  cNorm.width = w;
  cNorm.height = h;
  const nctx = cNorm.getContext('2d');

  // Roughness Canvas (linear)
  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rctx = cRough.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  nctx.fillStyle = 'rgb(128, 128, 255)';
  nctx.fillRect(0, 0, w, h);

  rctx.fillStyle = 'rgb(132, 132, 132)';
  rctx.fillRect(0, 0, w, h);

  // Subtle industrial weathering gradient
  const weather = ctx.createLinearGradient(0, 0, 0, h);
  weather.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  weather.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  weather.addColorStop(1, 'rgba(10, 14, 18, 0.28)');
  ctx.fillStyle = weather;
  ctx.fillRect(0, 0, w, h);

  // Sculpted trapezoidal steel corrugations baked into Albedo, Normal, and Roughness
  const pitch = 16;
  for (let x = 20; x < w - 24; x += pitch) {
    // Albedo rib AO & highlight
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(x, 14, 3, h - 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x + 7, 14, 4, h - 28);

    // Normal map: rising slope (+X), flat peak, falling slope (-X)
    nctx.fillStyle = 'rgb(208, 128, 232)';
    nctx.fillRect(x, 14, 3, h - 28);
    nctx.fillStyle = 'rgb(128, 128, 255)';
    nctx.fillRect(x + 3, 14, 4, h - 28);
    nctx.fillStyle = 'rgb(52, 128, 232)';
    nctx.fillRect(x + 7, 14, 3, h - 28);

    // Slightly smoother specular peaks, rougher troughs
    rctx.fillStyle = 'rgb(165, 165, 165)';
    rctx.fillRect(x, 14, 3, h - 28);
    rctx.fillStyle = 'rgb(102, 102, 102)';
    rctx.fillRect(x + 7, 14, 4, h - 28);
  }

  // Top and bottom recessed frame seams
  ctx.fillStyle = 'rgba(10, 15, 20, 0.42)';
  ctx.fillRect(0, 0, w, 13);
  ctx.fillRect(0, h - 13, w, 13);
  nctx.fillStyle = 'rgb(128, 65, 240)';
  nctx.fillRect(0, 12, w, 3);
  nctx.fillStyle = 'rgb(128, 195, 240)';
  nctx.fillRect(0, h - 15, w, 3);

  // Stenciled fleet identification & ISO spec placard
  if (stencilText) {
    ctx.fillStyle = '#f6f4ef';
    ctx.font = 'bold 40px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(stencilText, 40, 68);

    ctx.fillStyle = 'rgba(246, 244, 239, 0.9)';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`${isoCode} · MAX GROSS 32,500 KG`, 42, 104);

    // Yellow/Black hazard inspection plate
    ctx.fillStyle = '#e5a93c';
    ctx.fillRect(w - 92, 42, 52, 22);
    ctx.fillStyle = '#10171d';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('CSC OK', w - 86, 53);
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = new THREE.CanvasTexture(cNorm);
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.anisotropy = maxAniso;

  return { map, normalMap, roughnessMap };
}

function createApronMaps(maxAniso) {
  const size = 512;

  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d');

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const rctx = cRough.getContext('2d');

  ctx.fillStyle = '#0c1217';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(225, 225, 225)';
  rctx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const s = rand() > 0.5 ? 2 : 1;
    const shade = rand() > 0.55 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.28)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, s, s);

    const rv = Math.round(185 + rand() * 60);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 3, 3);
  }

  // Concrete dock expansion joints
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(size, 256);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, size);
  ctx.stroke();

  // Subtle vermilion dock safety striping
  ctx.fillStyle = 'rgba(200, 62, 27, 0.48)';
  ctx.fillRect(0, 472, size, 5);
  ctx.fillStyle = 'rgba(246, 244, 239, 0.16)';
  for (let x = 16; x < size; x += 64) {
    ctx.fillRect(x, 412, 32, 3);
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 2);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(14, 2);
  roughnessMap.anisotropy = maxAniso;

  return { map, roughnessMap };
}

function createHazardStripeTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141b22';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#c83e1b';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 16, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createRadialTreadNormal(maxAniso) {
  const w = 256;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x += 16) {
    ctx.fillStyle = 'rgb(200, 128, 225)';
    ctx.fillRect(x, 6, 4, 22);
    ctx.fillStyle = 'rgb(56, 128, 225)';
    ctx.fillRect(x + 8, 36, 4, 22);
  }
  // Circumferential grooves
  ctx.fillStyle = 'rgb(128, 70, 235)';
  ctx.fillRect(0, 28, w, 3);
  ctx.fillRect(0, 34, w, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function createProfiledWheel(radius, width, treadNormal) {
  const wheel = new THREE.Group();
  const hw = width * 0.5;
  const rimR = radius * 0.56;

  // Profiled tire via LatheGeometry (rounded shoulder + sidewall contour)
  const tirePts = [
    new THREE.Vector2(rimR * 0.96, -hw * 0.88),
    new THREE.Vector2(radius * 0.86, -hw * 0.98),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(radius * 0.86, hw * 0.98),
    new THREE.Vector2(rimR * 0.96, hw * 0.88),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 32);
  tireGeo.rotateX(Math.PI / 2);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x161b20,
    roughness: 0.84,
    metalness: 0.06,
    normalMap: treadNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Machined deep-dish steel rim via LatheGeometry
  const rimPts = [
    new THREE.Vector2(0, -hw * 0.6),
    new THREE.Vector2(rimR * 0.55, -hw * 0.58),
    new THREE.Vector2(rimR * 0.88, -hw * 0.85),
    new THREE.Vector2(rimR, -hw * 0.88),
    new THREE.Vector2(rimR, hw * 0.88),
    new THREE.Vector2(rimR * 0.88, hw * 0.85),
    new THREE.Vector2(rimR * 0.55, hw * 0.58),
    new THREE.Vector2(0, hw * 0.6),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 24);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xbac3cc,
    roughness: 0.24,
    metalness: 0.88,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  // Planetary axle hub cap
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x26303a,
    roughness: 0.42,
    metalness: 0.72,
  });
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.25, width + 0.08, 16),
    hubMat
  );
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);

  // Chrome lug nuts around rim face
  const lugGeo = new THREE.CylinderGeometry(radius * 0.036, radius * 0.036, width + 0.05, 6);
  lugGeo.rotateX(Math.PI / 2);
  const lugMat = new THREE.MeshStandardMaterial({ color: 0xe2e7ec, roughness: 0.18, metalness: 0.94 });
  const lugRingR = radius * 0.36;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, lugMat);
    lug.position.set(Math.cos(a) * lugRingR, Math.sin(a) * lugRingR, 0);
    wheel.add(lug);
  }

  return wheel;
}

function createContainerMesh(colorHex, stencilText, isoCode, maxAniso) {
  const group = new THREE.Group();
  const { map, normalMap, roughnessMap } = createContainerMaps(
    colorHex,
    stencilText,
    isoCode,
    maxAniso
  );

  const bodyMat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap,
    roughness: 0.85,
    metalness: 0.32,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x161f27,
    roughness: 0.38,
    metalness: 0.76,
  });
  const castingMat = new THREE.MeshStandardMaterial({
    color: 0x2a343e,
    roughness: 0.44,
    metalness: 0.84,
  });
  const rodMat = new THREE.MeshStandardMaterial({
    color: 0xc8d1d9,
    roughness: 0.22,
    metalness: 0.92,
  });

  // Main corrugated box core (40ft HC scale)
  const box = new THREE.Mesh(new THREE.BoxGeometry(6.52, 1.5, 1.32), bodyMat);
  box.position.y = 0.78;
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  // Structural top & bottom side rails
  const railGeo = new THREE.BoxGeometry(6.48, 0.1, 1.38);
  for (const sy of [0.07, 1.51]) {
    const rail = new THREE.Mesh(railGeo, frameMat);
    rail.position.set(0, sy, 0);
    rail.castShadow = true;
    group.add(rail);
  }

  // Vertical corner posts
  const postGeo = new THREE.BoxGeometry(0.14, 1.54, 1.38);
  for (const sx of [-3.24, 3.24]) {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(sx, 0.79, 0);
    post.castShadow = true;
    group.add(post);
  }

  // 8 ISO Corner Castings
  const cornerGeo = new THREE.BoxGeometry(0.18, 0.16, 0.18);
  for (const sx of [-3.24, 3.24]) {
    for (const sy of [0.08, 1.5]) {
      for (const sz of [-0.63, 0.63]) {
        const c = new THREE.Mesh(cornerGeo, castingMat);
        c.position.set(sx, sy, sz);
        group.add(c);
      }
    }
  }

  // Galvanized container door locking bars on both ends
  const barGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.36, 8);
  for (const endX of [-3.32, 3.32]) {
    for (const zOff of [-0.36, -0.14, 0.14, 0.36]) {
      const bar = new THREE.Mesh(barGeo, rodMat);
      bar.position.set(endX, 0.79, zOff);
      group.add(bar);
    }
  }

  return group;
}

function createExtrudedShapeMesh(shape, depth, bevel, material) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createServicesThreeScene(containerEl) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return {
      resize: () => {},
      setProgress: () => 0.448,
      dispose: () => {},
      isSupported: () => false,
    };
  }

  const gl = renderer.getContext();
  const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
  const glRendererStr = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : '';
  const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glRendererStr);

  if (isSoftwareGl && renderer.getContextAttributes()?.antialias) {
    renderer.dispose();
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return {
        resize: () => {},
        setProgress: () => 0.448,
        dispose: () => {},
        isSupported: () => false,
      };
    }
  }

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('data-testid', 'services-webgl-canvas');
  renderer.domElement.setAttribute('aria-hidden', 'true');
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmrem.dispose();

  // Balanced 3-point maritime daylight rig
  const hemiLight = new THREE.HemisphereLight(0xe4eff6, 0x161d24, 1.02);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.55);
  keyLight.position.set(11, 17, 13);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x88cfc8, 0.95);
  rimLight.position.set(-13, 8, -9);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xdce6f0, 0.55);
  fillLight.position.set(-4, 5, 14);
  scene.add(fillLight);

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.3, 140);

  // Terminal apron slab (deep maritime asphalt matching terminal band)
  const apronMaps = createApronMaps(maxAniso);
  apronMaps.map.repeat.set(16, 10);
  apronMaps.roughnessMap.repeat.set(16, 10);
  const groundMat = new THREE.MeshStandardMaterial({
    map: apronMaps.map,
    roughnessMap: apronMaps.roughnessMap,
    color: 0x384048,
    roughness: 0.94,
    metalness: 0.04,
    envMapIntensity: 0.14,
  });
  const groundSlab = new THREE.Mesh(new THREE.BoxGeometry(100, 0.24, 84), groundMat);
  groundSlab.position.set(0, -0.12, 38.0);
  groundSlab.receiveShadow = true;
  scene.add(groundSlab);

  const treadNormal = createRadialTreadNormal(maxAniso);
  const hazardTex = createHazardStripeTexture(maxAniso);

  // Background Container Stack
  const stackGroup = new THREE.Group();
  stackGroup.position.set(-6.45, 0, -2.55);
  stackGroup.rotation.y = 0.16;
  const stackBot = createContainerMesh('#134e4a', 'SAU 8821', '40HC · ISO 45G1', maxAniso);
  const stackTop = createContainerMesh('#2a3540', 'SAU 4109', '40HC · ISO 45G1', maxAniso);
  stackTop.position.y = 1.58;
  stackGroup.add(stackBot, stackTop);
  scene.add(stackGroup);

  // PBR Materials Library
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c2731,
    roughness: 0.32,
    metalness: 0.54,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.15,
  });
  const frameSteelMat = new THREE.MeshStandardMaterial({
    color: 0x26313b,
    roughness: 0.52,
    metalness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce2e8,
    roughness: 0.16,
    metalness: 0.94,
    envMapIntensity: 1.25,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xbac4ce,
    roughness: 0.28,
    metalness: 0.86,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1820,
    roughness: 0.05,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.32,
    transparent: true,
    opacity: isSoftwareGl ? 0.68 : 0.92,
    ior: 1.52,
    envMapIntensity: 1.5,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff0d6,
    emissiveIntensity: 2.0,
    roughness: 0.1,
  });
  const amberLedMat = new THREE.MeshStandardMaterial({
    color: 0xffaa2b,
    emissive: 0xff8800,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const tailLedMat = new THREE.MeshStandardMaterial({
    color: 0xe62e1c,
    emissive: 0xc81e12,
    emissiveIntensity: 1.5,
  });
  const vermilionAccentMat = new THREE.MeshPhysicalMaterial({
    color: 0xc83e1b,
    roughness: 0.34,
    metalness: 0.25,
    clearcoat: 0.7,
    clearcoatRoughness: 0.16,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.45,
    metalness: 0.25,
  });

  // =============================
  // Sculpted Semi-Truck & Chassis
  // =============================
  const truckGroup = new THREE.Group();
  const truckWheels = [];

  // Beveled tractor cab & hood profile (facing -X)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-4.72, 0.72);
  cabShape.lineTo(-4.72, 1.38);
  cabShape.lineTo(-3.98, 1.66);
  cabShape.lineTo(-3.68, 2.48);
  cabShape.lineTo(-3.45, 2.74);
  cabShape.lineTo(-2.12, 2.74);
  cabShape.lineTo(-2.12, 0.72);
  cabShape.closePath();

  const sculptedCab = createExtrudedShapeMesh(cabShape, 1.38, 0.05, cabPaintMat);
  truckGroup.add(sculptedCab);

  // Aero roof wind deflector fairing
  const fairingShape = new THREE.Shape();
  fairingShape.moveTo(-3.36, 2.74);
  fairingShape.quadraticCurveTo(-2.65, 3.12, -2.14, 3.08);
  fairingShape.lineTo(-2.14, 2.74);
  fairingShape.closePath();
  const roofFairing = createExtrudedShapeMesh(fairingShape, 1.32, 0.03, cabPaintMat);
  truckGroup.add(roofFairing);

  // Molded front steel bumper + vermilion fleet stripe
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 1.56), frameSteelMat);
  frontBumper.position.set(-4.74, 0.68, 0);
  frontBumper.castShadow = true;
  truckGroup.add(frontBumper);

  const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.14, 1.50), vermilionAccentMat);
  cabStripe.position.set(-3.42, 1.18, 0);
  truckGroup.add(cabStripe);

  // Chrome radiator grille surround + horizontal slats
  const grilleHousing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 1.02), chromeMat);
  grilleHousing.position.set(-4.76, 1.18, 0);
  truckGroup.add(grilleHousing);

  for (let gy = 0.94; gy <= 1.42; gy += 0.12) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.92), frameSteelMat);
    slat.position.set(-4.77, gy, 0);
    truckGroup.add(slat);
  }

  // Windshield & cab side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.68, 1.28), glassMat);
  windshield.position.set(-3.84, 2.12, 0);
  windshield.rotation.z = -0.34;
  truckGroup.add(windshield);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.56, 1.51), glassMat);
  sideWin.position.set(-3.16, 2.18, 0);
  truckGroup.add(sideWin);

  // Side mirrors, dual fuel tanks, boarding steps, chrome exhaust stacks & marker lamps
  for (const zSide of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.24), headlightMat);
    lamp.position.set(-4.77, 0.96, zSide * 0.58);
    truckGroup.add(lamp);

    const roofMarker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.14), amberLedMat);
    roofMarker.position.set(-3.55, 2.81, zSide * 0.44);
    truckGroup.add(roofMarker);

    // Chrome exhaust stack + heat shield
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.05, 12), chromeMat);
    stack.position.set(-2.02, 2.18, zSide * 0.68);
    truckGroup.add(stack);

    // Side mirror arm & housing
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.16), cabPaintMat);
    mirrorHousing.position.set(-3.68, 2.12, zSide * 0.92);
    truckGroup.add(mirrorHousing);
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.26), chromeMat);
    mirrorArm.position.set(-3.66, 2.22, zSide * 0.8);
    truckGroup.add(mirrorArm);

    // Aluminum diesel tank + cab step tucked cleanly between steer & drive axles
    const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.66, 16), aluminumMat);
    fuelTank.rotation.z = Math.PI / 2;
    fuelTank.position.set(-3.36, 0.56, zSide * 0.58);
    truckGroup.add(fuelTank);

    const stepPlate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.16), aluminumMat);
    stepPlate.position.set(-3.36, 0.38, zSide * 0.7);
    truckGroup.add(stepPlate);
  }

  // Twin I-beam Intermodal Container Chassis + Bolsters + Fifth wheel
  for (const zBeam of [-0.46, 0.46]) {
    const mainRail = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.24, 0.16), frameSteelMat);
    mainRail.position.set(-0.2, 0.98, zBeam);
    mainRail.castShadow = true;
    truckGroup.add(mainRail);
  }
  for (const bx of [-2.35, -0.5, 1.2, 2.6, 4.18]) {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.46), frameSteelMat);
    bolster.position.set(bx, 1.16, 0);
    bolster.castShadow = true;
    truckGroup.add(bolster);
  }
  const trailerDeckPlate = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.12, 1.42), frameSteelMat);
  trailerDeckPlate.position.set(0.92, 1.24, 0);
  trailerDeckPlate.receiveShadow = true;
  truckGroup.add(trailerDeckPlate);

  // Fifth-wheel saddle + landing gear + rear underrun guard
  const fifthWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.14, 16), frameSteelMat);
  fifthWheel.position.set(-2.1, 0.86, 0);
  truckGroup.add(fifthWheel);

  for (const zLeg of [-0.44, 0.44]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.14), frameSteelMat);
    leg.position.set(-1.35, 0.62, zLeg);
    truckGroup.add(leg);
  }

  const sideGuard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.44), vermilionAccentMat);
  sideGuard.position.set(0.7, 0.78, 0);
  truckGroup.add(sideGuard);

  const rearBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 1.46), hazardMat);
  rearBar.position.set(4.36, 0.76, 0);
  truckGroup.add(rearBar);

  for (const zTail of [-0.56, 0.56]) {
    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.2), tailLedMat);
    tailLamp.position.set(4.42, 0.96, zTail);
    truckGroup.add(tailLamp);
  }

  const axleXs = [-4.12, -2.58, -1.72, 2.38, 3.24, 4.1];
  for (const ax of axleXs) {
    for (const zSide of [-0.74, 0.74]) {
      const w = createProfiledWheel(0.47, 0.28, treadNormal);
      w.position.set(ax, 0.47, zSide);
      truckGroup.add(w);
      truckWheels.push(w);
    }
  }

  const contactMat = new THREE.MeshBasicMaterial({
    color: 0x05080a,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const truckShadow = new THREE.Mesh(new THREE.PlaneGeometry(9.7, 2.2), contactMat);
  truckShadow.rotation.x = -Math.PI / 2;
  truckShadow.position.set(-0.2, 0.015, 0);
  truckGroup.add(truckShadow);

  scene.add(truckGroup);

  // =============================
  // Sculpted Port Reach-Stacker
  // =============================
  const stackerGroup = new THREE.Group();
  const stackerBody = new THREE.Group();
  stackerGroup.add(stackerBody);

  const tealPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0x134e4a,
    roughness: 0.3,
    metalness: 0.36,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });
  const tealLightMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d7069,
    roughness: 0.28,
    metalness: 0.32,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });
  const boomSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1f2a33,
    roughness: 0.42,
    metalness: 0.68,
  });

  // Sculpted heavy counterweight chassis (ExtrudeGeometry)
  const stackerShape = new THREE.Shape();
  stackerShape.moveTo(-2.1, 0.52);
  stackerShape.lineTo(1.75, 0.52);
  stackerShape.lineTo(1.88, 1.32);
  stackerShape.lineTo(-0.3, 1.48);
  stackerShape.lineTo(-1.1, 1.98);
  stackerShape.lineTo(-2.05, 1.92);
  stackerShape.lineTo(-2.18, 1.25);
  stackerShape.closePath();

  const stackerHull = createExtrudedShapeMesh(stackerShape, 1.78, 0.06, tealPaintMat);
  stackerBody.add(stackerHull);

  // Cast counterweight rear bumper with hazard stripes
  const rearCounterweight = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.15, 1.88), cabPaintMat);
  rearCounterweight.position.set(-1.68, 1.22, 0);
  rearCounterweight.castShadow = true;
  stackerBody.add(rearCounterweight);

  const counterweightHazard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 1.9), hazardMat);
  counterweightHazard.position.set(-2.08, 0.78, 0);
  stackerBody.add(counterweightHazard);

  const sStripe = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.92), vermilionAccentMat);
  sStripe.position.set(-0.08, 1.14, 0);
  stackerBody.add(sStripe);

  // Operator boarding ladder & handrail
  for (const lx of [0.1, 0.42]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.4, 8), aluminumMat);
    rail.position.set(lx, 1.38, 0.96);
    stackerBody.add(rail);
  }

  // Elevated sculpted panoramic operator cab (ExtrudeGeometry)
  const rCabShape = new THREE.Shape();
  rCabShape.moveTo(-0.08, 1.48);
  rCabShape.lineTo(1.18, 1.48);
  rCabShape.lineTo(1.36, 1.98);
  rCabShape.lineTo(1.12, 2.66);
  rCabShape.lineTo(-0.04, 2.66);
  rCabShape.closePath();
  const sCab = createExtrudedShapeMesh(rCabShape, 1.1, 0.04, tealLightMat);
  sCab.position.z = 0.22;
  stackerBody.add(sCab);

  const sCabFrontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 0.96), glassMat);
  sCabFrontGlass.position.set(1.24, 2.24, 0.22);
  sCabFrontGlass.rotation.z = 0.26;
  stackerBody.add(sCabFrontGlass);

  const sCabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.74, 1.18), glassMat);
  sCabGlass.position.set(0.58, 2.12, 0.22);
  stackerBody.add(sCabGlass);

  const stackerExhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 10), chromeMat);
  stackerExhaust.position.set(-1.55, 2.28, -0.48);
  stackerBody.add(stackerExhaust);

  const hvacPod = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.85), aluminumMat);
  hvacPod.position.set(0.45, 2.66, 0.22);
  stackerBody.add(hvacPod);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 12), amberLedMat);
  beacon.position.set(0.45, 2.84, 0.22);
  stackerBody.add(beacon);

  // Heavy terminal drive & steer wheels
  for (const ax of [-1.25, 1.16]) {
    for (const zSide of [-0.98, 0.98]) {
      const w = createProfiledWheel(0.64, 0.42, treadNormal);
      w.position.set(ax, 0.64, zSide);
      stackerBody.add(w);
    }
  }

  // Telescopic Boom Assembly + Twin Hydraulic Cylinders + Umbilical Hose
  const boomPivot = new THREE.Group();
  boomPivot.position.set(-0.68, 1.68, 0);
  stackerBody.add(boomPivot);

  const outerBoom = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.48, 0.54), tealLightMat);
  outerBoom.position.set(1.68, 0, 0);
  outerBoom.castShadow = true;
  boomPivot.add(outerBoom);

  const boomCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.62), frameSteelMat);
  boomCap.position.set(3.38, 0, 0);
  boomPivot.add(boomCap);

  // Work floodlights mounted on outer boom tip
  for (const zLamp of [-0.32, 0.32]) {
    const workLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.16), headlightMat);
    workLamp.position.set(3.45, -0.22, zLamp);
    boomPivot.add(workLamp);
  }

  // Hydraulic lift cylinders
  for (const zOff of [-0.36, 0.36]) {
    const cylBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.55, 12), cabPaintMat);
    cylBarrel.position.set(1.15, -0.38, zOff);
    cylBarrel.rotation.z = -1.12;
    boomPivot.add(cylBarrel);

    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.35, 12), chromeMat);
    pistonRod.position.set(1.92, -0.16, zOff);
    pistonRod.rotation.z = -1.12;
    boomPivot.add(pistonRod);
  }

  // Curved hydraulic umbilical hose via TubeGeometry
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.4, 0.28, 0.3),
    new THREE.Vector3(1.5, 0.62, 0.32),
    new THREE.Vector3(2.8, 0.36, 0.26),
  ]);
  const hoseGeo = new THREE.TubeGeometry(hoseCurve, 18, 0.036, 8, false);
  const hoseMesh = new THREE.Mesh(hoseGeo, frameSteelMat);
  boomPivot.add(hoseMesh);

  // Inner Telescoping Boom & Container Top-Lift Spreader
  const innerBoom = new THREE.Group();
  boomPivot.add(innerBoom);

  const innerBeam = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.36, 0.4), boomSteelMat);
  innerBeam.position.set(1.38, 0, 0);
  innerBeam.castShadow = true;
  innerBoom.add(innerBeam);

  const spreaderGroup = new THREE.Group();
  spreaderGroup.position.set(2.65, -0.36, 0);
  innerBoom.add(spreaderGroup);

  const spreaderMainBeam = new THREE.Mesh(new THREE.BoxGeometry(5.68, 0.24, 0.68), boomSteelMat);
  spreaderMainBeam.castShadow = true;
  spreaderGroup.add(spreaderMainBeam);

  const spreaderTopRail = new THREE.Mesh(new THREE.BoxGeometry(5.72, 0.1, 0.72), vermilionAccentMat);
  spreaderTopRail.position.y = 0.14;
  spreaderGroup.add(spreaderTopRail);

  // Spreader twistlock end-frames & corner locking pins
  for (const sx of [-2.78, 2.78]) {
    const endCross = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 1.48), frameSteelMat);
    endCross.position.set(sx, -0.02, 0);
    endCross.castShadow = true;
    spreaderGroup.add(endCross);

    for (const sz of [-0.62, 0.62]) {
      const twistPin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.2, 8), amberLedMat);
      twistPin.position.set(sx, -0.2, sz);
      spreaderGroup.add(twistPin);
    }
  }

  scene.add(stackerGroup);

  // Hero SA Freight Container being loaded onto truck
  const heroContainer = createContainerMesh('#a62d10', 'SA FREIGHT', '40HC · ISO 45G1', maxAniso);
  scene.add(heroContainer);

  const stackerShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.7), contactMat);
  stackerShadow.rotation.x = -Math.PI / 2;
  stackerShadow.position.set(0, 0.015, 0);
  stackerGroup.add(stackerShadow);

  // Pre-compile shaders on hardware WebGL
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let currentProgress = 0;
  let vpW = 1440;
  let vpH = 900;
  let disposed = false;
  let needsRender = true;
  let rafId = 0;
  let softwareTimer = null;

  let projectedBandRatio = 0.829;
  const frontEdgeVec = new THREE.Vector3();

  const applyPoseAndCamera = (p) => {
    const pose = computeServicesRigPose(p);

    truckGroup.position.set(pose.truckX, 0, 0);
    for (const w of truckWheels) {
      w.rotation.z = pose.wheelAngle;
    }

    stackerGroup.position.set(pose.stackerX - 1.2, 0, -1.65);
    stackerBody.rotation.y = pose.stackerYaw;
    boomPivot.rotation.z = pose.boomPitch;
    innerBoom.position.x = 1.65 + pose.boomExtend * 1.95;
    spreaderGroup.rotation.z = -pose.boomPitch;
    spreaderGroup.rotation.y = pose.containerAttached ? -pose.stackerYaw * 0.25 : 0;

    heroContainer.position.set(pose.containerX, pose.containerY, pose.containerZ);
    heroContainer.rotation.y = pose.containerYaw;

    const aspect = Math.max(0.4, vpW / Math.max(1, vpH));
    const mobileSpread = aspect < 1.15 ? 1.15 / aspect : 1;
    const baseCamZ = (14.2 + pose.pullback * 7.8) * Math.min(mobileSpread, 2.05);
    const camX = -1.15 + pose.pullback * 0.55;
    const camY = 2.35 + pose.pullback * 0.55;
    const lookY = 4.65 - pose.pullback * 0.45;

    camera.aspect = aspect;
    camera.position.set(camX, camY, baseCamZ);
    camera.lookAt(camX, lookY, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    frontEdgeVec.set(camX, 0, -4.0).project(camera);
    projectedBandRatio = Math.max(0.44, Math.min(0.86, (1 - frontEdgeVec.y) * 0.5));
  };

  const afterDraw = (done) => {
    if (isSoftwareGl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.TIMEOUT_EXPIRED) {
            softwareTimer = window.setTimeout(poll, 12);
          } else {
            gl.deleteSync(sync);
            softwareTimer = window.setTimeout(() => {
              softwareTimer = null;
              done();
            }, 60);
          }
        };
        softwareTimer = window.setTimeout(poll, 12);
        return;
      }
    }
    softwareTimer = window.setTimeout(() => {
      softwareTimer = null;
      done();
    }, isSoftwareGl ? 60 : 0);
  };

  const renderOnce = () => {
    if (disposed || !needsRender) return;
    needsRender = false;
    applyPoseAndCamera(currentProgress);
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(() => {
        if (needsRender && !disposed) {
          renderOnce();
        }
      });
    }
  };

  const requestRender = () => {
    needsRender = true;
    if (isSoftwareGl) {
      if (softwareTimer === null) {
        renderOnce();
      }
      return;
    }
    if (!rafId) {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        renderOnce();
      });
    }
  };

  const handleContextLost = (e) => {
    e.preventDefault();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  };
  const handleContextRestored = () => {
    requestRender();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  const resize = (width, height) => {
    vpW = Math.max(1, Math.round(width));
    vpH = Math.max(1, Math.round(height));
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(vpW, vpH, false);
    requestRender();
  };

  const setProgress = (progress) => {
    const clamped = Math.max(0, Math.min(1, progress));
    if (Math.abs(clamped - currentProgress) >= 1e-4 || needsRender) {
      currentProgress = clamped;
      applyPoseAndCamera(currentProgress);
      requestRender();
    }
    return projectedBandRatio;
  };

  const rect = containerEl.getBoundingClientRect();
  resize(rect.width || window.innerWidth, rect.height || window.innerHeight);

  const dispose = () => {
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (softwareTimer !== null) clearTimeout(softwareTimer);
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          if (m.normalMap) m.normalMap.dispose();
          if (m.roughnessMap) m.roughnessMap.dispose();
          m.dispose();
        }
      }
    });
    envTarget.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };

  return {
    resize,
    setProgress,
    dispose,
    isSupported: () => true,
  };
}
