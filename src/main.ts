import './styles.css';
import * as THREE from 'three';
import { ORGAN_MAP, OrganId, TOOL_LIST, ToolId, TOOLS } from './data/organs';
import { buildBioWorld, AilmentRuntime } from './world/worldBuilder';
import { MicroShip } from './ship/microShip';
import { BioAudio } from './audio/bioAudio';
import { BioHud } from './ui/hud';

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

// ==================== THREE.JS SETUP (WITH GRACEFUL FALLBACK) ====================
function createSafeRenderer(targetCanvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  const attempts: THREE.WebGLRendererParameters[] = [
    { canvas: targetCanvas, antialias: true, powerPreference: 'high-performance' },
    { canvas: targetCanvas, antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false }
  ];
  for (const opts of attempts) {
    try {
      const r = new THREE.WebGLRenderer(opts);
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.setSize(window.innerWidth, window.innerHeight);
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.15;
      return r;
    } catch {
      // Try next fallback configuration
    }
  }
  return null;
}

const renderer = createSafeRenderer(canvas);
const hasWebGL = renderer !== null;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3b1520);
scene.fog = new THREE.FogExp2(0x4b1d28, 0.013);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 220);

// Warm organic base lighting so chambers always look vibrant & legible
const hemiLight = new THREE.HemisphereLight(0xffe8e0, 0x261018, 0.85);
scene.add(hemiLight);

const sunEntry = new THREE.DirectionalLight(0xfff4e8, 0.85);
sunEntry.position.set(6, 36, 52);
scene.add(sunEntry);

// Build World & Micro-Spaceship
const world = buildBioWorld();
scene.add(world.group);

const ship = new MicroShip();
scene.add(ship.root);
scene.add(ship.getBeamGroup());

// Opening hover position just outside the sculpted open human mouth looking inside!
const startPos = new THREE.Vector3(0, 26.2, 34.5);
ship.root.position.copy(startPos);
let yaw = 0; // looking along -Z into the mouth
let pitch = -0.04;

// Dynamic color targets for smooth fog/background transitions per organ
const targetBg = new THREE.Color(ORGAN_MAP.mouth.bgHex);
const targetFog = new THREE.Color(ORGAN_MAP.mouth.fogHex);
let targetFogDensity = ORGAN_MAP.mouth.fogDensity;

// Audio
const audio = new BioAudio();

// Game & Flight State
let started = false;
let firstPerson = false;
let activeTool: ToolId = 'laser';
let velocity = new THREE.Vector3();
let currentOrganId: OrganId = 'mouth';
let firingFromButton = false;
let firingFromKey = false;
let firingFromPointer = false;
let lockedTarget: AilmentRuntime | null = null;
let celebratedOrgans = new Set<OrganId>();
let missionCompleteShown = false;

// Smooth autopilot spline state (for jumping between organs or locating nearest damage)
let autopilot: {
  curve: THREE.CatmullRomCurve3;
  progress: number;
  duration: number;
  lookTarget: THREE.Vector3;
} | null = null;

// Healing & cure burst particles
const particles: BurstParticle[] = [];
const particleGeo = new THREE.SphereGeometry(0.18, 6, 6);
let sparkCooldown = 0;

function spawnBurst(pos: THREE.Vector3, colorHex: number, count: number, speed = 7) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.copy(pos);
    const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const vel = dir.multiplyScalar(speed * (0.45 + Math.random() * 0.85));
    scene.add(mesh);
    particles.push({ mesh, vel, life: 0, maxLife: 0.45 + Math.random() * 0.55 });
  }
}

// ==================== AUTOPILOT HELPERS ====================
function startAutopilotTo(dest: THREE.Vector3, lookAt: THREE.Vector3, duration = 2.0) {
  const from = ship.root.position.clone();
  const mid = from.clone().lerp(dest, 0.5);
  // Gently arc upward slightly so travel feels sweeping and cinematic
  const dist = from.distanceTo(dest);
  mid.y += Math.min(8, dist * 0.12);

  // If moving between two distant organs, thread via throat/stomach center for natural body routing
  const curve =
    dist > 42
      ? new THREE.CatmullRomCurve3([from, new THREE.Vector3(0, (from.y + dest.y) * 0.5, -10.5), dest])
      : new THREE.CatmullRomCurve3([from, mid, dest]);

  autopilot = { curve, progress: 0, duration, lookTarget: lookAt.clone() };
  velocity.set(0, 0, 0);
}

function jumpToOrgan(organId: OrganId) {
  const organ = ORGAN_MAP[organId];
  if (!hasWebGL) {
    currentOrganId = organId;
    const bgHex = '#' + organ.bgHex.toString(16).padStart(6, '0');
    canvas.style.background = `radial-gradient(circle at 50% 45%, ${organ.accent}44 0%, ${bgHex} 56%, #071019 100%)`;
    hud.setCurrentOrgan(organ, world.ailments, true);
    hud.updateStats(world.ailments, 0);
    return;
  }
  const dest = new THREE.Vector3(...organ.entryPoint);
  const look = new THREE.Vector3(...organ.lookAt);
  startAutopilotTo(dest, look, Math.max(1.2, Math.min(2.8, ship.root.position.distanceTo(dest) / 22)));
  hud.showToast(`Autopilot → ${organ.name}`, organ.shortDesc, 2.2);
}

function locateNextAilment() {
  // Prefer an uncured ailment inside the current organ, otherwise the nearest one anywhere!
  const inCurrent = world.ailments.filter((a) => !a.cured && a.spec.organId === currentOrganId);
  const candidates = inCurrent.length > 0 ? inCurrent : world.ailments.filter((a) => !a.cured);
  if (candidates.length === 0) {
    hud.showToast('All Organs Healthy!', 'Every damaged part has been cured.');
    return;
  }
  candidates.sort(
    (a, b) => a.worldPos.distanceToSquared(ship.root.position) - b.worldPos.distanceToSquared(ship.root.position)
  );
  const target = candidates[0];
  const organ = ORGAN_MAP[target.spec.organId];
  const dirFromCenter = target.worldPos
    .clone()
    .sub(new THREE.Vector3(...organ.center))
    .normalize();
  // Position ship comfortably in front of lesion facing right at it
  const hoverSpot = target.worldPos.clone().addScaledVector(dirFromCenter.negate(), 6.8);
  world.clampInsideBody(hoverSpot, 2.2);

  startAutopilotTo(
    hoverSpot,
    target.worldPos,
    Math.max(1.0, Math.min(2.5, ship.root.position.distanceTo(hoverSpot) / 20))
  );
  const tool = TOOLS[target.spec.tool];
  hud.showToast(`Target: ${target.spec.name}`, `Recommended: [${tool.key}] ${tool.shortName}`, 2.6);
}

// ==================== HUD INIT ====================
const hud = new BioHud(hudRoot, {
  onStart: () => {
    started = true;
    audio.unlock();
    hud.setCurrentOrgan(ORGAN_MAP.mouth, world.ailments, false);
    if (hasWebGL) {
      // Smooth fly-in through the open lips into the oral cavity!
      startAutopilotTo(new THREE.Vector3(0, 25.8, 22.8), new THREE.Vector3(0, 25.5, 8), 1.55);
      hud.showToast('Welcome Inside the Oral Cavity!', 'Spot 3 damaged areas & hold Space / Click to heal', 3.8);
    } else {
      hud.toggleInfoDrawer(true);
      hud.showToast(
        'Study Mode Active (WebGL Disabled)',
        'Use the Body Map to explore all 9 organs, vital facts & quizzes',
        5.0
      );
    }
  },
  onSelectTool: (tool) => {
    activeTool = tool;
    ship.setTool(tool);
    hud.setActiveTool(tool);
  },
  onJumpToOrgan: (organId) => {
    if (!started) return;
    audio.unlock();
    jumpToOrgan(organId);
  },
  onNextAilment: () => {
    if (!started) return;
    audio.unlock();
    locateNextAilment();
  },
  onToggleCamera: () => {
    firstPerson = !firstPerson;
    ship.body.visible = !firstPerson;
    hud.setCameraLabel(firstPerson);
  },
  onToggleMute: () => {
    audio.unlock();
    const next = !audio.isMuted();
    audio.setMuted(next);
    hud.setMutedLabel(next);
  },
  onResetMission: () => {
    world.resetAilments();
    celebratedOrgans.clear();
    missionCompleteShown = false;
    jumpToOrgan('mouth');
    hud.showToast('New Diagnosis Loaded', 'All 9 organs need your care again!');
  },
  onFireChange: (firing) => {
    audio.unlock();
    firingFromButton = firing;
  },
  onQuizAnswer: (_organId, correct) => {
    audio.unlock();
    audio.playQuizResult(correct);
    hud.showToast(
      correct ? 'Correct Answer! ★' : 'Keep Studying!',
      correct ? 'Great anatomy knowledge, Doctor!' : 'Check the explanation in the Study panel.',
      2.4
    );
  }
});

// ==================== INPUT HANDLING ====================
const keys = new Set<string>();

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    e.preventDefault();
  }
  keys.add(code);

  if (!started) return;
  audio.unlock();

  if (code === 'Space') firingFromKey = true;
  if (code === 'Digit1') selectTool('laser');
  if (code === 'Digit2') selectTool('serum');
  if (code === 'Digit3') selectTool('repair');
  if (code === 'KeyI') hud.toggleInfoDrawer();
  if (code === 'KeyF') locateNextAilment();
  if (code === 'KeyV') {
    firstPerson = !firstPerson;
    ship.body.visible = !firstPerson;
    hud.setCameraLabel(firstPerson);
  }
  if (code === 'KeyM') {
    const next = !audio.isMuted();
    audio.setMuted(next);
    hud.setMutedLabel(next);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space') firingFromKey = false;
});

function selectTool(tool: ToolId) {
  activeTool = tool;
  ship.setTool(tool);
  hud.setActiveTool(tool);
}

// Mouse drag-to-steer + tap/hold to heal beam (super comfortable without forced pointer lock!)
let pointerDown = false;
let lastPointerX = 0;
let lastPointerY = 0;
let dragDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (!started) return;
  audio.unlock();
  pointerDown = true;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  dragDist = 0;
  // Cancel autopilot if player grabs controls
  if (e.button === 0) {
    firingFromPointer = true;
  }
});

window.addEventListener('pointermove', (e) => {
  if (!started || !pointerDown) return;
  const dx = e.clientX - lastPointerX;
  const dy = e.clientY - lastPointerY;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  dragDist += Math.abs(dx) + Math.abs(dy);

  if (dragDist > 4) {
    autopilot = null;
    yaw -= dx * 0.0046;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0042, -1.15, 1.15);
  }
});

window.addEventListener('pointerup', () => {
  pointerDown = false;
  firingFromPointer = false;
});

canvas.addEventListener('wheel', (e) => {
  if (!started) return;
  // Scroll cycles between medical tools quickly
  const idx = TOOL_LIST.findIndex((t) => t.id === activeTool);
  const next = TOOL_LIST[(idx + (e.deltaY > 0 ? 1 : TOOL_LIST.length - 1)) % TOOL_LIST.length];
  selectTool(next.id);
}, { passive: true });

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer?.setSize(window.innerWidth, window.innerHeight);
});

// ==================== TARGETING & LOOP ====================
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const upVec = new THREE.Vector3(0, 1, 0);
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();
const tmpVec = new THREE.Vector3();
const projVec = new THREE.Vector3();

let lastTime = performance.now();
let elapsed = 0;

function animate(now: number) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  // Update living world animations (beating heart, RBC streams, breathing lungs, brain sparks, villi sway)
  world.update(dt, elapsed);

  let bankInput = 0;
  let pitchInput = 0;
  let boost = false;
  let speedRatio = 0;

  if (!started) {
    // Showcase camera gently drifting in front of the sunlit open human mouth
    ship.root.position.set(
      Math.sin(elapsed * 0.55) * 1.1,
      26.0 + Math.sin(elapsed * 0.85) * 0.35,
      33.5 + Math.cos(elapsed * 0.4) * 0.65
    );
    ship.root.lookAt(0, 25.4, 10);
    ship.update(dt, elapsed, 0.28, Math.cos(elapsed * 0.55) * 0.25, 0, false);

    camera.position.set(
      Math.sin(elapsed * 0.35) * 2.2,
      27.4 + Math.cos(elapsed * 0.5) * 0.35,
      39.8
    );
    camera.lookAt(0, 25.5, 16);
  } else {
    // Compute manual flight controls
    const moveFwd =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const yawTurn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    const moveUp = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    boost = keys.has('ShiftLeft') || keys.has('ShiftRight');

    const anyManual = moveFwd !== 0 || strafe !== 0 || moveUp !== 0 || yawTurn !== 0;
    if (anyManual) autopilot = null;

    if (autopilot) {
      autopilot.progress += dt / autopilot.duration;
      const t = THREE.MathUtils.clamp(autopilot.progress, 0, 1);
      // Smooth ease-in-out
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const newPos = autopilot.curve.getPointAt(ease);
      velocity.copy(newPos).sub(ship.root.position).divideScalar(Math.max(dt, 0.008));
      ship.root.position.copy(newPos);

      // Smoothly turn yaw & pitch toward destination lookTarget
      const toTarget = autopilot.lookTarget.clone().sub(ship.root.position);
      if (toTarget.lengthSq() > 0.01) {
        const desiredYaw = Math.atan2(-toTarget.x, -toTarget.z);
        const desiredPitch = Math.atan2(
          toTarget.y,
          Math.sqrt(toTarget.x * toTarget.x + toTarget.z * toTarget.z)
        );
        // Shortest angular interpolation for yaw
        let dyaw = desiredYaw - yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        yaw += dyaw * Math.min(1, dt * 4.5);
        pitch = THREE.MathUtils.lerp(pitch, desiredPitch, Math.min(1, dt * 4.5));
      }

      speedRatio = Math.min(1, velocity.length() / 24);
      if (t >= 1) {
        autopilot = null;
        velocity.set(0, 0, 0);
      }
    } else {
      yaw += yawTurn * dt * 1.9;
      bankInput = strafe + -yawTurn * 0.85;
      pitchInput = moveUp * 0.7 - moveFwd * 0.12;

      const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
      forwardVec.set(0, 0, -1).applyEuler(euler).normalize();
      rightVec.set(1, 0, 0).applyEuler(euler).normalize();

      const maxSpeed = boost ? 28 : 16.5;
      const accel = boost ? 54 : 34;

      const thrust = new THREE.Vector3()
        .addScaledVector(forwardVec, moveFwd)
        .addScaledVector(rightVec, strafe)
        .addScaledVector(upVec, moveUp);

      if (thrust.lengthSq() > 0.001) {
        thrust.normalize();
        velocity.addScaledVector(thrust, accel * dt);
      }

      // Smooth fluid drag
      velocity.multiplyScalar(Math.exp(-dt * 3.8));
      if (velocity.length() > maxSpeed) velocity.setLength(maxSpeed);

      ship.root.position.addScaledVector(velocity, dt);
      world.clampInsideBody(ship.root.position, 2.0);
      speedRatio = velocity.length() / 22;
    }

    // Orient ship along current yaw & pitch
    ship.root.rotation.set(pitch, yaw, 0, 'YXZ');
    ship.update(dt, elapsed, speedRatio, bankInput, pitchInput, boost);

    // Smooth camera FOV kick during boost
    const targetFov = boost && speedRatio > 0.35 ? 69 : 62;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
    }

    // Update camera (3rd-person chase OR 1st-person cockpit)
    const shipQuat = ship.root.quaternion;
    if (firstPerson) {
      ship.cockpitAnchor.getWorldPosition(desiredCamPos);
      camera.position.copy(desiredCamPos);
      forwardVec.set(0, 0, -1).applyQuaternion(shipQuat);
      desiredLookAt.copy(camera.position).addScaledVector(forwardVec, 20);
      camera.lookAt(desiredLookAt);
    } else {
      const chaseOffset = new THREE.Vector3(0, 1.55, 5.4).applyQuaternion(shipQuat);
      desiredCamPos.copy(ship.root.position).add(chaseOffset);
      world.clampInsideBody(desiredCamPos, 1.0);
      camera.position.lerp(desiredCamPos, Math.min(1, dt * 10));

      forwardVec.set(0, 0, -1).applyQuaternion(shipQuat);
      desiredLookAt.copy(ship.root.position).addScaledVector(forwardVec, 11);
      camera.lookAt(desiredLookAt);
    }

    // Detect current organ & blend atmosphere
    const organ = world.detectOrgan(ship.root.position);
    if (organ.id !== currentOrganId) {
      currentOrganId = organ.id;
      hud.setCurrentOrgan(organ, world.ailments, true);
    }
    targetBg.setHex(organ.bgHex);
    targetFog.setHex(organ.fogHex);
    targetFogDensity = organ.fogDensity;

    (scene.background as THREE.Color).lerp(targetBg, Math.min(1, dt * 2.5));
    const fog = scene.fog as THREE.FogExp2;
    fog.color.lerp(targetFog, Math.min(1, dt * 2.5));
    fog.density = THREE.MathUtils.lerp(fog.density, targetFogDensity, Math.min(1, dt * 2.5));

    // Find best lock-on ailment in front of ship (generous cone for joyful gameplay!)
    forwardVec.set(0, 0, -1).applyQuaternion(shipQuat).normalize();
    let bestTarget: AilmentRuntime | null = null;
    let bestScore = Infinity;

    for (const a of world.ailments) {
      if (a.cured) continue;
      tmpVec.copy(a.worldPos).sub(ship.root.position);
      const dist = tmpVec.length();
      if (dist > 28) continue;
      const dot = tmpVec.normalize().dot(forwardVec);
      if (dot < 0.72) continue;
      const score = dist * (1.25 - dot);
      if (score < bestScore) {
        bestScore = score;
        bestTarget = a;
      }
    }
    lockedTarget = bestTarget;

    // Project target tag position to screen
    if (lockedTarget) {
      projVec.copy(lockedTarget.worldPos).project(camera);
      const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
      hud.updateReticle(lockedTarget, sx, sy, activeTool);
    } else {
      hud.updateReticle(null, 0, 0, activeTool);
    }

    // Waypoint arrow pointing to nearest uncured lesion (in current organ first, else anywhere)
    const inOrg = world.ailments.filter((a) => !a.cured && a.spec.organId === currentOrganId);
    const pool = inOrg.length > 0 ? inOrg : world.ailments.filter((a) => !a.cured);
    if (pool.length > 0 && !lockedTarget) {
      pool.sort(
        (a, b) => a.worldPos.distanceToSquared(ship.root.position) - b.worldPos.distanceToSquared(ship.root.position)
      );
      const nearest = pool[0];
      const to = nearest.worldPos.clone().project(camera);
      const isBehind = to.z > 1;
      const px = isBehind ? -to.x : to.x;
      const py = isBehind ? -to.y : to.y;
      const onScreen = !isBehind && Math.abs(px) < 0.72 && Math.abs(py) < 0.72;
      if (!onScreen) {
        const angle = Math.atan2(-py, px);
        hud.updateWaypoint(true, angle, ship.root.position.distanceTo(nearest.worldPos));
      } else {
        hud.updateWaypoint(false, 0, 0);
      }
    } else {
      hud.updateWaypoint(false, 0, 0);
    }

    // Healing Beam Firing & Repair Logic
    const isFiring = firingFromButton || firingFromKey || firingFromPointer;
    let beamPoint: THREE.Vector3 | null = null;
    let effectiveHit = false;

    if (isFiring) {
      if (lockedTarget) {
        beamPoint = lockedTarget.worldPos;
        const toolMatches = activeTool === lockedTarget.spec.tool;
        effectiveHit = toolMatches;
        // Matching tool heals FAST (2.2x); other tools still gently repair so students never get stuck!
        const healRate = toolMatches ? 68 : 28;
        lockedTarget.hp = Math.max(0, lockedTarget.hp - healRate * dt);
        lockedTarget.hitFlash = 1.0;

        sparkCooldown -= dt;
        if (sparkCooldown <= 0) {
          sparkCooldown = 0.055;
          spawnBurst(lockedTarget.worldPos, TOOLS[activeTool].hex, toolMatches ? 4 : 2, 5.5);
        }

        if (lockedTarget.hp <= 0 && !lockedTarget.cured) {
          const cured = lockedTarget;
          cured.cured = true;
          cured.group.visible = false;
          spawnBurst(cured.worldPos, 0x34d399, 26, 10.5);
          spawnBurst(cured.worldPos, TOOLS[cured.spec.tool].hex, 14, 7.5);
          audio.playCureChime();
          hud.refreshDrawerIfOpen();

          // Check if entire organ is now 100% healthy!
          const organLeft = world.ailments.filter(
            (a) => a.spec.organId === cured.spec.organId && !a.cured
          ).length;
          if (organLeft === 0 && !celebratedOrgans.has(cured.spec.organId)) {
            celebratedOrgans.add(cured.spec.organId);
            const orgSpec = ORGAN_MAP[cured.spec.organId];
            audio.playOrganRestored();
            hud.showToast(
              `✓ ${orgSpec.name} Fully Restored!`,
              `Use the Body Map or press [F] to fly to the next organ`,
              4.0
            );
          } else {
            hud.showToast(`Cured: ${cured.spec.name}`, cured.spec.cureFact, 3.3);
          }

          // Check overall mission victory
          const totalLeft = world.ailments.filter((a) => !a.cured).length;
          if (totalLeft === 0 && !missionCompleteShown) {
            missionCompleteShown = true;
            setTimeout(() => {
              audio.playOrganRestored();
              hud.showVictory(world.ailments.length);
            }, 900);
          }
        }
      } else {
        // Free-aim beam shooting forward 18 units
        beamPoint = ship.root.position.clone().addScaledVector(forwardVec, 18);
      }
    }

    ship.updateBeam(isFiring, beamPoint);
    audio.update(dt, speedRatio, currentOrganId === 'heart', isFiring, activeTool, effectiveHit);
    hud.updateStats(world.ailments, dt);
  }

  // Update healing spark & cure burst particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
      particles.splice(i, 1);
      continue;
    }
    p.mesh.position.addScaledVector(p.vel, dt);
    p.vel.multiplyScalar(0.94);
    const ratio = 1 - p.life / p.maxLife;
    p.mesh.scale.setScalar(ratio * 1.4);
    (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
  }

  renderer?.render(scene, camera);
}

if (hasWebGL) {
  requestAnimationFrame(animate);
} else {
  // Show graceful styled backdrop gradient when browser WebGL is unavailable
  canvas.style.background =
    'radial-gradient(circle at 50% 45%, #5b1d2e 0%, #240c18 52%, #09131d 100%)';
  hud.setCurrentOrgan(ORGAN_MAP.mouth, world.ailments, false);
  hud.updateStats(world.ailments, 0);
}
