import * as THREE from 'three';
import {
  AilmentSpec,
  AilmentVisual,
  ORGANS,
  OrganId,
  OrganSpec,
  TUNNELS,
  TunnelSpec
} from '../data/organs';
import { createGlowSpriteTexture, createOrganicTexture, createSignSprite } from './textures';

export interface AilmentRuntime {
  spec: AilmentSpec;
  group: THREE.Group;
  coreMesh: THREE.Group;
  ringMesh: THREE.Mesh;
  worldPos: THREE.Vector3;
  hp: number;
  cured: boolean;
  hitFlash: number;
  baseScale: number;
  /** Emissive materials to pulse/flash during damage & healing */
  materials: THREE.MeshStandardMaterial[];
}

export interface TunnelRuntime {
  spec: TunnelSpec;
  curve: THREE.CatmullRomCurve3;
  samples: THREE.Vector3[];
  rings: THREE.Mesh[];
}

export interface BioWorld {
  group: THREE.Group;
  ailments: AilmentRuntime[];
  tunnels: TunnelRuntime[];
  glowTexture: THREE.CanvasTexture;
  update: (dt: number, elapsed: number) => void;
  clampInsideBody: (pos: THREE.Vector3, margin?: number) => void;
  detectOrgan: (pos: THREE.Vector3) => OrganSpec;
  resetAilments: () => void;
}

/**
 * Builds the continuous 3D human interior:
 * - Sculpted open Mouth entrance (lips, upper/lower teeth arches, tongue, uvula, tonsils)
 * - Curved organic tunnels linking all 9 organs with animated peristaltic rings & floating signs
 * - Unique, living interior architecture inside every organ (Heart valves & RBCs,
 *   Lung alveoli & O2 bubbles, Brain neurons & synaptic sparks, Stomach rugae & acid pool,
 *   Liver lobules & gallbladder, Kidney nephron loops, Intestine swaying villi!)
 * - Interactive damaged/infected targets (ailments) ready to scan & heal
 */
export function buildBioWorld(): BioWorld {
  const group = new THREE.Group();
  const glowTexture = createGlowSpriteTexture();

  const ailments: AilmentRuntime[] = [];
  const tunnels: TunnelRuntime[] = [];

  // Animation callbacks registered per organ
  const animators: Array<(dt: number, elapsed: number) => void> = [];

  // 1. Build Organ Chambers (BackSide deformed ellipsoids with custom tissue textures)
  for (const organ of ORGANS) {
    const tex = createOrganTexture(organ.id);
    const segs = 32;
    const geo = new THREE.SphereGeometry(1, segs, segs);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();

    // Subtle organic displacement so chambers feel fleshy, never rigid geometric balls
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n =
        Math.sin(v.x * 5.2 + organ.center[0] * 0.2) *
          Math.cos(v.y * 4.7 + organ.center[1] * 0.2) *
          0.055 +
        Math.sin(v.z * 6.4 - v.x * 3.1) * 0.032;
      v.multiplyScalar(1 + n);
      v.set(v.x * organ.radii[0], v.y * organ.radii[1], v.z * organ.radii[2]);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();

    // Front opening for the mouth entrance so player sees right inside!
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.45,
      color: organ.tissueHex,
      emissive: organ.tissueHex,
      emissiveIntensity: organ.id === 'brain' ? 0.28 : 0.16,
      roughness: organ.id === 'brain' ? 0.55 : 0.34,
      metalness: 0.04,
      side: THREE.BackSide
    });

    const chamber = new THREE.Mesh(geo, mat);
    chamber.position.set(...organ.center);
    group.add(chamber);

    // Warm internal atmospheric fill lights tailored to each organ
    const mainLight = new THREE.PointLight(organ.lightHex, organ.id === 'mouth' ? 2.6 : 2.3, 62, 1.15);
    mainLight.position.set(organ.center[0], organ.center[1] + organ.radii[1] * 0.35, organ.center[2] + 2);
    group.add(mainLight);

    const bounceLight = new THREE.PointLight(organ.accentHex, 1.15, 48, 1.25);
    bounceLight.position.set(organ.center[0], organ.center[1] - organ.radii[1] * 0.42, organ.center[2] - 2);
    group.add(bounceLight);

    // Build iconic organ-specific interior structures
    buildOrganDetails(organ, group, glowTexture, animators);

    // Spawn interactive ailments inside this organ
    for (const aSpec of organ.ailments) {
      const runtime = createAilmentNode(aSpec, organ, glowTexture);
      group.add(runtime.group);
      ailments.push(runtime);
    }
  }

  // 2. Build Interconnecting Organic Tunnels with Peristaltic Guide Rings & Wayfinding Signs
  const tunnelTex = createOrganicTexture('muscle', '#a84f52', '#5b1e25', '#e49389', 77);
  tunnelTex.map.repeat.set(6, 2);
  tunnelTex.bumpMap.repeat.set(6, 2);

  for (const tSpec of TUNNELS) {
    const curve = new THREE.CatmullRomCurve3(
      tSpec.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
    );
    const tubeGeo = new THREE.TubeGeometry(curve, 36, tSpec.radius, 18, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      map: tunnelTex.map,
      bumpMap: tunnelTex.bumpMap,
      bumpScale: 0.38,
      color: new THREE.Color(0xc86d6d).lerp(new THREE.Color(tSpec.colorHex), 0.25),
      emissive: tSpec.colorHex,
      emissiveIntensity: 0.14,
      roughness: 0.35,
      side: THREE.BackSide
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    group.add(tube);

    // Animated bioluminescent flow rings guiding player along tunnel direction
    const rings: THREE.Mesh[] = [];
    const ringCount = 6;
    const ringMat = new THREE.MeshBasicMaterial({
      color: tSpec.colorHex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let i = 0; i < ringCount; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(tSpec.radius * 0.78, 0.16, 8, 28), ringMat);
      rings.push(ring);
      group.add(ring);
    }

    // Floating 3D wayfinding signs at both tunnel entrances
    const startPt = curve.getPointAt(0.06);
    const endPt = curve.getPointAt(0.94);
    const signTo = createSignSprite(`→ ${tSpec.labelTo}`, tSpec.colorHex);
    signTo.position.copy(startPt).add(new THREE.Vector3(0, 2.8, 0));
    group.add(signTo);

    const signFrom = createSignSprite(`← ${tSpec.labelFrom}`, tSpec.colorHex);
    signFrom.position.copy(endPt).add(new THREE.Vector3(0, 2.8, 0));
    group.add(signFrom);

    // Pre-sample points along curve for super fast SDF interior containment clamping
    const samples: THREE.Vector3[] = [];
    for (let s = 0; s <= 24; s++) {
      samples.push(curve.getPointAt(s / 24));
    }

    tunnels.push({ spec: tSpec, curve, samples, rings });
  }

  // Global ambient drifting bio-motes (floating cells / sparkles across the whole body)
  const motePositions = new Float32Array(550 * 3);
  const moteColors = new Float32Array(550 * 3);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < 550; i++) {
    const o = ORGANS[i % ORGANS.length];
    motePositions[i * 3] = o.center[0] + (Math.random() - 0.5) * o.radii[0] * 1.6;
    motePositions[i * 3 + 1] = o.center[1] + (Math.random() - 0.5) * o.radii[1] * 1.5;
    motePositions[i * 3 + 2] = o.center[2] + (Math.random() - 0.5) * o.radii[2] * 1.5;
    tmpColor.setHex(o.lightHex);
    moteColors[i * 3] = tmpColor.r;
    moteColors[i * 3 + 1] = tmpColor.g;
    moteColors[i * 3 + 2] = tmpColor.b;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.72,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // Per-frame animation update
  const upVec = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const update = (dt: number, elapsed: number) => {
    // Animate tunnel guide rings flowing smoothly
    for (const t of tunnels) {
      const count = t.rings.length;
      for (let i = 0; i < count; i++) {
        const u = ((i / count) + elapsed * 0.14) % 1;
        const p = t.curve.getPointAt(u);
        t.curve.getTangentAt(u, tangent);
        const r = t.rings[i];
        r.position.copy(p);
        quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
        r.quaternion.copy(quat);
        const pulse = 0.94 + Math.sin(elapsed * 3.2 + i) * 0.08;
        r.scale.setScalar(pulse);
      }
    }

    // Subtle global mote drift
    motes.position.y = Math.sin(elapsed * 0.45) * 0.45;
    motes.rotation.y = Math.sin(elapsed * 0.12) * 0.015;

    // Organ-specific animations (heartbeat valves, RBC flow, alveoli breathing, brain sparks, villi sway)
    for (const fn of animators) {
      fn(dt, elapsed);
    }

    // Animate ailments (pulsing unhealthy glow, bob, spin, hit flash, cure shrink)
    for (const a of ailments) {
      if (a.cured) {
        a.group.visible = false;
        continue;
      }
      a.group.visible = true;
      const healthRatio = THREE.MathUtils.clamp(a.hp / a.spec.maxHp, 0, 1);
      const s = a.baseScale * (0.42 + 0.58 * healthRatio) * (1 + Math.sin(elapsed * 4.5 + a.worldPos.x) * 0.06);
      a.coreMesh.scale.setScalar(s);
      a.coreMesh.rotation.y += dt * (a.spec.visual === 'virus' || a.spec.visual === 'bacteria' ? 0.9 : 0.35);
      a.coreMesh.rotation.z = Math.sin(elapsed * 2 + a.worldPos.y) * 0.12;
      a.ringMesh.rotation.z -= dt * 1.1;
      a.ringMesh.lookAt(
        a.worldPos.x + Math.sin(elapsed * 0.2) * 0.1,
        a.worldPos.y,
        a.worldPos.z + 20
      );

      // Hit flash feedback when beam is healing this target
      a.hitFlash = Math.max(0, a.hitFlash - dt * 6);
      for (const m of a.materials) {
        m.emissiveIntensity = 0.55 + Math.sin(elapsed * 5 + a.worldPos.z) * 0.22 + a.hitFlash * 2.2;
      }
      void upVec;
    }
  };

  // Detect which organ chamber the player is closest to (normalized ellipsoid distance)
  const detectOrgan = (pos: THREE.Vector3): OrganSpec => {
    let best = ORGANS[0];
    let bestScore = Infinity;
    for (const o of ORGANS) {
      const dx = (pos.x - o.center[0]) / o.radii[0];
      const dy = (pos.y - o.center[1]) / o.radii[1];
      const dz = (pos.z - o.center[2]) / o.radii[2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bestScore) {
        bestScore = d;
        best = o;
      }
    }
    return best;
  };

  // Soft interior SDF containment: keeps player inside the union of all organ ellipsoids + tunnel tubes!
  const clampInsideBody = (pos: THREE.Vector3, margin = 1.8) => {
    // Allow hovering smoothly just outside the open mouth lips (entry vestibule)
    if (pos.z > 24 && pos.z < 40 && Math.abs(pos.x) < 11 && pos.y > 19 && pos.y < 33) {
      return;
    }

    // Check if inside any organ ellipsoid
    for (const o of ORGANS) {
      const rx = o.radii[0] - margin;
      const ry = o.radii[1] - margin;
      const rz = o.radii[2] - margin;
      const dx = (pos.x - o.center[0]) / rx;
      const dy = (pos.y - o.center[1]) / ry;
      const dz = (pos.z - o.center[2]) / rz;
      if (dx * dx + dy * dy + dz * dz <= 1.0) return;
    }

    // Check if inside any tunnel cylinder
    for (const t of tunnels) {
      const allowR = t.spec.radius - margin * 0.45;
      const allowSq = allowR * allowR;
      for (const s of t.samples) {
        if (pos.distanceToSquared(s) <= allowSq) return;
      }
    }

    // Otherwise pull softly to the nearest valid surface point (organ or tunnel)
    let bestPoint = new THREE.Vector3(0, 26, 20);
    let bestDistSq = Infinity;

    for (const o of ORGANS) {
      const rx = o.radii[0] - margin;
      const ry = o.radii[1] - margin;
      const rz = o.radii[2] - margin;
      const nx = (pos.x - o.center[0]) / rx;
      const ny = (pos.y - o.center[1]) / ry;
      const nz = (pos.z - o.center[2]) / rz;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const cx = o.center[0] + (nx / len) * rx;
      const cy = o.center[1] + (ny / len) * ry;
      const cz = o.center[2] + (nz / len) * rz;
      const dSq = (pos.x - cx) ** 2 + (pos.y - cy) ** 2 + (pos.z - cz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestPoint.set(cx, cy, cz);
      }
    }

    for (const t of tunnels) {
      const allowR = t.spec.radius - margin * 0.45;
      for (const s of t.samples) {
        const vx = pos.x - s.x;
        const vy = pos.y - s.y;
        const vz = pos.z - s.z;
        const d = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
        const cx = s.x + (vx / d) * allowR;
        const cy = s.y + (vy / d) * allowR;
        const cz = s.z + (vz / d) * allowR;
        const dSq = (pos.x - cx) ** 2 + (pos.y - cy) ** 2 + (pos.z - cz) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestPoint.set(cx, cy, cz);
        }
      }
    }

    pos.lerp(bestPoint, 0.55);
  };

  const resetAilments = () => {
    for (const a of ailments) {
      a.hp = a.spec.maxHp;
      a.cured = false;
      a.hitFlash = 0;
      a.group.visible = true;
      a.coreMesh.scale.setScalar(a.baseScale);
    }
  };

  return {
    group,
    ailments,
    tunnels,
    glowTexture,
    update,
    clampInsideBody,
    detectOrgan,
    resetAilments
  };
}

function createOrganTexture(id: OrganId) {
  switch (id) {
    case 'mouth':
      return createOrganicTexture('mucosa', '#d66876', '#8d2f3c', '#f4a9b2', 11);
    case 'throat':
      return createOrganicTexture('muscle', '#c7695b', '#752b22', '#efa090', 22);
    case 'lungs':
      return createOrganicTexture('lung', '#9f6a7d', '#5d3447', '#cfe9f7', 33);
    case 'heart':
      return createOrganicTexture('muscle', '#9c2032', '#4c0b15', '#df5a6c', 44);
    case 'brain':
      return createOrganicTexture('brain', '#4b4075', '#211842', '#9584d8', 55);
    case 'stomach':
      return createOrganicTexture('rugae', '#bd614d', '#6e2a1f', '#eab18f', 66);
    case 'liver':
      return createOrganicTexture('liver', '#752725', '#3d1010', '#b8624f', 77);
    case 'kidneys':
      return createOrganicTexture('mucosa', '#8c4435', '#4c1e15', '#d68864', 88);
    case 'intestines':
      return createOrganicTexture('villi', '#c87c6e', '#7a3f34', '#f4beb0', 99);
  }
}

/**
 * Custom iconic anatomical landmarks for every single organ chamber.
 */
function buildOrganDetails(
  organ: OrganSpec,
  worldGroup: THREE.Group,
  glowTexture: THREE.CanvasTexture,
  animators: Array<(dt: number, elapsed: number) => void>
) {
  const local = new THREE.Group();
  local.position.set(...organ.center);
  worldGroup.add(local);

  // ==================== MOUTH (Entry Gateway!) ====================
  if (organ.id === 'mouth') {
    // Subtle warm skin-tone frame surrounding the open mouth so it reads instantly as a human mouth!
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xe2a88c,
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    const faceShape = new THREE.Shape();
    faceShape.absellipse(0, 0, 22, 18, 0, Math.PI * 2, false, 0);
    const mouthHole = new THREE.Path();
    mouthHole.absellipse(0, 0, 11.4, 7.6, 0, Math.PI * 2, true, 0);
    faceShape.holes.push(mouthHole);
    const faceGeo = new THREE.ShapeGeometry(faceShape, 40);
    const faceWall = new THREE.Mesh(faceGeo, skinMat);
    faceWall.position.set(0, 0, 12.6);
    local.add(faceWall);

    // Glossy outer lips frame welcoming the player right at the entrance (+Z)
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0xd94862,
      emissive: 0x5c1322,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.06
    });
    const lipUpper = new THREE.Mesh(new THREE.TorusGeometry(10.8, 2.2, 16, 40, Math.PI), lipMat);
    lipUpper.position.set(0, 0.8, 12.3);
    lipUpper.scale.set(1.12, 0.72, 1.2);
    local.add(lipUpper);

    const lipLower = new THREE.Mesh(new THREE.TorusGeometry(10.8, 2.35, 16, 40, Math.PI), lipMat);
    lipLower.position.set(0, -0.8, 12.3);
    lipLower.rotation.z = Math.PI;
    lipLower.scale.set(1.12, 0.72, 1.2);
    local.add(lipLower);

    // Soft sculpted philtrum & chin hints outside lips
    const chin = new THREE.Mesh(new THREE.SphereGeometry(7.5, 20, 16), skinMat);
    chin.scale.set(1.8, 0.72, 0.55);
    chin.position.set(0, -13.2, 11.2);
    local.add(chin);

    // Subtle sunlit warm glow spilling into the open mouth
    const entryLight = new THREE.PointLight(0xfff1e0, 2.5, 42, 1.1);
    entryLight.position.set(0, 2, 22);
    local.add(entryLight);

    // Upper & lower pearly enamel teeth arches
    const toothMat = new THREE.MeshStandardMaterial({
      color: 0xf9f7f2,
      roughness: 0.14,
      metalness: 0.08,
      emissive: 0xfff8eb,
      emissiveIntensity: 0.08
    });
    const gumMat = new THREE.MeshStandardMaterial({
      color: 0xe37c8b,
      roughness: 0.32
    });

    const addArch = (isUpper: boolean) => {
      const yBase = isUpper ? 5.1 : -5.0;
      const archGum = new THREE.Mesh(new THREE.TorusGeometry(9.2, 1.25, 12, 32, Math.PI), gumMat);
      archGum.rotation.x = Math.PI / 2;
      archGum.position.set(0, yBase + (isUpper ? 0.9 : -0.9), 0.8);
      archGum.scale.set(1.02, 1.25, 0.85);
      local.add(archGum);

      const toothCount = 12;
      for (let i = 0; i < toothCount; i++) {
        const t = (i / (toothCount - 1)) * Math.PI; // 0..PI front curve
        const angle = Math.PI * 0.08 + (t * 0.84);
        const x = Math.cos(angle) * 8.9;
        const z = Math.sin(angle) * 10.6 + 0.2;
        const isFront = Math.abs(Math.cos(angle)) < 0.45;
        const h = isFront ? 2.15 : 1.7;
        const w = isFront ? 1.45 : 1.65;
        const capGeo = new THREE.CapsuleGeometry(w * 0.46, h * 0.38, 6, 12);
        const tooth = new THREE.Mesh(capGeo, toothMat);
        tooth.position.set(x, yBase + (isUpper ? -0.25 : 0.25), z);
        tooth.rotation.y = Math.atan2(x, z);
        tooth.rotation.z = isUpper ? Math.PI : 0;
        local.add(tooth);
      }
    };
    addArch(true);
    addArch(false);

    // Sculpted pink muscular tongue with papillae texture
    const tongueTex = createOrganicTexture('tongue', '#dc6a7d', '#9e384b', '#f8a5b4', 101);
    const tongueGeo = new THREE.SphereGeometry(6.8, 28, 20);
    tongueGeo.scale(1.05, 0.42, 1.58);
    const tongue = new THREE.Mesh(
      tongueGeo,
      new THREE.MeshStandardMaterial({
        map: tongueTex.map,
        bumpMap: tongueTex.bumpMap,
        bumpScale: 0.35,
        roughness: 0.28,
        emissive: 0x5c1928,
        emissiveIntensity: 0.16
      })
    );
    tongue.position.set(0, -6.2, 1.2);
    local.add(tongue);

    // Hanging Uvula framing the entrance to the throat!
    const uvula = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.15, 2.5, 10, 14),
      new THREE.MeshStandardMaterial({ color: 0xeb6e7c, roughness: 0.28, emissive: 0x6b1d28, emissiveIntensity: 0.22 })
    );
    uvula.position.set(0, 4.2, -9.2);
    local.add(uvula);

    // Soft tonsil cushions flanking the back of the mouth
    for (const side of [-1, 1]) {
      const tonsil = new THREE.Mesh(
        new THREE.SphereGeometry(2.1, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xd95f6e, roughness: 0.35 })
      );
      tonsil.position.set(side * 6.8, 0.2, -9.6);
      tonsil.scale.set(0.7, 1.35, 0.85);
      local.add(tonsil);
    }

    animators.push((_dt, elapsed) => {
      uvula.rotation.z = Math.sin(elapsed * 2.1) * 0.08;
      tongue.position.y = -6.2 + Math.sin(elapsed * 1.4) * 0.18;
    });
  }

  // ==================== THROAT & ESOPHAGUS ====================
  if (organ.id === 'throat') {
    // Rhythmic peristaltic ring muscles lining the chamber
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xdc7b6a,
      emissive: 0x6e251a,
      emissiveIntensity: 0.22,
      roughness: 0.34
    });
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.9, 12, 28), ringMat);
      r.rotation.x = Math.PI / 2;
      r.position.set(0, 9 - i * 3.4, 0);
      local.add(r);
      rings.push(r);
    }

    // Epiglottis cartilage flap guarding airway fork
    const epiglottis = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.6, 2.5, 8, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4a261, roughness: 0.38, emissive: 0x7c330f, emissiveIntensity: 0.25 })
    );
    epiglottis.position.set(3.2, 2.5, 4.2);
    epiglottis.rotation.set(0.4, 0, -0.5);
    local.add(epiglottis);

    animators.push((_dt, elapsed) => {
      for (let i = 0; i < rings.length; i++) {
        const wave = Math.sin(elapsed * 3.2 - i * 0.85);
        const s = 0.92 + wave * 0.1;
        rings[i].scale.set(s, s, 1);
      }
      epiglottis.rotation.x = 0.4 + Math.sin(elapsed * 1.8) * 0.18;
    });
  }

  // ==================== LUNGS & ALVEOLI ====================
  if (organ.id === 'lungs') {
    const bronchusMat = new THREE.MeshStandardMaterial({
      color: 0xd8c3c9,
      roughness: 0.4,
      emissive: 0x2d4e63,
      emissiveIntensity: 0.2
    });
    // Central branching bronchial trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 15, 14), bronchusMat);
    trunk.rotation.z = 0.7;
    trunk.position.set(-7, 4, -2);
    local.add(trunk);

    // Breathing translucent Alveoli sacs!
    const alveoliGroups: THREE.Group[] = [];
    const sacMat = new THREE.MeshStandardMaterial({
      color: 0xf0a6be,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      transparent: true,
      opacity: 0.84
    });

    const clusterCenters = [
      [5, 6, -5],
      [-2, -6, 6],
      [10, -4, 3],
      [11, 5, 5],
      [-6, 7, 5],
      [3, -7, -7]
    ];
    for (const [cx, cy, cz] of clusterCenters) {
      const cluster = new THREE.Group();
      cluster.position.set(cx, cy, cz);
      for (let j = 0; j < 7; j++) {
        const ang = (j / 7) * Math.PI * 2;
        const sac = new THREE.Mesh(new THREE.SphereGeometry(1.65 + Math.random() * 0.65, 14, 12), sacMat);
        sac.position.set(Math.cos(ang) * 2.1, Math.sin(ang * 1.3) * 1.6, Math.sin(ang) * 2.1);
        cluster.add(sac);
      }
      local.add(cluster);
      alveoliGroups.push(cluster);
    }

    // Floating Oxygen (cyan) & CO2 (amber) bubbles
    const o2Count = 60;
    const o2Mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.82
      }),
      o2Count
    );
    const dummy = new THREE.Object3D();
    const seeds = Array.from({ length: o2Count }, () => ({
      a: Math.random() * Math.PI * 2,
      r: 3 + Math.random() * 12,
      y: (Math.random() - 0.5) * 20,
      sp: 0.6 + Math.random() * 0.9
    }));
    local.add(o2Mesh);

    animators.push((_dt, elapsed) => {
      const breath = 1 + Math.sin(elapsed * 1.45) * 0.14;
      for (const c of alveoliGroups) {
        c.scale.setScalar(breath);
      }
      for (let i = 0; i < o2Count; i++) {
        const sd = seeds[i];
        dummy.position.set(
          Math.cos(sd.a + elapsed * 0.2 * sd.sp) * sd.r,
          ((sd.y + elapsed * 2.2 * sd.sp + 12) % 24) - 12,
          Math.sin(sd.a + elapsed * 0.2 * sd.sp) * sd.r * 0.8
        );
        const s = 0.7 + Math.sin(elapsed * 3 + i) * 0.25;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        o2Mesh.setMatrixAt(i, dummy.matrix);
      }
      o2Mesh.instanceMatrix.needsUpdate = true;
    });
  }

  // ==================== HEART (Red Blood Cells & Pulsing Valves!) ====================
  if (organ.id === 'heart') {
    // Muscular valve ring & 3 animated tri-leaflet valve flaps opening/closing on beat!
    const valveGroup = new THREE.Group();
    valveGroup.position.set(0, -1, -2);
    const valveMat = new THREE.MeshStandardMaterial({
      color: 0xf9a8b8,
      emissive: 0x7f1d2d,
      emissiveIntensity: 0.26,
      roughness: 0.28,
      side: THREE.DoubleSide
    });
    const leaflets: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const flap = new THREE.Mesh(new THREE.CircleGeometry(4.2, 16, 0, Math.PI), valveMat);
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(ang) * 4.5, 0, Math.sin(ang) * 4.5);
      pivot.rotation.y = -ang + Math.PI / 2;
      flap.rotation.x = Math.PI / 2;
      pivot.add(flap);
      valveGroup.add(pivot);
      leaflets.push(flap);
    }
    const valveRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 1.15, 14, 32),
      new THREE.MeshStandardMaterial({ color: 0xb91c3c, roughness: 0.3 })
    );
    valveRing.rotation.x = Math.PI / 2;
    valveGroup.add(valveRing);
    local.add(valveGroup);

    // Chordae tendineae ("heart strings") anchoring valve ring
    const cordMat = new THREE.MeshBasicMaterial({ color: 0xfecdd3, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 12, 6), cordMat);
      cord.position.set(Math.cos(ang) * 7.2, -5.5, Math.sin(ang) * 7.2);
      cord.rotation.z = Math.cos(ang) * -0.2;
      cord.rotation.x = Math.sin(ang) * 0.2;
      local.add(cord);
    }

    // Streaming InstancedMesh Biconcave Red Blood Cells!
    const rbcGeo = new THREE.TorusGeometry(0.55, 0.28, 10, 18);
    rbcGeo.scale(1.0, 1.0, 0.52);
    const rbcMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x881337,
      emissiveIntensity: 0.45,
      roughness: 0.22
    });
    const rbcCount = 110;
    const rbcMesh = new THREE.InstancedMesh(rbcGeo, rbcMat, rbcCount);
    const rbcSeeds = Array.from({ length: rbcCount }, () => ({
      offset: Math.random(),
      rad: 2.2 + Math.random() * 10.5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.24 + Math.random() * 0.2
    }));
    const dummy = new THREE.Object3D();
    local.add(rbcMesh);

    const heartLight = new THREE.PointLight(0xff2e55, 2.5, 38, 1.1);
    local.add(heartLight);

    animators.push((_dt, elapsed) => {
      // Realistic lub-dub cardiac contraction curve
      const phase = (elapsed * 1.16) % 1;
      const beat =
        Math.exp(-((phase - 0.12) ** 2) / 0.004) +
        Math.exp(-((phase - 0.34) ** 2) / 0.006) * 0.72;

      valveRing.scale.setScalar(1 + beat * 0.08);
      heartLight.intensity = 1.6 + beat * 2.8;
      for (const f of leaflets) {
        f.rotation.x = Math.PI / 2 - beat * 0.65;
      }

      for (let i = 0; i < rbcCount; i++) {
        const s = rbcSeeds[i];
        const t = (elapsed * s.speed + s.offset) % 1;
        const angle = t * Math.PI * 2 + s.phase;
        dummy.position.set(
          Math.cos(angle) * s.rad,
          Math.sin(t * Math.PI * 2 + s.phase * 0.7) * 9.5,
          Math.sin(angle) * s.rad * 0.85
        );
        dummy.rotation.set(elapsed * 1.5 + i, elapsed * 1.1, i * 0.3);
        dummy.scale.setScalar(0.92 + beat * 0.12);
        dummy.updateMatrix();
        rbcMesh.setMatrixAt(i, dummy.matrix);
      }
      rbcMesh.instanceMatrix.needsUpdate = true;
    });
  }

  // ==================== BRAIN (Neurons & Electric Synaptic Arcs!) ====================
  if (organ.id === 'brain') {
    const somaMat = new THREE.MeshStandardMaterial({
      color: 0xa78bfa,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.25
    });
    const dendriteMat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.58
    });
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });

    const nodePositions: THREE.Vector3[] = [];
    for (let i = 0; i < 26; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 7 + Math.random() * 8.5;
      const p = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * r * 1.05,
        Math.cos(phi) * r * 0.72,
        Math.sin(phi) * Math.sin(theta) * r * 0.85
      );
      nodePositions.push(p);
      const soma = new THREE.Mesh(new THREE.SphereGeometry(0.55 + Math.random() * 0.35, 12, 10), somaMat);
      soma.position.copy(p);
      local.add(soma);
    }

    // Build synaptic axon connections & travelling signal pulses
    const edges: Array<[THREE.Vector3, THREE.Vector3, THREE.Mesh, number]> = [];
    for (let i = 0; i < nodePositions.length; i++) {
      for (let j = i + 1; j < nodePositions.length; j++) {
        if (nodePositions[i].distanceTo(nodePositions[j]) < 11 && edges.length < 34) {
          const lineGeo = new THREE.BufferGeometry().setFromPoints([nodePositions[i], nodePositions[j]]);
          local.add(new THREE.Line(lineGeo, dendriteMat));
          const spark = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), sparkMat);
          local.add(spark);
          edges.push([nodePositions[i], nodePositions[j], spark, Math.random()]);
        }
      }
    }

    animators.push((_dt, elapsed) => {
      for (const [a, b, spark, off] of edges) {
        const u = (elapsed * 0.65 + off) % 1;
        spark.position.lerpVectors(a, b, u);
        spark.scale.setScalar(0.7 + Math.sin(u * Math.PI) * 1.1);
      }
    });
  }

  // ==================== STOMACH (Bubbling Acid Pool & Rugae!) ====================
  if (organ.id === 'stomach') {
    const acidGeo = new THREE.PlaneGeometry(34, 28, 22, 22);
    acidGeo.rotateX(-Math.PI / 2);
    const acidMat = new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x4d7c0f,
      emissiveIntensity: 0.72,
      roughness: 0.16,
      transparent: true,
      opacity: 0.78
    });
    const acidPool = new THREE.Mesh(acidGeo, acidMat);
    acidPool.position.set(0, -6.8, 0);
    local.add(acidPool);

    // Rising fizz bubbles
    const bCount = 45;
    const bubbleGeo = new THREE.SphereGeometry(0.38, 10, 8);
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xd9f99d,
      transparent: true,
      opacity: 0.75
    });
    const bubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bCount);
    const bSeeds = Array.from({ length: bCount }, () => ({
      x: (Math.random() - 0.5) * 24,
      z: (Math.random() - 0.5) * 18,
      off: Math.random() * 6,
      sp: 1.5 + Math.random() * 2.2
    }));
    const dummy = new THREE.Object3D();
    local.add(bubbles);

    const posAttr = acidGeo.attributes.position as THREE.BufferAttribute;
    animators.push((_dt, elapsed) => {
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        posAttr.setY(i, Math.sin(x * 0.4 + elapsed * 2.1) * 0.45 + Math.cos(z * 0.45 + elapsed * 1.7) * 0.4);
      }
      posAttr.needsUpdate = true;

      for (let i = 0; i < bCount; i++) {
        const b = bSeeds[i];
        const h = ((elapsed * b.sp + b.off) % 8.5) - 6.8;
        dummy.position.set(b.x, h, b.z);
        dummy.scale.setScalar(0.5 + ((h + 6.8) / 8.5) * 0.8);
        dummy.updateMatrix();
        bubbles.setMatrixAt(i, dummy.matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;
    });
  }

  // ==================== LIVER & GALLBLADDER ====================
  if (organ.id === 'liver') {
    // Glowing emerald pear-shaped gallbladder nestled along the lower rim
    const gbMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.55,
      roughness: 0.24,
      transparent: true,
      opacity: 0.88
    });
    const gb = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 16), gbMat);
    gb.scale.set(0.85, 1.35, 0.85);
    gb.position.set(-7, -5.5, 4);
    gb.rotation.z = 0.45;
    local.add(gb);

    // Golden-green bile ducts arching across the ceiling
    const ductCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6, -3, 4),
      new THREE.Vector3(0, 4, 2),
      new THREE.Vector3(8, 2, -4),
      new THREE.Vector3(12, -2, 0)
    ]);
    const duct = new THREE.Mesh(new THREE.TubeGeometry(ductCurve, 28, 0.85, 10, false), gbMat);
    local.add(duct);

    animators.push((_dt, elapsed) => {
      gb.scale.set(
        0.85 + Math.sin(elapsed * 1.4) * 0.04,
        1.35 + Math.sin(elapsed * 1.4) * 0.05,
        0.85
      );
    });
  }

  // ==================== KIDNEYS (Nephron Filtration Loops!) ====================
  if (organ.id === 'kidneys') {
    const loopMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.26
    });
    const loops: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 9, 6, Math.sin(ang) * 7),
        new THREE.Vector3(Math.cos(ang) * 5, 0, Math.sin(ang) * 4),
        new THREE.Vector3(Math.cos(ang) * 2.5, -6, Math.sin(ang) * 2.5),
        new THREE.Vector3(Math.cos(ang + 0.35) * 6, -1, Math.sin(ang + 0.35) * 5)
      ]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.52, 8, false), loopMat);
      local.add(tube);
      loops.push(tube);
    }

    animators.push((_dt, elapsed) => {
      for (let i = 0; i < loops.length; i++) {
        (loops[i].material as THREE.MeshStandardMaterial).emissiveIntensity =
          0.42 + Math.sin(elapsed * 2.5 + i) * 0.2;
      }
    });
  }

  // ==================== INTESTINES (Swaying Villi Carpet!) ====================
  if (organ.id === 'intestines') {
    const villiCount = 130;
    const villiGeo = new THREE.CapsuleGeometry(0.45, 3.2, 6, 8);
    villiGeo.translate(0, 1.8, 0);
    const villiMat = new THREE.MeshStandardMaterial({
      color: 0xe69586,
      emissive: 0x7c342b,
      emissiveIntensity: 0.18,
      roughness: 0.36
    });
    const villiMesh = new THREE.InstancedMesh(villiGeo, villiMat, villiCount);
    const dummy = new THREE.Object3D();
    const vSeeds = Array.from({ length: villiCount }, () => {
      const ang = Math.random() * Math.PI * 2;
      const z = (Math.random() - 0.5) * 24;
      const x = Math.cos(ang) * 15.5;
      const y = -9.5 + Math.abs(Math.sin(ang)) * 3.2;
      return { x, y, z, phase: Math.random() * Math.PI * 2 };
    });
    local.add(villiMesh);

    // Nutrient golden motes absorbed along villi
    const nPos = new Float32Array(70 * 3);
    for (let i = 0; i < 70; i++) {
      nPos[i * 3] = (Math.random() - 0.5) * 26;
      nPos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      nPos[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3));
    const nPts = new THREE.Points(
      nGeo,
      new THREE.PointsMaterial({
        color: 0xfde047,
        size: 0.9,
        map: glowTexture,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    local.add(nPts);

    animators.push((_dt, elapsed) => {
      for (let i = 0; i < villiCount; i++) {
        const s = vSeeds[i];
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(
          Math.sin(elapsed * 1.6 + s.phase) * 0.24,
          0,
          Math.cos(elapsed * 1.3 + s.phase) * 0.22
        );
        dummy.scale.setScalar(0.85 + Math.sin(s.phase) * 0.25);
        dummy.updateMatrix();
        villiMesh.setMatrixAt(i, dummy.matrix);
      }
      villiMesh.instanceMatrix.needsUpdate = true;
      nPts.position.y = Math.sin(elapsed * 0.8) * 0.6;
    });
  }
}

/**
 * Creates a visually distinct, clearly readable damaged/infected 3D lesion target
 * with a rotating holographic scanner target ring.
 */
function createAilmentNode(
  spec: AilmentSpec,
  organ: OrganSpec,
  glowTexture: THREE.CanvasTexture
): AilmentRuntime {
  const group = new THREE.Group();
  const worldPos = new THREE.Vector3(
    organ.center[0] + spec.offset[0],
    organ.center[1] + spec.offset[1],
    organ.center[2] + spec.offset[2]
  );
  group.position.copy(worldPos);

  const coreMesh = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];

  const colorByVisual: Record<AilmentVisual, [number, number]> = {
    plaque: [0xd9b74a, 0x854d0e],
    bacteria: [0x65a30d, 0x365314],
    virus: [0xef4444, 0x7f1d1d],
    ulcer: [0xe11d48, 0x881337],
    mucus: [0xa3e635, 0x4d7c0f],
    lipid: [0xfacc15, 0xa16207],
    stone: [0x94a3b8, 0x475569],
    amyloid: [0xc084fc, 0x581c87],
    inflammation: [0xf97316, 0x9a3412]
  };
  const [baseHex, emHex] = colorByVisual[spec.visual];
  const mat = new THREE.MeshStandardMaterial({
    color: baseHex,
    emissive: emHex,
    emissiveIntensity: 0.72,
    roughness: spec.visual === 'stone' ? 0.58 : 0.3,
    metalness: spec.visual === 'stone' ? 0.25 : 0.05
  });
  materials.push(mat);

  if (spec.visual === 'virus') {
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), mat);
    coreMesh.add(body);
    // Iconic viral spike proteins
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xdc2626,
      emissiveIntensity: 0.85,
      roughness: 0.25
    });
    materials.push(spikeMat);
    for (let i = 0; i < 12; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 12);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      );
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 6), spikeMat);
      spike.position.copy(dir.clone().multiplyScalar(1.2));
      spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      coreMesh.add(spike);
    }
  } else if (spec.visual === 'bacteria') {
    for (let i = 0; i < 5; i++) {
      const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.82, 6, 10), mat);
      cap.position.set(
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 1.2
      );
      cap.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
      coreMesh.add(cap);
    }
  } else if (spec.visual === 'stone') {
    const geo = new THREE.DodecahedronGeometry(1.15, 0);
    const stone = new THREE.Mesh(geo, mat);
    coreMesh.add(stone);
    for (let i = 0; i < 3; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
      shard.position.set((i - 1) * 0.75, Math.sin(i) * 0.6, (Math.random() - 0.5) * 0.6);
      coreMesh.add(shard);
    }
  } else if (spec.visual === 'amyloid') {
    for (let i = 0; i < 4; i++) {
      const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.68, 0.16, 40, 8, 2, 3), mat);
      knot.rotation.set(i * 0.7, i * 1.1, 0);
      coreMesh.add(knot);
    }
  } else {
    // Organic cluster for plaque, ulcer, mucus, lipid, inflammation
    const main = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 14), mat);
    main.scale.set(1.15, 0.82, 1.0);
    coreMesh.add(main);
    for (let i = 0; i < 4; i++) {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.55 + Math.random() * 0.25, 12, 10), mat);
      const ang = (i / 4) * Math.PI * 2;
      blob.position.set(Math.cos(ang) * 0.85, Math.sin(ang * 2) * 0.35, Math.sin(ang) * 0.7);
      coreMesh.add(blob);
    }
  }

  coreMesh.scale.setScalar(spec.scale);
  group.add(coreMesh);

  // Soft warning halo glow behind the lesion so students spot damaged parts easily
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: baseHex,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  halo.scale.setScalar(spec.scale * 4.2);
  group.add(halo);

  // Rotating holographic target ring colored by RECOMMENDED healing tool
  const toolHex = spec.tool === 'laser' ? 0x22d3ee : spec.tool === 'serum' ? 0x34d399 : 0xf472b6;
  const ringGeo = new THREE.TorusGeometry(spec.scale * 1.48, 0.08, 8, 32);
  const ringMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: toolHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  group.add(ringMesh);

  return {
    spec,
    group,
    coreMesh,
    ringMesh,
    worldPos,
    hp: spec.maxHp,
    cured: false,
    hitFlash: 0,
    baseScale: spec.scale,
    materials
  };
}
