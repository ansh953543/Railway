import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraMode,
  SimulationSnapshot,
  TrainEntity,
} from '../types/railway';
import {
  BRIDGE_END_Z,
  BRIDGE_START_Z,
  CORRIDOR_LENGTH,
  DN_LOOP_X,
  DN_MAIN_X,
  getStationById,
  getTrackX,
  RAIL_TOP_Y,
  STATIONS,
  TUNNEL_END_Z,
  TUNNEL_START_Z,
  UP_LOOP_X,
  UP_MAIN_X,
} from '../simulation/worldNetwork';
import {
  buildGangaBridge,
  buildLocomotiveAndTrain,
  buildSignalPost,
  buildStation3D,
  buildVindhyaTunnel,
  SignalVisualHandle,
  TrainVisualHandle,
} from './modelBuilders';
import {
  createBallastTextures,
  createBuildingFacadeTexture,
  createGrassTerrainTexture,
  drawCabDashboard,
} from './proceduralTextures';

const _camTarget = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _currentLook = new THREE.Vector3();

function disposeObjectResources(root: THREE.Object3D) {
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material || disposedMaterials.has(material)) continue;
      disposedMaterials.add(material);

      // Train-specific side and cab textures are GPU resources too. Dispose
      // them explicitly when a train model is replaced or the scene closes.
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && (value as THREE.Texture).isTexture) {
          const texture = value as THREE.Texture;
          if (!disposedTextures.has(texture)) {
            disposedTextures.add(texture);
            texture.dispose();
          }
        }
      }
      material.dispose();
    }
  });
}

interface TurnoutVisualHandle {
  stationId: string;
  loopTrack: 'UP_LOOP' | 'DN_LOOP';
  direction: 1 | -1;
  entry: boolean;
  group: THREE.Group;
  divergeYaw: number;
  currentYaw: number;
}

export class RailwaySceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private lastMobileFrameTime = 0;
  private maxAniso: number;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private skyMat!: THREE.ShaderMaterial;
  private skyMesh!: THREE.Mesh;

  private trainHandles = new Map<string, TrainVisualHandle>();
  private signalHandles: SignalVisualHandle[] = [];
  private turnoutHandles: TurnoutVisualHandle[] = [];
  private stationLampMeshes: THREE.Mesh[] = [];
  private passengerInstanced!: THREE.InstancedMesh;
  private passengerSeeds: { x: number; z: number; baseY: number; phase: number; speed: number }[] = [];
  private rainPoints!: THREE.Points;
  private rainGeo!: THREE.BufferGeometry;

  private cameraMode: CameraMode = 'chase';
  private focusTrainId = 't-12951';
  private focusStationId = 'ndls';

  // Pointer orbit offset for free camera look on desktop + Android touch
  private orbitYaw = 0.25;
  private orbitPitch = 0.26;
  private orbitDist = 30;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private onTickCallback: (dt: number) => SimulationSnapshot;
  private elapsed = 0;
  private dummyObj = new THREE.Object3D();

  constructor(
    container: HTMLElement,
    initialSnapshot: SimulationSnapshot,
    onTick: (dt: number) => SimulationSnapshot
  ) {
    this.container = container;
    this.onTickCallback = onTick;
    this.isMobile = window.matchMedia('(max-width: 768px)').matches || navigator.maxTouchPoints > 0;

    // Detect software WebGL via GPU renderer string
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, this.isMobile ? 1.25 : 1.75)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const rect = container.getBoundingClientRect();
    const w = Math.max(320, rect.width || window.innerWidth);
    const h = Math.max(240, rect.height || window.innerHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fb8cc);
    this.fog = new THREE.FogExp2(0x9fb8cc, 0.00125);
    this.scene.fog = this.fog;

    // Atmospheric gradient sky dome (zenith blue -> warm Indian horizon haze)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x386fa4) },
        horizonColor: { value: new THREE.Color(0xcbd5df) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          float t = pow(clamp(h, 0.0, 1.0), 0.55);
          gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 14), this.skyMat);
    this.scene.add(this.skyMesh);

    // Studio RoomEnvironment reflection for metallic locomotives & glass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.25, 1800);
    this.camera.position.set(-16, 12, 565);

    // Balanced warm/cool outdoor daylight rig
    this.hemiLight = new THREE.HemisphereLight(0xb9dcf8, 0x5c5346, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.95);
    this.sunLight.position.set(110, 140, 80);
    this.sunLight.castShadow = !this.isSoftwareGl && !this.isMobile;
    this.sunLight.shadow.mapSize.set(this.isMobile ? 512 : 1024, this.isMobile ? 512 : 1024);
    this.sunLight.shadow.camera.left = -90;
    this.sunLight.shadow.camera.right = 90;
    this.sunLight.shadow.camera.top = 90;
    this.sunLight.shadow.camera.bottom = -90;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build entire 3D Indian Railways corridor
    this.buildTerrainAndTracks();
    this.buildInfrastructure(initialSnapshot);
    this.buildEnvironmentProps();
    this.buildPassengers();
    this.buildRainSystem();
    this.buildTrains(initialSnapshot.trains);

    // Pre-warm shaders once on real GPUs
    if (!this.isSoftwareGl && !this.isMobile) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.attachEvents();
    this.updateCamera(initialSnapshot, 1, true);
    this.loop();
  }

  private buildTerrainAndTracks() {
    const grassTex = createGrassTerrainTexture(this.maxAniso);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, CORRIDOR_LENGTH + 1800),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.96, metalness: 0.01 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, CORRIDOR_LENGTH / 2);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Parallel Indian rural asphalt highway beside the corridor
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.9 });
    const highway = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.08, CORRIDOR_LENGTH + 400), roadMat);
    highway.position.set(62, 0.02, CORRIDOR_LENGTH / 2);
    highway.receiveShadow = true;
    this.scene.add(highway);

    // Road shoulders and broken centre markings give the parallel highway a
    // believable scale reference without adding expensive individual meshes.
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x8b887e, roughness: 0.96 });
    [-4.55, 4.55].forEach((x) => {
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, CORRIDOR_LENGTH + 400), shoulderMat);
      shoulder.position.set(62 + x, 0.075, CORRIDOR_LENGTH / 2);
      this.scene.add(shoulder);
    });
    const roadMarkMat = new THREE.MeshBasicMaterial({ color: 0xd7d2bd });
    const roadMarks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.025, 5.5), roadMarkMat, Math.ceil((CORRIDOR_LENGTH + 300) / 18));
    let roadMarkIndex = 0;
    for (let z = -120; z < CORRIDOR_LENGTH + 180; z += 18) {
      this.dummyObj.position.set(62, 0.075, z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      roadMarks.setMatrixAt(roadMarkIndex++, this.dummyObj.matrix);
    }
    roadMarks.count = roadMarkIndex;
    roadMarks.instanceMatrix.needsUpdate = true;
    roadMarks.computeBoundingSphere();
    this.scene.add(roadMarks);

    const { map: ballastMap, bumpMap: ballastBump } = createBallastTextures(this.maxAniso);
    const ballastMat = new THREE.MeshStandardMaterial({
      map: ballastMap,
      bumpMap: ballastBump,
      bumpScale: 0.05,
      roughness: 0.95,
    });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.32, metalness: 0.88 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x5c564e, roughness: 0.9 });

    // Main line granite ballast bed (excluding Ganga River bridge void)
    const addBallastSpan = (zStart: number, zEnd: number, x: number, width: number) => {
      const len = zEnd - zStart;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(width, 0.28, len), ballastMat);
      bed.position.set(x, 0.08, (zStart + zEnd) / 2);
      bed.receiveShadow = true;
      this.scene.add(bed);
    };

    addBallastSpan(0, BRIDGE_START_Z, 0, 10.6);
    addBallastSpan(BRIDGE_END_Z, CORRIDOR_LENGTH, 0, 10.6);

    // Dual rails helper
    const addRails = (xCenter: number, zStart: number, zEnd: number) => {
      const len = zEnd - zStart;
      [-0.84, 0.84].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, len), railMat);
        rail.position.set(xCenter + rx, RAIL_TOP_Y - 0.08, (zStart + zEnd) / 2);
        this.scene.add(rail);
      });
    };

    addRails(UP_MAIN_X, 0, CORRIDOR_LENGTH);
    addRails(DN_MAIN_X, 0, CORRIDOR_LENGTH);

    // Loop tracks & angled turnout crossovers connecting loops to main lines
    const addTurnoutRails = (xMain: number, xLoop: number, zStart: number, zEnd: number) => {
      const dx = xLoop - xMain;
      const dz = zEnd - zStart;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const midX = (xMain + xLoop) / 2;
      const midZ = (zStart + zEnd) / 2;
      [-0.84, 0.84].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, len), railMat);
        rail.position.set(midX + rx * Math.cos(yaw), RAIL_TOP_Y - 0.08, midZ - rx * Math.sin(yaw));
        rail.rotation.y = yaw;
        this.scene.add(rail);
      });
    };

    const addTurnoutBladeSet = (
      stationId: string,
      loopTrack: 'UP_LOOP' | 'DN_LOOP',
      direction: 1 | -1,
      entry: boolean,
      fromX: number,
      toX: number,
      travelStartZ: number
    ) => {
      const bladeLength = 16;
      const group = new THREE.Group();
      group.position.set(fromX, RAIL_TOP_Y - 0.015, travelStartZ + direction * 3);
      [-0.84, 0.84].forEach((railOffset) => {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, bladeLength), railMat);
        blade.position.set(railOffset, 0, direction * bladeLength / 2);
        blade.castShadow = false;
        group.add(blade);
      });
      const dx = toX - fromX;
      const divergeYaw = direction === 1
        ? Math.atan2(dx, 52)
        : -Math.atan2(dx, 52);
      this.scene.add(group);
      this.turnoutHandles.push({
        stationId, loopTrack, direction, entry, group, divergeYaw, currentYaw: 0,
      });
    };

    for (const st of STATIONS) {
      if (st.platforms.some((p) => p.trackLine === 'UP_LOOP')) {
        addBallastSpan(st.zStart - 70, st.zEnd + 70, UP_LOOP_X, 4.2);
        addRails(UP_LOOP_X, st.zStart - 12, st.zEnd + 12);
        addTurnoutRails(UP_MAIN_X, UP_LOOP_X, st.zStart - 62, st.zStart - 10);
        addTurnoutRails(UP_LOOP_X, UP_MAIN_X, st.zEnd + 10, st.zEnd + 62);
        addTurnoutBladeSet(st.id, 'UP_LOOP', 1, true, UP_MAIN_X, UP_LOOP_X, st.zStart - 62);
        addTurnoutBladeSet(st.id, 'UP_LOOP', 1, false, UP_LOOP_X, UP_MAIN_X, st.zEnd + 10);
      }
      if (st.platforms.some((p) => p.trackLine === 'DN_LOOP')) {
        addBallastSpan(st.zStart - 70, st.zEnd + 70, DN_LOOP_X, 4.2);
        addRails(DN_LOOP_X, st.zStart - 12, st.zEnd + 12);
        addTurnoutRails(DN_MAIN_X, DN_LOOP_X, st.zStart - 62, st.zStart - 10);
        addTurnoutRails(DN_LOOP_X, DN_MAIN_X, st.zEnd + 10, st.zEnd + 62);
        addTurnoutBladeSet(st.id, 'DN_LOOP', -1, true, DN_MAIN_X, DN_LOOP_X, st.zEnd + 62);
        addTurnoutBladeSet(st.id, 'DN_LOOP', -1, false, DN_LOOP_X, DN_MAIN_X, st.zStart - 10);
      }
    }

    // Instanced concrete sleepers along UP & DN main tracks
    const sleeperSpacing = 1.65;
    const countPerTrack = Math.floor(CORRIDOR_LENGTH / sleeperSpacing);
    const sleeperGeo = new THREE.BoxGeometry(2.65, 0.12, 0.28);
    const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, countPerTrack * 2);
    let idx = 0;
    for (let i = 0; i < countPerTrack; i++) {
      const z = i * sleeperSpacing;
      this.dummyObj.position.set(UP_MAIN_X, 0.23, z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      sleepers.setMatrixAt(idx++, this.dummyObj.matrix);

      this.dummyObj.position.set(DN_MAIN_X, 0.23, z);
      this.dummyObj.updateMatrix();
      sleepers.setMatrixAt(idx++, this.dummyObj.matrix);
    }
    sleepers.instanceMatrix.needsUpdate = true;
    sleepers.computeBoundingSphere();
    this.scene.add(sleepers);

    // Overhead Electrification (OHE) Catenary Portals (Instanced masts + crossbars)
    const oheSpacing = 55;
    const ohePositions: number[] = [];
    for (let z = 60; z < CORRIDOR_LENGTH - 60; z += oheSpacing) {
      if (z > TUNNEL_START_Z - 10 && z < TUNNEL_END_Z + 10) continue;
      if (z > BRIDGE_START_Z && z < BRIDGE_END_Z) continue;
      ohePositions.push(z);
    }

    const mastMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.72 });
    const mastGeo = new THREE.BoxGeometry(0.24, 7.6, 0.24);
    const masts = new THREE.InstancedMesh(mastGeo, mastMat, ohePositions.length * 2);
    const crossGeo = new THREE.BoxGeometry(10.8, 0.22, 0.22);
    const crosses = new THREE.InstancedMesh(crossGeo, mastMat, ohePositions.length);

    ohePositions.forEach((z, i) => {
      this.dummyObj.position.set(-5.2, 3.8, z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      masts.setMatrixAt(i * 2, this.dummyObj.matrix);

      this.dummyObj.position.set(5.2, 3.8, z);
      this.dummyObj.updateMatrix();
      masts.setMatrixAt(i * 2 + 1, this.dummyObj.matrix);

      this.dummyObj.position.set(0, 6.95, z);
      this.dummyObj.updateMatrix();
      crosses.setMatrixAt(i, this.dummyObj.matrix);
    });
    masts.instanceMatrix.needsUpdate = true;
    crosses.instanceMatrix.needsUpdate = true;
    masts.computeBoundingSphere();
    crosses.computeBoundingSphere();
    this.scene.add(masts, crosses);

    // Contact wires above both main lines
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    [UP_MAIN_X, DN_MAIN_X].forEach((wx) => {
      const wire = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, CORRIDOR_LENGTH), wireMat);
      wire.position.set(wx, 5.55, CORRIDOR_LENGTH / 2);
      this.scene.add(wire);
    });
  }

  private buildInfrastructure(snapshot: SimulationSnapshot) {
    // Stations
    for (const st of STATIONS) {
      const { group, lampLights } = buildStation3D(st, this.maxAniso);
      this.scene.add(group);
      this.stationLampMeshes.push(...lampLights);
    }

    // River Ganga Steel Truss Bridge
    this.scene.add(buildGangaBridge());

    // Vindhya Rock Tunnel
    this.scene.add(buildVindhyaTunnel());

    // Signals linked to live simulation state
    for (const sig of snapshot.signals) {
      const handle = buildSignalPost(sig);
      this.scene.add(handle.group);
      this.signalHandles.push(handle);
    }
  }

  private buildEnvironmentProps() {
    // Subtle muted natural foliage (varied olive/neem/banyan tones)
    const treeCount = 290;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 4.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3a2e, roughness: 0.92 });
    const canopyGeo = new THREE.SphereGeometry(1, 14, 10);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x4c6b3b, roughness: 0.92 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    // Three overlapping foliage crowns replace the single repeated lollipop
    // canopy. Instancing keeps the richer silhouette inexpensive on phones.
    const canopyClumpsPerTree = 3;
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount * canopyClumpsPerTree);

    let placed = 0;
    const colorTmp = new THREE.Color();
    for (let i = 0; i < 650 && placed < treeCount; i++) {
      const side = Math.random() > 0.5 ? 1 : -1;
      const x = side * (42 + Math.random() * 235);
      if (Math.abs(x - 62) < 9) continue; // Keep parallel highway clear
      const z = 80 + Math.random() * (CORRIDOR_LENGTH - 160);
      if (z > BRIDGE_START_Z - 45 && z < BRIDGE_END_Z + 45) continue;
      if (z > TUNNEL_START_Z - 35 && z < TUNNEL_END_Z + 35) continue;

      const s = 0.72 + Math.random() * 0.78;
      this.dummyObj.position.set(x, 2.0 * s, z);
      this.dummyObj.scale.set(s * 0.9, s * (0.9 + Math.random() * 0.3), s * 0.9);
      this.dummyObj.rotation.set(0, Math.random() * Math.PI, 0);
      this.dummyObj.updateMatrix();
      trunks.setMatrixAt(placed, this.dummyObj.matrix);

      for (let crown = 0; crown < canopyClumpsPerTree; crown += 1) {
        const angle = (crown / canopyClumpsPerTree) * Math.PI * 2 + Math.random() * 0.45;
        const radius = 0.52 + Math.random() * 0.28;
        const crownScale = s * (0.92 + Math.random() * 0.34);
        this.dummyObj.position.set(
          x + Math.cos(angle) * radius * s,
          4.85 * s + (crown === 1 ? 0.5 * s : 0),
          z + Math.sin(angle) * radius * s
        );
        this.dummyObj.scale.set(
          crownScale * (1.15 + Math.random() * 0.25),
          crownScale * (0.92 + Math.random() * 0.22),
          crownScale * (1.12 + Math.random() * 0.24)
        );
        this.dummyObj.rotation.set(0, angle, 0);
        this.dummyObj.updateMatrix();
        const canopyIndex = placed * canopyClumpsPerTree + crown;
        canopies.setMatrixAt(canopyIndex, this.dummyObj.matrix);
        colorTmp.setHSL(
          0.235 + (Math.random() - 0.5) * 0.075,
          0.28 + Math.random() * 0.16,
          0.22 + Math.random() * 0.15
        );
        canopies.setColorAt(canopyIndex, colorTmp);
      }
      placed++;
    }
    trunks.count = placed;
    canopies.count = placed * canopyClumpsPerTree;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.scene.add(trunks, canopies);

    // Distant low Aravalli/Vindhya horizon hills for grounded depth
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x6b7059, roughness: 0.98 });
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(160 + (i % 4) * 45, 38 + (i % 3) * 18, 9),
        hillMat
      );
      hill.position.set(side * (480 + (i % 3) * 120), 16, 200 + i * 280);
      this.scene.add(hill);
    }

    // Trackside Kilometer Marker Posts every 300m
    const kmMat = new THREE.MeshStandardMaterial({ color: 0xe5b81a, roughness: 0.65 });
    for (let z = 300; z < CORRIDOR_LENGTH - 200; z += 300) {
      if (z > BRIDGE_START_Z && z < BRIDGE_END_Z) continue;
      if (z > TUNNEL_START_Z && z < TUNNEL_END_Z) continue;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.4, 0.12), kmMat);
      post.position.set(-6.4, 0.7, z);
      this.scene.add(post);
    }

    // Architectural city skylines & Railway Colonies (restrained muted plaster tones)
    const cityTexA = createBuildingFacadeTexture('#b8b0a4', '#f6d88c', this.maxAniso, false);
    const cityTexB = createBuildingFacadeTexture('#c8bfb2', '#fcdca1', this.maxAniso, true);
    const cityMatA = new THREE.MeshStandardMaterial({ map: cityTexA, roughness: 0.84 });
    const cityMatB = new THREE.MeshStandardMaterial({ map: cityTexB, roughness: 0.86 });

    // Indian railway-colony roof details: shared instanced water tanks add
    // recognizable rooftop silhouettes without spawning dozens of draw calls.
    const roofTankGeo = new THREE.CylinderGeometry(0.9, 0.96, 1.35, 12);
    const roofTankMat = new THREE.MeshStandardMaterial({
      color: 0x65736d,
      roughness: 0.72,
      metalness: 0.18,
    });
    const roofTanks = new THREE.InstancedMesh(roofTankGeo, roofTankMat, 120);
    let roofTankIndex = 0;

    STATIONS.forEach((st) => {
      const buildingCount = st.isMajor ? 22 : 6;
      for (let i = 0; i < buildingCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const dist = side === 1 ? 82 + Math.random() * 110 : 54 + Math.random() * 105;
        const bz = st.zCenter + (Math.random() - 0.5) * 340;
        const bw = 10 + Math.random() * 16;
        const bd = 10 + Math.random() * 16;
        const bh = st.isMajor ? 9 + Math.random() * 24 : 5 + Math.random() * 8;
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, bd),
          i % 2 === 0 ? cityMatA : cityMatB
        );
        bldg.position.set(side * dist, bh / 2, bz);
        this.scene.add(bldg);

        if (roofTankIndex < roofTanks.count && Math.random() > 0.32) {
          this.dummyObj.position.set(
            side * dist + (Math.random() - 0.5) * bw * 0.34,
            bh + 0.72,
            bz + (Math.random() - 0.5) * bd * 0.34
          );
          this.dummyObj.rotation.set(0, Math.random() * Math.PI, 0);
          const tankScale = 0.72 + Math.random() * 0.42;
          this.dummyObj.scale.set(tankScale, tankScale, tankScale);
          this.dummyObj.updateMatrix();
          roofTanks.setMatrixAt(roofTankIndex++, this.dummyObj.matrix);
        }
      }
    });

    roofTanks.count = roofTankIndex;
    roofTanks.instanceMatrix.needsUpdate = true;
    roofTanks.computeBoundingSphere();
    this.scene.add(roofTanks);
  }

  private buildPassengers() {
    const count = 160;
    const geo = new THREE.CapsuleGeometry(0.24, 0.95, 4, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    this.passengerInstanced = new THREE.InstancedMesh(geo, mat, count);

    const palette = [0x0ea5e9, 0xf97316, 0x10b981, 0xe11d48, 0xfacc15, 0x6366f1, 0xe2e8f0];
    const col = new THREE.Color();

    let idx = 0;
    for (const st of STATIONS) {
      for (const pf of st.platforms) {
        const perPlat = st.isMajor ? 14 : 10;
        for (let i = 0; i < perPlat && idx < count; i++) {
          const x = pf.xCenter + (Math.random() - 0.5) * (pf.width - 1.6);
          const z = st.zCenter + (Math.random() - 0.5) * ((st.zEnd - st.zStart) * 0.72);
          this.passengerSeeds.push({
            x,
            z,
            baseY: 1.9,
            phase: Math.random() * Math.PI * 2,
            speed: 0.4 + Math.random() * 0.8,
          });
          col.setHex(palette[idx % palette.length]);
          this.passengerInstanced.setColorAt(idx, col);
          idx++;
        }
      }
    }
    this.passengerInstanced.count = idx;
    if (this.passengerInstanced.instanceColor) this.passengerInstanced.instanceColor.needsUpdate = true;
    this.passengerInstanced.frustumCulled = false;
    this.scene.add(this.passengerInstanced);
  }

  private buildRainSystem() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 45;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.35,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(this.rainGeo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  private buildTrains(trains: TrainEntity[]) {
    for (const t of trains) {
      const handle = buildLocomotiveAndTrain(
        t.locoModel,
        t.number,
        t.coachStyle,
        t.coachCount,
        t.id === 't-12951',
        this.maxAniso
      );
      this.scene.add(handle.group);
      this.trainHandles.set(t.id, handle);
    }
  }

  public setCameraMode(mode: CameraMode, focusTrainId?: string, focusStationId?: string) {
    this.cameraMode = mode;
    if (focusTrainId) this.focusTrainId = focusTrainId;
    if (focusStationId) this.focusStationId = focusStationId;
  }

  public rebuildTrain(train: TrainEntity) {
    const existing = this.trainHandles.get(train.id);
    if (existing) {
      this.scene.remove(existing.group);
      disposeObjectResources(existing.group);
    }
    const handle = buildLocomotiveAndTrain(
      train.locoModel,
      train.number,
      train.coachStyle,
      train.coachCount,
      train.id === this.focusTrainId,
      this.maxAniso
    );
    this.scene.add(handle.group);
    this.trainHandles.set(train.id, handle);
  }

  private attachEvents() {
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';

    const onPointerDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.orbitYaw -= dx * 0.006;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.005, 0.06, 1.32);
    };
    const onPointerUp = () => {
      this.isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.04, 12, 160);
    };
    const onResize = () => {
      if (this.disposed) return;
      const rect = this.container.getBoundingClientRect();
      const w = Math.max(320, rect.width || window.innerWidth);
      const h = Math.max(240, rect.height || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    const onVisibilityChange = () => {
      if (!document.hidden && !this.disposed && this.frameId === 0) {
        this.clock.start();
        this.lastMobileFrameTime = 0;
        this.frameId = requestAnimationFrame(this.loop);
      }
    };

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);

    this.cleanupEvents = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private cleanupEvents: () => void = () => {};

  private syncEnvironment(snap: SimulationSnapshot, dt: number) {
    // Day/night sky calculation (0..1440 min -> sun elevation)
    const hour = snap.simTimeMinutes / 60;
    const sunAngle = ((hour - 6) / 12) * Math.PI; // 0 at 6am, PI/2 at noon, PI at 6pm
    const daylight = THREE.MathUtils.clamp(Math.sin(sunAngle) * 1.25 + 0.15, 0, 1);

    const skyColor = new THREE.Color();
    const zenithColor = new THREE.Color();
    if (snap.weather === 'storm') {
      skyColor.setHex(0x283442).lerp(new THREE.Color(0x09101a), 1 - daylight);
      zenithColor.setHex(0x1b2430).lerp(new THREE.Color(0x060a12), 1 - daylight);
    } else if (snap.weather === 'fog') {
      skyColor.setHex(0xb4bec7).lerp(new THREE.Color(0x1c242e), 1 - daylight);
      zenithColor.setHex(0x95a3b0).lerp(new THREE.Color(0x10161e), 1 - daylight);
    } else if (snap.weather === 'rain') {
      skyColor.setHex(0x637180).lerp(new THREE.Color(0x0c131d), 1 - daylight);
      zenithColor.setHex(0x3f4c5c).lerp(new THREE.Color(0x070c14), 1 - daylight);
    } else if (daylight < 0.38 && daylight > 0.05) {
      // Golden Indian dawn/dusk horizon
      skyColor.setHex(0x0d1522).lerp(new THREE.Color(0xdc935b), daylight / 0.38);
      zenithColor.setHex(0x09101b).lerp(new THREE.Color(0x365278), daylight / 0.38);
    } else {
      skyColor.setHex(0x0b121e).lerp(new THREE.Color(0xc8d4de), daylight);
      zenithColor.setHex(0x070b14).lerp(new THREE.Color(0x346ca0), daylight);
    }

    this.scene.background = skyColor;
    this.fog.color.copy(skyColor);
    this.skyMat.uniforms.horizonColor.value.copy(skyColor);
    this.skyMat.uniforms.topColor.value.copy(zenithColor);
    this.skyMesh.position.set(this.camera.position.x, 0, this.camera.position.z);
    const targetDensity =
      snap.weather === 'fog' ? 0.0068 : snap.weather === 'storm' ? 0.0038 : snap.weather === 'rain' ? 0.0024 : 0.0011;
    this.fog.density = THREE.MathUtils.damp(this.fog.density, targetDensity, 2, dt);

    this.sunLight.intensity = 0.28 + daylight * 1.75;
    this.sunLight.color.setHex(daylight < 0.4 ? 0xffb36b : 0xfff3d8);
    this.hemiLight.intensity = 0.28 + daylight * 0.55;

    // Station LED lamps turn bright at dusk/night or fog
    const lampGlow = daylight < 0.45 || snap.weather !== 'clear' ? 2.2 : 0.6;
    for (const lamp of this.stationLampMeshes) {
      const m = lamp.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = lampGlow;
    }

    // Rain particle updates centered around camera
    const isRaining = snap.weather === 'rain' || snap.weather === 'storm';
    this.rainPoints.visible = isRaining;
    if (isRaining) {
      const posAttr = this.rainGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const dropSpeed = snap.weather === 'storm' ? 46 : 30;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dropSpeed * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 44;
      }
      posAttr.needsUpdate = true;
      this.rainPoints.position.set(this.camera.position.x, 0, this.camera.position.z);
    }

    // Keep shadow frustum anchored near active camera focus
    this.sunLight.position.set(
      this.camera.position.x + 85,
      Math.max(35, Math.sin(sunAngle) * 140),
      this.camera.position.z + 45
    );
    this.sunLight.target.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private getTrainRenderX(train: TrainEntity): number {
    if (train.trackLine === 'UP_LOOP') {
      for (const station of STATIONS) {
        if (!station.platforms.some((platform) => platform.trackLine === 'UP_LOOP')) continue;
        if (train.z >= station.zStart - 62 && train.z <= station.zStart - 10) {
          const t = THREE.MathUtils.clamp((train.z - (station.zStart - 62)) / 52, 0, 1);
          return THREE.MathUtils.lerp(UP_MAIN_X, UP_LOOP_X, t);
        }
        if (train.z >= station.zEnd + 10 && train.z <= station.zEnd + 62) {
          const t = THREE.MathUtils.clamp((train.z - (station.zEnd + 10)) / 52, 0, 1);
          return THREE.MathUtils.lerp(UP_LOOP_X, UP_MAIN_X, t);
        }
      }
    } else if (train.trackLine === 'DN_LOOP') {
      for (const station of STATIONS) {
        if (!station.platforms.some((platform) => platform.trackLine === 'DN_LOOP')) continue;
        if (train.z >= station.zEnd + 10 && train.z <= station.zEnd + 62) {
          const t = THREE.MathUtils.clamp((station.zEnd + 62 - train.z) / 52, 0, 1);
          return THREE.MathUtils.lerp(DN_MAIN_X, DN_LOOP_X, t);
        }
        if (train.z >= station.zStart - 62 && train.z <= station.zStart - 10) {
          const t = THREE.MathUtils.clamp((station.zStart - 10 - train.z) / 52, 0, 1);
          return THREE.MathUtils.lerp(DN_LOOP_X, DN_MAIN_X, t);
        }
      }
    }
    return getTrackX(train.trackLine);
  }

  private updateTurnouts(snapshot: SimulationSnapshot, dt: number) {
    for (const turnout of this.turnoutHandles) {
      const station = getStationById(turnout.stationId);
      if (!station) continue;
      let routeUsesLoop = false;

      for (const train of snapshot.trains) {
        if (train.direction !== turnout.direction) continue;
        if (turnout.entry) {
          const stop = train.timetable[train.nextStopIndex];
          if (!stop || stop.stationId !== turnout.stationId) continue;
          const platform = station.platforms.find((item) => item.number === stop.platformNumber);
          const approaching = turnout.direction === 1
            ? train.z >= station.zStart - 300 && train.z <= station.zStart + 20
            : train.z <= station.zEnd + 300 && train.z >= station.zEnd - 20;
          if (platform?.trackLine === turnout.loopTrack && approaching) {
            routeUsesLoop = true;
            break;
          }
        } else {
          const leavingZone = turnout.direction === 1
            ? train.z >= station.zEnd - 10 && train.z <= station.zEnd + 90
            : train.z <= station.zStart + 10 && train.z >= station.zStart - 90;
          if (train.trackLine === turnout.loopTrack && leavingZone) {
            routeUsesLoop = true;
            break;
          }
        }
      }

      const targetYaw = routeUsesLoop ? turnout.divergeYaw : 0;
      turnout.currentYaw = THREE.MathUtils.damp(turnout.currentYaw, targetYaw, 8, dt);
      turnout.group.rotation.y = turnout.currentYaw;
    }
  }

  private syncSignalsAndTrains(snap: SimulationSnapshot, dt: number) {
    // Update signal aspects on 3D posts
    for (const sh of this.signalHandles) {
      const live = snap.signals.find((s) => s.id === sh.state.id);
      if (!live) continue;
      (sh.redLens.material as THREE.MeshBasicMaterial).color.setHex(live.aspect === 'red' ? 0xff2b2b : 0x2a0909);
      (sh.yellowBotLens.material as THREE.MeshBasicMaterial).color.setHex(
        live.aspect === 'yellow' || live.aspect === 'double_yellow' ? 0xfacc15 : 0x2b2406
      );
      (sh.yellowTopLens.material as THREE.MeshBasicMaterial).color.setHex(
        live.aspect === 'double_yellow' ? 0xfacc15 : 0x2b2406
      );
      (sh.greenLens.material as THREE.MeshBasicMaterial).color.setHex(live.aspect === 'green' ? 0x22c55e : 0x062912);
    }

    // Update each train mesh
    const blink = Math.sin(this.elapsed * 5) > 0;
    for (const train of snap.trains) {
      const h = this.trainHandles.get(train.id);
      if (!h) continue;
      const x = this.getTrainRenderX(train);
      h.group.position.set(x, 0, train.z);
      h.group.rotation.y = train.direction === 1 ? 0 : Math.PI;

      // Rotate wheelsets proportionally to speed
      const wheelRot = (train.speedMps * dt) / 0.52;
      for (const w of h.wheelMeshes) {
        w.rotation.x += wheelRot;
      }

      // Raise/lower electric pantographs
      const targetPantoScale = train.pantographUp ? 1.0 : 0.28;
      for (const p of h.pantographs) {
        p.scale.y = THREE.MathUtils.damp(p.scale.y, targetPantoScale, 4, dt);
      }

      // Headlights & volumetric cone
      const hlIntensity = train.headlightOn ? 2.2 : 0.05;
      (h.headlightMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = hlIntensity;
      h.headlightCone.visible = train.headlightOn;
      if (h.headlightSpot) h.headlightSpot.visible = train.headlightOn;

      // Wiper oscillation
      if (train.wipersOn) {
        const angle = Math.sin(this.elapsed * 4.5) * 0.65;
        h.wiperLeft.rotation.z = angle;
        h.wiperRight.rotation.z = angle;
      } else {
        h.wiperLeft.rotation.z = THREE.MathUtils.damp(h.wiperLeft.rotation.z, 0.35, 6, dt);
        h.wiperRight.rotation.z = THREE.MathUtils.damp(h.wiperRight.rotation.z, 0.35, 6, dt);
      }

      // Tail lamp blinking
      (h.tailLamp.material as THREE.MeshStandardMaterial).emissiveIntensity = blink ? 2.8 : 0.2;

      // Boarding door glow indicator
      const glowOp = train.doorsOpen ? 0.35 : 0;
      for (const dg of h.doorGlows) {
        (dg.material as THREE.MeshBasicMaterial).opacity = glowOp;
      }

      // Update focused player cab instruments & animated levers
      if (train.id === this.focusTrainId) {
        h.throttleLever.rotation.x = -(train.throttleNotch / 8) * 0.8;
        h.brakeLever.rotation.x = -(train.brakePercent / 100) * 0.8;
        drawCabDashboard(
          h.cabDashboardCtx,
          train.speedMps * 3.6,
          train.currentSpeedLimitKmh,
          train.throttleNotch,
          train.brakePercent,
          train.nextSignalAspect,
          train.pantographUp
        );
        h.cabDashboardTex.needsUpdate = true;
      }
    }

    // Subtle passenger crowd walking motion on platforms
    for (let i = 0; i < this.passengerSeeds.length; i++) {
      const p = this.passengerSeeds[i];
      const dz = Math.sin(this.elapsed * p.speed + p.phase) * 2.2;
      this.dummyObj.position.set(p.x, p.baseY, p.z + dz);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      this.passengerInstanced.setMatrixAt(i, this.dummyObj.matrix);
    }
    this.passengerInstanced.instanceMatrix.needsUpdate = true;
    this.updateTurnouts(snap, dt);
  }

  private updateCamera(snap: SimulationSnapshot, dt: number, immediate = false) {
    const train = snap.trains.find((t) => t.id === this.focusTrainId) ?? snap.trains[0];
    const station = getStationById(this.focusStationId) ?? STATIONS[0];
    const tx = this.getTrainRenderX(train);
    const dir = train.direction;

    if (this.cameraMode === 'cab') {
      // Unobstructed 1st-person Loco Pilot view seated directly behind front windshield glass looking down the corridor
      _desiredPos.set(tx, RAIL_TOP_Y + 3.25, train.z + dir * 0.42);
      _camTarget.set(tx, RAIL_TOP_Y + 2.75, train.z + dir * 65);
      this.camera.position.copy(_desiredPos);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.cameraMode === 'guard') {
      // 1st-person Guard SLR rear cabin lookout facing the receding track & platform signals (clear of rear wall)
      const rearZ = train.z - dir * (train.lengthM + 0.9);
      _desiredPos.set(tx + (dir === 1 ? -1.45 : 1.45), RAIL_TOP_Y + 2.85, rearZ);
      _camTarget.set(tx, RAIL_TOP_Y + 2.1, rearZ - dir * 48);
      this.camera.position.copy(_desiredPos);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.cameraMode === 'control_room') {
      // Elevated Station Master control tower overlooking all platforms & approaching tracks
      _desiredPos.set(
        station.isMajor ? 24 : 18,
        station.isMajor ? 16.5 : 12.5,
        station.zCenter + 66
      );
      _camTarget.set(-4, 2.2, station.zCenter - 15);
    } else if (this.cameraMode === 'platform') {
      // Passenger platform / TTE coach-side view
      const pZ = train.z - dir * 24;
      _desiredPos.set(tx + (dir === 1 ? -6.2 : 6.2), 2.7, pZ - dir * 14);
      _camTarget.set(tx, 2.4, pZ + dir * 12);
    } else if (this.cameraMode === 'aerial') {
      // Operations Manager elevated panoramic bird's-eye view
      const cx = 0;
      const cz = station.zCenter;
      const d = Math.max(85, this.orbitDist * 1.5);
      _desiredPos.set(
        cx + Math.sin(this.orbitYaw) * d,
        Math.max(48, d * 0.55),
        cz + Math.cos(this.orbitYaw) * d
      );
      _camTarget.set(cx, 0, cz);
    } else {
      // 3rd-person Chase camera orbiting the active locomotive
      const baseYaw = dir === 1 ? Math.PI + this.orbitYaw : this.orbitYaw;
      const dist = this.orbitDist;
      const h = Math.max(4.5, Math.sin(this.orbitPitch) * dist);
      const r = Math.cos(this.orbitPitch) * dist;
      _desiredPos.set(
        tx + Math.sin(baseYaw) * r,
        h,
        train.z + Math.cos(baseYaw) * r - dir * 4
      );
      _camTarget.set(tx, 2.6, train.z - dir * 8);
    }

    if (immediate) {
      this.camera.position.copy(_desiredPos);
      _currentLook.copy(_camTarget);
    } else {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredPos.x, 5.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredPos.y, 5.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredPos.z, 5.5, dt);
      _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camTarget.x, 7, dt);
      _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camTarget.y, 7, dt);
      _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camTarget.z, 7, dt);
    }
    this.camera.lookAt(_currentLook);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = () => {
    if (this.disposed) return;
    if (document.hidden) {
      this.frameId = 0;
      return;
    }

    const now = performance.now();
    if (this.isMobile && now - this.lastMobileFrameTime < 33) {
      this.frameId = requestAnimationFrame(this.loop);
      return;
    }
    this.lastMobileFrameTime = now;
    const dt = Math.min(this.clock.getDelta(), 0.08);
    this.elapsed += dt;

    const snap = this.onTickCallback(dt);
    this.syncEnvironment(snap, dt);
    this.syncSignalsAndTrains(snap, dt);
    this.updateCamera(snap, dt);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupEvents();
    disposeObjectResources(this.scene);
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
