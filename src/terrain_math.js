/**
 * Pure math heightfield, island definitions, sky islands, and crystal placements
 * for "天際群島 Skycrest Archipelago".
 *
 * Intentionally has ZERO external imports so both browser modules and Node.js tests
 * can import it directly.
 */

export const WATER_LEVEL = 0;

/**
 * 6 sea islands arranged in a scenic archipelago around the central spawn island.
 */
export const MAIN_ISLANDS = [
  {
    id: 'sunhaven-isle',
    name: '晨曦主島 Sunhaven Isle',
    x: 0,
    z: 0,
    radius: 46,
    maxHeight: 15,
  },
  {
    id: 'emerald-ridge',
    name: '翠嶺島 Emerald Ridge',
    x: -78,
    z: -48,
    radius: 36,
    maxHeight: 21,
  },
  {
    id: 'coral-atoll',
    name: '珊瑚岬 Coral Cape',
    x: 84,
    z: -36,
    radius: 34,
    maxHeight: 17,
  },
  {
    id: 'whispering-pines',
    name: '松濤嶼 Whispering Pines',
    x: -66,
    z: 74,
    radius: 35,
    maxHeight: 19,
  },
  {
    id: 'amber-bluff',
    name: '琥珀崖 Amber Bluff',
    x: 74,
    z: 68,
    radius: 38,
    maxHeight: 22,
  },
  {
    id: 'northwind-spire',
    name: '北風峰 Northwind Spire',
    x: 6,
    z: -102,
    radius: 33,
    maxHeight: 24,
  },
];

/**
 * Exactly 4 floating sky islands suspended at scenic heights (y between 26 and 54).
 */
export const SKY_ISLANDS = [
  {
    id: 'sky-zephyr',
    name: '微風浮島 Zephyr Perch',
    x: -36,
    y: 28,
    z: -46,
    radius: 15,
    thickness: 14,
    topY: 28,
  },
  {
    id: 'sky-aether',
    name: '以太雲台 Aether Terrace',
    x: 52,
    y: 36,
    z: -28,
    radius: 14,
    thickness: 15,
    topY: 36,
  },
  {
    id: 'sky-solstice',
    name: '至日聖嶼 Solstice Sanctuary',
    x: -44,
    y: 44,
    z: 48,
    radius: 15,
    thickness: 16,
    topY: 44,
  },
  {
    id: 'sky-celestia',
    name: '天穹之冠 Celestia Crown',
    x: 18,
    y: 52,
    z: -74,
    radius: 16,
    thickness: 18,
    topY: 52,
  },
];

/**
 * Deterministic trigonometric multi-octave noise in [-1, 1].
 */
function fbm2D(x, z) {
  const n1 = Math.sin(x * 0.045 + 0.7) * Math.cos(z * 0.045 - 0.4);
  const n2 = Math.sin(x * 0.095 - z * 0.075 + 1.9) * 0.5;
  const n3 = Math.cos(x * 0.19 + z * 0.17 - 0.8) * 0.25;
  const n4 = Math.sin(x * 0.023 + z * 0.029 + 2.4) * 0.6;
  return (n1 + n2 + n3 + n4) / 2.35;
}

/**
 * Smooth cubic hermite interpolation (smoothstep).
 */
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic pure math heightfield for the archipelago sea floor and main islands.
 * Returns elevation in world units (above WATER_LEVEL = 0 on islands, below 0 in open ocean).
 */
export function getTerrainHeight(x, z) {
  const oceanBase = -9.5 + fbm2D(x * 0.6, z * 0.6) * 1.4;
  let islandBoost = 0;

  for (let i = 0; i < MAIN_ISLANDS.length; i++) {
    const isl = MAIN_ISLANDS[i];
    const dx = x - isl.x;
    const dz = z - isl.z;
    const dist = Math.hypot(dx, dz);

    // Subtle organic coastline warp so islands aren't rigid circles
    const angle = Math.atan2(dz, dx);
    const coastWarp =
      1 +
      0.11 * Math.sin(angle * 3 + i * 1.7) +
      0.06 * Math.cos(angle * 5 - i * 2.3);
    const effectiveRadius = isl.radius * coastWarp;

    if (dist < effectiveRadius * 1.35) {
      const norm = dist / effectiveRadius;
      // Smooth bell-shaped rise from ocean floor to peak
      const falloff = 1 - smoothstep(0.0, 1.35, norm);
      const shaped = Math.pow(falloff, 1.35);

      // Gentle ridge/hill detail on the island body
      const ridge =
        (0.5 + 0.5 * fbm2D(x * 1.15 + i * 31, z * 1.15 - i * 19)) *
        0.28 *
        isl.maxHeight *
        (1 - smoothstep(0.1, 1.0, norm));

      let contribution = shaped * (isl.maxHeight + 9.5) + ridge;

      // On the central spawn island, flatten a comfortable meadow terrace near (0, 0)
      if (i === 0 && dist < 16) {
        const terraceBlend = 1 - smoothstep(6, 16, dist);
        const targetLift = 18.5; // yields ~9.0 above WATER_LEVEL
        contribution =
          contribution * (1 - terraceBlend * 0.72) +
          targetLift * (terraceBlend * 0.72);
      }

      if (contribution > islandBoost) {
        islandBoost = contribution;
      } else if (contribution > 0.5) {
        // Softly blend overlapping island shelves
        islandBoost += contribution * 0.12;
      }
    }
  }

  // Subtle rolling micro-detail on land
  const surfaceNoise = fbm2D(x * 1.6, z * 1.6) * 0.55;
  const h = oceanBase + islandBoost + (islandBoost > 6 ? surfaceNoise : 0);
  return h;
}

/**
 * Checks if (x, z) is over a floating sky island and currentY is at or above its landing threshold.
 * Returns { y, island } for the highest matching sky island, or null.
 */
export function getSkyIslandSurfaceHeight(x, z, currentY = Infinity) {
  let best = null;

  for (let i = 0; i < SKY_ISLANDS.length; i++) {
    const island = SKY_ISLANDS[i];
    const dx = x - island.x;
    const dz = z - island.z;
    if (dx * dx + dz * dz <= island.radius * island.radius) {
      if (currentY >= island.topY - 3.0) {
        if (!best || island.topY > best.y) {
          best = { y: island.topY, island };
        }
      }
    }
  }

  return best;
}

/**
 * Combined landing surface query for physics, player grounding, and placement.
 * Returns { y, type: 'sky-island' | 'ground' | 'water', island }.
 */
export function getLandingSurface(x, z, currentY = Infinity) {
  const skyHit = getSkyIslandSurfaceHeight(x, z, currentY);
  if (skyHit) {
    return {
      y: skyHit.y,
      type: 'sky-island',
      island: skyHit.island,
    };
  }

  const terrainY = getTerrainHeight(x, z);
  if (terrainY > WATER_LEVEL) {
    let matchedIsland = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < MAIN_ISLANDS.length; i++) {
      const isl = MAIN_ISLANDS[i];
      const dx = x - isl.x;
      const dz = z - isl.z;
      const dSq = dx * dx + dz * dz;
      const maxR = isl.radius * 1.25;
      if (dSq <= maxR * maxR && dSq < bestDistSq) {
        bestDistSq = dSq;
        matchedIsland = isl;
      }
    }
    return {
      y: terrainY,
      type: 'ground',
      island: matchedIsland,
    };
  }

  return {
    y: WATER_LEVEL,
    type: 'water',
    island: null,
  };
}

/**
 * Safe spawn point on the central main island (strictly > WATER_LEVEL + 2).
 */
export function getSpawnPoint() {
  const x = 0;
  const z = 8;
  const y = getTerrainHeight(x, z);
  return { x, y, z };
}

/**
 * Helper to build a crystal entry positioned exactly 2.2 units above its surface.
 */
function makeGroundCrystal(id, name, x, z, islandId) {
  return {
    id,
    name,
    x,
    y: getTerrainHeight(x, z) + 2.2,
    z,
    islandId,
    isSkyIsland: false,
  };
}

function makeSkyCrystal(id, name, island) {
  return {
    id,
    name,
    x: island.x,
    y: island.topY + 2.2,
    z: island.z,
    islandId: island.id,
    isSkyIsland: true,
  };
}

/**
 * Exactly 8 glowing crystal locations: 4 on main sea islands and 4 on the 4 sky islands.
 */
export const CRYSTAL_LOCATIONS = [
  makeGroundCrystal('crystal-sunhaven', '晨曦水晶 Sunhaven Shard', 0, -14, 'sunhaven-isle'),
  makeGroundCrystal('crystal-emerald', '翠嶺水晶 Emerald Shard', -76, -46, 'emerald-ridge'),
  makeGroundCrystal('crystal-coral', '珊瑚水晶 Coral Shard', 82, -34, 'coral-atoll'),
  makeGroundCrystal('crystal-amber', '琥珀水晶 Amber Shard', 72, 66, 'amber-bluff'),
  makeSkyCrystal('crystal-zephyr', '微風天晶 Zephyr Crystal', SKY_ISLANDS[0]),
  makeSkyCrystal('crystal-aether', '以太天晶 Aether Crystal', SKY_ISLANDS[1]),
  makeSkyCrystal('crystal-solstice', '至日天晶 Solstice Crystal', SKY_ISLANDS[2]),
  makeSkyCrystal('crystal-celestia', '天穹天晶 Celestia Crystal', SKY_ISLANDS[3]),
];
