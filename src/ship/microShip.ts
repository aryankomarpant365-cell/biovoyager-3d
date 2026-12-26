import * as THREE from 'three';
import { ToolId, TOOLS } from '../data/organs';

/**
 * Sleek 3D medical nano-spaceship ("BioVoyager Mk-IV") with glass dome,
 * thruster nacelles, animated ion plumes, forward surgical emitters,
 * headlights, and an animated 3D healing beam.
 */
export class MicroShip {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group(); // visual hull that banks/pitches/bobs independently
  readonly muzzleLeft = new THREE.Object3D();
  readonly muzzleRight = new THREE.Object3D();
  readonly cockpitAnchor = new THREE.Object3D();

  readonly headlightMain: THREE.SpotLight;
  readonly headlightTarget = new THREE.Object3D();
  readonly fillLight: THREE.PointLight;

  private plumes: THREE.Mesh[] = [];
  private navLights: THREE.Mesh[] = [];
  private emitterGlowMat: THREE.MeshStandardMaterial;
  private canopyMat: THREE.MeshPhysicalMaterial;

  // Healing beam visuals
  private beamGroup = new THREE.Group();
  private beamCoreL: THREE.Mesh;
  private beamCoreR: THREE.Mesh;
  private beamOuter: THREE.Mesh;
  private beamImpact: THREE.Mesh;
  private beamLight: THREE.PointLight;
  private beamMatCore: THREE.MeshBasicMaterial;
  private beamMatOuter: THREE.MeshBasicMaterial;
  private beamMatImpact: THREE.MeshBasicMaterial;
  private activeBeamTool: ToolId = 'laser';
  private beamActive = false;
  private beamPulse = 0;

  constructor() {
    this.root.add(this.body);

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xeaf4f8,
      metalness: 0.45,
      roughness: 0.25
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x0f2533,
      metalness: 0.65,
      roughness: 0.35
    });
    this.emitterGlowMat = new THREE.MeshStandardMaterial({
      color: TOOLS.laser.hex,
      emissive: TOOLS.laser.hex,
      emissiveIntensity: 1.8,
      roughness: 0.2
    });
    this.canopyMat = new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      metalness: 0.1,
      roughness: 0.08,
      transparent: true,
      opacity: 0.58,
      transmission: 0.25,
      emissive: 0x0e7490,
      emissiveIntensity: 0.45
    });

    // Main streamlined fuselage (pointing along -Z!)
    const hullGeo = new THREE.SphereGeometry(0.62, 24, 18);
    hullGeo.scale(0.95, 0.62, 1.85);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    this.body.add(hull);

    // Underside dark keel
    const keelGeo = new THREE.SphereGeometry(0.45, 20, 14);
    keelGeo.scale(0.9, 0.42, 1.75);
    const keel = new THREE.Mesh(keelGeo, trimMat);
    keel.position.set(0, -0.22, 0.02);
    this.body.add(keel);

    // Dorsal fin
    const finGeo = new THREE.BoxGeometry(0.08, 0.46, 0.85);
    const fin = new THREE.Mesh(finGeo, hullMat);
    fin.position.set(0, 0.44, 0.38);
    fin.rotation.x = -0.35;
    this.body.add(fin);

    // Glass dome canopy at front-top
    const canopyGeo = new THREE.SphereGeometry(0.43, 22, 16);
    canopyGeo.scale(0.96, 0.72, 1.35);
    const canopy = new THREE.Mesh(canopyGeo, this.canopyMat);
    canopy.position.set(0, 0.18, -0.34);
    this.body.add(canopy);

    // Cockpit pilot glow inside canopy
    const pilotCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xa5f3fc })
    );
    pilotCore.position.set(0, 0.14, -0.36);
    this.body.add(pilotCore);

    // Accent racing stripe ring
    const stripeGeo = new THREE.TorusGeometry(0.55, 0.032, 10, 28);
    stripeGeo.scale(1.02, 0.66, 1);
    const stripe = new THREE.Mesh(stripeGeo, this.emitterGlowMat);
    stripe.position.set(0, 0.0, 0.2);
    this.body.add(stripe);

    // Left & Right stabilizer wings + thruster nacelles
    for (const side of [-1, 1]) {
      const wingGeo = new THREE.BoxGeometry(0.95, 0.08, 0.68);
      const wing = new THREE.Mesh(wingGeo, hullMat);
      wing.position.set(side * 0.78, -0.04, 0.26);
      wing.rotation.y = side * 0.22;
      wing.rotation.z = side * -0.14;
      this.body.add(wing);

      const nacGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.92, 14);
      nacGeo.rotateX(Math.PI / 2);
      const nacelle = new THREE.Mesh(nacGeo, trimMat);
      nacelle.position.set(side * 0.98, -0.08, 0.36);
      this.body.add(nacelle);

      // Glowing engine ring
      const engRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.17, 0.035, 8, 18),
        this.emitterGlowMat
      );
      engRing.position.set(side * 0.98, -0.08, 0.82);
      this.body.add(engRing);

      // Ion thruster plume cone
      const plumeGeo = new THREE.ConeGeometry(0.15, 0.95, 14);
      plumeGeo.rotateX(Math.PI / 2);
      plumeGeo.translate(0, 0, 0.45);
      const plumeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(side * 0.98, -0.08, 0.82);
      this.body.add(plume);
      this.plumes.push(plume);

      // Wingtip nav strobe
      const strobe = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0xfb7185 : 0x34d399 })
      );
      strobe.position.set(side * 1.26, 0.04, 0.3);
      this.body.add(strobe);
      this.navLights.push(strobe);

      // Forward surgical emitter prongs
      const prongGeo = new THREE.CylinderGeometry(0.045, 0.07, 0.72, 10);
      prongGeo.rotateX(Math.PI / 2);
      const prong = new THREE.Mesh(prongGeo, trimMat);
      prong.position.set(side * 0.36, -0.08, -1.02);
      this.body.add(prong);

      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 10, 10),
        this.emitterGlowMat
      );
      tip.position.set(side * 0.36, -0.08, -1.36);
      this.body.add(tip);
    }

    // Center main rear engine plume
    const mainPlumeGeo = new THREE.ConeGeometry(0.2, 1.15, 16);
    mainPlumeGeo.rotateX(Math.PI / 2);
    mainPlumeGeo.translate(0, 0, 0.55);
    const mainPlume = new THREE.Mesh(
      mainPlumeGeo,
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    mainPlume.position.set(0, 0, 1.05);
    this.body.add(mainPlume);
    this.plumes.push(mainPlume);

    // Muzzle anchors for beam origin
    this.muzzleLeft.position.set(-0.36, -0.08, -1.36);
    this.muzzleRight.position.set(0.36, -0.08, -1.36);
    this.body.add(this.muzzleLeft, this.muzzleRight);

    // Cockpit camera anchor (first-person view)
    this.cockpitAnchor.position.set(0, 0.24, -0.92);
    this.body.add(this.cockpitAnchor);

    // Headlights mounted on ship root (tracks forward)
    this.headlightMain = new THREE.SpotLight(0xfff6ed, 2.8, 72, Math.PI * 0.34, 0.65, 1.1);
    this.headlightMain.position.set(0, 0.35, -0.9);
    this.headlightTarget.position.set(0, -0.2, -16);
    this.root.add(this.headlightMain, this.headlightTarget);
    this.headlightMain.target = this.headlightTarget;

    // Gentle hull-area fill so surrounding tissue always reads warmly
    this.fillLight = new THREE.PointLight(0xd9f5ff, 1.5, 28, 1.3);
    this.fillLight.position.set(0, 0.6, 0.4);
    this.root.add(this.fillLight);

    // Build 3D Healing Beams in world space (added directly to scene by main.ts)
    this.beamMatCore = new THREE.MeshBasicMaterial({
      color: TOOLS.laser.hex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.beamMatOuter = new THREE.MeshBasicMaterial({
      color: TOOLS.laser.hex,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.beamMatImpact = new THREE.MeshBasicMaterial({
      color: TOOLS.laser.hex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const coreGeo = new THREE.CylinderGeometry(0.06, 0.08, 1, 10, 1, true);
    coreGeo.rotateX(Math.PI / 2);
    this.beamCoreL = new THREE.Mesh(coreGeo, this.beamMatCore);
    this.beamCoreR = new THREE.Mesh(coreGeo, this.beamMatCore);

    const outerGeo = new THREE.CylinderGeometry(0.18, 0.28, 1, 12, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    this.beamOuter = new THREE.Mesh(outerGeo, this.beamMatOuter);

    this.beamImpact = new THREE.Mesh(new THREE.SphereGeometry(0.65, 14, 14), this.beamMatImpact);
    this.beamLight = new THREE.PointLight(TOOLS.laser.hex, 3.2, 18, 1.4);

    this.beamGroup.add(this.beamCoreL, this.beamCoreR, this.beamOuter, this.beamImpact, this.beamLight);
    this.beamGroup.visible = false;
  }

  getBeamGroup(): THREE.Group {
    return this.beamGroup;
  }

  setTool(tool: ToolId) {
    this.activeBeamTool = tool;
    const hex = TOOLS[tool].hex;
    this.emitterGlowMat.color.setHex(hex);
    this.emitterGlowMat.emissive.setHex(hex);
    this.beamMatCore.color.setHex(hex);
    this.beamMatOuter.color.setHex(hex);
    this.beamMatImpact.color.setHex(hex);
    this.beamLight.color.setHex(hex);
  }

  update(dt: number, elapsed: number, speedRatio: number, bankInput: number, pitchInput: number, boost: boolean) {
    // Smooth hull banking & subtle hover bob
    const targetRoll = THREE.MathUtils.clamp(-bankInput * 0.42, -0.5, 0.5);
    const targetPitch = THREE.MathUtils.clamp(pitchInput * 0.22, -0.28, 0.28);
    this.body.rotation.z = THREE.MathUtils.lerp(this.body.rotation.z, targetRoll, Math.min(1, dt * 7));
    this.body.rotation.x = THREE.MathUtils.lerp(this.body.rotation.x, targetPitch, Math.min(1, dt * 7));
    this.body.position.y = Math.sin(elapsed * 2.4) * 0.08;

    // Thruster plumes intensify with speed & boost
    const flicker = 0.88 + Math.sin(elapsed * 38) * 0.14;
    const stretch = (0.48 + speedRatio * 1.15 + (boost ? 0.9 : 0)) * flicker;
    for (const p of this.plumes) {
      p.scale.set(1 + (boost ? 0.25 : 0), 1 + (boost ? 0.25 : 0), stretch);
      const mat = p.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.clamp(0.45 + speedRatio * 0.4 + (boost ? 0.2 : 0), 0.35, 0.96);
      mat.color.setHex(boost ? 0x93c5fd : 0x38bdf8);
    }

    // Subtle nav light pulse
    const strobe = 0.8 + Math.sin(elapsed * 5) * 0.25;
    for (const n of this.navLights) {
      n.scale.setScalar(strobe);
    }

    // Healing beam animation
    if (this.beamActive) {
      this.beamPulse += dt * 22;
      const s = 0.9 + Math.sin(this.beamPulse) * 0.22;
      this.beamImpact.scale.setScalar(s * (this.activeBeamTool === 'repair' ? 1.25 : 1.0));
      this.beamLight.intensity = 2.8 + Math.sin(this.beamPulse) * 1.1;
    }
  }

  /** Renders twin surgical healing beams from ship emitters to `targetWorldPos`. */
  updateBeam(active: boolean, targetWorldPos: THREE.Vector3 | null) {
    this.beamActive = active && targetWorldPos !== null;
    this.beamGroup.visible = this.beamActive;
    if (!this.beamActive || !targetWorldPos) return;

    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    this.muzzleLeft.getWorldPosition(pL);
    this.muzzleRight.getWorldPosition(pR);

    const alignBeam = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
      const dist = from.distanceTo(to);
      mesh.position.copy(from).add(to).multiplyScalar(0.5);
      mesh.scale.set(1, 1, Math.max(0.2, dist));
      mesh.lookAt(to);
    };

    alignBeam(this.beamCoreL, pL, targetWorldPos);
    alignBeam(this.beamCoreR, pR, targetWorldPos);

    const midOrigin = pL.clone().add(pR).multiplyScalar(0.5);
    alignBeam(this.beamOuter, midOrigin, targetWorldPos);

    this.beamImpact.position.copy(targetWorldPos);
    this.beamLight.position.copy(targetWorldPos);
  }
}
