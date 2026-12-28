import * as THREE from 'three';
import { CoachStyle, LocomotiveModel, SignalState, StationDef } from '../types/railway';
import {
  BRIDGE_END_Z,
  BRIDGE_START_Z,
  LOCO_SPECS,
  RAIL_TOP_Y,
  TUNNEL_END_Z,
  TUNNEL_START_Z,
} from '../simulation/worldNetwork';
import {
  createBuildingFacadeTexture,
  createCoachDisplayTexture,
  createCoachSideTexture,
  createLocoSideTexture,
  createPlatformTextures,
  createStationBoardTexture,
} from './proceduralTextures';

export interface TrainVisualHandle {
  group: THREE.Group;
  wheelMeshes: THREE.Object3D[];
  pantographs: THREE.Object3D[];
  headlightMesh: THREE.Mesh;
  headlightSpot: THREE.SpotLight | null;
  headlightCone: THREE.Mesh;
  tailLamp: THREE.Mesh;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  doorGlows: THREE.Mesh[];
  coachGroups: THREE.Group[];
  throttleLever: THREE.Object3D;
  brakeLever: THREE.Object3D;
  cabDashboardCanvas: HTMLCanvasElement;
  cabDashboardCtx: CanvasRenderingContext2D;
  cabDashboardTex: THREE.CanvasTexture;
}

export interface SignalVisualHandle {
  group: THREE.Group;
  redLens: THREE.Mesh;
  yellowTopLens: THREE.Mesh;
  yellowBotLens: THREE.Mesh;
  greenLens: THREE.Mesh;
  state: SignalState;
}

const darkSteel = new THREE.MeshStandardMaterial({
  color: 0x1c232b,
  roughness: 0.56,
  metalness: 0.72,
});

const weatheredIron = new THREE.MeshStandardMaterial({
  color: 0x2c343e,
  roughness: 0.65,
  metalness: 0.6,
});

const hazardYellow = new THREE.MeshStandardMaterial({
  color: 0xd4a017,
  roughness: 0.45,
  metalness: 0.2,
});

function createArchedRoofGeo(width: number, length: number, archH: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.quadraticCurveTo(0, archH * 2, hw, 0);
  shape.lineTo(hw, -0.08);
  shape.lineTo(-hw, -0.08);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -length / 2);
  return geo;
}

export function buildLocomotiveAndTrain(
  locoModel: LocomotiveModel,
  trainNumber: string,
  coachStyle: CoachStyle,
  coachCount: number,
  isPlayerEligible: boolean,
  anisotropy: number
): TrainVisualHandle {
  const group = new THREE.Group();
  const wheelMeshes: THREE.Object3D[] = [];
  const pantographs: THREE.Object3D[] = [];
  const doorGlows: THREE.Mesh[] = [];
  const coachGroups: THREE.Group[] = [];

  const spec = LOCO_SPECS[locoModel];
  const sideTex = createLocoSideTexture(locoModel, trainNumber, anisotropy);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: locoModel === 'WAP-7' ? 0xe6eaee : locoModel === 'VB-200' ? 0xf0f2f5 : spec.colorHex,
    roughness: 0.34,
    metalness: 0.38,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    map: sideTex,
    roughness: 0.36,
    metalness: 0.32,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: locoModel === 'WAP-7' ? 0xb42327 : locoModel === 'VB-200' ? 0x0e4f96 : spec.accentHex,
    roughness: 0.38,
    metalness: 0.28,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c131d,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
  });
  const insulatorMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    roughness: 0.28,
    metalness: 0.1,
  });

  const locoLen = 18.8;
  const locoCenterZ = -locoLen / 2;
  const loco = new THREE.Group();
  loco.position.y = RAIL_TOP_Y;

  // Heavy steel underframe deck + underbelly transformer/fuel tank
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.44, locoLen), darkSteel);
  chassis.position.set(0, 1.06, locoCenterZ);
  chassis.castShadow = true;
  loco.add(chassis);

  const underTank = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.62, 5.2), weatheredIron);
  underTank.position.set(0, 0.62, locoCenterZ);
  loco.add(underTank);

  // Main locomotive carbody
  const hullMaterials = [sideMat, sideMat, bodyMat, darkSteel, bodyMat, bodyMat];
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.12, 2.34, locoLen - 1.8), hullMaterials);
  hull.position.set(0, 2.45, locoCenterZ - 0.15);
  hull.castShadow = true;
  hull.receiveShadow = true;
  loco.add(hull);

  // Arched contoured roof crown (replaces flat box roof)
  const locoRoof = new THREE.Mesh(createArchedRoofGeo(3.14, locoLen - 1.6, 0.32), bodyMat);
  locoRoof.position.set(0, 3.62, locoCenterZ - 0.15);
  locoRoof.castShadow = true;
  loco.add(locoRoof);

  // Raised roof resistor/radiator monitor
  const roofMonitor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, locoLen - 7.8), weatheredIron);
  roofMonitor.position.set(0, 3.9, locoCenterZ);
  loco.add(roofMonitor);

  // Front sculpted aerodynamic nose (ExtrudeGeometry)
  const isBullet = locoModel === 'VB-200';
  const noseShape = new THREE.Shape();
  noseShape.moveTo(0, 0);
  noseShape.lineTo(isBullet ? 3.55 : 1.75, 0);
  if (isBullet) {
    noseShape.quadraticCurveTo(3.15, 0.72, 2.15, 1.25);
    noseShape.lineTo(0, 2.36);
  } else {
    noseShape.lineTo(1.52, 0.92);
    noseShape.lineTo(0.88, 1.25);
    noseShape.lineTo(0, 2.36);
  }
  noseShape.closePath();

  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 3.04,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  noseGeo.center();
  noseGeo.rotateY(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, locoModel === 'WAG-9' ? accentMat : bodyMat);
  nose.position.set(0, 2.45, isBullet ? -0.15 : -0.32);
  nose.castShadow = true;
  loco.add(nose);

  // Front cowcatcher / snowplow skirt + hazard stripe beam
  const cowBeam = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.32, 0.45), accentMat);
  cowBeam.position.set(0, 1.02, 0.45);
  loco.add(cowBeam);

  const cowCatcher = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.52, 0.72), weatheredIron);
  cowCatcher.position.set(0, 0.62, 0.35);
  cowCatcher.rotation.x = 0.34;
  loco.add(cowCatcher);

  // Hazard yellow end plates & twin side buffers + central CBC coupler
  const bufGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.52, 10);
  bufGeo.rotateX(Math.PI / 2);
  const bufL = new THREE.Mesh(bufGeo, darkSteel);
  bufL.position.set(-0.98, 1.05, 0.68);
  const bufR = bufL.clone();
  bufR.position.x = 0.98;
  const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.65), darkSteel);
  coupler.position.set(0, 0.98, 0.74);
  loco.add(bufL, bufR, coupler);

  // Grab handrails beside front cab door
  [-1.6, 1.6].forEach((hx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.4, 6), hazardYellow);
    rail.position.set(hx, 2.1, -0.75);
    loco.add(rail);

    // Rear-view mirror arm
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.04), darkSteel);
    mirrorArm.position.set(hx + (hx > 0 ? 0.12 : -0.12), 2.95, -0.6);
    const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.16), darkSteel);
    mirrorHead.position.set(hx + (hx > 0 ? 0.25 : -0.25), 2.86, -0.6);
    loco.add(mirrorArm, mirrorHead);
  });

  // Recessed twin windshield panes + center mullion + sun visor
  const windShield = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.88, 0.08), glassMat);
  windShield.position.set(0, 2.98, isBullet ? 0.06 : 0.22);
  windShield.rotation.x = isBullet ? -0.58 : -0.28;
  loco.add(windShield);

  const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.11), darkSteel);
  mullion.position.set(0, 2.98, isBullet ? 0.08 : 0.24);
  mullion.rotation.x = isBullet ? -0.58 : -0.28;
  loco.add(mullion);

  // Animated windshield wipers
  const wiperGeo = new THREE.BoxGeometry(0.045, 0.65, 0.04);
  wiperGeo.translate(0, 0.32, 0);
  const wiperLeft = new THREE.Mesh(wiperGeo, darkSteel);
  wiperLeft.position.set(-0.62, 2.6, isBullet ? 0.24 : 0.42);
  const wiperRight = new THREE.Mesh(wiperGeo, darkSteel);
  wiperRight.position.set(0.62, 2.6, isBullet ? 0.24 : 0.42);
  loco.add(wiperLeft, wiperRight);

  // Dual roof trumpet horns
  [-0.22, 0.22].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.45, 8), darkSteel);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(hx, 3.88, -0.75);
    loco.add(horn);
  });

  // Main dual-beam headlamp bezel + lower marker/ditch lamps
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.16), darkSteel);
  bezel.position.set(0, 2.02, isBullet ? 0.72 : 0.42);
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe49c,
    emissiveIntensity: 1.6,
  });
  const headlightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.1), headlightMat);
  headlightMesh.position.set(0, 2.02, isBullet ? 0.79 : 0.48);
  loco.add(bezel, headlightMesh);

  [-0.95, 0.95].forEach((dx) => {
    const ditch = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10), headlightMat);
    ditch.rotation.x = Math.PI / 2;
    ditch.position.set(dx, 1.48, isBullet ? 0.72 : 0.48);
    loco.add(ditch);
  });

  // Restrained volumetric headlight cone (visible primarily at dusk/night/fog)
  const coneGeo = new THREE.ConeGeometry(3.8, 30, 12, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, 15);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c9,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlightCone = new THREE.Mesh(coneGeo, coneMat);
  headlightCone.position.set(0, 1.98, 0.8);
  loco.add(headlightCone);

  let headlightSpot: THREE.SpotLight | null = null;
  if (isPlayerEligible) {
    headlightSpot = new THREE.SpotLight(0xfff1c9, 3.2, 95, Math.PI / 7, 0.5, 1.5);
    headlightSpot.position.set(0, 2.2, 0.8);
    headlightSpot.target.position.set(0, 0.4, 38);
    loco.add(headlightSpot);
    loco.add(headlightSpot.target);
  }

  // Detailed Pantographs with porcelain insulators (Electric/EMU) OR Diesel exhaust fans
  if (spec.type === 'Electric' || spec.type === 'EMU') {
    [-4.3, -13.9].forEach((pz) => {
      const panto = new THREE.Group();
      panto.position.set(0, 3.92, pz);

      [-0.45, 0.45].forEach((ix) => {
        [-0.45, 0.45].forEach((iz) => {
          const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.24, 8), insulatorMat);
          ins.position.set(ix, 0.1, iz);
          panto.add(ins);
        });
      });

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 1.15), darkSteel);
      base.position.y = 0.22;
      const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.45, 6), accentMat);
      arm1.position.set(0, 0.72, 0.28);
      arm1.rotation.x = 0.54;
      const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.45, 6), accentMat);
      arm2.position.set(0, 0.72, -0.28);
      arm2.rotation.x = -0.54;
      const panBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.22), darkSteel);
      panBar.position.set(0, 1.32, 0);
      panto.add(base, arm1, arm2, panBar);
      loco.add(panto);
      pantographs.push(panto);
    });
  } else {
    // WDP-4D exhaust stack & twin cooling fan shrouds
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 1.1), darkSteel);
    stack.position.set(0, 4.02, -6.2);
    loco.add(stack);
    for (let i = 0; i < 3; i++) {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.65, 0.18, 14), darkSteel);
      fan.position.set(0, 4.0, -8.8 - i * 1.9);
      loco.add(fan);
    }
  }

  // Detailed bogie builder (sideframe + primary coil springs + brake cylinders + flanged wheels)
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.16, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const flangeGeo = new THREE.CylinderGeometry(0.57, 0.57, 0.04, 14);
  flangeGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.36, metalness: 0.85 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75, metalness: 0.4 });

  const addBogieWheels = (parent: THREE.Group, zOffset: number, axleCount: number) => {
    const bLen = axleCount * 1.65;
    const bogieFrame = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.38, bLen), darkSteel);
    bogieFrame.position.set(0, 0.62, zOffset);
    parent.add(bogieFrame);

    // Side coil springs & brake cylinders
    [-1.12, 1.12].forEach((sx) => {
      for (let i = 0; i < axleCount; i++) {
        const sz = zOffset + (i - (axleCount - 1) / 2) * 1.45;
        const axleBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.34), weatheredIron);
        axleBox.position.set(sx, 0.52, sz);
        const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8), springMat);
        spring.position.set(sx, 0.74, sz + 0.32);
        parent.add(axleBox, spring);
      }
    });

    for (let i = 0; i < axleCount; i++) {
      const az = zOffset + (i - (axleCount - 1) / 2) * 1.45;
      const axle = new THREE.Group();
      axle.position.set(0, 0.52, az);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.68, 8), darkSteel);
      shaft.rotation.z = Math.PI / 2;
      const wL = new THREE.Mesh(wheelGeo, wheelMat);
      wL.position.x = -0.84;
      const fL = new THREE.Mesh(flangeGeo, wheelMat);
      fL.position.x = -0.77;
      const wR = new THREE.Mesh(wheelGeo, wheelMat);
      wR.position.x = 0.84;
      const fR = new THREE.Mesh(flangeGeo, wheelMat);
      fR.position.x = 0.77;
      axle.add(shaft, wL, fL, wR, fR);
      parent.add(axle);
      wheelMeshes.push(axle);
    }
  };

  addBogieWheels(loco, -4.2, 3);
  addBogieWheels(loco, -14.4, 3);

  // Interactive 1st-person Driving Cabin Interior (Medha DDU OLED console facing driver)
  const cabDashboardCanvas = document.createElement('canvas');
  cabDashboardCanvas.width = 768;
  cabDashboardCanvas.height = 256;
  const cabDashboardCtx = cabDashboardCanvas.getContext('2d')!;
  const cabDashboardTex = new THREE.CanvasTexture(cabDashboardCanvas);
  cabDashboardTex.colorSpace = THREE.SRGBColorSpace;

  const cabDesk = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 0.42, 0.86),
    new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.68, metalness: 0.25 })
  );
  cabDesk.position.set(0, 2.22, -0.35);
  loco.add(cabDesk);

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.24, 0.42),
    new THREE.MeshBasicMaterial({ map: cabDashboardTex })
  );
  screenMesh.position.set(0, 2.48, -0.58);
  screenMesh.rotation.y = Math.PI;
  screenMesh.rotation.x = 0.42;
  loco.add(screenMesh);

  const leverGeo = new THREE.BoxGeometry(0.055, 0.34, 0.055);
  leverGeo.translate(0, 0.17, 0);
  const throttleLever = new THREE.Mesh(
    leverGeo,
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35 })
  );
  throttleLever.position.set(-0.82, 2.44, -0.45);
  const brakeLever = new THREE.Mesh(
    leverGeo,
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 })
  );
  brakeLever.position.set(0.82, 2.44, -0.45);
  loco.add(throttleLever, brakeLever);

  group.add(loco);

  // Trailing Coaches / Freight Wagons with Arched Roofs & Detailed Underbodies
  const coachSideTex = createCoachSideTexture(coachStyle, anisotropy);
  const coachBodyColor =
    coachStyle === 'LHB_RAJDHANI'
      ? 0x9e1c20
      : coachStyle === 'LHB_SHATABDI'
      ? 0x1b4787
      : coachStyle === 'VANDE_BHARAT'
      ? 0xeceff2
      : coachStyle === 'ICF_BLUE'
      ? 0x1a366b
      : 0x53392c;

  const coachSideMat = new THREE.MeshStandardMaterial({
    map: coachSideTex,
    roughness: coachStyle === 'FREIGHT' ? 0.8 : 0.38,
    metalness: coachStyle === 'FREIGHT' ? 0.25 : 0.34,
  });
  const coachEndMat = new THREE.MeshStandardMaterial({
    color: coachBodyColor,
    roughness: 0.48,
    metalness: 0.26,
  });
  const coachRoofMat = new THREE.MeshStandardMaterial({
    color: coachStyle === 'VANDE_BHARAT' ? 0xdde3e9 : 0x5a636e,
    roughness: 0.62,
    metalness: 0.28,
  });
  const coachMats = [coachSideMat, coachSideMat, coachRoofMat, darkSteel, coachEndMat, coachEndMat];
  const coachLen = 19.2;
  const gap = 0.82;
  const coachRoofGeo = createArchedRoofGeo(3.06, coachLen, 0.34);

  for (let i = 0; i < coachCount; i++) {
    const cz = -locoLen - gap - i * (coachLen + gap) - coachLen / 2;
    const cg = new THREE.Group();
    cg.position.set(0, RAIL_TOP_Y, cz);

    const isFreight = coachStyle === 'FREIGHT';
    if (isFreight && i % 2 === 1) {
      // Intermodal container flatcar with ribbed shipping containers
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.32, coachLen), darkSteel);
      bed.position.y = 0.96;
      cg.add(bed);
      const containerMat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0x155e75 : 0x9a3412,
        roughness: 0.68,
        metalness: 0.32,
      });
      const cont1 = new THREE.Mesh(new THREE.BoxGeometry(2.62, 2.38, 8.6), containerMat);
      cont1.position.set(0, 2.28, -4.6);
      cont1.castShadow = true;
      const cont2 = cont1.clone();
      cont2.position.z = 4.6;
      cg.add(cont1, cont2);
    } else if (isFreight) {
      // Open BOXN coal wagon with tapered top rim & mounded coal
      const shell = new THREE.Mesh(new THREE.BoxGeometry(3.04, 1.92, coachLen), coachMats);
      shell.position.y = 2.02;
      shell.castShadow = true;
      shell.receiveShadow = true;
      const coal = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 0.42, coachLen - 0.8),
        new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.96 })
      );
      coal.position.y = 3.05;
      cg.add(shell, coal);
    } else {
      // Realistic LHB/ICF/VB passenger coach with arched roof, AC pods, underbelly boxes, vestibule gangways
      const shell = new THREE.Mesh(new THREE.BoxGeometry(3.06, 2.48, coachLen), coachMats);
      shell.position.y = 2.42;
      shell.castShadow = true;
      shell.receiveShadow = true;
      cg.add(shell);

      const roof = new THREE.Mesh(coachRoofGeo, coachRoofMat);
      roof.position.y = 3.66;
      roof.castShadow = true;
      cg.add(roof);

      const uf = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.38, coachLen - 0.4), darkSteel);
      uf.position.y = 0.98;
      cg.add(uf);

      // Underbelly battery & water tanks
      const batBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.46, 3.6), weatheredIron);
      batBox.position.set(0, 0.72, -1.5);
      const waterBox = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 2.6), weatheredIron);
      waterBox.position.set(0, 0.72, 2.8);
      cg.add(batBox, waterBox);

      // Roof HVAC pods
      [-5.6, 5.6].forEach((az) => {
        const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 2.8), weatheredIron);
        acPod.position.set(0, 3.92, az);
        cg.add(acPod);
      });

      // Pleated vestibule rubber gangway bellows
      const bellows = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.15, 0.84), darkSteel);
      bellows.position.set(0, 2.32, coachLen / 2 + 0.42);
      cg.add(bellows);

      // Subtle door light indicator when boarding
      const dg = new THREE.Mesh(
        new THREE.BoxGeometry(3.16, 1.85, 0.76),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.0 })
      );
      dg.position.set(0, 2.12, coachLen / 2 - 1.25);
      cg.add(dg);
      doorGlows.push(dg);
    }

    addBogieWheels(cg, 6.4, 2);
    addBogieWheels(cg, -6.4, 2);

    group.add(cg);
    coachGroups.push(cg);
  }

  // Rear Guard LV board + blinking red tail lamp
  const rearZ = -locoLen - gap - coachCount * (coachLen + gap) + 0.72;
  const lvBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.56, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 })
  );
  lvBoard.position.set(0.62, RAIL_TOP_Y + 1.85, rearZ);
  const tailLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1111,
      emissiveIntensity: 2.2,
    })
  );
  tailLamp.position.set(0, RAIL_TOP_Y + 1.85, rearZ);
  group.add(lvBoard, tailLamp);

  return {
    group,
    wheelMeshes,
    pantographs,
    headlightMesh,
    headlightSpot,
    headlightCone,
    tailLamp,
    wiperLeft,
    wiperRight,
    doorGlows,
    coachGroups,
    throttleLever,
    brakeLever,
    cabDashboardCanvas,
    cabDashboardCtx,
    cabDashboardTex,
  };
}

export function buildStation3D(station: StationDef, anisotropy: number): {
  group: THREE.Group;
  lampLights: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const lampLights: THREE.Mesh[] = [];
  const platLen = station.zEnd - station.zStart;
  const { map: platMap, bumpMap: platBump } = createPlatformTextures(anisotropy);
  const boardTex = createStationBoardTexture(station.name, station.hindiName, station.code, anisotropy);
  const displayTex = createCoachDisplayTexture(
    station.id === 'ndls' ? '12951' : station.id === 'gzb' ? '22436' : station.id === 'cnb' ? '12418' : '12302',
    station.id === 'pryj' ? 'NDLS' : 'PRYJ',
    anisotropy
  );

  const concreteMat = new THREE.MeshStandardMaterial({
    map: platMap,
    bumpMap: platBump,
    bumpScale: 0.035,
    roughness: 0.86,
    metalness: 0.04,
  });
  const baseWallMat = new THREE.MeshStandardMaterial({ color: 0x5c574f, roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: station.id === 'pryj' ? 0xe2e8f0 : station.id === 'gzb' ? 0x64748b : 0x3b4856,
    roughness: 0.48,
    metalness: 0.42,
  });
  const pillarColor =
    station.id === 'ndls' ? 0x8c2d2d : station.id === 'cnb' ? 0x9c4221 : station.id === 'pryj' ? 0x334155 : 0x1e40af;
  const pillarMat = new THREE.MeshStandardMaterial({ color: pillarColor, roughness: 0.45, metalness: 0.48 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff8d6,
    emissive: 0xffe49c,
    emissiveIntensity: 1.2,
  });

  // Platforms with canopies, benches, water booths, LED displays, yellow nameboards
  for (const pf of station.platforms) {
    const platBase = new THREE.Mesh(new THREE.BoxGeometry(pf.width, 1.08, platLen), baseWallMat);
    platBase.position.set(pf.xCenter, 0.54, station.zCenter);
    platBase.receiveShadow = true;
    group.add(platBase);

    const platTop = new THREE.Mesh(new THREE.BoxGeometry(pf.width + 0.08, 0.14, platLen), concreteMat);
    platTop.position.set(pf.xCenter, 1.12, station.zCenter);
    platTop.receiveShadow = true;
    group.add(platTop);

    // Continuous tactile warning strip and fine platform-edge coping.
    const edgeSide = pf.xCenter < 0 ? 1 : -1;
    const tactileMat = new THREE.MeshStandardMaterial({ color: 0xc69a27, roughness: 0.9 });
    const copingMat = new THREE.MeshStandardMaterial({ color: 0xd7d1c4, roughness: 0.84 });
    const tactile = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.035, platLen - 1.2), tactileMat);
    tactile.position.set(pf.xCenter + edgeSide * (pf.width / 2 - 0.48), 1.215, station.zCenter);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, platLen - 1.2), copingMat);
    coping.position.set(pf.xCenter + edgeSide * (pf.width / 2 - 0.08), 1.22, station.zCenter);
    group.add(tactile, coping);

    // Distinct platform canopy silhouette per station
    const awningLen = platLen * 0.72;
    if (station.id === 'gzb') {
      // Butterfly-wing commuter canopy
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(pf.width * 0.52, 0.16, awningLen), roofMat);
      wingL.position.set(pf.xCenter - pf.width * 0.24, 5.05, station.zCenter);
      wingL.rotation.z = -0.18;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(pf.width * 0.52, 0.16, awningLen), roofMat);
      wingR.position.set(pf.xCenter + pf.width * 0.24, 5.05, station.zCenter);
      wingR.rotation.z = 0.18;
      group.add(wingL, wingR);
    } else if (station.id === 'pryj') {
      // Modern arched Amrit Bharat white steel rib canopy
      const canopy = new THREE.Mesh(createArchedRoofGeo(pf.width * 0.96, awningLen, 0.75), roofMat);
      canopy.position.set(pf.xCenter, 5.1, station.zCenter);
      canopy.castShadow = true;
      group.add(canopy);
    } else {
      // Classic pitched steel-truss train shed canopy (NDLS / CNB)
      const awning = new THREE.Mesh(new THREE.BoxGeometry(pf.width * 0.96, 0.22, awningLen), roofMat);
      awning.position.set(pf.xCenter, 5.25, station.zCenter);
      awning.castShadow = true;
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, awningLen), pillarMat);
      ridge.position.set(pf.xCenter, 5.55, station.zCenter);
      group.add(awning, ridge);
    }

    // Repeated steel cross-members beneath the canopy add a readable
    // station-shed structure instead of a single floating roof slab.
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x46515c, roughness: 0.62, metalness: 0.48 });
    const ribCount = Math.max(4, Math.floor(awningLen / 11));
    for (let rib = 0; rib <= ribCount; rib++) {
      const rz = station.zCenter - awningLen / 2 + (awningLen * rib) / ribCount;
      const crossMember = new THREE.Mesh(new THREE.BoxGeometry(pf.width * 0.94, 0.13, 0.18), ribMat);
      crossMember.position.set(pf.xCenter, 4.72, rz);
      group.add(crossMember);
      if (rib % 2 === 0) {
        const braceL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.09), ribMat);
        braceL.position.set(pf.xCenter - pf.width * 0.38, 4.32, rz);
        const braceR = braceL.clone();
        braceR.position.x = pf.xCenter + pf.width * 0.38;
        group.add(braceL, braceR);
      }
    }

    // Pillars, LED strips, benches, drinking water stalls & departure boards
    const pillarCount = station.isMajor ? 7 : 5;
    for (let i = 0; i < pillarCount; i++) {
      const pz = station.zCenter - awningLen / 2 + 12 + i * ((awningLen - 24) / Math.max(1, pillarCount - 1));
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 4.05, 8), pillarMat);
      pillar.position.set(pf.xCenter, 3.15, pz);
      group.add(pillar);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.34), lampMat);
      lamp.position.set(pf.xCenter, 4.92, pz);
      group.add(lamp);
      lampLights.push(lamp);

      // Slatted teak & cast-iron bench
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.12, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x6c3d22, roughness: 0.78 })
      );
      seat.position.set(pf.xCenter + (i % 2 === 0 ? 1.15 : -1.15), 1.56, pz + 4.5);
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.45, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x6c3d22, roughness: 0.78 })
      );
      back.position.set(pf.xCenter + (i % 2 === 0 ? 1.44 : -1.44), 1.82, pz + 4.5);
      group.add(seat, back);

      // Suspended digital LED train info board near middle
      if (i === Math.floor(pillarCount / 2)) {
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 0.56, 0.14),
          new THREE.MeshBasicMaterial({ map: displayTex })
        );
        led.position.set(pf.xCenter, 4.35, pz + 10);
        group.add(led);
      }
    }

    // Authentic Yellow Indian Railways Nameboards at both ends
    [-platLen / 2 + 16, platLen / 2 - 16].forEach((offset) => {
      const boardGroup = new THREE.Group();
      boardGroup.position.set(pf.xCenter, 1.18, station.zCenter + offset);
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.7, 8), darkSteel);
      postL.position.set(-1.7, 1.35, 0);
      const postR = postL.clone();
      postR.position.x = 1.7;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.42, 0.12),
        new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.44 })
      );
      sign.position.set(0, 2.38, 0);
      boardGroup.add(postL, postR, sign);
      group.add(boardGroup);
    });
  }

  // Foot Over Bridge (FOB)
  const fobWidth = station.isMajor ? 44 : 26;
  const fobDeck = new THREE.Mesh(new THREE.BoxGeometry(fobWidth, 0.45, 4.6), roofMat);
  fobDeck.position.set(0, 7.65, station.zCenter - 32);
  fobDeck.castShadow = true;
  const fobRoof = new THREE.Mesh(
    new THREE.BoxGeometry(fobWidth, 0.22, 5.0),
    station.id === 'pryj' ? new THREE.MeshStandardMaterial({ color: 0x0e4f96, roughness: 0.4 }) : pillarMat
  );
  fobRoof.position.set(0, 10.65, station.zCenter - 32);
  group.add(fobDeck, fobRoof);
  [-fobWidth / 2 + 1.2, fobWidth / 2 - 1.2].forEach((sx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.6, 4.2), baseWallMat);
    leg.position.set(sx, 3.8, station.zCenter - 32);
    group.add(leg);
  });

  // UNIQUE ARCHITECTURAL IDENTITY FOR EACH STATION
  if (station.id === 'ndls') {
    // New Delhi Junction — Lutyens sandstone colonnade + Clock Tower Spire
    const ndlsTex = createBuildingFacadeTexture('#b66a49', '#fde68a', anisotropy, true);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(14, 15, 108),
      new THREE.MeshStandardMaterial({ map: ndlsTex, roughness: 0.78 })
    );
    body.position.set(-29, 7.5, station.zCenter);
    body.castShadow = true;
    // White classical cornice band
    const cornice = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 1.4, 110),
      new THREE.MeshStandardMaterial({ color: 0xe7dfd1, roughness: 0.72 })
    );
    cornice.position.set(-29, 15.2, station.zCenter);
    // Central Clock Tower
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(8, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xc27754, roughness: 0.74 })
    );
    tower.position.set(-29, 21.5, station.zCenter);
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(5.6, 7.5, 4),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.62 })
    );
    spire.position.set(-29, 31.2, station.zCenter);
    spire.rotation.y = Math.PI / 4;
    group.add(body, cornice, tower, spire);
  } else if (station.id === 'gzb') {
    // Ghaziabad Halt — Exposed brick suburban station + booking office
    const gzbTex = createBuildingFacadeTexture('#8c4f3d', '#fde68a', anisotropy, false);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(10, 7.2, 46),
      new THREE.MeshStandardMaterial({ map: gzbTex, roughness: 0.85 })
    );
    body.position.set(-18.5, 3.6, station.zCenter);
    body.castShadow = true;
    group.add(body);
  } else if (station.id === 'cnb') {
    // Kanpur Central — Iconic Indo-Saracenic cream & terracotta with domed chhatris!
    const cnbTex = createBuildingFacadeTexture('#e6dcc8', '#fde68a', anisotropy, true);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(15, 13.5, 114),
      new THREE.MeshStandardMaterial({ map: cnbTex, roughness: 0.75 })
    );
    body.position.set(-29, 6.75, station.zCenter);
    body.castShadow = true;
    group.add(body);

    const terraMat = new THREE.MeshStandardMaterial({ color: 0x9c4221, roughness: 0.68 });
    [-38, 0, 38].forEach((dz) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 3.8, 8), terraMat);
      drum.position.set(-29, 15.4, station.zCenter + dz);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(4.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xf1e8d6, roughness: 0.62 })
      );
      dome.position.set(-29, 17.3, station.zCenter + dz);
      group.add(drum, dome);
    });
  } else {
    // Prayagraj Junction — Modern Amrit Bharat glass & white steel concourse + buffer stops
    const glassBody = new THREE.Mesh(
      new THREE.BoxGeometry(14, 13, 98),
      new THREE.MeshPhysicalMaterial({ color: 0x1e3a5f, roughness: 0.14, metalness: 0.4, transparent: true, opacity: 0.88 })
    );
    glassBody.position.set(-29, 6.5, station.zCenter);
    const concourseRoof = new THREE.Mesh(
      createArchedRoofGeo(18, 104, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.45 })
    );
    concourseRoof.position.set(-29, 13, station.zCenter);
    const saffronBand = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.85, 100),
      new THREE.MeshStandardMaterial({ color: 0xc2611b, roughness: 0.45 })
    );
    saffronBand.position.set(-29, 12.6, station.zCenter);
    group.add(glassBody, concourseRoof, saffronBand);
  }

  // Elevated Station Master Control Tower + Water Tank for Major Stations
  if (station.isMajor) {
    const towerShaft = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 11.8, 5.2),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.72 })
    );
    towerShaft.position.set(24.5, 5.9, station.zCenter + 68);
    const towerCab = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 3.6, 7.6),
      new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.82 })
    );
    towerCab.position.set(24.5, 13.4, station.zCenter + 68);
    const towerRoof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.5, 8.8), roofMat);
    towerRoof.position.set(24.5, 15.45, station.zCenter + 68);
    group.add(towerShaft, towerCab, towerRoof);

    // Concrete Overhead Water Tank
    const tankLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 2.3, 12.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x8f969e, roughness: 0.88 })
    );
    tankLeg.position.set(29, 6.25, station.zCenter - 85);
    const tankTop = new THREE.Mesh(
      new THREE.CylinderGeometry(4.7, 3.8, 4.4, 16),
      new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.78 })
    );
    tankTop.position.set(29, 14.3, station.zCenter - 85);
    group.add(tankLeg, tankTop);
  }

  // Locomotive Shed (arched maintenance bays)
  if (station.hasLocoShed) {
    const shed = new THREE.Mesh(
      new THREE.BoxGeometry(17, 8.5, 52),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.38 })
    );
    shed.position.set(-36, 4.25, station.zEnd + 92);
    shed.castShadow = true;
    const shedRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(8.6, 8.6, 52.4, 14, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.58 })
    );
    shedRoof.rotation.z = Math.PI / 2;
    shedRoof.rotation.y = Math.PI / 2;
    shedRoof.position.set(-36, 8.5, station.zEnd + 92);
    group.add(shed, shedRoof);
  }

  return { group, lampLights };
}

export function buildSignalPost(signal: SignalState): SignalVisualHandle {
  const group = new THREE.Group();
  const xPos = signal.trackLine === 'UP_MAIN' ? -5.15 : 5.15;
  group.position.set(xPos, 0, signal.z);
  if (signal.direction === -1) group.rotation.y = Math.PI;

  // Concrete foundation plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.55, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 })
  );
  plinth.position.y = 0.275;
  group.add(plinth);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 10), weatheredIron);
  pole.position.y = 2.7;
  group.add(pole);

  // Number plate & black-white striped mast band
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.72, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 })
  );
  band.position.set(0, 3.2, -0.15);
  group.add(band);

  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 2.05, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.45 })
  );
  housing.position.set(0, 5.2, 0);
  group.add(housing);

  const makeLens = (color: number) =>
    new THREE.Mesh(new THREE.CircleGeometry(0.19, 14), new THREE.MeshBasicMaterial({ color }));

  const yellowTopLens = makeLens(0x332b00);
  yellowTopLens.position.set(0, 5.84, -0.22);
  yellowTopLens.rotation.y = Math.PI;

  const greenLens = makeLens(0x052e16);
  greenLens.position.set(0, 5.41, -0.22);
  greenLens.rotation.y = Math.PI;

  const yellowBotLens = makeLens(0x332b00);
  yellowBotLens.position.set(0, 4.98, -0.22);
  yellowBotLens.rotation.y = Math.PI;

  const redLens = makeLens(0xef4444);
  redLens.position.set(0, 4.55, -0.22);
  redLens.rotation.y = Math.PI;

  group.add(yellowTopLens, greenLens, yellowBotLens, redLens);

  return { group, redLens, yellowTopLens, yellowBotLens, greenLens, state: signal };
}

export function buildGangaBridge(): THREE.Group {
  const group = new THREE.Group();
  const len = BRIDGE_END_Z - BRIDGE_START_Z;
  const centerZ = (BRIDGE_START_Z + BRIDGE_END_Z) / 2;

  // Wide silt-blue Ganga River plane
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1100, len - 22),
    new THREE.MeshStandardMaterial({
      color: 0x204d63,
      roughness: 0.14,
      metalness: 0.62,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -5.2, centerZ);
  group.add(water);

  // Sandy riverbanks on both sides
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xa69478, roughness: 0.95 });
  [BRIDGE_START_Z + 12, BRIDGE_END_Z - 12].forEach((sz) => {
    const bank = new THREE.Mesh(new THREE.BoxGeometry(1100, 1.4, 28), sandMat);
    bank.position.set(0, -4.4, sz);
    group.add(bank);
  });

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x525d68, roughness: 0.48, metalness: 0.68 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x3f4b56, roughness: 0.52, metalness: 0.72 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8d8981, roughness: 0.9 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.92, len), steelMat);
  deck.position.set(0, -0.45, centerZ);
  deck.receiveShadow = true;
  group.add(deck);

  // Concrete abutment wing walls at both approaches
  [BRIDGE_START_Z, BRIDGE_END_Z].forEach((az) => {
    const abut = new THREE.Mesh(new THREE.BoxGeometry(15.5, 6.2, 6), concreteMat);
    abut.position.set(0, -2.5, az);
    group.add(abut);
  });

  const spans = 8;
  const spanLen = len / spans;
  for (let i = 0; i <= spans; i++) {
    const pz = BRIDGE_START_Z + i * spanLen;
    if (i > 0 && i < spans) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.3, 7.2, 12), concreteMat);
      pier.position.set(0, -3.9, pz);
      group.add(pier);
    }

    [-5.6, 5.6].forEach((tx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.48, 8.1, 0.48), trussMat);
      post.position.set(tx, 4.0, pz);
      group.add(post);

      if (i < spans) {
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, spanLen), trussMat);
        topBeam.position.set(tx, 7.85, pz + spanLen / 2);
        group.add(topBeam);

        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.2, 0.32), trussMat);
        diag.position.set(tx, 4.0, pz + spanLen / 2);
        diag.rotation.x = i % 2 === 0 ? 0.68 : -0.68;
        group.add(diag);
      }
    });

    const cross = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.44, 0.48), trussMat);
    cross.position.set(0, 7.85, pz);
    group.add(cross);
  }

  return group;
}

export function buildVindhyaTunnel(): THREE.Group {
  const group = new THREE.Group();
  const len = TUNNEL_END_Z - TUNNEL_START_Z;
  const centerZ = (TUNNEL_START_Z + TUNNEL_END_Z) / 2;

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x67584a, roughness: 0.96 });
  const strataMat = new THREE.MeshStandardMaterial({ color: 0x565e3d, roughness: 0.95 });
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.92, side: THREE.BackSide });
  const portalMat = new THREE.MeshStandardMaterial({ color: 0x8f8c84, roughness: 0.86 });

  // Sculpted rounded hillside spurs and rocky strata cap clearing the bore
  const spurL = new THREE.Mesh(new THREE.DodecahedronGeometry(26, 1), rockMat);
  spurL.scale.set(2.2, 0.95, 3.6);
  spurL.position.set(-48, 12, centerZ);
  const spurR = spurL.clone();
  spurR.position.x = 48;
  group.add(spurL, spurR);

  const ridgePositions: Array<[number, number, number, number, number, number]> = [
    [0, 14.5, centerZ - len * 0.28, 34, 11, 56],
    [0, 16.5, centerZ, 38, 13, 72],
    [0, 14.0, centerZ + len * 0.28, 34, 10.5, 56],
  ];
  ridgePositions.forEach(([rx, ry, rz, sx, sy, sz], idx) => {
    const mound = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1, 1),
      idx === 1 ? strataMat : rockMat
    );
    mound.scale.set(sx, sy, sz);
    mound.position.set(rx, ry, rz);
    group.add(mound);
  });

  // Solid concrete headwall deck spanning just above the bore arch so sky never leaks inside
  const deck = new THREE.Mesh(new THREE.BoxGeometry(26, 2.2, len), rockMat);
  deck.position.set(0, 10.2, centerZ);
  group.add(deck);

  // Dark inner tunnel bore with sodium-amber safety wall lights
  const bore = new THREE.Mesh(new THREE.BoxGeometry(14.5, 8.6, len + 0.5), innerMat);
  bore.position.set(0, 4.3, centerZ);
  group.add(bore);

  const amberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  for (let lz = TUNNEL_START_Z + 18; lz < TUNNEL_END_Z - 12; lz += 34) {
    [-6.9, 6.9].forEach((lx) => {
      const sLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.55), amberMat);
      sLight.position.set(lx, 4.4, lz);
      group.add(sLight);
    });
  }

  // Extruded TRUE arched concrete tunnel portals
  const archShape = new THREE.Shape();
  archShape.moveTo(-11, 0);
  archShape.lineTo(11, 0);
  archShape.lineTo(11, 12);
  archShape.lineTo(-11, 12);
  archShape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-7.2, 0);
  hole.lineTo(-7.2, 5.2);
  hole.absarc(0, 5.2, 7.2, Math.PI, 0, true);
  hole.lineTo(7.2, 0);
  hole.closePath();
  archShape.holes.push(hole);

  const portalGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 2.6,
    bevelEnabled: true,
    bevelThickness: 0.15,
    bevelSize: 0.15,
    bevelSegments: 2,
  });
  portalGeo.translate(0, 0, -1.3);

  [TUNNEL_START_Z, TUNNEL_END_Z].forEach((pz) => {
    const portal = new THREE.Mesh(portalGeo, portalMat);
    portal.position.set(0, 0, pz);
    group.add(portal);
  });

  return group;
}
