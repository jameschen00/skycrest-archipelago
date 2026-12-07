import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WATER_LEVEL,
  MAIN_ISLANDS,
  SKY_ISLANDS,
  CRYSTAL_LOCATIONS,
  getTerrainHeight,
  getSkyIslandSurfaceHeight,
  getLandingSurface,
  getSpawnPoint,
} from '../src/terrain_math.js';

test('getTerrainHeight is deterministic, finite, elevated on spawn island, and submerged in far ocean', () => {
  const samples = [
    [0, 0],
    [12.5, -8.25],
    [-78, -48],
    [84, -36],
    [500, 500],
    [-400, 300],
  ];

  for (const [x, z] of samples) {
    const h1 = getTerrainHeight(x, z);
    const h2 = getTerrainHeight(x, z);
    assert.equal(typeof h1, 'number', `height at (${x}, ${z}) should be a number`);
    assert.ok(Number.isFinite(h1), `height at (${x}, ${z}) should be finite`);
    assert.equal(h1, h2, `height at (${x}, ${z}) should be deterministic`);
  }

  // Spawn island center should be well above water
  const spawnIslandHeight = getTerrainHeight(0, 0);
  assert.ok(
    spawnIslandHeight > WATER_LEVEL,
    `spawn island height (${spawnIslandHeight}) should be above WATER_LEVEL (${WATER_LEVEL})`
  );

  // Far ocean points should be below WATER_LEVEL
  const farOceanSamples = [
    [300, 300],
    [-350, -350],
    [0, 400],
    [-400, 0],
  ];
  for (const [x, z] of farOceanSamples) {
    const h = getTerrainHeight(x, z);
    assert.ok(
      h < WATER_LEVEL,
      `far ocean height at (${x}, ${z}) = ${h} should be below WATER_LEVEL (${WATER_LEVEL})`
    );
  }
});

test('MAIN_ISLANDS is non-empty and every island peak is above WATER_LEVEL', () => {
  assert.ok(Array.isArray(MAIN_ISLANDS), 'MAIN_ISLANDS should be an array');
  assert.ok(MAIN_ISLANDS.length > 0, 'MAIN_ISLANDS should be non-empty');

  const ids = new Set();
  for (const island of MAIN_ISLANDS) {
    assert.ok(island.id && typeof island.id === 'string', 'each main island needs a string id');
    assert.ok(!ids.has(island.id), `duplicate main island id: ${island.id}`);
    ids.add(island.id);

    const peak = getTerrainHeight(island.x, island.z);
    assert.ok(Number.isFinite(peak), `peak height for ${island.id} should be finite`);
    assert.ok(
      peak > WATER_LEVEL,
      `main island ${island.id} peak (${peak}) should be above WATER_LEVEL (${WATER_LEVEL})`
    );
  }
});

test('SKY_ISLANDS has exactly 4 islands well above WATER_LEVEL with sky-island landing surfaces', () => {
  assert.ok(Array.isArray(SKY_ISLANDS), 'SKY_ISLANDS should be an array');
  assert.equal(SKY_ISLANDS.length, 4, 'SKY_ISLANDS must contain exactly 4 sky islands');

  const ids = new Set();
  for (const island of SKY_ISLANDS) {
    assert.ok(island.id && typeof island.id === 'string', 'each sky island needs a string id');
    assert.ok(!ids.has(island.id), `duplicate sky island id: ${island.id}`);
    ids.add(island.id);

    assert.ok(Number.isFinite(island.x) && Number.isFinite(island.z), 'sky island x/z must be finite');
    assert.ok(Number.isFinite(island.topY), 'sky island topY must be finite');
    assert.ok(
      island.topY > WATER_LEVEL + 15,
      `sky island ${island.id} topY (${island.topY}) should be well above WATER_LEVEL`
    );

    const skyHit = getSkyIslandSurfaceHeight(island.x, island.z, island.topY + 5);
    assert.ok(skyHit !== null, `getSkyIslandSurfaceHeight should detect ${island.id}`);
    assert.equal(skyHit.y, island.topY, `sky hit y should equal topY for ${island.id}`);

    const surface = getLandingSurface(island.x, island.z, island.topY + 5);
    assert.equal(
      surface.type,
      'sky-island',
      `getLandingSurface above ${island.id} should return type 'sky-island'`
    );
    assert.equal(surface.y, island.topY, `landing surface y should match topY for ${island.id}`);
    assert.equal(surface.island?.id, island.id, `landing surface island should match ${island.id}`);
  }
});

test('CRYSTAL_LOCATIONS has exactly 8 unique crystals distributed across main and sky islands above surfaces', () => {
  assert.ok(Array.isArray(CRYSTAL_LOCATIONS), 'CRYSTAL_LOCATIONS should be an array');
  assert.equal(CRYSTAL_LOCATIONS.length, 8, 'CRYSTAL_LOCATIONS must contain exactly 8 crystals');

  const ids = new Set();
  let mainCount = 0;
  let skyCount = 0;

  for (const crystal of CRYSTAL_LOCATIONS) {
    assert.ok(crystal.id && typeof crystal.id === 'string', 'crystal must have a string id');
    assert.ok(!ids.has(crystal.id), `duplicate crystal id: ${crystal.id}`);
    ids.add(crystal.id);

    assert.ok(
      Number.isFinite(crystal.x) && Number.isFinite(crystal.y) && Number.isFinite(crystal.z),
      `crystal ${crystal.id} coordinates must be finite`
    );

    const surface = getLandingSurface(crystal.x, crystal.z, crystal.y + 5);
    assert.ok(
      crystal.y > surface.y,
      `crystal ${crystal.id} y (${crystal.y}) must be above its surface height (${surface.y})`
    );
    assert.ok(
      crystal.y > WATER_LEVEL,
      `crystal ${crystal.id} y (${crystal.y}) must be above WATER_LEVEL`
    );

    if (crystal.isSkyIsland) {
      skyCount += 1;
      assert.equal(
        surface.type,
        'sky-island',
        `sky crystal ${crystal.id} should sit above a sky-island surface`
      );
    } else {
      mainCount += 1;
      assert.equal(
        surface.type,
        'ground',
        `main-island crystal ${crystal.id} should sit above a ground surface`
      );
    }
  }

  assert.ok(mainCount > 0, 'crystals should include main-island locations');
  assert.ok(skyCount > 0, 'crystals should include sky-island locations');
  assert.equal(mainCount + skyCount, 8, 'all 8 crystals should be accounted for');
});

test('getSpawnPoint returns finite coordinates strictly above WATER_LEVEL', () => {
  const spawn = getSpawnPoint();
  assert.ok(spawn && typeof spawn === 'object', 'spawn point should be an object');
  assert.ok(Number.isFinite(spawn.x), 'spawn.x should be finite');
  assert.ok(Number.isFinite(spawn.y), 'spawn.y should be finite');
  assert.ok(Number.isFinite(spawn.z), 'spawn.z should be finite');
  assert.ok(
    spawn.y > WATER_LEVEL,
    `spawn.y (${spawn.y}) should be above WATER_LEVEL (${WATER_LEVEL})`
  );

  const surface = getLandingSurface(spawn.x, spawn.z, spawn.y + 5);
  assert.equal(surface.type, 'ground', 'spawn point should be on ground');
});
