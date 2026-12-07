import * as THREE from 'three';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createAudioEngine, createCrystalSystem } from './gameplay.js';

const container = document.getElementById('canvas-container');

// Renderer setup
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Scene & Camera
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  1200
);

// Initialize subsystems
const world = createWorld(scene);
const player = createPlayer(scene, camera);
const audio = createAudioEngine();
const crystals = createCrystalSystem(scene, audio);

// HUD elements
const hudCrystalPill = document.getElementById('hud-crystal-pill');
const hudCrystalCount = document.getElementById('hud-crystal-count');
const hudSkyIcon = document.getElementById('hud-sky-icon');
const hudSkyLabel = document.getElementById('hud-sky-label');
const hudCameraLabel = document.getElementById('hud-camera-label');
const hudMuteIcon = document.getElementById('hud-mute-icon');
const hudState = document.getElementById('hud-state');
const hudAltitude = document.getElementById('hud-altitude');
const hudSpeed = document.getElementById('hud-speed');
const hudBoostVal = document.getElementById('hud-boost-val');
const hudBoostBar = document.getElementById('hud-boost-bar');
const pickupToast = document.getElementById('pickup-toast');
const victoryOverlay = document.getElementById('victory-overlay');

const btnSky = document.getElementById('btn-sky');
const btnCamera = document.getElementById('btn-camera');
const btnMute = document.getElementById('btn-mute');
const btnPlayAgain = document.getElementById('btn-play-again');

const SKY_ICONS = {
  daylight: '☀️',
  sunset: '🌅',
  starlight: '🌙',
};

let toastTimer = null;
let pulseTimer = null;

function showPickupToast(text) {
  if (!pickupToast) return;
  pickupToast.textContent = text;
  pickupToast.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    pickupToast.classList.remove('visible');
  }, 2400);
}

function updateSkyHud(preset) {
  if (!preset) return;
  if (hudSkyIcon) {
    hudSkyIcon.textContent = SKY_ICONS[preset.id] || '🌤️';
  }
  if (hudSkyLabel) {
    hudSkyLabel.textContent = preset.label || preset.id;
  }
}

function updateCameraHud(mode) {
  if (!hudCameraLabel) return;
  hudCameraLabel.textContent = mode === 'orbit' ? 'Orbit' : 'Chase';
}

function updateMuteHud(muted) {
  if (!hudMuteIcon) return;
  hudMuteIcon.textContent = muted ? '🔇' : '🔊';
}

function updateProgressHud(progress) {
  if (!progress) return;
  if (hudCrystalCount) {
    hudCrystalCount.textContent = `${progress.collected} / ${progress.total}`;
  }
  if (victoryOverlay) {
    victoryOverlay.classList.toggle('visible', Boolean(progress.allCollected));
  }
}

function updateTelemetryHud(state) {
  if (!state) return;
  if (hudAltitude) {
    hudAltitude.textContent = `${Math.max(0, state.altitude ?? state.position?.y ?? 0).toFixed(1)} m`;
  }
  if (hudSpeed) {
    hudSpeed.textContent = `${(state.speed ?? 0).toFixed(1)} m/s`;
  }

  let badgeKey = 'grounded';
  let badgeText = 'Grounded';
  if (state.isBoosting) {
    badgeKey = 'boosting';
    badgeText = 'Boosting';
  } else if (state.isGliding) {
    badgeKey = 'gliding';
    badgeText = 'Gliding';
  } else if (!state.isGrounded) {
    badgeKey = 'airborne';
    badgeText = 'Airborne';
  }

  if (hudState) {
    hudState.dataset.state = badgeKey;
    hudState.textContent = badgeText;
  }

  const energy = Math.max(0, Math.min(100, Math.round(state.boostEnergy ?? 100)));
  if (hudBoostVal) {
    hudBoostVal.textContent = `${energy}%`;
  }
  if (hudBoostBar) {
    hudBoostBar.style.width = `${energy}%`;
  }
}

// Actions
function handleCycleSky() {
  const preset = world.cycleSkyPreset();
  updateSkyHud(preset);
  audio.playSkySwitch();
  return preset;
}

function handleSetSky(presetNameOrIndex) {
  const preset = world.setSkyPreset(presetNameOrIndex);
  updateSkyHud(preset);
  return preset;
}

function handleToggleCamera() {
  const mode = player.toggleCameraMode();
  updateCameraHud(mode);
  return mode;
}

function handleToggleMute() {
  const muted = audio.toggleMute();
  updateMuteHud(muted);
  return muted;
}

function handleReset() {
  player.reset();
  crystals.reset();
  updateProgressHud(crystals.getProgress());
  updateTelemetryHud(player.getState());
  if (pickupToast) {
    pickupToast.classList.remove('visible');
  }
}

// Wire HUD buttons
btnSky?.addEventListener('click', () => {
  handleCycleSky();
  btnSky.blur();
});

btnCamera?.addEventListener('click', () => {
  handleToggleCamera();
  btnCamera.blur();
});

btnMute?.addEventListener('click', () => {
  handleToggleMute();
  btnMute.blur();
});

btnPlayAgain?.addEventListener('click', () => {
  handleReset();
  btnPlayAgain.blur();
});

// Wire global hotkeys (T, C, M)
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
    return;
  }

  if (e.code === 'KeyT') {
    handleCycleSky();
  } else if (e.code === 'KeyC') {
    handleToggleCamera();
  } else if (e.code === 'KeyM') {
    handleToggleMute();
  }
});

// Window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
});

// Initial HUD sync
updateSkyHud(world.getSkyPreset());
updateCameraHud(player.getCameraMode());
updateMuteHud(audio.isMuted());
updateProgressHud(crystals.getProgress());
updateTelemetryHud(player.getState());

// Expose verification API
window.__SKYCREST__ = {
  setSkyPreset: handleSetSky,
  cycleSkyPreset: handleCycleSky,
  getSkyPreset: () => world.getSkyPreset(),
  toggleCameraMode: handleToggleCamera,
  getState: () => player.getState(),
  getProgress: () => crystals.getProgress(),
  reset: handleReset,
};

// Main game loop
const clock = new THREE.Clock();
let elapsedTime = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  elapsedTime += dt;

  world.update(dt, elapsedTime);
  const playerState = player.update(dt);

  if (playerState) {
    if (playerState.justJumped) audio.playJump();
    if (playerState.justLanded) audio.playLand();
    if (playerState.justBoosted) audio.playBoost();
    updateTelemetryHud(playerState);
  }

  const progress = crystals.update(dt, elapsedTime, player.position);
  if (progress.newlyCollected) {
    updateProgressHud(progress);
    const label = progress.newlyCollected.name || `Crystal #${progress.collected}`;
    showPickupToast(`💎 收集結晶：${label} (${progress.collected} / ${progress.total})`);
    if (hudCrystalPill) {
      hudCrystalPill.classList.add('pulse');
      if (pulseTimer) clearTimeout(pulseTimer);
      pulseTimer = setTimeout(() => hudCrystalPill.classList.remove('pulse'), 320);
    }
  }

  renderer.render(scene, camera);
}

animate();
