import * as THREE from 'three';
import {
  WATER_LEVEL,
  getTerrainHeight,
  getLandingSurface,
  getSpawnPoint,
} from './terrain_math.js';

const WORLD_SOFT_BOUND = 230;
const WORLD_HARD_BOUND = 260;

// Ground movement constants
const WALK_SPEED = 11.5;
const SPRINT_SPEED = 18.5;
const GROUND_ACCEL = 38.0;
const GROUND_DECEL = 32.0;
const TURN_SPEED_GROUND = 2.6;
const JUMP_VELOCITY = 14.0;
const BOOST_JUMP_VELOCITY = 20.0;
const GRAVITY = 28.0;

// Glider flight constants
const GLIDE_MIN_SPEED = 12.0;
const GLIDE_CRUISE_SPEED = 20.0;
const GLIDE_MAX_SPEED = 32.0;
const GLIDE_BOOST_SPEED = 38.0;
const GLIDE_SINK_RATE = 2.6; // gentle sink when gliding neutrally
const GLIDE_BOOST_CLIMB_ACCEL = 34.0; // strong upward thrust to reach sky islands
const GLIDE_BOOST_MAX_CLIMB = 15.5;
const TURN_SPEED_GLIDE = 1.95;

// Boost energy constants
const BOOST_MAX = 100;
const BOOST_DRAIN_GROUND = 16.0;
const BOOST_DRAIN_AIR = 22.0;
const BOOST_REGEN_GROUND = 36.0;
const BOOST_REGEN_AIR = 14.0;
const BOOST_MIN_TO_START = 4.0;

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function isEditableElement(el) {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable === true
  );
}

/**
 * Builds the stylized explorer character + foldable hang-glider wing assembly.
 * Feet rest at local y = 0; forward direction is local -Z.
 */
function buildPlayerModel() {
  const root = new THREE.Group();
  root.name = 'PlayerRoot';

  // Inner body group for pitch / bank roll visuals independent of yaw
  const bodyTilt = new THREE.Group();
  bodyTilt.name = 'PlayerBodyTilt';
  root.add(bodyTilt);

  // Materials
  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0x26748c,
    roughness: 0.65,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf4a261,
    roughness: 0.5,
    metalness: 0.15,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.78,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x2b3648,
    roughness: 0.75,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf4c7a1,
    roughness: 0.7,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x3b2820,
    roughness: 0.8,
    metalness: 0.04,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0xe76f51,
    roughness: 0.55,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const goggleFrameMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.35,
    metalness: 0.65,
  });
  const goggleLensMat = new THREE.MeshStandardMaterial({
    color: 0x7ef9ff,
    emissive: 0x1ea8c4,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.3,
  });

  // Character rig pivoted around hip height for smooth posture shifts
  const characterGroup = new THREE.Group();
  bodyTilt.add(characterGroup);

  // Legs (pivot at hip y = 0.72)
  function createLeg(xOffset) {
    const hip = new THREE.Group();
    hip.position.set(xOffset, 0.72, 0);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.095, 0.5, 8),
      pantsMat
    );
    thigh.position.y = -0.25;
    thigh.castShadow = true;
    hip.add(thigh);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.24, 0.3),
      leatherMat
    );
    boot.position.set(0, -0.6, -0.04);
    boot.castShadow = true;
    hip.add(boot);

    return hip;
  }

  const leftLeg = createLeg(-0.16);
  const rightLeg = createLeg(0.16);
  characterGroup.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.68, 10),
    tunicMat
  );
  torso.position.y = 1.06;
  torso.castShadow = true;
  characterGroup.add(torso);

  // Belt & gold buckle
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.29, 0.11, 10),
    leatherMat
  );
  belt.position.y = 0.82;
  characterGroup.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.1, 0.06),
    goggleFrameMat
  );
  buckle.position.set(0, 0.82, -0.28);
  characterGroup.add(buckle);

  // Backpack / glider harness pack
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.46, 0.22),
    leatherMat
  );
  pack.position.set(0, 1.12, 0.24);
  pack.castShadow = true;
  characterGroup.add(pack);

  const packAccent = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.12, 0.24),
    trimMat
  );
  packAccent.position.set(0, 1.24, 0.24);
  characterGroup.add(packAccent);

  // Scarf collar + fluttering tail
  const scarfCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.075, 8, 14),
    scarfMat
  );
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.y = 1.42;
  characterGroup.add(scarfCollar);

  const scarfTailPivot = new THREE.Group();
  scarfTailPivot.position.set(0.04, 1.4, 0.18);
  const scarfTail = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.04, 0.68),
    scarfMat
  );
  scarfTail.position.set(0, -0.05, 0.34);
  scarfTailPivot.add(scarfTail);
  characterGroup.add(scarfTailPivot);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  characterGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Stylized explorer cap / hair dome
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  cap.position.y = 0.03;
  cap.rotation.x = 0.12;
  headGroup.add(cap);

  // Aviator goggles on forehead/eyes
  const goggleBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.252, 0.252, 0.07, 14, 1, true),
    leatherMat
  );
  goggleBand.position.y = 0.06;
  headGroup.add(goggleBand);

  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.018, 8, 14),
      goggleFrameMat
    );
    rim.position.set(side * 0.095, 0.06, -0.22);
    headGroup.add(rim);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.068, 12),
      goggleLensMat
    );
    lens.position.set(side * 0.095, 0.06, -0.225);
    lens.rotation.y = Math.PI;
    headGroup.add(lens);
  }

  // Arms (pivot at shoulder y = 1.32)
  function createArm(xOffset) {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOffset, 1.32, 0);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.07, 0.44, 8),
      tunicMat
    );
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
    hand.position.y = -0.46;
    shoulder.add(hand);

    return shoulder;
  }

  const leftArm = createArm(-0.32);
  const rightArm = createArm(0.32);
  characterGroup.add(leftArm, rightArm);

  // ==========================================================
  // Hang-Glider / Wingsuit Wing Assembly (mounted on back)
  // ==========================================================
  const gliderMount = new THREE.Group();
  gliderMount.name = 'GliderMount';
  gliderMount.position.set(0, 1.38, 0.28);
  bodyTilt.add(gliderMount);

  const sparMat = new THREE.MeshStandardMaterial({
    color: 0xd8d2c5,
    roughness: 0.4,
    metalness: 0.45,
  });
  const sailMainMat = new THREE.MeshStandardMaterial({
    color: 0xfff4e0,
    emissive: 0x3a2a14,
    emissiveIntensity: 0.12,
    roughness: 0.48,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const sailStripeMat = new THREE.MeshStandardMaterial({
    color: 0x2ec4b6,
    emissive: 0x0b525b,
    emissiveIntensity: 0.22,
    roughness: 0.42,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const sailTipMat = new THREE.MeshStandardMaterial({
    color: 0xff7b54,
    emissive: 0x8a2c10,
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  // Central spine / keel
  const keel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.025, 1.5, 8),
    sparMat
  );
  keel.rotation.x = Math.PI / 2;
  keel.position.set(0, 0.05, -0.05);
  gliderMount.add(keel);

  // Nose fairing
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 8), trimMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.05, -0.88);
  gliderMount.add(nose);

  // Helper to build one swept delta wing (side = -1 for left, +1 for right)
  function buildWing(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.06, 0.06, -0.1);

    // Swept leading-edge spar
    const sparLength = 2.35;
    const spar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.018, sparLength, 8),
      sparMat
    );
    spar.rotation.z = -side * Math.PI * 0.5;
    spar.rotation.y = -side * 0.34;
    spar.position.set(side * 1.08, 0.04, 0.32);
    pivot.add(spar);

    // Main swept wing sail (custom BufferGeometry triangle fan in XZ plane)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.68);
    wingShape.lineTo(side * 2.15, 0.52);
    wingShape.lineTo(side * 1.92, 0.92);
    wingShape.lineTo(side * 0.85, 0.62);
    wingShape.lineTo(0, 0.72);
    wingShape.closePath();

    const sailGeo = new THREE.ShapeGeometry(wingShape);
    sailGeo.rotateX(Math.PI / 2); // map shape (x, y) -> (x, 0, y)
    const sailMesh = new THREE.Mesh(sailGeo, sailMainMat);
    sailMesh.position.y = 0.03;
    sailMesh.castShadow = true;
    pivot.add(sailMesh);

    // Decorative teal accent stripe
    const stripeShape = new THREE.Shape();
    stripeShape.moveTo(side * 0.35, -0.42);
    stripeShape.lineTo(side * 1.45, 0.22);
    stripeShape.lineTo(side * 1.32, 0.56);
    stripeShape.lineTo(side * 0.35, 0.28);
    stripeShape.closePath();

    const stripeGeo = new THREE.ShapeGeometry(stripeShape);
    stripeGeo.rotateX(Math.PI / 2);
    const stripeMesh = new THREE.Mesh(stripeGeo, sailStripeMat);
    stripeMesh.position.y = 0.042;
    pivot.add(stripeMesh);

    // Coral wingtip accent
    const tipShape = new THREE.Shape();
    tipShape.moveTo(side * 1.65, 0.26);
    tipShape.lineTo(side * 2.15, 0.52);
    tipShape.lineTo(side * 1.92, 0.92);
    tipShape.lineTo(side * 1.48, 0.76);
    tipShape.closePath();

    const tipGeo = new THREE.ShapeGeometry(tipShape);
    tipGeo.rotateX(Math.PI / 2);
    const tipMesh = new THREE.Mesh(tipGeo, sailTipMat);
    tipMesh.position.y = 0.044;
    pivot.add(tipMesh);

    // Wingtip boost glow orb + trail ribbon
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x7ef9ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glowMat);
    tipGlow.position.set(side * 2.08, 0.04, 0.68);
    pivot.add(tipGlow);

    const trailMat = new THREE.MeshBasicMaterial({
      color: 0x9bf6ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailGeo = new THREE.PlaneGeometry(0.16, 2.8);
    trailGeo.rotateX(Math.PI / 2);
    const trailMesh = new THREE.Mesh(trailGeo, trailMat);
    trailMesh.position.set(side * 2.05, 0.04, 2.05);
    pivot.add(trailMesh);

    return { pivot, glowMat, trailMat, trailMesh };
  }

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  gliderMount.add(leftWing.pivot, rightWing.pivot);

  // Boost jet plume behind backpack
  const boostPlumeMat = new THREE.MeshBasicMaterial({
    color: 0x64dfdf,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const boostPlume = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 1.45, 10),
    boostPlumeMat
  );
  boostPlume.rotation.x = Math.PI / 2;
  boostPlume.position.set(0, 1.1, 1.05);
  bodyTilt.add(boostPlume);

  return {
    root,
    bodyTilt,
    characterGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    scarfTailPivot,
    gliderMount,
    leftWing,
    rightWing,
    boostPlume,
    boostPlumeMat,
  };
}

export function createPlayer(scene, camera) {
  const model = buildPlayerModel();
  const mesh = model.root;
  const position = mesh.position; // synced directly
  scene.add(mesh);

  // Physics & flight state
  const velocity = new THREE.Vector3();
  let yaw = 0; // 0 faces -Z
  let visualRoll = 0;
  let visualPitch = 0;
  let gliderOpen = 0; // 0 = folded, 1 = unfolded
  let walkCycle = 0;

  let isGrounded = true;
  let isGliding = false;
  let isBoosting = false;
  let boostEnergy = BOOST_MAX;
  let surfaceType = 'ground';
  let airTime = 0;
  let coyoteTime = 0;
  let gliderToggleActive = false;

  // Edge flags (true for a single update frame)
  let justJumped = false;
  let justLanded = false;
  let justBoosted = false;

  // Camera state
  let cameraMode = 'chase'; // 'chase' | 'orbit'
  const cameraPos = new THREE.Vector3();
  const cameraLookAt = new THREE.Vector3();
  let cameraInitialized = false;

  // Orbit camera parameters
  let orbitYaw = 0;
  let orbitPitch = 0.34;
  let orbitDistance = 15.5;
  let isPointerDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  // Input state
  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    boost: false,
  };
  let jumpPressedThisFrame = false;

  // Reusable scratch vectors (avoid per-frame allocations)
  const forwardVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const desiredVel = new THREE.Vector3();
  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();

  function setKeyFromCode(code, pressed) {
    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        keys.forward = pressed;
        return true;
      case 'KeyS':
      case 'ArrowDown':
        keys.backward = pressed;
        return true;
      case 'KeyA':
      case 'ArrowLeft':
        keys.left = pressed;
        return true;
      case 'KeyD':
      case 'ArrowRight':
        keys.right = pressed;
        return true;
      case 'Space':
        if (pressed && !keys.jump) {
          jumpPressedThisFrame = true;
        }
        keys.jump = pressed;
        return true;
      case 'ShiftLeft':
      case 'ShiftRight':
        keys.boost = pressed;
        return true;
      default:
        return false;
    }
  }

  function onKeyDown(e) {
    if (isEditableElement(document.activeElement)) return;
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    setKeyFromCode(e.code, true);
  }

  function onKeyUp(e) {
    setKeyFromCode(e.code, false);
  }

  function onWindowBlur() {
    keys.forward = false;
    keys.backward = false;
    keys.left = false;
    keys.right = false;
    keys.jump = false;
    keys.boost = false;
    jumpPressedThisFrame = false;
    isPointerDragging = false;
  }

  function onPointerDown(e) {
    if (cameraMode !== 'orbit') return;
    // Ignore clicks on HUD buttons/controls
    if (e.target && e.target.closest && e.target.closest('button, a, input, [data-hud]')) {
      return;
    }
    isPointerDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }

  function onPointerMove(e) {
    if (!isPointerDragging || cameraMode !== 'orbit') return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    orbitYaw -= dx * 0.0065;
    orbitPitch = clamp(orbitPitch + dy * 0.005, 0.08, 1.15);
  }

  function onPointerUp() {
    isPointerDragging = false;
  }

  function onWheel(e) {
    if (cameraMode !== 'orbit') return;
    orbitDistance = clamp(orbitDistance + e.deltaY * 0.012, 8.0, 34.0);
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('wheel', onWheel, { passive: true });

  function getMinimumSafeCameraY(x, z) {
    const terrainH = getTerrainHeight(x, z);
    return Math.max(terrainH, WATER_LEVEL) + 2.1;
  }

  function updateCamera(dt, snap = false) {
    if (!camera) return;

    forwardVec.set(-Math.sin(yaw), 0, -Math.cos(yaw));

    if (cameraMode === 'chase') {
      const speedHoriz = Math.hypot(velocity.x, velocity.z);
      const speedFactor = clamp(speedHoriz / GLIDE_BOOST_SPEED, 0, 1);

      const dist = isGliding
        ? 11.5 + speedFactor * 3.5 + (isBoosting ? 1.4 : 0)
        : 9.8 + speedFactor * 1.8;
      const heightOffset = isGliding ? 4.4 - clamp(velocity.y * 0.05, -0.8, 1.0) : 4.2;

      desiredCamPos.set(
        position.x - forwardVec.x * dist,
        position.y + heightOffset,
        position.z - forwardVec.z * dist
      );

      // Terrain & water clearance at camera position and midpoint
      const midX = (position.x + desiredCamPos.x) * 0.5;
      const midZ = (position.z + desiredCamPos.z) * 0.5;
      const minYCam = getMinimumSafeCameraY(desiredCamPos.x, desiredCamPos.z);
      const minYMid = getMinimumSafeCameraY(midX, midZ) - 0.4;
      desiredCamPos.y = Math.max(desiredCamPos.y, minYCam, minYMid);

      desiredLookAt.set(
        position.x + forwardVec.x * (isGliding ? 4.2 : 2.2),
        position.y + (isGliding ? 1.8 : 2.0),
        position.z + forwardVec.z * (isGliding ? 4.2 : 2.2)
      );

      if (snap || !cameraInitialized) {
        cameraPos.copy(desiredCamPos);
        cameraLookAt.copy(desiredLookAt);
        cameraInitialized = true;
      } else {
        cameraPos.x = damp(cameraPos.x, desiredCamPos.x, 6.5, dt);
        cameraPos.y = damp(cameraPos.y, desiredCamPos.y, 6.0, dt);
        cameraPos.z = damp(cameraPos.z, desiredCamPos.z, 6.5, dt);

        // Re-enforce clearance after damping so camera NEVER clips below terrain/water
        const postMinY = getMinimumSafeCameraY(cameraPos.x, cameraPos.z);
        if (cameraPos.y < postMinY) {
          cameraPos.y = postMinY;
        }

        cameraLookAt.x = damp(cameraLookAt.x, desiredLookAt.x, 9.5, dt);
        cameraLookAt.y = damp(cameraLookAt.y, desiredLookAt.y, 9.5, dt);
        cameraLookAt.z = damp(cameraLookAt.z, desiredLookAt.z, 9.5, dt);
      }

      // Dynamic FOV for exhilarating flight/boost feel
      if (camera.isPerspectiveCamera) {
        const targetFov = isBoosting ? 68 : isGliding ? 64 : 60;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = damp(camera.fov, targetFov, 5.0, dt);
          camera.updateProjectionMatrix();
        }
      }
    } else {
      // Orbit camera mode: gently orbits when not dragging + responds to drag & wheel
      if (!isPointerDragging) {
        orbitYaw += dt * 0.28;
      }

      const horizDist = Math.cos(orbitPitch) * orbitDistance;
      const vertDist = Math.sin(orbitPitch) * orbitDistance;

      desiredCamPos.set(
        position.x + Math.sin(orbitYaw) * horizDist,
        position.y + 2.0 + vertDist,
        position.z + Math.cos(orbitYaw) * horizDist
      );

      const minYCam = getMinimumSafeCameraY(desiredCamPos.x, desiredCamPos.z);
      desiredCamPos.y = Math.max(desiredCamPos.y, minYCam);

      desiredLookAt.set(position.x, position.y + 1.8, position.z);

      if (snap || !cameraInitialized) {
        cameraPos.copy(desiredCamPos);
        cameraLookAt.copy(desiredLookAt);
        cameraInitialized = true;
      } else {
        cameraPos.x = damp(cameraPos.x, desiredCamPos.x, 7.5, dt);
        cameraPos.y = damp(cameraPos.y, desiredCamPos.y, 7.5, dt);
        cameraPos.z = damp(cameraPos.z, desiredCamPos.z, 7.5, dt);

        const postMinY = getMinimumSafeCameraY(cameraPos.x, cameraPos.z);
        if (cameraPos.y < postMinY) {
          cameraPos.y = postMinY;
        }

        cameraLookAt.x = damp(cameraLookAt.x, desiredLookAt.x, 10.0, dt);
        cameraLookAt.y = damp(cameraLookAt.y, desiredLookAt.y, 10.0, dt);
        cameraLookAt.z = damp(cameraLookAt.z, desiredLookAt.z, 10.0, dt);
      }

      if (camera.isPerspectiveCamera && Math.abs(camera.fov - 60) > 0.05) {
        camera.fov = damp(camera.fov, 60, 5.0, dt);
        camera.updateProjectionMatrix();
      }
    }

    camera.position.copy(cameraPos);
    camera.lookAt(cameraLookAt);
  }

  function updateVisuals(dt, steerInput, moveInput) {
    const horizSpeed = Math.hypot(velocity.x, velocity.z);

    // Smooth glider deployment (0 = folded on back, 1 = deployed overhead)
    const targetGliderOpen = isGliding ? 1.0 : 0.0;
    gliderOpen = damp(gliderOpen, targetGliderOpen, isGliding ? 10.0 : 8.0, dt);

    // Position glider assembly: folded snugly behind backpack -> raised overhead when gliding
    model.gliderMount.position.set(
      0,
      THREE.MathUtils.lerp(1.22, 2.08, gliderOpen),
      THREE.MathUtils.lerp(0.32, -0.05, gliderOpen)
    );
    model.gliderMount.rotation.x = THREE.MathUtils.lerp(-1.35, -0.06, gliderOpen);

    // Fold wings backward & slightly down when stowed; spread wide when gliding
    const wingFoldY = THREE.MathUtils.lerp(1.28, 0.0, gliderOpen);
    const wingDihedralZ = THREE.MathUtils.lerp(0.35, 0.08, gliderOpen);
    const wingScale = THREE.MathUtils.lerp(0.42, 1.0, gliderOpen);

    model.leftWing.pivot.rotation.y = wingFoldY;
    model.leftWing.pivot.rotation.z = -wingDihedralZ;
    model.leftWing.pivot.scale.setScalar(wingScale);

    model.rightWing.pivot.rotation.y = -wingFoldY;
    model.rightWing.pivot.rotation.z = wingDihedralZ;
    model.rightWing.pivot.scale.setScalar(wingScale);

    // Smooth banking roll & flight pitch
    const targetRoll = isGliding
      ? steerInput * 0.52
      : steerInput * clamp(horizSpeed / SPRINT_SPEED, 0, 1) * 0.14;
    const targetPitch = isGliding
      ? clamp(velocity.y * 0.032 - moveInput * 0.14, -0.32, 0.35)
      : -clamp(moveInput * (horizSpeed / SPRINT_SPEED) * 0.12, -0.15, 0.15);

    visualRoll = damp(visualRoll, targetRoll, 7.5, dt);
    visualPitch = damp(visualPitch, targetPitch, 7.0, dt);

    mesh.rotation.y = yaw;
    model.bodyTilt.rotation.z = visualRoll;
    model.bodyTilt.rotation.x = visualPitch;

    // Character limbs & posture
    if (isGliding) {
      // Prone / superman-hang-glider posture
      model.characterGroup.rotation.x = damp(model.characterGroup.rotation.x, -0.45, 7.0, dt);
      model.leftLeg.rotation.x = damp(model.leftLeg.rotation.x, 0.35, 8.0, dt);
      model.rightLeg.rotation.x = damp(model.rightLeg.rotation.x, 0.25, 8.0, dt);
      model.leftArm.rotation.x = damp(model.leftArm.rotation.x, 2.55, 9.0, dt);
      model.rightArm.rotation.x = damp(model.rightArm.rotation.x, 2.55, 9.0, dt);
      model.leftArm.rotation.z = damp(model.leftArm.rotation.z, -0.35, 9.0, dt);
      model.rightArm.rotation.z = damp(model.rightArm.rotation.z, 0.35, 9.0, dt);
    } else if (isGrounded) {
      model.characterGroup.rotation.x = damp(model.characterGroup.rotation.x, 0.0, 10.0, dt);
      if (horizSpeed > 0.6) {
        walkCycle += dt * (6.5 + horizSpeed * 0.42);
        const swing = Math.sin(walkCycle) * clamp(horizSpeed / WALK_SPEED, 0.2, 1.25) * 0.65;
        model.leftLeg.rotation.x = swing;
        model.rightLeg.rotation.x = -swing;
        model.leftArm.rotation.x = -swing * 0.85;
        model.rightArm.rotation.x = swing * 0.85;
      } else {
        model.leftLeg.rotation.x = damp(model.leftLeg.rotation.x, 0, 10.0, dt);
        model.rightLeg.rotation.x = damp(model.rightLeg.rotation.x, 0, 10.0, dt);
        model.leftArm.rotation.x = damp(model.leftArm.rotation.x, 0, 10.0, dt);
        model.rightArm.rotation.x = damp(model.rightArm.rotation.x, 0, 10.0, dt);
      }
      model.leftArm.rotation.z = damp(model.leftArm.rotation.z, 0.08, 10.0, dt);
      model.rightArm.rotation.z = damp(model.rightArm.rotation.z, -0.08, 10.0, dt);
    } else {
      // Airborne (jumping / falling without glider)
      model.characterGroup.rotation.x = damp(model.characterGroup.rotation.x, -0.08, 6.0, dt);
      model.leftLeg.rotation.x = damp(model.leftLeg.rotation.x, -0.35, 8.0, dt);
      model.rightLeg.rotation.x = damp(model.rightLeg.rotation.x, 0.28, 8.0, dt);
      model.leftArm.rotation.x = damp(model.leftArm.rotation.x, 0.65, 8.0, dt);
      model.rightArm.rotation.x = damp(model.rightArm.rotation.x, 0.65, 8.0, dt);
      model.leftArm.rotation.z = damp(model.leftArm.rotation.z, -0.45, 8.0, dt);
      model.rightArm.rotation.z = damp(model.rightArm.rotation.z, 0.45, 8.0, dt);
    }

    // Scarf flutter
    const windSpeed = clamp(horizSpeed / GLIDE_MAX_SPEED, 0, 1.2);
    const flutter = Math.sin(performance.now() * 0.014) * (0.08 + windSpeed * 0.24);
    model.scarfTailPivot.rotation.x = -0.35 + windSpeed * 0.55 + flutter;
    model.scarfTailPivot.rotation.y = -steerInput * 0.35 + flutter * 0.5;

    // Wingtip trails & boost glow
    const trailTargetOpacity = isGliding
      ? isBoosting
        ? 0.72
        : clamp((horizSpeed - 14) / 22, 0.08, 0.32)
      : 0.0;
    const glowTargetOpacity = isBoosting ? 0.92 : isGliding ? 0.28 : 0.0;
    const trailScaleZ = isBoosting ? 1.55 : 0.95;

    model.leftWing.trailMat.opacity = damp(model.leftWing.trailMat.opacity, trailTargetOpacity, 10.0, dt);
    model.rightWing.trailMat.opacity = damp(model.rightWing.trailMat.opacity, trailTargetOpacity, 10.0, dt);
    model.leftWing.glowMat.opacity = damp(model.leftWing.glowMat.opacity, glowTargetOpacity, 12.0, dt);
    model.rightWing.glowMat.opacity = damp(model.rightWing.glowMat.opacity, glowTargetOpacity, 12.0, dt);
    model.leftWing.trailMesh.scale.z = damp(model.leftWing.trailMesh.scale.z, trailScaleZ, 10.0, dt);
    model.rightWing.trailMesh.scale.z = damp(model.rightWing.trailMesh.scale.z, trailScaleZ, 10.0, dt);

    // Boost jet plume
    const plumeOpacity = isBoosting ? 0.65 + Math.sin(performance.now() * 0.04) * 0.15 : 0.0;
    model.boostPlumeMat.opacity = damp(model.boostPlumeMat.opacity, plumeOpacity, 14.0, dt);
    const plumeScale = isBoosting ? 1.0 + Math.sin(performance.now() * 0.05) * 0.18 : 0.2;
    model.boostPlume.scale.set(plumeScale * 0.85, plumeScale, plumeScale * 0.85);
  }

  function getState() {
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    const altitude = Math.max(0, position.y - WATER_LEVEL);
    return {
      position: { x: position.x, y: position.y, z: position.z },
      speed,
      altitude,
      isGrounded,
      isGliding,
      isBoosting,
      boostEnergy,
      cameraMode,
      surfaceType,
      justJumped,
      justLanded,
      justBoosted,
    };
  }

  function reset() {
    const spawn = getSpawnPoint();
    position.set(spawn.x, spawn.y, spawn.z);
    velocity.set(0, 0, 0);
    yaw = 0;
    visualRoll = 0;
    visualPitch = 0;
    gliderOpen = 0;
    walkCycle = 0;
    isGrounded = true;
    isGliding = false;
    isBoosting = false;
    boostEnergy = BOOST_MAX;
    surfaceType = 'ground';
    airTime = 0;
    coyoteTime = 0;
    gliderToggleActive = false;
    justJumped = false;
    justLanded = false;
    justBoosted = false;
    jumpPressedThisFrame = false;

    mesh.rotation.set(0, yaw, 0);
    model.bodyTilt.rotation.set(0, 0, 0);
    cameraInitialized = false;
    updateVisuals(0.016, 0, 0);
    updateCamera(0.016, true);
  }

  function update(rawDt) {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0.016, 0.001, 0.05);

    // Clear per-frame edge flags
    justJumped = false;
    justLanded = false;
    justBoosted = false;

    const wasBoosting = isBoosting;
    const wasGrounded = isGrounded;

    const moveInput = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
    const steerInput = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);

    // Boost energy management
    const wantsBoost = keys.boost && (isGliding || !isGrounded || Math.abs(moveInput) > 0 || jumpPressedThisFrame);
    const canBoost = isBoosting ? boostEnergy > 0.5 : boostEnergy >= BOOST_MIN_TO_START;
    isBoosting = wantsBoost && canBoost;

    if (isBoosting) {
      const drain = isGrounded ? BOOST_DRAIN_GROUND : BOOST_DRAIN_AIR;
      boostEnergy = Math.max(0, boostEnergy - drain * dt);
      if (!wasBoosting) {
        justBoosted = true;
      }
    } else {
      const regen = isGrounded ? BOOST_REGEN_GROUND : BOOST_REGEN_AIR;
      boostEnergy = Math.min(BOOST_MAX, boostEnergy + regen * dt);
    }

    // Steering / Yaw
    const turnRate = isGliding ? TURN_SPEED_GLIDE : TURN_SPEED_GROUND;
    yaw += steerInput * turnRate * dt;
    forwardVec.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    rightVec.set(Math.cos(yaw), 0, -Math.sin(yaw));

    // Jump & Glider activation
    if (isGrounded) {
      coyoteTime = 0.14;
      airTime = 0;
      gliderToggleActive = false;
    } else {
      coyoteTime = Math.max(0, coyoteTime - dt);
      airTime += dt;
    }

    const canJump = isGrounded || coyoteTime > 0 || surfaceType === 'water';
    if (jumpPressedThisFrame && canJump) {
      const launchVel = keys.boost && boostEnergy >= BOOST_MIN_TO_START
        ? BOOST_JUMP_VELOCITY
        : JUMP_VELOCITY;
      velocity.y = launchVel;
      isGrounded = false;
      isGliding = false;
      coyoteTime = 0;
      airTime = 0;
      gliderToggleActive = false;
      justJumped = true;
      if (launchVel === BOOST_JUMP_VELOCITY && !wasBoosting) {
        isBoosting = true;
        justBoosted = true;
      }
    } else if (!isGrounded && jumpPressedThisFrame && airTime > 0.12) {
      // Mid-air Space tap toggles glider
      gliderToggleActive = !gliderToggleActive;
    }

    // Also allow holding Space while airborne to deploy glider smoothly
    if (!isGrounded) {
      if (keys.jump && (airTime > 0.16 || velocity.y <= 3.0)) {
        isGliding = true;
      } else if (gliderToggleActive) {
        isGliding = true;
      } else {
        isGliding = false;
      }
    } else {
      isGliding = false;
    }

    jumpPressedThisFrame = false;

    // Horizontal & Vertical physics
    if (isGrounded) {
      const targetSpeed = isBoosting ? SPRINT_SPEED : WALK_SPEED;
      desiredVel.copy(forwardVec).multiplyScalar(moveInput * targetSpeed);
      const accel = moveInput !== 0 ? GROUND_ACCEL : GROUND_DECEL;
      velocity.x = damp(velocity.x, desiredVel.x, accel * 0.28, dt);
      velocity.z = damp(velocity.z, desiredVel.z, accel * 0.28, dt);
      velocity.y = 0;
    } else if (isGliding) {
      // Responsive glider aerodynamics
      let targetSpeed = GLIDE_CRUISE_SPEED;
      if (isBoosting) {
        targetSpeed = GLIDE_BOOST_SPEED;
      } else if (moveInput > 0) {
        targetSpeed = GLIDE_MAX_SPEED;
      } else if (moveInput < 0) {
        targetSpeed = GLIDE_MIN_SPEED;
      }

      const currentHorizSpeed = Math.hypot(velocity.x, velocity.z);
      const nextSpeed = damp(
        Math.max(currentHorizSpeed, GLIDE_MIN_SPEED * 0.8),
        targetSpeed,
        isBoosting ? 4.5 : 2.8,
        dt
      );

      // Blend heading toward forward vector for crisp bank turns
      desiredVel.copy(forwardVec).multiplyScalar(nextSpeed);
      velocity.x = damp(velocity.x, desiredVel.x, 4.8, dt);
      velocity.z = damp(velocity.z, desiredVel.z, 4.8, dt);

      // Vertical lift / gentle sink
      if (isBoosting) {
        // Strong upward thermal/boost thrust so reaching all 4 sky islands is fun & achievable
        velocity.y = Math.min(
          GLIDE_BOOST_MAX_CLIMB,
          velocity.y + GLIDE_BOOST_CLIMB_ACCEL * dt
        );
      } else {
        // Slight pitch-up flare slows sink rate; diving forward increases speed slightly
        const targetSink =
          moveInput < 0
            ? -GLIDE_SINK_RATE * 0.65
            : moveInput > 0
              ? -GLIDE_SINK_RATE * 1.35
              : -GLIDE_SINK_RATE;
        velocity.y = damp(velocity.y, targetSink, 4.5, dt);
      }
    } else {
      // Standard airborne ballistic motion with subtle air control
      const airSpeed = isBoosting ? SPRINT_SPEED * 1.15 : WALK_SPEED * 1.05;
      if (moveInput !== 0) {
        desiredVel.copy(forwardVec).multiplyScalar(moveInput * airSpeed);
        velocity.x = damp(velocity.x, desiredVel.x, 2.2, dt);
        velocity.z = damp(velocity.z, desiredVel.z, 2.2, dt);
      }
      if (isBoosting) {
        // Boost jetpack pulse even before glider opens
        velocity.y = Math.min(GLIDE_BOOST_MAX_CLIMB, velocity.y + 18.0 * dt);
      } else {
        velocity.y -= GRAVITY * dt;
      }
    }

    // Soft world boundary turnback so player stays in the archipelago
    const distFromOrigin = Math.hypot(position.x, position.z);
    if (distFromOrigin > WORLD_SOFT_BOUND) {
      const excess = distFromOrigin - WORLD_SOFT_BOUND;
      const nx = position.x / distFromOrigin;
      const nz = position.z / distFromOrigin;
      const push = excess * 1.6;
      velocity.x -= nx * push * dt * 8.0;
      velocity.z -= nz * push * dt * 8.0;
    }

    // Integrate position
    const prevY = position.y;
    position.x += velocity.x * dt;
    position.y += velocity.y * dt;
    position.z += velocity.z * dt;

    // Hard world clamp
    const newDist = Math.hypot(position.x, position.z);
    if (newDist > WORLD_HARD_BOUND) {
      const scale = WORLD_HARD_BOUND / newDist;
      position.x *= scale;
      position.z *= scale;
    }

    // Landing surface & water buoyancy check
    const queryY = Math.max(prevY, position.y) + 0.65;
    const surface = getLandingSurface(position.x, position.z, queryY);
    surfaceType = surface.type;

    if (surface.type === 'water') {
      const waterSkimY = WATER_LEVEL + 0.35;
      if (position.y <= waterSkimY) {
        position.y = waterSkimY;
        if (velocity.y < -4.0) {
          // Buoyant splash bounce upward so player never sinks
          velocity.y = 8.5;
          isGrounded = false;
          isGliding = false;
        } else {
          // Smoothly skim across water surface
          velocity.y = Math.max(0, velocity.y);
          isGrounded = false;
        }
        // Slight water drag when skimming
        velocity.x *= Math.exp(-1.5 * dt);
        velocity.z *= Math.exp(-1.5 * dt);
      }
    } else {
      // Solid landing surface ('ground' or 'sky-island')
      const groundY = surface.y;
      const stepDownAllowance = isGrounded ? 0.85 : 0.0;

      if (position.y <= groundY + stepDownAllowance && velocity.y <= 0.5) {
        if (!wasGrounded && airTime > 0.12) {
          justLanded = true;
        }
        position.y = groundY;
        velocity.y = 0;
        isGrounded = true;
        isGliding = false;
        gliderToggleActive = false;
      } else if (isGrounded && position.y > groundY + stepDownAllowance) {
        // Walked off a cliff or sky-island ledge
        isGrounded = false;
      }
    }

    // Safety floor so player can never fall beneath world/water
    if (position.y < WATER_LEVEL + 0.25) {
      position.y = WATER_LEVEL + 0.35;
      if (velocity.y < 0) velocity.y = 6.0;
      isGrounded = false;
    }

    updateVisuals(dt, steerInput, moveInput);
    updateCamera(dt, false);

    return getState();
  }

  function toggleCameraMode() {
    if (cameraMode === 'chase') {
      cameraMode = 'orbit';
      // Match orbit angle seamlessly to current chase camera bearing
      const dx = cameraPos.x - position.x;
      const dz = cameraPos.z - position.z;
      orbitYaw = Math.atan2(dx, dz);
      orbitPitch = 0.36;
      orbitDistance = clamp(Math.hypot(dx, dz) * 1.15, 11.0, 22.0);
    } else {
      cameraMode = 'chase';
      isPointerDragging = false;
    }
    return cameraMode;
  }

  function getCameraMode() {
    return cameraMode;
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('wheel', onWheel);
  }

  // Initialize player at spawn point
  reset();

  return {
    mesh,
    position,
    update,
    toggleCameraMode,
    getCameraMode,
    getState,
    reset,
    dispose,
  };
}
