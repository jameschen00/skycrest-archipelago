import * as THREE from 'three';
import {
  WATER_LEVEL,
  MAIN_ISLANDS,
  SKY_ISLANDS,
  CRYSTAL_LOCATIONS,
  getTerrainHeight,
  getSpawnPoint,
} from './terrain_math.js';

export const SKY_PRESETS = ['daylight', 'sunset', 'starlight'];

const PRESET_CONFIGS = {
  daylight: {
    id: 'daylight',
    label: 'Daylight / 白晝',
    index: 0,
    skyTop: 0x1c7ed6,
    skyMid: 0x66c2ff,
    skyHorizon: 0xcbeeff,
    fogColor: 0xbce6ff,
    fogDensity: 0.0022,
    sunColor: 0xfff6dc,
    sunIntensity: 2.3,
    sunDir: new THREE.Vector3(0.55, 0.72, -0.42).normalize(),
    celestialColor: 0xfff8d6,
    celestialGlow: 0xffe49e,
    celestialScale: 24,
    hemiSky: 0x99dcff,
    hemiGround: 0x4b7752,
    hemiIntensity: 1.05,
    ambientColor: 0xdbeeff,
    ambientIntensity: 0.35,
    waterColor: 0x1aa6b7,
    waterEmissive: 0x063547,
    waterEmissiveIntensity: 0.25,
    cloudColor: 0xffffff,
    cloudEmissive: 0x334455,
    cloudEmissiveIntensity: 0.12,
    starOpacity: 0.0,
    exposure: 1.05,
  },
  sunset: {
    id: 'sunset',
    label: 'Golden Sunset / 金色夕陽',
    index: 1,
    skyTop: 0x2f235a,
    skyMid: 0xd95f59,
    skyHorizon: 0xffbc6b,
    fogColor: 0xf4a46a,
    fogDensity: 0.0027,
    sunColor: 0xffa44d,
    sunIntensity: 2.6,
    sunDir: new THREE.Vector3(-0.62, 0.22, -0.75).normalize(),
    celestialColor: 0xffd27d,
    celestialGlow: 0xff7b42,
    celestialScale: 34,
    hemiSky: 0xffa878,
    hemiGround: 0x513245,
    hemiIntensity: 0.95,
    ambientColor: 0xffc79e,
    ambientIntensity: 0.35,
    waterColor: 0x9c5560,
    waterEmissive: 0x6b2f1c,
    waterEmissiveIntensity: 0.42,
    cloudColor: 0xffc8a2,
    cloudEmissive: 0x803528,
    cloudEmissiveIntensity: 0.25,
    starOpacity: 0.28,
    exposure: 1.1,
  },
  starlight: {
    id: 'starlight',
    label: 'Starlight / 星光',
    index: 2,
    skyTop: 0x05081a,
    skyMid: 0x101d42,
    skyHorizon: 0x1f3668,
    fogColor: 0x162850,
    fogDensity: 0.0025,
    sunColor: 0xb9d6ff,
    sunIntensity: 1.45,
    sunDir: new THREE.Vector3(0.35, 0.62, -0.7).normalize(),
    celestialColor: 0xedf4ff,
    celestialGlow: 0x7eaaff,
    celestialScale: 20,
    hemiSky: 0x5c82cc,
    hemiGround: 0x182538,
    hemiIntensity: 0.85,
    ambientColor: 0x5b78b8,
    ambientIntensity: 0.45,
    waterColor: 0x132b54,
    waterEmissive: 0x0b1c3d,
    waterEmissiveIntensity: 0.55,
    cloudColor: 0x4b5f8c,
    cloudEmissive: 0x162447,
    cloudEmissiveIntensity: 0.35,
    starOpacity: 1.0,
    exposure: 1.15,
  },
};

/**
 * Simple deterministic PRNG (Mulberry32) so foliage and rocks always look clean and reproducible.
 */
function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build stylized vertex-colored archipelago terrain matching getTerrainHeight(x, z).
 */
function buildTerrainMesh() {
  const size = 460;
  const segments = 176;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();

  const cDeep = new THREE.Color(0x163f59);
  const cShallow = new THREE.Color(0x2d7b8a);
  const cSand = new THREE.Color(0xebd49c);
  const cGrassLow = new THREE.Color(0x5eb85b);
  const cGrassHigh = new THREE.Color(0x3a8c4a);
  const cRock = new THREE.Color(0x7d848c);
  const cPeak = new THREE.Color(0xc5cdd4);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    // Subtle spatial color tint variation
    const tint = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.07);

    if (y < -4.0) {
      color.copy(cDeep);
    } else if (y < 0.1) {
      const t = (y + 4.0) / 4.1;
      color.copy(cDeep).lerp(cShallow, t);
    } else if (y < 2.4) {
      const t = (y - 0.1) / 2.3;
      color.copy(cShallow).lerp(cSand, Math.min(1, t * 1.6));
    } else if (y < 4.0) {
      const t = (y - 2.4) / 1.6;
      color.copy(cSand).lerp(cGrassLow, t);
    } else if (y < 14.5) {
      const t = (y - 4.0) / 10.5;
      color.copy(cGrassLow).lerp(cGrassHigh, Math.min(1, t * 0.85 + tint * 0.2));
    } else if (y < 20.5) {
      const t = (y - 14.5) / 6.0;
      color.copy(cGrassHigh).lerp(cRock, t);
    } else {
      const t = Math.min(1, (y - 20.5) / 6.5);
      color.copy(cRock).lerp(cPeak, t);
    }

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.name = 'ArchipelagoTerrain';
  return mesh;
}

/**
 * Build animated ocean surface at WATER_LEVEL plus a deep sea backdrop plane.
 */
function buildOcean() {
  const group = new THREE.Group();
  group.name = 'OceanGroup';

  const geo = new THREE.PlaneGeometry(1300, 1300, 92, 92);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const baseXZ = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    baseXZ[i * 2] = pos.getX(i);
    baseXZ[i * 2 + 1] = pos.getZ(i);
  }

  const material = new THREE.MeshStandardMaterial({
    color: 0x1aa6b7,
    emissive: 0x063547,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.18,
    transparent: true,
    opacity: 0.86,
    flatShading: true,
  });

  const surface = new THREE.Mesh(geo, material);
  surface.position.y = WATER_LEVEL;
  surface.receiveShadow = true;
  group.add(surface);

  // Deep ocean floor plane so distant horizon never shows gaps
  const floorGeo = new THREE.PlaneGeometry(1400, 1400);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x0b2538 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -11.5;
  group.add(floor);

  return { group, surface, material, baseXZ };
}

/**
 * Build instanced stylized pine trees across the main islands.
 */
function buildPineTrees(rng) {
  const spawn = getSpawnPoint();
  const placements = [];

  for (let i = 0; i < MAIN_ISLANDS.length; i++) {
    const isl = MAIN_ISLANDS[i];
    const targetCount = i === 0 ? 44 : 32;
    let attempts = 0;

    while (placements.length < (i + 1) * 34 && attempts < targetCount * 8) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * isl.radius * 0.92;
      const x = isl.x + Math.cos(angle) * r;
      const z = isl.z + Math.sin(angle) * r;
      const y = getTerrainHeight(x, z);

      // Keep pines on grassy land above beaches and below rocky summits
      if (y < 3.0 || y > 18.5) continue;

      // Leave clear landing/sightline around spawn point
      if (Math.hypot(x - spawn.x, z - spawn.z) < 8.5) continue;

      // Leave clear space around crystals
      let nearCrystal = false;
      for (let c = 0; c < CRYSTAL_LOCATIONS.length; c++) {
        const cr = CRYSTAL_LOCATIONS[c];
        if (!cr.isSkyIsland && Math.hypot(x - cr.x, z - cr.z) < 5.5) {
          nearCrystal = true;
          break;
        }
      }
      if (nearCrystal) continue;

      // Avoid tight tree overlap
      let tooClose = false;
      for (let p = 0; p < placements.length; p++) {
        if (Math.hypot(x - placements[p].x, z - placements[p].z) < 3.4) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      placements.push({
        x,
        y,
        z,
        scale: 0.78 + rng() * 0.65,
        rotY: rng() * Math.PI * 2,
      });
    }
  }

  const count = placements.length;
  const group = new THREE.Group();
  group.name = 'PineForest';

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 2.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b442a,
    roughness: 0.92,
    flatShading: true,
  });

  const cone1Geo = new THREE.ConeGeometry(1.75, 2.7, 7);
  const cone2Geo = new THREE.ConeGeometry(1.38, 2.4, 7);
  const cone3Geo = new THREE.ConeGeometry(0.95, 2.0, 7);

  const foliageMat1 = new THREE.MeshStandardMaterial({
    color: 0x1e6b43,
    roughness: 0.84,
    flatShading: true,
  });
  const foliageMat2 = new THREE.MeshStandardMaterial({
    color: 0x2a8252,
    roughness: 0.82,
    flatShading: true,
  });
  const foliageMat3 = new THREE.MeshStandardMaterial({
    color: 0x3b9b62,
    roughness: 0.8,
    flatShading: true,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const cones1 = new THREE.InstancedMesh(cone1Geo, foliageMat1, count);
  const cones2 = new THREE.InstancedMesh(cone2Geo, foliageMat2, count);
  const cones3 = new THREE.InstancedMesh(cone3Geo, foliageMat3, count);

  trunks.castShadow = true;
  cones1.castShadow = true;
  cones2.castShadow = true;
  cones3.castShadow = true;
  cones1.receiveShadow = true;
  cones2.receiveShadow = true;
  cones3.receiveShadow = true;

  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const p = placements[i];
    const s = p.scale;

    dummy.position.set(p.x, p.y + 0.95 * s, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 2.75 * s, p.z);
    dummy.updateMatrix();
    cones1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 4.15 * s, p.z);
    dummy.rotation.set(0, p.rotY + 0.4, 0);
    dummy.updateMatrix();
    cones2.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 5.35 * s, p.z);
    dummy.rotation.set(0, p.rotY + 0.8, 0);
    dummy.updateMatrix();
    cones3.setMatrixAt(i, dummy.matrix);
  }

  trunks.instanceMatrix.needsUpdate = true;
  cones1.instanceMatrix.needsUpdate = true;
  cones2.instanceMatrix.needsUpdate = true;
  cones3.instanceMatrix.needsUpdate = true;

  group.add(trunks, cones1, cones2, cones3);
  return group;
}

/**
 * Build instanced stylized low-poly boulders along shores and highlands.
 */
function buildRocks(rng) {
  const spawn = getSpawnPoint();
  const placements = [];

  for (let i = 0; i < MAIN_ISLANDS.length; i++) {
    const isl = MAIN_ISLANDS[i];
    let attempts = 0;
    let placedOnIsland = 0;

    while (placedOnIsland < 20 && attempts < 140) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const r = (0.25 + rng() * 0.85) * isl.radius;
      const x = isl.x + Math.cos(angle) * r;
      const z = isl.z + Math.sin(angle) * r;
      const y = getTerrainHeight(x, z);

      if (y < 0.2) continue;
      if (Math.hypot(x - spawn.x, z - spawn.z) < 6.0) continue;

      placements.push({
        x,
        y,
        z,
        sx: 0.7 + rng() * 1.4,
        sy: 0.5 + rng() * 0.95,
        sz: 0.7 + rng() * 1.35,
        rx: rng() * Math.PI,
        ry: rng() * Math.PI,
        rz: rng() * Math.PI,
      });
      placedOnIsland++;
    }
  }

  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x8a9199,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });

  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, placements.length);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.name = 'ArchipelagoRocks';

  const dummy = new THREE.Object3D();
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    dummy.position.set(p.x, p.y + p.sy * 0.3, p.z);
    dummy.rotation.set(p.rx, p.ry, p.rz);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;

  return rocks;
}

/**
 * Helper to create a small standalone pine tree for sky islands.
 */
function createMiniPine(scale = 1) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.26, 1.6, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.9, flatShading: true })
  );
  trunk.position.y = 0.8;
  trunk.castShadow = true;
  tree.add(trunk);

  const c1 = new THREE.Mesh(
    new THREE.ConeGeometry(1.3, 2.0, 7),
    new THREE.MeshStandardMaterial({ color: 0x22784b, roughness: 0.82, flatShading: true })
  );
  c1.position.y = 2.1;
  c1.castShadow = true;
  tree.add(c1);

  const c2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 1.7, 7),
    new THREE.MeshStandardMaterial({ color: 0x35965e, roughness: 0.8, flatShading: true })
  );
  c2.position.y = 3.2;
  c2.castShadow = true;
  tree.add(c2);

  tree.scale.setScalar(scale);
  return tree;
}

/**
 * Build the 4 floating sky islands matching SKY_ISLANDS.
 */
function buildSkyIslands(rng) {
  const group = new THREE.Group();
  group.name = 'SkyIslands';
  const floatingRocklets = [];

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x57b863,
    roughness: 0.82,
    flatShading: true,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x7b6550,
    roughness: 0.9,
    flatShading: true,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6f7785,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x7ee8ff,
    emissive: 0x39c0ff,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    flatShading: true,
  });

  for (let i = 0; i < SKY_ISLANDS.length; i++) {
    const isl = SKY_ISLANDS[i];
    const islandGroup = new THREE.Group();
    islandGroup.position.set(isl.x, isl.topY, isl.z);
    islandGroup.name = isl.id;

    // Top grassy disc whose top surface sits right at local y = 0 (world y = isl.topY)
    const capHeight = 1.6;
    const capGeo = new THREE.CylinderGeometry(isl.radius, isl.radius * 0.94, capHeight, 12);
    const cap = new THREE.Mesh(capGeo, grassMat);
    cap.position.y = -capHeight * 0.5;
    cap.receiveShadow = true;
    cap.castShadow = true;
    islandGroup.add(cap);

    // Earthy transition rim directly beneath the grass
    const rimHeight = 2.2;
    const rimGeo = new THREE.CylinderGeometry(isl.radius * 0.94, isl.radius * 0.72, rimHeight, 10);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -capHeight - rimHeight * 0.5;
    rim.castShadow = true;
    islandGroup.add(rim);

    // Tapered rocky underside spire
    const coneHeight = Math.max(6, isl.thickness - capHeight - rimHeight);
    const underGeo = new THREE.ConeGeometry(isl.radius * 0.72, coneHeight, 9);
    underGeo.rotateX(Math.PI);
    const under = new THREE.Mesh(underGeo, rockMat);
    under.position.y = -capHeight - rimHeight - coneHeight * 0.5;
    under.castShadow = true;
    islandGroup.add(under);

    // Glowing floating crystal core at the bottom tip for visual magic
    const coreGeo = new THREE.OctahedronGeometry(1.7, 0);
    const core = new THREE.Mesh(coreGeo, glowMat);
    core.position.y = -isl.thickness - 0.8;
    islandGroup.add(core);

    // Small decorative pines around the outer rim of the sky island (keeping center open for crystal)
    const treeCount = 4;
    for (let t = 0; t < treeCount; t++) {
      const a = (t / treeCount) * Math.PI * 2 + i * 0.7 + rng() * 0.35;
      const dist = isl.radius * (0.58 + rng() * 0.24);
      const pine = createMiniPine(0.75 + rng() * 0.35);
      pine.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
      pine.rotation.y = rng() * Math.PI * 2;
      islandGroup.add(pine);
    }

    // Small rocks on the sky island perimeter
    for (let r = 0; r < 4; r++) {
      const a = (r / 4) * Math.PI * 2 + 0.4 + rng() * 0.5;
      const dist = isl.radius * (0.5 + rng() * 0.34);
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), rockMat);
      boulder.position.set(Math.cos(a) * dist, 0.25, Math.sin(a) * dist);
      boulder.scale.set(0.8 + rng() * 0.7, 0.5 + rng() * 0.5, 0.8 + rng() * 0.7);
      boulder.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      boulder.castShadow = true;
      islandGroup.add(boulder);
    }

    // 3 hovering rocklets orbiting below the island
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i * 1.1;
      const dist = isl.radius * (0.65 + rng() * 0.45);
      const rocklet = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + rng() * 0.6, 0), rockMat);
      const baseY = -isl.thickness * (0.55 + rng() * 0.45);
      rocklet.position.set(Math.cos(a) * dist, baseY, Math.sin(a) * dist);
      rocklet.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      islandGroup.add(rocklet);
      floatingRocklets.push({
        mesh: rocklet,
        baseY,
        phase: rng() * Math.PI * 2,
        speed: 0.9 + rng() * 0.7,
      });
    }

    group.add(islandGroup);
  }

  return { group, floatingRocklets };
}

/**
 * Build drifting stylized 3D fluffy clouds.
 */
function buildClouds(rng) {
  const group = new THREE.Group();
  group.name = 'Clouds';

  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x334455,
    emissiveIntensity: 0.12,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });

  const puffGeo = new THREE.IcosahedronGeometry(1.0, 1);
  const clouds = [];
  const cloudCount = 26;

  for (let i = 0; i < cloudCount; i++) {
    const cluster = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);

    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const px = (p - (puffs - 1) * 0.5) * (2.8 + rng() * 1.4);
      const py = (rng() - 0.35) * 1.4;
      const pz = (rng() - 0.5) * 2.2;
      const s = 2.6 + rng() * 2.6;
      puff.position.set(px, py, pz);
      puff.scale.set(s * 1.25, s * 0.78, s * 1.05);
      cluster.add(puff);
    }

    const x = (rng() - 0.5) * 460;
    const y = 48 + rng() * 44;
    const z = (rng() - 0.5) * 460;
    cluster.position.set(x, y, z);
    cluster.rotation.y = rng() * Math.PI * 2;
    group.add(cluster);

    clouds.push({
      mesh: cluster,
      speed: 1.2 + rng() * 2.1,
      baseY: y,
      phase: rng() * Math.PI * 2,
    });
  }

  return { group, clouds, material: cloudMat };
}

/**
 * Build gradient sky dome with smooth 3-color vertical gradient + celestial halo.
 */
function buildSkyDome() {
  const geo = new THREE.SphereGeometry(720, 32, 24);
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x1c7ed6) },
    uMidColor: { value: new THREE.Color(0x66c2ff) },
    uHorizonColor: { value: new THREE.Color(0xcbeeff) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, -0.42).normalize() },
    uSunGlowColor: { value: new THREE.Color(0xffe49e) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.34, h));
        col = mix(col, uTopColor, smoothstep(0.28, 0.92, h));

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunGlowColor * pow(sunAmt, 14.0) * 0.42;
        col += uSunGlowColor * pow(sunAmt, 96.0) * 0.55;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SkyDome';
  return { mesh, uniforms };
}

/**
 * Build twinkling starfield dome (most visible in Starlight preset).
 */
function buildStarfield(rng) {
  const count = 1100;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const baseColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const theta = rng() * Math.PI * 2;
    // Place stars across the upper hemisphere and slightly near the horizon
    const u = 0.06 + rng() * 0.94;
    const phi = Math.acos(u);
    const radius = 640;

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const tintRoll = rng();
    if (tintRoll < 0.25) {
      baseColor.setHex(0xbcd8ff);
    } else if (tintRoll < 0.45) {
      baseColor.setHex(0xffe9c4);
    } else {
      baseColor.setHex(0xffffff);
    }
    const brightness = 0.65 + rng() * 0.35;
    colors[i * 3] = baseColor.r * brightness;
    colors[i * 3 + 1] = baseColor.g * brightness;
    colors[i * 3 + 2] = baseColor.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 3.0,
    vertexColors: true,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    fog: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'Starfield';
  return { points, material: mat };
}

/**
 * Creates the full 3D archipelago environment inside `scene` and returns the world controller.
 */
export function createWorld(scene) {
  const rng = createRng(20260719);

  // 1. Sky dome + celestial disc + starfield
  const skyDome = buildSkyDome();
  scene.add(skyDome.mesh);

  const celestialGroup = new THREE.Group();
  celestialGroup.name = 'CelestialBody';
  const celestialMat = new THREE.MeshBasicMaterial({
    color: 0xfff8d6,
    fog: false,
  });
  const celestialDisc = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), celestialMat);
  celestialGroup.add(celestialDisc);
  scene.add(celestialGroup);

  const stars = buildStarfield(rng);
  scene.add(stars.points);

  // 2. Lighting & fog
  const sunLight = new THREE.DirectionalLight(0xfff6dc, 2.3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 360;
  const shadowExtent = 135;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x99dcff, 0x4b7752, 1.05);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xdbeeff, 0.35);
  scene.add(ambientLight);

  const fog = new THREE.FogExp2(0xbce6ff, 0.0022);
  scene.fog = fog;
  scene.background = new THREE.Color(0xbce6ff);

  // 3. Terrain, ocean, foliage, rocks, sky islands, clouds
  const terrain = buildTerrainMesh();
  scene.add(terrain);

  const ocean = buildOcean();
  scene.add(ocean.group);

  const pineForest = buildPineTrees(rng);
  scene.add(pineForest);

  const rocks = buildRocks(rng);
  scene.add(rocks);

  const skyIslands = buildSkyIslands(rng);
  scene.add(skyIslands.group);

  const clouds = buildClouds(rng);
  scene.add(clouds.group);

  // 4. Sky preset state & switcher
  let currentIndex = 0;
  let targetStarOpacity = 0;

  function resolvePreset(presetNameOrIndex) {
    if (typeof presetNameOrIndex === 'number' && Number.isFinite(presetNameOrIndex)) {
      const idx = ((Math.floor(presetNameOrIndex) % SKY_PRESETS.length) + SKY_PRESETS.length) % SKY_PRESETS.length;
      return PRESET_CONFIGS[SKY_PRESETS[idx]];
    }
    if (typeof presetNameOrIndex === 'string') {
      const key = presetNameOrIndex.trim().toLowerCase();
      if (PRESET_CONFIGS[key]) {
        return PRESET_CONFIGS[key];
      }
    }
    return PRESET_CONFIGS[SKY_PRESETS[0]];
  }

  function applyPreset(cfg) {
    currentIndex = cfg.index;

    skyDome.uniforms.uTopColor.value.setHex(cfg.skyTop);
    skyDome.uniforms.uMidColor.value.setHex(cfg.skyMid);
    skyDome.uniforms.uHorizonColor.value.setHex(cfg.skyHorizon);
    skyDome.uniforms.uSunDir.value.copy(cfg.sunDir);
    skyDome.uniforms.uSunGlowColor.value.setHex(cfg.celestialGlow);

    scene.background.setHex(cfg.fogColor);
    fog.color.setHex(cfg.fogColor);
    fog.density = cfg.fogDensity;

    sunLight.color.setHex(cfg.sunColor);
    sunLight.intensity = cfg.sunIntensity;
    sunLight.position.copy(cfg.sunDir).multiplyScalar(170);

    celestialMat.color.setHex(cfg.celestialColor);
    celestialGroup.position.copy(cfg.sunDir).multiplyScalar(560);
    celestialDisc.scale.setScalar(cfg.celestialScale);

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    ambientLight.color.setHex(cfg.ambientColor);
    ambientLight.intensity = cfg.ambientIntensity;

    ocean.material.color.setHex(cfg.waterColor);
    ocean.material.emissive.setHex(cfg.waterEmissive);
    ocean.material.emissiveIntensity = cfg.waterEmissiveIntensity;

    clouds.material.color.setHex(cfg.cloudColor);
    clouds.material.emissive.setHex(cfg.cloudEmissive);
    clouds.material.emissiveIntensity = cfg.cloudEmissiveIntensity;

    targetStarOpacity = cfg.starOpacity;
    stars.material.opacity = targetStarOpacity;
    stars.points.visible = targetStarOpacity > 0.01;

    return { id: cfg.id, label: cfg.label, index: cfg.index };
  }

  function setSkyPreset(presetNameOrIndex) {
    return applyPreset(resolvePreset(presetNameOrIndex));
  }

  function cycleSkyPreset() {
    const nextIdx = (currentIndex + 1) % SKY_PRESETS.length;
    return applyPreset(PRESET_CONFIGS[SKY_PRESETS[nextIdx]]);
  }

  function getSkyPreset() {
    const cfg = PRESET_CONFIGS[SKY_PRESETS[currentIndex]];
    return { id: cfg.id, label: cfg.label, index: cfg.index };
  }

  // Initialize with Daylight
  applyPreset(PRESET_CONFIGS.daylight);

  // 5. Per-frame environment animation
  function update(dt, elapsedTime) {
    // Gentle rolling ocean waves
    const pos = ocean.surface.geometry.attributes.position;
    const baseXZ = ocean.baseXZ;
    for (let i = 0; i < pos.count; i++) {
      const x = baseXZ[i * 2];
      const z = baseXZ[i * 2 + 1];
      const wave =
        Math.sin(x * 0.045 + elapsedTime * 1.15) * 0.22 +
        Math.cos(z * 0.055 + elapsedTime * 0.9) * 0.18 +
        Math.sin((x + z) * 0.03 - elapsedTime * 0.7) * 0.12;
      pos.setY(i, wave);
    }
    pos.needsUpdate = true;

    // Drifting clouds
    for (let i = 0; i < clouds.clouds.length; i++) {
      const c = clouds.clouds[i];
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 240) {
        c.mesh.position.x = -240;
      }
      c.mesh.position.y = c.baseY + Math.sin(elapsedTime * 0.45 + c.phase) * 0.9;
    }

    // Hovering rocklets under the 4 sky islands
    for (let i = 0; i < skyIslands.floatingRocklets.length; i++) {
      const r = skyIslands.floatingRocklets[i];
      r.mesh.position.y = r.baseY + Math.sin(elapsedTime * r.speed + r.phase) * 0.65;
      r.mesh.rotation.y += dt * 0.35;
    }

    // Subtle starfield twinkle & slow celestial rotation
    if (stars.points.visible) {
      stars.points.rotation.y = elapsedTime * 0.004;
      const twinkle = 0.88 + 0.12 * Math.sin(elapsedTime * 2.4);
      stars.material.opacity = targetStarOpacity * twinkle;
    }
  }

  return {
    setSkyPreset,
    cycleSkyPreset,
    getSkyPreset,
    update,
  };
}
