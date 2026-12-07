import * as THREE from 'three';
import { CRYSTAL_LOCATIONS } from './terrain_math.js';

/**
 * Pure Web Audio API synthesizer with lazy user-gesture initialization
 * so browsers never emit autoplay console warnings.
 */
export function createAudioEngine() {
  let ctx = null;
  let muted = false;
  let unlocked = false;

  const ensureContext = () => {
    if (muted || !unlocked) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const onUserGesture = () => {
    unlocked = true;
    if (!muted) {
      ensureContext();
    }
  };

  window.addEventListener('pointerdown', onUserGesture, { passive: true });
  window.addEventListener('keydown', onUserGesture, { passive: true });
  window.addEventListener('touchstart', onUserGesture, { passive: true });

  function playTone(ac, {
    type = 'sine',
    freq = 440,
    endFreq = null,
    startTime = ac.currentTime,
    duration = 0.25,
    peakGain = 0.14,
    attack = 0.015,
  }) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function playCollect(count = 1, total = 8) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const idx = Math.max(0, Math.min(pentatonic.length - 1, count - 1));
    const base = pentatonic[idx] * (total > 0 ? 1 : 1);

    playTone(ac, { type: 'sine', freq: base, startTime: now, duration: 0.32, peakGain: 0.16 });
    playTone(ac, { type: 'triangle', freq: base * 1.25, startTime: now + 0.07, duration: 0.34, peakGain: 0.12 });
    playTone(ac, { type: 'sine', freq: base * 1.5, startTime: now + 0.14, duration: 0.45, peakGain: 0.14 });
  }

  function playJump() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    playTone(ac, {
      type: 'sine',
      freq: 210,
      endFreq: 520,
      startTime: now,
      duration: 0.18,
      peakGain: 0.12,
      attack: 0.01,
    });
    playTone(ac, {
      type: 'triangle',
      freq: 320,
      endFreq: 660,
      startTime: now + 0.02,
      duration: 0.16,
      peakGain: 0.06,
      attack: 0.01,
    });
  }

  function playLand() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    playTone(ac, {
      type: 'sine',
      freq: 135,
      endFreq: 52,
      startTime: now,
      duration: 0.14,
      peakGain: 0.13,
      attack: 0.006,
    });
  }

  function playBoost() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Filtered noise whoosh
    const bufferSize = Math.floor(ac.sampleRate * 0.28);
    const noiseBuffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ac.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1850, now + 0.24);
    filter.Q.value = 1.6;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    noise.start(now);

    // Harmonic lift accent
    playTone(ac, {
      type: 'triangle',
      freq: 330,
      endFreq: 554.37,
      startTime: now,
      duration: 0.24,
      peakGain: 0.08,
    });
  }

  function playSkySwitch() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    playTone(ac, { type: 'sine', freq: 440, startTime: now, duration: 0.35, peakGain: 0.09, attack: 0.025 });
    playTone(ac, { type: 'sine', freq: 659.25, startTime: now + 0.09, duration: 0.45, peakGain: 0.1, attack: 0.025 });
  }

  function playVictory() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((freq, i) => {
      playTone(ac, {
        type: i % 2 === 0 ? 'triangle' : 'sine',
        freq,
        startTime: now + i * 0.09,
        duration: 0.55 + i * 0.06,
        peakGain: 0.13,
        attack: 0.015,
      });
    });
  }

  function toggleMute() {
    muted = !muted;
    if (!muted && unlocked) {
      ensureContext();
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function dispose() {
    window.removeEventListener('pointerdown', onUserGesture);
    window.removeEventListener('keydown', onUserGesture);
    window.removeEventListener('touchstart', onUserGesture);
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
  }

  return {
    playCollect,
    playJump,
    playLand,
    playBoost,
    playSkySwitch,
    playVictory,
    toggleMute,
    isMuted,
    dispose,
  };
}

/**
 * Spawns and animates the 8 collectible glowing crystals across main and sky islands,
 * with halo rings, vertical light beacons, and collection burst particles.
 */
export function createCrystalSystem(scene, audio) {
  const PICKUP_RADIUS = 3.5;
  const root = new THREE.Group();
  root.name = 'CrystalSystem';
  scene.add(root);

  const gemGeometry = new THREE.OctahedronGeometry(0.95, 0);
  gemGeometry.scale(0.76, 1.48, 0.76);

  const coreGeometry = new THREE.OctahedronGeometry(0.55, 0);
  coreGeometry.scale(0.76, 1.48, 0.76);

  const ringGeometry = new THREE.TorusGeometry(1.5, 0.065, 10, 32);
  const beamGeometry = new THREE.CylinderGeometry(0.16, 0.72, 24, 12, 1, true);
  beamGeometry.translate(0, 12, 0);

  const burstGeo = new THREE.OctahedronGeometry(0.22, 0);

  const items = CRYSTAL_LOCATIONS.map((loc, index) => {
    const isSky = Boolean(loc.isSkyIsland);
    const primaryColor = isSky ? 0xfbbf24 : 0x38bdf8;
    const emissiveColor = isSky ? 0xf59e0b : 0x0ea5e9;
    const beamColor = isSky ? 0xfde68a : 0x7dd3fc;

    const group = new THREE.Group();
    group.position.set(loc.x, loc.y, loc.z);

    const gemMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: emissiveColor,
      emissiveIntensity: 0.9,
      roughness: 0.16,
      metalness: 0.35,
      flatShading: true,
    });
    const gemMesh = new THREE.Mesh(gemGeometry, gemMat);
    gemMesh.castShadow = true;

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
    });
    const coreMesh = new THREE.Mesh(coreGeometry, coreMat);
    gemMesh.add(coreMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeometry, ringMat);
    ringMesh.rotation.x = Math.PI * 0.38;

    const beamMat = new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamMesh = new THREE.Mesh(beamGeometry, beamMat);

    group.add(gemMesh);
    group.add(ringMesh);
    group.add(beamMesh);
    root.add(group);

    return {
      loc,
      group,
      gemMesh,
      ringMesh,
      beamMesh,
      beamMat,
      baseY: loc.y,
      phase: index * 0.85,
      color: primaryColor,
      collected: false,
    };
  });

  const activeBursts = [];

  function spawnBurst(origin, colorHex) {
    const burstGroup = new THREE.Group();
    burstGroup.position.copy(origin);
    const particles = [];
    const count = 20;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(burstGeo, mat);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.75;
      const speed = 4.5 + Math.random() * 6.5;
      const velocity = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 2.5,
        Math.sin(phi) * Math.sin(theta) * speed
      );
      burstGroup.add(mesh);
      particles.push({ mesh, mat, velocity });
    }

    root.add(burstGroup);
    activeBursts.push({ group: burstGroup, particles, age: 0, lifetime: 0.9 });
  }

  let collectedCount = 0;
  const totalCount = items.length;
  const tempPos = new THREE.Vector3();

  function update(dt, elapsedTime, playerPosition) {
    let newlyCollected = null;

    if (playerPosition) {
      tempPos.set(playerPosition.x, playerPosition.y, playerPosition.z);
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.collected) continue;

      const bob = Math.sin(elapsedTime * 2.2 + item.phase) * 0.45;
      item.group.position.y = item.baseY + bob;
      item.gemMesh.rotation.y = elapsedTime * 1.45 + item.phase;
      item.ringMesh.rotation.z = elapsedTime * 1.1 + item.phase;
      item.ringMesh.rotation.x = Math.PI * 0.35 + Math.sin(elapsedTime * 1.4 + item.phase) * 0.25;
      item.beamMat.opacity = 0.14 + Math.sin(elapsedTime * 2.6 + item.phase) * 0.05;

      if (playerPosition && tempPos.distanceTo(item.group.position) <= PICKUP_RADIUS) {
        item.collected = true;
        item.group.visible = false;
        collectedCount += 1;
        newlyCollected = item.loc;

        spawnBurst(item.group.position, item.color);
        if (audio) {
          audio.playCollect(collectedCount, totalCount);
          if (collectedCount === totalCount) {
            audio.playVictory();
          }
        }
      }
    }

    // Update burst particles
    for (let i = activeBursts.length - 1; i >= 0; i--) {
      const burst = activeBursts[i];
      burst.age += dt;
      const t = burst.age / burst.lifetime;

      if (t >= 1) {
        root.remove(burst.group);
        for (const p of burst.particles) {
          p.mat.dispose();
        }
        activeBursts.splice(i, 1);
        continue;
      }

      const fade = 1 - t;
      for (const p of burst.particles) {
        p.velocity.y -= 9.5 * dt;
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.mesh.rotation.x += 5.0 * dt;
        p.mesh.rotation.y += 4.2 * dt;
        p.mesh.scale.setScalar(Math.max(0.01, fade));
        p.mat.opacity = fade;
      }
    }

    return {
      collected: collectedCount,
      total: totalCount,
      newlyCollected,
      allCollected: collectedCount === totalCount,
    };
  }

  function getProgress() {
    return {
      collected: collectedCount,
      total: totalCount,
      allCollected: collectedCount === totalCount,
    };
  }

  function reset() {
    collectedCount = 0;
    for (const item of items) {
      item.collected = false;
      item.group.visible = true;
      item.group.position.set(item.loc.x, item.baseY, item.loc.z);
    }
    for (let i = activeBursts.length - 1; i >= 0; i--) {
      const burst = activeBursts[i];
      root.remove(burst.group);
      for (const p of burst.particles) {
        p.mat.dispose();
      }
    }
    activeBursts.length = 0;
  }

  return {
    update,
    getProgress,
    reset,
  };
}
