import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Hand,
  Orbit,
  RotateCcw,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getICDefinition } from '../ic-library';
import { useLabStore } from '../store/useLabStore';
import {
  ALL_ZIF_SOCKETS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildTerminalRegistry,
  getLedColX,
  getSwitchX,
  getTopRowLayout,
  getZifLayout,
} from '../trainer/boardLayout';
import {
  BOARD_3D_DEPTH,
  BOARD_3D_WIDTH,
  board2DToWorld3D,
  build3DCordCurvePoints,
  CAMERA_PRESETS,
  CameraPresetId,
  CHASSIS_HEIGHT,
  DECK_TOP_Y,
  WORLD_SCALE,
  world3DToBoard2D,
} from '../trainer/dkt3d/dkt3dLayout';
import { createDkt3DMaterials } from '../trainer/dkt3d/dkt3dMaterials';
import {
  canDropICIntoSocket,
  canMoveOrRemoveIC,
  createInitialLeverState,
  getICVerticalLift,
  getLeverTargetAngleRad,
  reconcileLeverState,
  toggleZifLever,
  ZifLeverStateMap,
} from '../trainer/dkt3d/dkt3dMechanics';
import {
  createBrushedMetalBumpTexture,
  createChipTopTexture,
  createContactShadowTexture,
  createDeckSilkscreenTexture,
  createKeycapTexture,
  createPlungerCapTexture,
  createRockerTopTexture,
  createScopeScreenTexture,
  createTextoolZifTopTexture,
  drawScopeScreen,
} from '../trainer/dkt3d/dkt3dTextures';
import { computeICThermalProfile } from '../trainer/icThermal';
import { WaveTransitionSample } from '../trainer/waveformEngine';
import { LogicLevel, TerminalId, ZIFSocketId } from '../types/circuit';

type InteractableAction =
  | { type: 'power' }
  | { type: 'clock-mode'; mode: 'manual' | 'single-step' | 'auto' }
  | { type: 'clock-trigger' }
  | { type: 'clock-freq-knob' }
  | { type: 'pulse-toggle' }
  | { type: 'switch'; index: number }
  | { type: 'terminal'; terminalId: TerminalId }
  | { type: 'zif-empty'; socketId: ZIFSocketId }
  | { type: 'zif-lever'; socketId: ZIFSocketId }
  | { type: 'placed-ic'; instanceId: string; socketId: ZIFSocketId }
  | { type: 'wire'; wireId: string }
  | { type: 'dustbin' };

const FREQ_PRESETS_HZ = [0.5, 1, 2, 5, 10] as const;

// Module-scope reusable math scratch objects (zero GC allocations during render ticks)
const _scratchVecA = new THREE.Vector3();
const _scratchVecB = new THREE.Vector3();
const _scratchDir = new THREE.Vector3();
const _scratchUp = new THREE.Vector3(0, 1, 0);
const _scratchQuat = new THREE.Quaternion();
const _scratchDummy = new THREE.Object3D();
const _deckPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_TOP_Y);
const _dragIcPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(DECK_TOP_Y + 0.62));

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBeveledRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

export const TrainerBoard3D: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('bench');
  const [navMode, setNavMode] = useState<'orbit' | 'pan'>('orbit');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [unlockedSocketsList, setUnlockedSocketsList] = useState<string>('');
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 3200);
  };

  const project = useLabStore((s) => s.project);
  const simulation = useLabStore((s) => s.simulation);
  const wiringFrom = useLabStore((s) => s.wiringFrom);
  const selectedWireColor = useLabStore((s) => s.selectedWireColor);
  const selectedWireId = useLabStore((s) => s.selectedWireId);
  const selectedWireIds = useLabStore((s) => s.selectedWireIds);
  const selectedICInstanceId = useLabStore((s) => s.selectedICInstanceId);

  const selectedWire = selectedWireId
    ? project.circuit.wires.find((w) => w.id === selectedWireId) ?? null
    : null;

  const stateRef = useRef({
    project,
    simulation,
    wiringFrom,
    selectedWireColor,
    selectedWireId,
    selectedWireIds,
    selectedICInstanceId,
  });
  stateRef.current = {
    project,
    simulation,
    wiringFrom,
    selectedWireColor,
    selectedWireId,
    selectedWireIds,
    selectedICInstanceId,
  };

  // Bridge imperative hooks from React HUD buttons to the persistent Three.js instance
  const sceneApiRef = useRef<{
    goToPreset: (preset: CameraPresetId) => void;
    setNavMode: (mode: 'orbit' | 'pan') => void;
    zoomBy: (factor: number) => void;
    panBy: (dx: number, dz: number) => void;
    syncFromStore: () => void;
  } | null>(null);

  // Keyboard shortcuts: 'H' dock toggle, Esc cancel, Delete/Backspace remove selected wire, WASD/Arrows pan
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'h') {
        setDockCollapsed((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        const st = useLabStore.getState();
        if (st.wiringFrom) st.cancelWiring();
        else if (st.selectedWireId) st.setSelectedWireId(null);
        else if (st.selectedICInstanceId) st.setSelectedICInstanceId(null);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const st = useLabStore.getState();
        if (st.selectedWireId) {
          e.preventDefault();
          st.removeWire(st.selectedWireId);
        }
        return;
      }
      const panStep = 0.75;
      if (lower === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        sceneApiRef.current?.panBy(0, -panStep);
      } else if (lower === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        sceneApiRef.current?.panBy(0, panStep);
      } else if (lower === 'a' || e.key === 'ArrowLeft') {
        e.preventDefault();
        sceneApiRef.current?.panBy(-panStep, 0);
      } else if (lower === 'd' || e.key === 'ArrowRight') {
        e.preventDefault();
        sceneApiRef.current?.panBy(panStep, 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Mount WebGLRenderer & Three.js scene ONCE for stable lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    const bgHex = 0x161a20;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.024);

    const camera = new THREE.PerspectiveCamera(37, width / height, 0.1, 90);
    const computeAspectScale = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      return aspect < 1.62 ? Math.min(1.48, 1.62 / Math.max(0.85, aspect)) : 1.0;
    };
    const initCam = CAMERA_PRESETS.bench;
    const initScale = computeAspectScale(width, height);
    camera.position.set(
      initCam.target.x + (initCam.position.x - initCam.target.x) * initScale,
      initCam.target.y + (initCam.position.y - initCam.target.y) * initScale,
      initCam.target.z + (initCam.position.z - initCam.target.z) * initScale
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    // Super-sampled pixel ratio so 3D silkscreen typography & pin numbers are razor-sharp
    renderer.setPixelRatio(
      isSoftwareGl ? 1.5 : Math.min(Math.max(window.devicePixelRatio || 2, 1.75), 2.5)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.outline = 'none';
    container.appendChild(renderer.domElement);

    // Studio IBL Environment Reflection (RoomEnvironment per threejs skill)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig (<= 1 shadow caster, tight shadow frustum)
    const hemiLight = new THREE.HemisphereLight(0xcfe0ff, 0x26211c, 0.82);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1de, 1.9);
    keyLight.position.set(6.5, 12.5, 7.5);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b4f0, 0.72);
    rimLight.position.set(-7.5, 6.2, -6.5);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(initCam.target.x, initCam.target.y, initCam.target.z);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.autoRotate = false;
    controls.minDistance = 2.8;
    controls.maxDistance = 26.0;
    controls.minPolarAngle = 0.06;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.screenSpacePanning = true;
    controls.panSpeed = 1.05;
    controls.zoomSpeed = 1.1;
    controls.update();

    // Procedural Textures & Shared PBR Materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const deckTex = createDeckSilkscreenTexture(maxAniso);
    const brushedBump = createBrushedMetalBumpTexture();
    const contactShadowTex = createContactShadowTexture();
    const scopeAsset = createScopeScreenTexture(maxAniso);
    const mats = createDkt3DMaterials(deckTex, brushedBump);

    const disposedGeos: THREE.BufferGeometry[] = [];
    const disposedExtras: THREE.Material[] = [];
    const disposedTextures: THREE.Texture[] = [];
    const chipTextureCache = new Map<string, THREE.CanvasTexture>();

    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposedGeos.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      disposedExtras.push(m);
      return m;
    };
    const regTex = <T extends THREE.Texture>(t: T): T => {
      disposedTextures.push(t);
      return t;
    };

    // ================= STUDIO WORKBENCH SURFACE & CONTACT SHADOW =================
    const deskMesh = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(58, 58)), mats.deskSurface);
    deskMesh.rotation.x = -Math.PI / 2;
    deskMesh.position.y = -0.06;
    deskMesh.receiveShadow = true;
    scene.add(deskMesh);

    const contactShadowMat = regMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      })
    );
    const contactShadow = new THREE.Mesh(
      regGeo(new THREE.PlaneGeometry(BOARD_3D_WIDTH * 1.24, BOARD_3D_DEPTH * 1.28)),
      contactShadowMat
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = -0.04;
    scene.add(contactShadow);

    // ================= COMPOSITE 3D DKT INSTRUMENT CHASSIS =================
    const dktRoot = new THREE.Group();
    scene.add(dktRoot);

    // 1. Beveled extruded brushed aluminum enclosure shell
    const chassisShape = createBeveledRectShape(BOARD_3D_WIDTH + 0.24, BOARD_3D_DEPTH + 0.24, 0.24);
    const chassisGeo = regGeo(
      new THREE.ExtrudeGeometry(chassisShape, {
        depth: CHASSIS_HEIGHT - 0.08,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 3,
      })
    );
    chassisGeo.rotateX(Math.PI / 2);
    const chassisMesh = new THREE.Mesh(chassisGeo, mats.chassisAluminum);
    chassisMesh.position.y = CHASSIS_HEIGHT - 0.04;
    chassisMesh.castShadow = true;
    chassisMesh.receiveShadow = true;
    dktRoot.add(chassisMesh);

    // Machined rubberized corner & side protective bench rails
    const sideRailGeo = regGeo(new THREE.BoxGeometry(0.14, CHASSIS_HEIGHT * 0.62, BOARD_3D_DEPTH * 0.72));
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(sideRailGeo, mats.chassisSideTrim);
      rail.position.set(side * (BOARD_3D_WIDTH / 2 + 0.16), CHASSIS_HEIGHT * 0.5, 0);
      rail.castShadow = true;
      dktRoot.add(rail);
    }

    // 2. Dark anodized lower plinth skirt + 4 rubber anti-slip feet
    const skirtMesh = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(BOARD_3D_WIDTH - 0.1, 0.14, BOARD_3D_DEPTH - 0.1)),
      mats.chassisSideTrim
    );
    skirtMesh.position.y = 0.07;
    dktRoot.add(skirtMesh);

    const footGeo = regGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 16));
    const footOffsets: Array<[number, number]> = [
      [-BOARD_3D_WIDTH * 0.44, -BOARD_3D_DEPTH * 0.43],
      [BOARD_3D_WIDTH * 0.44, -BOARD_3D_DEPTH * 0.43],
      [-BOARD_3D_WIDTH * 0.44, BOARD_3D_DEPTH * 0.43],
      [BOARD_3D_WIDTH * 0.44, BOARD_3D_DEPTH * 0.43],
    ];
    for (const [fx, fz] of footOffsets) {
      const foot = new THREE.Mesh(footGeo, mats.rubberFoot);
      foot.position.set(fx, -0.03, fz);
      dktRoot.add(foot);
    }

    // 3. Recessed brushed satin silkscreen front faceplate
    const deckGeo = regGeo(new THREE.PlaneGeometry(BOARD_3D_WIDTH, BOARD_3D_DEPTH));
    const deckMesh = new THREE.Mesh(deckGeo, mats.deckFace);
    deckMesh.rotation.x = -Math.PI / 2;
    deckMesh.position.y = DECK_TOP_Y + 0.004;
    deckMesh.receiveShadow = true;
    dktRoot.add(deckMesh);

    // 4. Instanced brushed stainless hex-socket mounting screws around chassis perimeter
    const screwPositions: Array<[number, number]> = [
      [24, 24],
      [BOARD_WIDTH * 0.5, 22],
      [BOARD_WIDTH - 24, 24],
      [24, BOARD_HEIGHT - 22],
      [BOARD_WIDTH * 0.5, BOARD_HEIGHT - 22],
      [BOARD_WIDTH - 24, BOARD_HEIGHT - 22],
    ];
    const screwInst = new THREE.InstancedMesh(
      regGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.032, 6)),
      mats.brushedChrome,
      screwPositions.length
    );
    screwPositions.forEach(([sx, sy], idx) => {
      const p = board2DToWorld3D(sx, sy, 0.02);
      _scratchDummy.position.set(p.x, p.y, p.z);
      _scratchDummy.rotation.set(0, 0.25, 0);
      _scratchDummy.scale.set(1, 1, 1);
      _scratchDummy.updateMatrix();
      screwInst.setMatrixAt(idx, _scratchDummy.matrix);
    });
    screwInst.instanceMatrix.needsUpdate = true;
    screwInst.computeBoundingSphere();
    dktRoot.add(screwInst);

    // Interactable hit list (dedicated array for fast raycasting)
    const interactables: THREE.Object3D[] = [];
    const registerHit = (mesh: THREE.Object3D, action: InteractableAction, label: string) => {
      mesh.userData.action = action;
      mesh.userData.label = label;
      interactables.push(mesh);
    };

    const topRow = getTopRowLayout(BOARD_WIDTH);
    const terminalRegistry = buildTerminalRegistry(BOARD_WIDTH);

    // ================= 3D POWER SUPPLY MODULE (ILLUMINATED ON / DARK UNLIT OFF) =================
    const pwrPos = board2DToWorld3D(topRow.power.x + 36, 114, 0);
    const powerGroup = new THREE.Group();
    powerGroup.position.set(pwrPos.x, pwrPos.y, pwrPos.z);
    dktRoot.add(powerGroup);

    const pwrBezel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.48, 0.08, 0.6)),
      mats.darkSteel
    );
    pwrBezel.position.y = 0.04;
    powerGroup.add(pwrBezel);

    const rockerTopOnTex = regTex(createRockerTopTexture(true, maxAniso));
    const rockerTopOffTex = regTex(createRockerTopTexture(false, maxAniso));

    const rockerTopMatOn = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: rockerTopOnTex,
        emissive: 0xd91c14,
        emissiveMap: rockerTopOnTex,
        emissiveIntensity: 0.9,
        roughness: 0.26,
        metalness: 0.04,
      })
    );
    const rockerTopMatOff = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: rockerTopOffTex,
        emissive: 0x000000,
        emissiveIntensity: 0.0,
        roughness: 0.56,
        metalness: 0.05,
      })
    );

    const rockerMatsOn = [
      mats.rockerSideOn,
      mats.rockerSideOn,
      rockerTopMatOn,
      mats.rockerSideOn,
      mats.rockerSideOn,
      mats.rockerSideOn,
    ];
    const rockerMatsOff = [
      mats.rockerSideOff,
      mats.rockerSideOff,
      rockerTopMatOff,
      mats.rockerSideOff,
      mats.rockerSideOff,
      mats.rockerSideOff,
    ];

    const powerRockerPivot = new THREE.Group();
    powerRockerPivot.position.set(0, 0.09, 0);
    const pwrPaddle = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.32, 0.14, 0.44)),
      rockerMatsOn
    );
    pwrPaddle.position.y = 0.05;
    pwrPaddle.castShadow = true;
    powerRockerPivot.add(pwrPaddle);
    powerGroup.add(powerRockerPivot);
    registerHit(pwrPaddle, { type: 'power' }, 'Main Power Rocker Switch (I / O)');

    // +5V Rich Emerald LED & FLT Red Power Status LEDs
    const pwr5vMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x18c45e,
        emissive: 0x0ea84c,
        emissiveIntensity: 1.25,
        roughness: 0.14,
        clearcoat: 0.95,
      })
    );
    const pwrFltMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x3b0c10,
        emissive: 0xe61818,
        emissiveIntensity: 0.0,
        roughness: 0.14,
        clearcoat: 0.95,
      })
    );
    const smallLedDomeGeo = regGeo(
      new THREE.SphereGeometry(0.068, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65)
    );
    const smallLedCollarGeo = regGeo(new THREE.CylinderGeometry(0.088, 0.096, 0.048, 16));

    const p5v = board2DToWorld3D(topRow.power.x + 88, 124, 0);
    const pFlt = board2DToWorld3D(topRow.power.x + 124, 124, 0);
    for (const [pt, mat] of [
      [p5v, pwr5vMat],
      [pFlt, pwrFltMat],
    ] as const) {
      const collar = new THREE.Mesh(smallLedCollarGeo, mats.brushedChrome);
      collar.position.set(pt.x, DECK_TOP_Y + 0.024, pt.z);
      dktRoot.add(collar);
      const dome = new THREE.Mesh(smallLedDomeGeo, mat);
      dome.position.set(pt.x, DECK_TOP_Y + 0.042, pt.z);
      dktRoot.add(dome);
    }

    // ================= 3D CLOCK & PULSE GENERATOR MODULE =================
    // Miniature 3D OLED scope bezel + live scrolling square wave screen
    const scopePos = board2DToWorld3D(topRow.clock.scopeX + 46, 156, 0);
    const scopeFrame = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.92, 0.078, 0.56)),
      mats.darkSteel
    );
    scopeFrame.position.set(scopePos.x, DECK_TOP_Y + 0.039, scopePos.z);
    scopeFrame.castShadow = true;
    dktRoot.add(scopeFrame);

    const scopeInnerBezel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.84, 0.02, 0.48)),
      mats.switchHousing
    );
    scopeInnerBezel.position.set(scopePos.x, DECK_TOP_Y + 0.072, scopePos.z);
    dktRoot.add(scopeInnerBezel);

    const scopeScreenMat = regMat(
      new THREE.MeshBasicMaterial({
        map: scopeAsset.texture,
      })
    );
    const scopeScreen = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(0.8, 0.44)), scopeScreenMat);
    scopeScreen.rotation.x = -Math.PI / 2;
    scopeScreen.position.set(scopePos.x, DECK_TOP_Y + 0.084, scopePos.z);
    dktRoot.add(scopeScreen);

    // Helper for crisp labeled 3D keycap materials
    const makeKeycapMaterials = (
      label: string,
      variant: 'idle' | 'active' | 'pulse-active'
    ): THREE.Material[] => {
      const tex = regTex(createKeycapTexture(label, variant, maxAniso));
      const topMat = regMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: tex,
          roughness: 0.36,
          metalness: 0.06,
          emissive:
            variant === 'active'
              ? 0x16537c
              : variant === 'pulse-active'
              ? 0x115836
              : 0x000000,
          emissiveMap: tex,
          emissiveIntensity: variant === 'idle' ? 0 : 0.45,
        })
      );
      return [
        mats.buttonSide,
        mats.buttonSide,
        topMat,
        mats.buttonSide,
        mats.buttonSide,
        mats.buttonSide,
      ];
    };

    const modeKeycapMats = {
      manual: {
        idle: makeKeycapMaterials('MANUAL', 'idle'),
        active: makeKeycapMaterials('MANUAL', 'active'),
      },
      'single-step': {
        idle: makeKeycapMaterials('STEP', 'idle'),
        active: makeKeycapMaterials('STEP', 'active'),
      },
      auto: {
        idle: makeKeycapMaterials('AUTO', 'idle'),
        active: makeKeycapMaterials('AUTO', 'active'),
      },
    };
    const pulseKeycapIdle = makeKeycapMaterials('START PULSE', 'idle');
    const pulseKeycapActive = makeKeycapMaterials('STOP PULSE', 'pulse-active');

    // 3 Labeled Mode push-buttons (MANUAL / STEP / AUTO)
    const modeButtonMeshes = {} as Record<'manual' | 'single-step' | 'auto', THREE.Mesh>;
    const modeDefs: Array<{ mode: 'manual' | 'single-step' | 'auto'; label: string; bx: number }> = [
      { mode: 'manual', label: 'Clock Mode: MANUAL (Hold Plunger)', bx: topRow.clock.x + 28 },
      { mode: 'single-step', label: 'Clock Mode: STEP (Single Pulse)', bx: topRow.clock.x + 70 },
      { mode: 'auto', label: 'Clock Mode: AUTO (Square Wave)', bx: topRow.clock.x + 112 },
    ];
    const modeBtnGeo = regGeo(new THREE.BoxGeometry(0.36, 0.078, 0.19));
    for (const m of modeDefs) {
      const mp = board2DToWorld3D(m.bx, 86, 0.039);
      const btn = new THREE.Mesh(modeBtnGeo, modeKeycapMats[m.mode].idle);
      btn.position.set(mp.x, mp.y, mp.z);
      btn.castShadow = true;
      dktRoot.add(btn);
      modeButtonMeshes[m.mode] = btn;
      registerHit(btn, { type: 'clock-mode', mode: m.mode }, m.label);
    }

    // Labeled Tactile Clock Trigger Plunger (HOLD / STEP / RUN)
    const makePlungerMaterials = (label: string, active: boolean): THREE.Material[] => {
      const tex = regTex(createPlungerCapTexture(label, active, maxAniso));
      const topMat = regMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: tex,
          roughness: 0.3,
          metalness: 0.06,
          emissive: active ? 0xaa2a06 : 0x260802,
          emissiveIntensity: active ? 0.55 : 0.12,
        })
      );
      return [mats.buttonCapAccent, topMat, mats.buttonCapAccent];
    };
    const plungerMats = {
      holdIdle: makePlungerMaterials('HOLD', false),
      holdActive: makePlungerMaterials('HOLD', true),
      stepIdle: makePlungerMaterials('STEP', false),
      runIdle: makePlungerMaterials('RUN', false),
      runActive: makePlungerMaterials('STOP', true),
    };

    const holdPos = board2DToWorld3D(topRow.clock.x + 48, 134, 0.06);
    const holdCollar = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.185, 0.205, 0.058, 22)),
      mats.darkSteel
    );
    holdCollar.position.set(holdPos.x, DECK_TOP_Y + 0.029, holdPos.z);
    dktRoot.add(holdCollar);

    const holdPlunger = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.145, 0.155, 0.115, 22)),
      plungerMats.holdIdle
    );
    holdPlunger.position.set(holdPos.x, holdPos.y, holdPos.z);
    holdPlunger.castShadow = true;
    dktRoot.add(holdPlunger);
    registerHit(holdPlunger, { type: 'clock-trigger' }, 'Clock Trigger Plunger (HOLD / STEP / RUN)');

    // 3D Knurled Rotary FREQ Trim Knob (cycles 0.5 / 1 / 2 / 5 / 10 Hz on click)
    const knobPos = board2DToWorld3D(topRow.clock.x + 114, 134, 0);
    const freqKnobGroup = new THREE.Group();
    freqKnobGroup.position.set(knobPos.x, DECK_TOP_Y, knobPos.z);
    dktRoot.add(freqKnobGroup);

    const knobBase = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.16, 0.175, 0.035, 20)),
      mats.brushedChrome
    );
    knobBase.position.y = 0.018;
    freqKnobGroup.add(knobBase);

    const freqKnobRotor = new THREE.Group();
    freqKnobRotor.position.y = 0.04;
    freqKnobGroup.add(freqKnobRotor);

    const knobCylinder = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.125, 0.135, 0.13, 18)),
      mats.knurledKnob
    );
    knobCylinder.position.y = 0.065;
    knobCylinder.castShadow = true;
    freqKnobRotor.add(knobCylinder);

    const knobCap = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.095, 0.105, 0.018, 18)),
      mats.darkSteel
    );
    knobCap.position.y = 0.135;
    freqKnobRotor.add(knobCap);

    const knobTick = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.022, 0.024, 0.08)),
      regMat(new THREE.MeshBasicMaterial({ color: 0xf4f8fc }))
    );
    knobTick.position.set(0, 0.142, -0.055);
    freqKnobRotor.add(knobTick);
    registerHit(knobCylinder, { type: 'clock-freq-knob' }, 'Frequency Trim Knob (Click to cycle Hz)');

    // Labeled Bottom Aux Pulse Button (START PULSE / STOP PULSE)
    const pulsePos = board2DToWorld3D(topRow.clock.x + 70, 188, 0.04);
    const pulseBtn = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.88, 0.082, 0.21)),
      pulseKeycapIdle
    );
    pulseBtn.position.set(pulsePos.x, pulsePos.y, pulsePos.z);
    pulseBtn.castShadow = true;
    dktRoot.add(pulseBtn);
    registerHit(pulseBtn, { type: 'pulse-toggle' }, 'Start / Stop Aux Pulse Output');

    // ================= 3D 7-SEGMENT DISPLAY (CENTERED LTS542 + FLANKING SCREWS) =================
    const dispCenter = board2DToWorld3D(topRow.display.centerX, topRow.display.centerY, 0);
    const dispGroup = new THREE.Group();
    dispGroup.position.set(dispCenter.x, DECK_TOP_Y, dispCenter.z);
    dktRoot.add(dispGroup);

    const dispBezel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.56, 0.055, 0.7)),
      mats.darkSteel
    );
    dispBezel.position.y = 0.028;
    dispGroup.add(dispBezel);

    const dispHousing = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.5, 0.125, 0.64)),
      mats.sevenSegBody
    );
    dispHousing.position.y = 0.062;
    dispHousing.castShadow = true;
    dispGroup.add(dispHousing);

    const segHorizGeo = regGeo(new THREE.BoxGeometry(0.22, 0.022, 0.044));
    const segVertGeo = regGeo(new THREE.BoxGeometry(0.044, 0.022, 0.21));
    const segDpGeo = regGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 14));

    const segCoords: Record<string, { x: number; z: number; geo: THREE.BufferGeometry }> = {
      a: { x: 0, z: -0.22, geo: segHorizGeo },
      b: { x: 0.13, z: -0.11, geo: segVertGeo },
      c: { x: 0.13, z: 0.11, geo: segVertGeo },
      d: { x: 0, z: 0.22, geo: segHorizGeo },
      e: { x: -0.13, z: 0.11, geo: segVertGeo },
      f: { x: -0.13, z: -0.11, geo: segVertGeo },
      g: { x: 0, z: 0, geo: segHorizGeo },
      dp: { x: 0.19, z: 0.23, geo: segDpGeo },
    };
    const sevenSegMats: Record<string, THREE.MeshStandardMaterial> = {};
    for (const [key, cfg] of Object.entries(segCoords)) {
      const mat = regMat(
        new THREE.MeshStandardMaterial({
          color: 0x201515,
          emissive: 0xff2018,
          emissiveIntensity: 0,
          roughness: 0.28,
          metalness: 0.05,
        })
      );
      sevenSegMats[key] = mat;
      const segMesh = new THREE.Mesh(cfg.geo, mat);
      segMesh.position.set(cfg.x, 0.126, cfg.z);
      dispGroup.add(segMesh);
    }

    // Two silver slotted mounting screws flanking the centered 7-Segment Display
    const panelScrewHeadGeo = regGeo(new THREE.CylinderGeometry(0.052, 0.056, 0.028, 16));
    const panelScrewSlotGeo = regGeo(new THREE.BoxGeometry(0.078, 0.012, 0.014));
    const addSlottedChassisScrew = (bx: number, by: number) => {
      const sp = board2DToWorld3D(bx, by, 0);
      const sg = new THREE.Group();
      sg.position.set(sp.x, DECK_TOP_Y, sp.z);
      const head = new THREE.Mesh(panelScrewHeadGeo, mats.brushedChrome);
      head.position.y = 0.014;
      sg.add(head);
      const slot = new THREE.Mesh(panelScrewSlotGeo, mats.jackBore);
      slot.position.y = 0.026;
      slot.rotation.y = 0.45;
      sg.add(slot);
      dktRoot.add(sg);
    };
    addSlottedChassisScrew(topRow.display.centerX - 35, topRow.display.centerY);
    addSlottedChassisScrew(topRow.display.centerX + 35, topRow.display.centerY);

    // ================= 16x OUTPUT MONITOR LEDs (DARK UNLIT AT 0/Z/OFF, VIVID RED AT 1) =================
    const ledBezelInst = new THREE.InstancedMesh(
      regGeo(new THREE.CylinderGeometry(0.12, 0.132, 0.075, 18)),
      mats.brushedChrome,
      16
    );
    const ledDomeGeo = regGeo(
      new THREE.SphereGeometry(0.104, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.68)
    );
    const ledHaloGeo = regGeo(new THREE.RingGeometry(0.11, 0.21, 22));
    const ledRedHaloMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xff1e22,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    const ledAmberHaloMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xffa820,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    const ledMats: THREE.MeshPhysicalMaterial[] = [];
    const ledHaloMeshes: THREE.Mesh[] = [];

    for (let i = 0; i < 16; i++) {
      const row = Math.floor(i / 8);
      const col = i % 8;
      const lx = getLedColX(col, topRow.leds);
      const ly = row === 0 ? topRow.leds.row0LedY : topRow.leds.row1LedY;
      const p = board2DToWorld3D(lx, ly, 0);

      _scratchDummy.position.set(p.x, DECK_TOP_Y + 0.038, p.z);
      _scratchDummy.rotation.set(0, 0, 0);
      _scratchDummy.scale.set(1, 1, 1);
      _scratchDummy.updateMatrix();
      ledBezelInst.setMatrixAt(i, _scratchDummy.matrix);

      // Completely unlit dark charcoal-smoke dome when 0 / Z / OFF; illuminates vivid crimson RED at 1!
      const ledMat = regMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x14181e,
          emissive: 0x000000,
          emissiveIntensity: 0.0,
          roughness: 0.45,
          metalness: 0.04,
          clearcoat: 0.22,
          clearcoatRoughness: 0.28,
        })
      );
      ledMats.push(ledMat);
      const dome = new THREE.Mesh(ledDomeGeo, ledMat);
      dome.position.set(p.x, DECK_TOP_Y + 0.072, p.z);
      dktRoot.add(dome);

      const halo = new THREE.Mesh(ledHaloGeo, ledRedHaloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(p.x, DECK_TOP_Y + 0.078, p.z);
      halo.visible = false;
      dktRoot.add(halo);
      ledHaloMeshes.push(halo);
    }
    ledBezelInst.instanceMatrix.needsUpdate = true;
    ledBezelInst.computeBoundingSphere();
    dktRoot.add(ledBezelInst);

    // ================= ANIMATED 3D IC DUSTBIN (ARTICULATED HINGED LID) =================
    const binPos = board2DToWorld3D(topRow.dustbin.centerX, topRow.dustbin.centerY, 0);
    const binGroup = new THREE.Group();
    binGroup.position.set(binPos.x, DECK_TOP_Y, binPos.z);
    dktRoot.add(binGroup);

    const binCan = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.25, 0.2, 0.44, 22)),
      mats.dustbinBody
    );
    binCan.position.y = 0.22;
    binCan.castShadow = true;
    binGroup.add(binCan);

    // Machined horizontal stainless stiffening ribs
    const binRibGeo = regGeo(new THREE.TorusGeometry(0.23, 0.012, 8, 22));
    for (const ry of [0.14, 0.28]) {
      const rib = new THREE.Mesh(binRibGeo, mats.brushedChrome);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      binGroup.add(rib);
    }

    const binRim = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.255, 0.024, 10, 24)),
      mats.brushedChrome
    );
    binRim.rotation.x = Math.PI / 2;
    binRim.position.y = 0.44;
    binGroup.add(binRim);

    // Dark hollow interior bore visible when lid swings open!
    const binInterior = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.22, 0.18, 0.08, 20)),
      mats.jackBore
    );
    binInterior.position.y = 0.405;
    binGroup.add(binInterior);

    // Rear-hinged articulated lid pivot (swings open upward smoothly to -1.22 rad!)
    const binLidPivot = new THREE.Group();
    binLidPivot.position.set(0, 0.455, -0.24);
    binGroup.add(binLidPivot);

    const binHingePin = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 12)),
      mats.brushedChrome
    );
    binHingePin.rotation.z = Math.PI / 2;
    binLidPivot.add(binHingePin);

    const binLidMesh = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.262, 0.262, 0.042, 22)),
      mats.dustbinLid
    );
    binLidMesh.position.set(0, 0.015, 0.24);
    binLidMesh.castShadow = true;
    binLidPivot.add(binLidMesh);

    const binHandle = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.14, 0.035, 0.03)),
      mats.brushedChrome
    );
    binHandle.position.set(0, 0.05, 0.24);
    binLidPivot.add(binHandle);

    // Glowing red drop target ring around dustbin when dragging an unlocked IC near/over it
    const binDropRing = new THREE.Mesh(
      regGeo(new THREE.RingGeometry(0.29, 0.36, 28)),
      mats.dustbinHoverRing
    );
    binDropRing.rotation.x = -Math.PI / 2;
    binDropRing.position.y = 0.02;
    binDropRing.visible = false;
    binGroup.add(binDropRing);

    const binHit = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.32, 0.26, 0.56, 16)),
      regMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    binHit.position.y = 0.28;
    binGroup.add(binHit);
    registerHit(
      binHit,
      { type: 'dustbin' },
      'IC Dustbin — Drop an unlocked IC here or click to discard selected unlocked IC'
    );

    // ================= 5x AUTHENTIC 3D TEXTOOL TEAL-GREEN ZIF SOCKETS + CAM-LOCK LEVERS =================
    const zifLeverPivots = new Map<ZIFSocketId, THREE.Group>();
    const zifLeverLedMats = new Map<ZIFSocketId, THREE.MeshStandardMaterial>();
    const zifEmptyHitMeshes = new Map<ZIFSocketId, THREE.Mesh>();
    const zifDropTargetMeshes = new Map<ZIFSocketId, THREE.LineSegments>();
    const zifWorldBounds = new Map<
      ZIFSocketId,
      { cx: number; cz: number; halfW: number; halfD: number; maxPins: number }
    >();
    const zifContactPositions: Array<{ x: number; y: number; z: number }> = [];

    const invisibleHitMat = regMat(new THREE.MeshBasicMaterial({ visible: false }));
    const zifTopTex8 = regTex(createTextoolZifTopTexture(8, maxAniso));
    const zifTopTex12 = regTex(createTextoolZifTopTexture(12, maxAniso));
    const zifTopMat8 = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: zifTopTex8,
        roughness: 0.4,
        metalness: 0.06,
      })
    );
    const zifTopMat12 = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: zifTopTex12,
        roughness: 0.4,
        metalness: 0.06,
      })
    );

    for (const sockId of ALL_ZIF_SOCKETS) {
      const zif = getZifLayout(sockId, BOARD_WIDTH);
      const sockNum = sockId.replace('ZIF', '');
      const zifCenterX = zif.bodyX + zif.bodyW / 2;
      const centerW = board2DToWorld3D(zifCenterX, zif.cradleTopY + zif.cradleH / 2, 0);
      const bodyW = zif.bodyW * WORLD_SCALE;
      const bodyD = zif.cradleH * WORLD_SCALE;

      // Top & Bottom centerline slotted mounting screws matching hardware reference photos
      addSlottedChassisScrew(zifCenterX, zif.topScrewY);
      addSlottedChassisScrew(zifCenterX, zif.bottomScrewY);

      zifWorldBounds.set(sockId, {
        cx: centerW.x,
        cz: centerW.z,
        halfW: bodyW * 0.85,
        halfD: bodyD * 0.68,
        maxPins: zif.maxPins,
      });

      const zifGroup = new THREE.Group();
      zifGroup.position.set(centerW.x, DECK_TOP_Y, centerW.z);
      dktRoot.add(zifGroup);

      // 1. Dark molded outer base frame seated on the deck around the Textool ZIF socket
      const baseBezelMesh = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(bodyW + 0.08, 0.12, bodyD + 0.09)),
        mats.zifBaseBezel
      );
      baseBezelMesh.position.y = 0.06;
      baseBezelMesh.castShadow = true;
      baseBezelMesh.receiveShadow = true;
      zifGroup.add(baseBezelMesh);

      // 2. Authentic Textool Teal-Green molded ZIF body with high-DPI procedural pin-slot top face
      const topFaceMat = zif.rows >= 12 ? zifTopMat12 : zifTopMat8;
      const zifBoxMats = [
        mats.zifBody,
        mats.zifBody,
        topFaceMat,
        mats.zifBody,
        mats.zifBody,
        mats.zifBody,
      ];
      const zifBodyMesh = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(bodyW, 0.2, bodyD)),
        zifBoxMats
      );
      zifBodyMesh.position.y = 0.115;
      zifBodyMesh.castShadow = true;
      zifBodyMesh.receiveShadow = true;
      zifGroup.add(zifBodyMesh);

      // 3. Physical 3D top & bottom silver slotted screws on the teal ZIF faceplate
      for (const sz of [-bodyD * 0.42, bodyD * 0.42]) {
        const zScrew = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.028, 0.03, 0.012, 12)),
          mats.brushedChrome
        );
        zScrew.position.set(0, 0.218, sz);
        zifGroup.add(zScrew);
      }

      // Glowing green drop target frame shown while dragging an unlocked IC
      const dropBoxGeo = regGeo(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(bodyW + 0.14, 0.26, bodyD + 0.14))
      );
      const dropFrame = new THREE.LineSegments(dropBoxGeo, mats.zifDropTargetRing);
      dropFrame.position.y = 0.15;
      dropFrame.visible = false;
      zifGroup.add(dropFrame);
      zifDropTargetMeshes.set(sockId, dropFrame);

      // 4. Invisible click target for inserting IC when empty
      const emptyHit = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(bodyW * 0.95, 0.26, bodyD * 0.95)),
        invisibleHitMat
      );
      emptyHit.position.y = 0.15;
      zifGroup.add(emptyHit);
      zifEmptyHitMeshes.set(sockId, emptyHit);
      registerHit(emptyHit, { type: 'zif-empty', socketId: sockId }, `Insert IC into Soc-${sockNum}`);

      // 5. Interactive Vertical-Flip 3D Cam-Lock Lever at TOP-LEFT shoulder with Teal Ovoid Knob
      const leverMount = new THREE.Group();
      leverMount.position.set(-bodyW * 0.44, 0.195, -bodyD * 0.45);
      zifGroup.add(leverMount);

      const hingeBlock = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.11, 0.085, 0.11)),
        mats.zifBaseBezel
      );
      hingeBlock.position.y = 0.025;
      leverMount.add(hingeBlock);

      // Miniature lock/open indicator LED on ZIF shoulder
      const leverLedMat = regMat(
        new THREE.MeshStandardMaterial({
          color: 0x24d678,
          emissive: 0x18e070,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        })
      );
      zifLeverLedMats.set(sockId, leverLedMat);
      const leverLed = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.024, 10, 8)), leverLedMat);
      leverLed.position.set(0.08, 0.032, 0.0);
      leverMount.add(leverLed);

      const leverPivot = new THREE.Group();
      leverPivot.position.set(0, 0.055, 0);
      leverMount.add(leverPivot);

      const leverShaft = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 12)),
        mats.brushedChrome
      );
      leverShaft.position.set(0, 0.15, 0);
      leverShaft.castShadow = true;
      leverPivot.add(leverShaft);

      // Authentic Textool Teal-Green rounded ovoid lever knob tip
      const leverKnob = new THREE.Mesh(
        regGeo(new THREE.SphereGeometry(0.052, 14, 12)),
        mats.zifLeverKnobTeal
      );
      leverKnob.scale.set(0.88, 1.35, 0.88);
      leverKnob.position.set(0, 0.31, 0);
      leverKnob.castShadow = true;
      leverPivot.add(leverKnob);

      // Generous clickable hit proxy attached to the moving lever pivot so clicking it ALWAYS works in both UP & DOWN positions!
      const leverHit = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.58, 10)),
        invisibleHitMat
      );
      leverHit.position.set(0, 0.22, 0);
      leverPivot.add(leverHit);
      const leverLabel = `Soc-${sockNum} ZIF Cam-Lock Lever — Click to Lock / Release`;
      registerHit(leverHit, { type: 'zif-lever', socketId: sockId }, leverLabel);
      registerHit(leverShaft, { type: 'zif-lever', socketId: sockId }, leverLabel);
      registerHit(leverKnob, { type: 'zif-lever', socketId: sockId }, leverLabel);
      registerHit(hingeBlock, { type: 'zif-lever', socketId: sockId }, leverLabel);

      leverPivot.rotation.x = getLeverTargetAngleRad(true);
      zifLeverPivots.set(sockId, leverPivot);

      // Collect 3D gold ZIF spring-leaf contact pin positions inside the dual rectangular slot columns
      for (let i = 0; i < zif.rows; i++) {
        const py = zif.zifPinStartY + i * zif.zifPinStepY;
        const leftPinW = board2DToWorld3D(zifCenterX - zif.bodyW * 0.28, py, 0.217);
        const rightPinW = board2DToWorld3D(zifCenterX + zif.bodyW * 0.28, py, 0.217);
        zifContactPositions.push(leftPinW, rightPinW);
      }
    }

    // Instanced gold ZIF spring-leaf pin contacts
    const zifContactsInst = new THREE.InstancedMesh(
      regGeo(new THREE.BoxGeometry(0.052, 0.012, 0.028)),
      mats.zifGoldContact,
      zifContactPositions.length
    );
    zifContactPositions.forEach((p, idx) => {
      _scratchDummy.position.set(p.x, p.y, p.z);
      _scratchDummy.rotation.set(0, 0, 0);
      _scratchDummy.scale.set(1, 1, 1);
      _scratchDummy.updateMatrix();
      zifContactsInst.setMatrixAt(idx, _scratchDummy.matrix);
    });
    zifContactsInst.instanceMatrix.needsUpdate = true;
    zifContactsInst.computeBoundingSphere();
    dktRoot.add(zifContactsInst);

    // ================= 16x 3D MECHANICAL BAT-HANDLE TOGGLE SWITCHES (SW0 - SW15) =================
    const switchPivots: THREE.Group[] = [];
    const switchLedMats: THREE.MeshStandardMaterial[] = [];
    const switchWellGeo = regGeo(new THREE.BoxGeometry(0.46, 0.06, 0.66));
    const switchHexNutGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.045, 6));
    const switchBushingGeo = regGeo(new THREE.CylinderGeometry(0.065, 0.075, 0.07, 14));
    const switchBatGeo = regGeo(new THREE.CylinderGeometry(0.056, 0.026, 0.34, 16));
    const switchTipGeo = regGeo(new THREE.SphereGeometry(0.056, 14, 10));
    const switchMiniLedGeo = regGeo(new THREE.SphereGeometry(0.04, 12, 8));

    for (let i = 0; i < 16; i++) {
      const sx = getSwitchX(i, BOARD_WIDTH);
      const swPos = board2DToWorld3D(sx, 766, 0);

      const swGroup = new THREE.Group();
      swGroup.position.set(swPos.x, DECK_TOP_Y, swPos.z);
      dktRoot.add(swGroup);

      const well = new THREE.Mesh(switchWellGeo, mats.switchHousing);
      well.position.y = 0.03;
      swGroup.add(well);

      const hexNut = new THREE.Mesh(switchHexNutGeo, mats.brushedChrome);
      hexNut.position.y = 0.075;
      swGroup.add(hexNut);

      const bushing = new THREE.Mesh(switchBushingGeo, mats.darkSteel);
      bushing.position.y = 0.11;
      swGroup.add(bushing);

      const pivot = new THREE.Group();
      pivot.position.set(0, 0.13, 0);
      swGroup.add(pivot);

      const bat = new THREE.Mesh(switchBatGeo, mats.brushedChrome);
      bat.position.y = 0.17;
      bat.castShadow = true;
      pivot.add(bat);

      const tip = new THREE.Mesh(switchTipGeo, mats.brushedChrome);
      tip.position.y = 0.34;
      pivot.add(tip);

      pivot.rotation.x = 0.44;
      switchPivots.push(pivot);

      const swHit = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.52, 0.46, 0.72)),
        invisibleHitMat
      );
      swHit.position.y = 0.23;
      swGroup.add(swHit);
      registerHit(swHit, { type: 'switch', index: i }, `Toggle Input Switch SW${i}`);

      const swLedMat = regMat(
        new THREE.MeshStandardMaterial({
          color: 0x16241b,
          emissive: 0x26e67c,
          emissiveIntensity: 0,
          roughness: 0.2,
        })
      );
      switchLedMats.push(swLedMat);
      const swLed = new THREE.Mesh(switchMiniLedGeo, swLedMat);
      swLed.position.set(0, 0.055, -0.26);
      swGroup.add(swLed);
    }

    // ================= 160+ INSTANCED 3D GOLD BANANA JACKS + COLOR-CODED SHROUD COLLARS =================
    const terminals = Object.values(terminalRegistry);
    const jackOuterInst = new THREE.InstancedMesh(
      regGeo(new THREE.CylinderGeometry(0.076, 0.084, 0.065, 16)),
      mats.goldJack,
      terminals.length
    );
    const jackBoreInst = new THREE.InstancedMesh(
      regGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.072, 12)),
      mats.jackBore,
      terminals.length
    );
    const powerCollarGeo = regGeo(new THREE.CylinderGeometry(0.098, 0.106, 0.052, 16));
    const jackHitGeo = regGeo(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 12));

    terminals.forEach((term, idx) => {
      const p = board2DToWorld3D(term.x, term.y, 0);
      _scratchDummy.position.set(p.x, DECK_TOP_Y + 0.032, p.z);
      _scratchDummy.rotation.set(0, 0, 0);
      _scratchDummy.scale.set(1, 1, 1);
      _scratchDummy.updateMatrix();
      jackOuterInst.setMatrixAt(idx, _scratchDummy.matrix);
      jackBoreInst.setMatrixAt(idx, _scratchDummy.matrix);

      // Color-coded insulated banana jack shroud collars matching DKT hardware photos
      let collarMat: THREE.MeshStandardMaterial | null = null;
      if (term.id.startsWith('PWR:+5V') || term.id.startsWith('PWR:VCC')) {
        collarMat = mats.powerCollarRed;
      } else if (term.id.startsWith('PWR:GND') || term.id === 'DISP1:CA') {
        collarMat = mats.jackCollarGreen;
      } else if (term.id.startsWith('ZIF')) {
        collarMat = mats.jackCollarBlue;
      } else if (term.id.startsWith('DISP1:')) {
        collarMat = mats.jackCollarYellow;
      }

      if (collarMat) {
        const collar = new THREE.Mesh(powerCollarGeo, collarMat);
        collar.position.set(p.x, DECK_TOP_Y + 0.026, p.z);
        dktRoot.add(collar);
      }

      const hit = new THREE.Mesh(jackHitGeo, invisibleHitMat);
      hit.position.set(p.x, DECK_TOP_Y + 0.065, p.z);
      dktRoot.add(hit);
      registerHit(hit, { type: 'terminal', terminalId: term.id }, `Jack ${term.label}`);
    });
    jackOuterInst.instanceMatrix.needsUpdate = true;
    jackOuterInst.computeBoundingSphere();
    jackBoreInst.instanceMatrix.needsUpdate = true;
    jackBoreInst.computeBoundingSphere();
    dktRoot.add(jackOuterInst);
    dktRoot.add(jackBoreInst);

    // 3 decorative green reference banana jacks (B, C, D) on the right column of the 7-Seg Display module
    for (let rIdx = 1; rIdx <= 3; rIdx++) {
      const refP = board2DToWorld3D(topRow.display.rightColX, topRow.display.sideRowYs[rIdx], 0);
      const refCollar = new THREE.Mesh(powerCollarGeo, mats.jackCollarGreen);
      refCollar.position.set(refP.x, DECK_TOP_Y + 0.026, refP.z);
      dktRoot.add(refCollar);
      const refRing = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.072, 0.08, 0.062, 14)),
        mats.brushedChrome
      );
      refRing.position.set(refP.x, DECK_TOP_Y + 0.032, refP.z);
      dktRoot.add(refRing);
      const refBore = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.068, 12)),
        mats.jackBore
      );
      refBore.position.set(refP.x, DECK_TOP_Y + 0.032, refP.z);
      dktRoot.add(refBore);
    }

    // Subtle glowing ring indicator for hovered/active wiring jack
    const jackHoverRing = new THREE.Mesh(
      regGeo(new THREE.RingGeometry(0.095, 0.145, 24)),
      mats.hoverRing
    );
    jackHoverRing.rotation.x = -Math.PI / 2;
    jackHoverRing.position.y = DECK_TOP_Y + 0.078;
    jackHoverRing.visible = false;
    dktRoot.add(jackHoverRing);

    // ================= DYNAMIC GROUPS: PLACED 3D ICs, 3D PATCH CORDS, LIVE WIRING PREVIEW =================
    const placedICsGroup = new THREE.Group();
    dktRoot.add(placedICsGroup);

    const wiresGroup = new THREE.Group();
    dktRoot.add(wiresGroup);

    const previewWireGroup = new THREE.Group();
    dktRoot.add(previewWireGroup);

    let dynamicInteractables: THREE.Object3D[] = [];
    const icDisposables: Array<{ dispose: () => void }> = [];
    const wireDisposables: Array<{ dispose: () => void }> = [];
    const previewDisposables: Array<{ dispose: () => void }> = [];

    // Live references to placed IC groups for smooth vertical ZIF lift & interactive dragging
    const icGroupByInstance = new Map<
      string,
      { group: THREE.Group; socketId: ZIFSocketId; restPos: THREE.Vector3; partNumber: string; pinCount: number }
    >();

    const clearDynamicGroup = (group: THREE.Group, disposables: Array<{ dispose: () => void }>) => {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
      while (disposables.length > 0) {
        disposables.pop()?.dispose();
      }
    };

    // High-detail multi-part stackable 4mm banana plug geometries
    const plugGoldPinGeo = regGeo(new THREE.CylinderGeometry(0.055, 0.052, 0.05, 14));
    const plugGripBodyGeo = regGeo(new THREE.CylinderGeometry(0.092, 0.102, 0.18, 16));
    const plugRibRingGeo = regGeo(new THREE.TorusGeometry(0.096, 0.011, 8, 18));
    const plugTopCollarGeo = regGeo(new THREE.CylinderGeometry(0.068, 0.076, 0.04, 16));
    const plugTopBoreGeo = regGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.044, 12));
    const plugStrainBootGeo = regGeo(new THREE.CylinderGeometry(0.044, 0.068, 0.15, 12));
    const leadVertGeo = regGeo(new THREE.BoxGeometry(0.022, 0.12, 0.036));
    const leadShoulderGeo = regGeo(new THREE.BoxGeometry(0.09, 0.022, 0.038));

    // Mechanical ZIF lever state (user-controlled UP/DOWN!)
    const initialOccupied = stateRef.current.project.circuit.placedICs
      .filter((ic) => ic.placement.kind === 'zif')
      .map((ic) => (ic.placement.kind === 'zif' ? ic.placement.socketId : 'ZIF1')) as ZIFSocketId[];
    let prevOccupiedSet = new Set<ZIFSocketId>(initialOccupied);
    let leverState: ZifLeverStateMap = createInitialLeverState(initialOccupied);

    const publishUnlockedSocketsAttr = () => {
      const unlocked = ALL_ZIF_SOCKETS.filter((s) => leverState[s]);
      setUnlockedSocketsList(unlocked.join(','));
    };
    publishUnlockedSocketsAttr();

    let lastICSignature = '';
    let lastWireSignature = '';

    // Smooth animation targets for levers, dustbin lid, freq knob & live oscilloscope
    const switchTargetAngles = new Float32Array(16).fill(0.44);
    let powerTargetAngle = -0.28;
    let holdPressed = false;
    let binLidTargetAngle = 0;
    let binLidAutoCloseTimer = 0;
    let freqKnobTargetAngle = 0;

    // Live oscilloscope state matching 2D waveformEngine
    let scopePhaseCycles = 0;
    let prevClockLevel: 0 | 1 = stateRef.current.project.circuit.clock.level;
    let manualScopeHistory: WaveTransitionSample[] = [];
    let lastManualEdgeTs = 0;
    let lastScopeDrawTs = 0;

    // Interactive drag states (IC drag & 3D Wire drag)
    let draggingIC: {
      instanceId: string;
      fromSocketId: ZIFSocketId;
      partNumber: string;
      pinCount: number;
      group: THREE.Group;
      restPos: THREE.Vector3;
      started: boolean;
      hoverSocket: ZIFSocketId | null;
      hoverDustbin: boolean;
    } | null = null;

    let draggingWire: {
      wireId: string;
      from2D: { x: number; y: number };
      to2D: { x: number; y: number };
      started: boolean;
      currentOffset: { dx: number; dy: number };
    } | null = null;

    let liveWireDragOverride: { wireId: string; dx: number; dy: number } | null = null;

    let cameraTransition: {
      pos: THREE.Vector3;
      target: THREE.Vector3;
      active: boolean;
    } = {
      pos: new THREE.Vector3(initCam.position.x, initCam.position.y, initCam.position.z),
      target: new THREE.Vector3(initCam.target.x, initCam.target.y, initCam.target.z),
      active: false,
    };

    // ================= COALESCED ON-DEMAND RENDERER WITH SOFTWARE-WEBGL FENCE PACING =================
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastAnimTs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateScopeCanvas(nowMs: number, dt: number, force = false): boolean {
      const { circuit } = stateRef.current.project;
      const pulseActive = circuit.powerOn && circuit.pulse.running;
      const autoActive = circuit.powerOn && circuit.clock.autoRunning;
      const isPeriodic = pulseActive || autoActive;
      const activeFreqHz = pulseActive ? circuit.pulse.frequencyHz : circuit.clock.frequencyHz;
      const activeDuty = pulseActive ? circuit.pulse.dutyCyclePercent : circuit.clock.dutyCyclePercent;
      const sourceLabel = pulseActive ? 'PULSE' : 'CLK';

      if (isPeriodic) {
        scopePhaseCycles = (scopePhaseCycles + dt * activeFreqHz) % 1000;
      }

      const recentManual =
        circuit.powerOn && !isPeriodic && lastManualEdgeTs > 0 && nowMs - lastManualEdgeTs < 3000;
      const shouldStream = isPeriodic || recentManual;

      if (force || (shouldStream && nowMs - lastScopeDrawTs >= (isSoftwareGl ? 140 : 30))) {
        lastScopeDrawTs = nowMs;
        drawScopeScreen(scopeAsset.ctx, {
          powerOn: circuit.powerOn,
          isPeriodic,
          sourceLabel,
          freqHz: activeFreqHz,
          dutyPercent: activeDuty,
          phaseCycles: scopePhaseCycles,
          currentLevel: circuit.clock.level,
          historySamples: manualScopeHistory,
          nowMs,
        });
        scopeAsset.texture.needsUpdate = true;
      }
      return shouldStream;
    }

    function stepAnimations(dt: number, nowMs: number): boolean {
      let needsAnotherFrame = false;

      // 1. Camera preset glide
      if (cameraTransition.active) {
        if (isSoftwareGl) {
          camera.position.copy(cameraTransition.pos);
          controls.target.copy(cameraTransition.target);
          cameraTransition.active = false;
        } else {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraTransition.pos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraTransition.pos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraTransition.pos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraTransition.target.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraTransition.target.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraTransition.target.z, lambda, dt);
          if (
            camera.position.distanceTo(cameraTransition.pos) < 0.015 &&
            controls.target.distanceTo(cameraTransition.target) < 0.015
          ) {
            camera.position.copy(cameraTransition.pos);
            controls.target.copy(cameraTransition.target);
            cameraTransition.active = false;
          } else {
            needsAnotherFrame = true;
          }
        }
      }

      // 2. Smooth 3D toggle switch lever throws
      for (let i = 0; i < 16; i++) {
        const cur = switchPivots[i].rotation.x;
        const tgt = switchTargetAngles[i];
        if (Math.abs(cur - tgt) > 0.005) {
          switchPivots[i].rotation.x = isSoftwareGl ? tgt : THREE.MathUtils.damp(cur, tgt, 18, dt);
          if (!isSoftwareGl) needsAnotherFrame = true;
        }
      }

      // 3. Smooth ZIF cam-lock lever rotation & unlocked IC seating lift
      for (const [sockId, pivot] of zifLeverPivots.entries()) {
        const isUnlocked = leverState[sockId];
        const tgt = getLeverTargetAngleRad(isUnlocked);
        if (Math.abs(pivot.rotation.x - tgt) > 0.005) {
          pivot.rotation.x = isSoftwareGl ? tgt : THREE.MathUtils.damp(pivot.rotation.x, tgt, 14, dt);
          if (!isSoftwareGl) needsAnotherFrame = true;
        }

        const ledMat = zifLeverLedMats.get(sockId);
        if (ledMat) {
          ledMat.color.setHex(isUnlocked ? 0x26e880 : 0x5c3a14);
          ledMat.emissive.setHex(isUnlocked ? 0x16d66e : 0xb85810);
          ledMat.emissiveIntensity = isUnlocked ? 0.95 : 0.3;
        }
      }

      for (const [instId, info] of icGroupByInstance.entries()) {
        if (draggingIC && draggingIC.started && draggingIC.instanceId === instId) continue;
        const liftY = info.restPos.y + getICVerticalLift(leverState[info.socketId]);
        if (Math.abs(info.group.position.y - liftY) > 0.002) {
          info.group.position.y = isSoftwareGl
            ? liftY
            : THREE.MathUtils.damp(info.group.position.y, liftY, 16, dt);
          if (!isSoftwareGl) needsAnotherFrame = true;
        }
      }

      // 4. Power rocker tilt, Hold plunger travel & Frequency knob rotation
      if (Math.abs(powerRockerPivot.rotation.x - powerTargetAngle) > 0.005) {
        powerRockerPivot.rotation.x = isSoftwareGl
          ? powerTargetAngle
          : THREE.MathUtils.damp(powerRockerPivot.rotation.x, powerTargetAngle, 16, dt);
        if (!isSoftwareGl) needsAnotherFrame = true;
      }

      const holdTargetY = DECK_TOP_Y + (holdPressed ? 0.028 : 0.062);
      if (Math.abs(holdPlunger.position.y - holdTargetY) > 0.002) {
        holdPlunger.position.y = isSoftwareGl
          ? holdTargetY
          : THREE.MathUtils.damp(holdPlunger.position.y, holdTargetY, 22, dt);
        if (!isSoftwareGl) needsAnotherFrame = true;
      }

      if (Math.abs(freqKnobRotor.rotation.y - freqKnobTargetAngle) > 0.005) {
        freqKnobRotor.rotation.y = isSoftwareGl
          ? freqKnobTargetAngle
          : THREE.MathUtils.damp(freqKnobRotor.rotation.y, freqKnobTargetAngle, 14, dt);
        if (!isSoftwareGl) needsAnotherFrame = true;
      }

      // 5. Animated 3D Dustbin hinged lid
      if (binLidAutoCloseTimer > 0) {
        binLidAutoCloseTimer = Math.max(0, binLidAutoCloseTimer - dt);
        if (binLidAutoCloseTimer === 0 && !(draggingIC && draggingIC.hoverDustbin)) {
          binLidTargetAngle = 0;
        } else {
          needsAnotherFrame = true;
        }
      }
      if (Math.abs(binLidPivot.rotation.x - binLidTargetAngle) > 0.008) {
        binLidPivot.rotation.x = isSoftwareGl
          ? binLidTargetAngle
          : THREE.MathUtils.damp(binLidPivot.rotation.x, binLidTargetAngle, 12, dt);
        if (!isSoftwareGl) needsAnotherFrame = true;
      }

      // 6. Live scrolling 3D OLED Oscilloscope
      if (updateScopeCanvas(nowMs, dt, false)) {
        needsAnotherFrame = true;
      }

      return needsAnotherFrame;
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastAnimTs) / 1000));
        lastAnimTs = now;

        const keepAnimating = stepAnimations(dt, now);
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || keepAnimating) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', () => {
      requestRender();
    });
    controls.addEventListener('start', () => {
      cameraTransition.active = false;
    });

    // ================= REBUILD DYNAMIC 3D ICs & 3D PATCH CORDS FROM STORE =================
    const rebuildPlacedICs = () => {
      const { project: proj, simulation: sim, selectedICInstanceId: selIC } = stateRef.current;
      const icSig = proj.circuit.placedICs
        .map((ic) => {
          const def = getICDefinition(ic.partNumber);
          const therm = computeICThermalProfile(
            proj.circuit.powerOn,
            def,
            sim.icStates[ic.instanceId],
            sim.diagnostics,
            ic.instanceId
          );
          const loc = ic.placement.kind === 'zif' ? ic.placement.socketId : 'bb';
          return `${ic.instanceId}:${ic.partNumber}:${loc}:${selIC === ic.instanceId ? 1 : 0}:${therm.state}:${therm.intensity.toFixed(2)}`;
        })
        .join('|');

      if (icSig === lastICSignature) return;
      lastICSignature = icSig;

      clearDynamicGroup(placedICsGroup, icDisposables);
      icGroupByInstance.clear();
      dynamicInteractables = dynamicInteractables.filter((o) => o.userData?.action?.type !== 'placed-ic');

      const occupied = new Set<ZIFSocketId>();

      for (const ic of proj.circuit.placedICs) {
        if (ic.placement.kind !== 'zif') continue;
        const sockId = ic.placement.socketId;
        occupied.add(sockId);
        const def = getICDefinition(ic.partNumber);
        if (!def) continue;

        const zif = getZifLayout(sockId, BOARD_WIDTH);
        const zifCenterX = zif.bodyX + zif.bodyW / 2;
        const halfPins = def.pinCount / 2;
        // Mount 3D DIP IC directly into the compact Textool ZIF pin slots (zifPinStartY / zifPinStepY)
        const icLen2D = Math.max(40, (halfPins - 1) * zif.zifPinStepY + 18);
        const icCenterY2D = zif.zifPinStartY + ((halfPins - 1) * zif.zifPinStepY) / 2;
        const icPos = board2DToWorld3D(zifCenterX, icCenterY2D, 0.215);
        const bodyW = zif.bodyW * 0.54 * WORLD_SCALE;
        const bodyD = icLen2D * WORLD_SCALE;
        const bodyH = 0.155;

        const icGroup = new THREE.Group();
        const restPos = new THREE.Vector3(icPos.x, icPos.y, icPos.z);
        icGroup.position.set(restPos.x, restPos.y + getICVerticalLift(leverState[sockId]), restPos.z);
        placedICsGroup.add(icGroup);
        icGroupByInstance.set(ic.instanceId, {
          group: icGroup,
          socketId: sockId,
          restPos,
          partNumber: ic.partNumber,
          pinCount: def.pinCount,
        });

        const cacheKey = `${ic.partNumber}:${def.pinCount}`;
        let topTex = chipTextureCache.get(cacheKey);
        if (!topTex) {
          topTex = createChipTopTexture(ic.partNumber, def.pinCount, maxAniso);
          chipTextureCache.set(cacheKey, topTex);
        }

        const thermal = computeICThermalProfile(
          proj.circuit.powerOn,
          def,
          sim.icStates[ic.instanceId],
          sim.diagnostics,
          ic.instanceId
        );
        const isSelected = selIC === ic.instanceId;

        const topMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: topTex,
          roughness: 0.52,
          metalness: 0.06,
          emissive:
            thermal.state === 'stressed'
              ? new THREE.Color(0xff3b14)
              : thermal.state === 'nominal'
              ? new THREE.Color(0xd64b12)
              : isSelected
              ? new THREE.Color(0x284e68)
              : new THREE.Color(0x000000),
          emissiveIntensity:
            thermal.state === 'stressed'
              ? 0.55 + thermal.intensity * 0.85
              : thermal.state === 'nominal'
              ? thermal.coreOpacity * 0.22
              : isSelected
              ? 0.22
              : 0,
        });
        icDisposables.push(topMat);

        const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyD);
        icDisposables.push(bodyGeo);
        const bodyMesh = new THREE.Mesh(bodyGeo, [
          mats.dipEpoxySide,
          mats.dipEpoxySide,
          topMat,
          mats.dipEpoxySide,
          mats.dipEpoxySide,
          mats.dipEpoxySide,
        ]);
        bodyMesh.position.y = bodyH / 2 + 0.025;
        bodyMesh.castShadow = true;
        bodyMesh.receiveShadow = true;
        icGroup.add(bodyMesh);

        for (let pIdx = 0; pIdx < halfPins; pIdx++) {
          const pinZ = (pIdx - (halfPins - 1) / 2) * zif.zifPinStepY * WORLD_SCALE;
          for (const side of [-1, 1]) {
            const shoulder = new THREE.Mesh(leadShoulderGeo, mats.dipLeadSilver);
            shoulder.position.set(side * (bodyW / 2 + 0.032), 0.08, pinZ);
            icGroup.add(shoulder);

            const leg = new THREE.Mesh(leadVertGeo, mats.dipLeadSilver);
            leg.position.set(side * (bodyW / 2 + 0.062), 0.028, pinZ);
            icGroup.add(leg);
          }
        }

        if (isSelected) {
          const rimGeo = new THREE.EdgesGeometry(bodyGeo);
          const rimMat = new THREE.LineBasicMaterial({ color: 0xff6b2b });
          icDisposables.push(rimGeo, rimMat);
          const rim = new THREE.LineSegments(rimGeo, rimMat);
          rim.position.copy(bodyMesh.position);
          icGroup.add(rim);
        }

        bodyMesh.userData.action = {
          type: 'placed-ic',
          instanceId: ic.instanceId,
          socketId: sockId,
        } as InteractableAction;
        bodyMesh.userData.label = `IC ${ic.partNumber} (${sockId.replace('ZIF', 'Soc-')}) — Release teal-tipped lever UP to move or discard`;
        dynamicInteractables.push(bodyMesh);
      }

      // Reconcile mechanical ZIF lever state when occupancy changes (preserve manual toggles!)
      leverState = reconcileLeverState(leverState, prevOccupiedSet, occupied);
      prevOccupiedSet = occupied;
      publishUnlockedSocketsAttr();

      for (const sockId of ALL_ZIF_SOCKETS) {
        const hitMesh = zifEmptyHitMeshes.get(sockId);
        if (hitMesh) hitMesh.visible = !occupied.has(sockId);
      }
    };

    const build3DBananaPlug = (
      anchor: THREE.Vector3,
      exitPt: THREE.Vector3,
      bootMat: THREE.MeshStandardMaterial
    ): THREE.Group => {
      const g = new THREE.Group();
      g.position.copy(anchor);

      // 1. Gold-plated 4mm banana contact base seated inside jack
      const pinBase = new THREE.Mesh(plugGoldPinGeo, mats.goldJack);
      pinBase.position.y = 0.02;
      g.add(pinBase);

      // 2. Fluted insulated barrel grip body
      const grip = new THREE.Mesh(plugGripBodyGeo, bootMat);
      grip.position.y = 0.11;
      grip.castShadow = true;
      g.add(grip);

      // Tactile grip ribs around plug barrel
      for (const ry of [0.08, 0.14]) {
        const rib = new THREE.Mesh(plugRibRingGeo, bootMat);
        rib.rotation.x = Math.PI / 2;
        rib.position.y = ry;
        g.add(rib);
      }

      // 3. Recessed top metallic stackable socket ring + dark central bore
      const topCollar = new THREE.Mesh(plugTopCollarGeo, mats.brushedChrome);
      topCollar.position.y = 0.205;
      g.add(topCollar);

      const topBore = new THREE.Mesh(plugTopBoreGeo, mats.jackBore);
      topBore.position.y = 0.21;
      g.add(topBore);

      // 4. Oriented tapered silicone strain-relief collar aligned to wire exit tangent
      _scratchDir.subVectors(exitPt, anchor).normalize();
      const strainBoot = new THREE.Mesh(plugStrainBootGeo, bootMat);
      _scratchQuat.setFromUnitVectors(_scratchUp, _scratchDir);
      strainBoot.quaternion.copy(_scratchQuat);
      strainBoot.position.copy(_scratchDir).multiplyScalar(0.115);
      strainBoot.position.y += 0.12;
      g.add(strainBoot);

      return g;
    };

    const rebuildWires = (force = false) => {
      const { project: proj, selectedWireId: selId, selectedWireIds: selIds } = stateRef.current;
      const dragSig = liveWireDragOverride
        ? `${liveWireDragOverride.wireId}:${Math.round(liveWireDragOverride.dx)},${Math.round(liveWireDragOverride.dy)}`
        : '';
      const wireSig =
        proj.circuit.wires
          .map(
            (w) =>
              `${w.id}:${w.from}:${w.to}:${w.color}:${w.kind}:${w.controlOffset?.dx ?? 'a'}:${w.controlOffset?.dy ?? 'a'}:${selId === w.id || selIds.includes(w.id) ? 1 : 0}`
          )
          .join('|') +
        '|drag:' +
        dragSig;

      if (!force && wireSig === lastWireSignature) return;
      lastWireSignature = wireSig;

      clearDynamicGroup(wiresGroup, wireDisposables);
      dynamicInteractables = dynamicInteractables.filter((o) => o.userData?.action?.type !== 'wire');

      proj.circuit.wires.forEach((wire, idx) => {
        const fromG = terminalRegistry[wire.from];
        const toG = terminalRegistry[wire.to];
        if (!fromG || !toG) return;

        const effectiveOffset =
          liveWireDragOverride && liveWireDragOverride.wireId === wire.id
            ? { dx: liveWireDragOverride.dx, dy: liveWireDragOverride.dy }
            : wire.controlOffset && (wire.controlOffset.dx !== 0 || wire.controlOffset.dy !== 0)
            ? wire.controlOffset
            : undefined;

        const pts = build3DCordCurvePoints(fromG, toG, effectiveOffset, wire.kind, idx, BOARD_WIDTH);
        const curve = new THREE.CatmullRomCurve3(
          pts.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
          false,
          'centripetal',
          0.5
        );
        const radius = wire.kind === 'jumper' ? 0.028 : 0.036;
        const tubeGeo = new THREE.TubeGeometry(curve, isSoftwareGl ? 32 : 52, radius, isSoftwareGl ? 8 : 10, false);
        wireDisposables.push(tubeGeo);

        const isSel = selId === wire.id || selIds.includes(wire.id);
        const mat = isSel ? mats.wireSelectedMaterial : mats.wireMaterials[wire.color];
        const cordMesh = new THREE.Mesh(tubeGeo, mat);
        cordMesh.castShadow = true;
        wiresGroup.add(cordMesh);

        // Ergonomic invisible hit tube so sleek cords are effortless to click & drag in 3D
        const hitTubeGeo = new THREE.TubeGeometry(curve, 20, 0.095, 6, false);
        wireDisposables.push(hitTubeGeo);
        const cordHitMesh = new THREE.Mesh(hitTubeGeo, invisibleHitMat);
        cordHitMesh.userData.action = { type: 'wire', wireId: wire.id } as InteractableAction;
        cordHitMesh.userData.label = `Patch Cord (${wire.from} ↔ ${wire.to}) — Drag to shape · Double-click or Del to remove`;
        wiresGroup.add(cordHitMesh);
        dynamicInteractables.push(cordHitMesh);

        const bootMat = mats.wireBootMaterials[wire.color];
        _scratchVecA.set(pts[0].x, DECK_TOP_Y + 0.04, pts[0].z);
        _scratchVecB.set(pts[1].x, pts[1].y, pts[1].z);
        wiresGroup.add(build3DBananaPlug(_scratchVecA.clone(), _scratchVecB.clone(), bootMat));

        const lastIdx = pts.length - 1;
        _scratchVecA.set(pts[lastIdx].x, DECK_TOP_Y + 0.04, pts[lastIdx].z);
        _scratchVecB.set(pts[lastIdx - 1].x, pts[lastIdx - 1].y, pts[lastIdx - 1].z);
        wiresGroup.add(build3DBananaPlug(_scratchVecA.clone(), _scratchVecB.clone(), bootMat));
      });
    };

    const updateLiveWiringPreview = (cursor2D: { x: number; y: number } | null) => {
      clearDynamicGroup(previewWireGroup, previewDisposables);
      const { wiringFrom: fromId, selectedWireColor: color } = stateRef.current;
      if (!fromId || !cursor2D) return;
      const fromG = terminalRegistry[fromId];
      if (!fromG) return;
      if (Math.hypot(cursor2D.x - fromG.x, cursor2D.y - fromG.y) < 6) return;

      const pts = build3DCordCurvePoints(fromG, cursor2D, undefined, 'patch-cord', 0, BOARD_WIDTH);
      const curve = new THREE.CatmullRomCurve3(
        pts.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
        false,
        'centripetal',
        0.5
      );
      const geo = new THREE.TubeGeometry(curve, 32, 0.036, 8, false);
      previewDisposables.push(geo);
      const mesh = new THREE.Mesh(geo, mats.wireMaterials[color]);
      previewWireGroup.add(mesh);
    };

    const syncFromStore = () => {
      const { project: proj, simulation: sim } = stateRef.current;
      const { circuit } = proj;
      const nowMs = performance.now();

      // Record manual/single-step clock transitions for live oscilloscope history scrolling
      if (circuit.clock.level !== prevClockLevel) {
        prevClockLevel = circuit.clock.level;
        if (circuit.powerOn && !circuit.clock.autoRunning && !circuit.pulse.running) {
          manualScopeHistory = [
            ...manualScopeHistory.filter((s) => nowMs - s.tMs < 4000),
            { tMs: nowMs, level: circuit.clock.level },
          ];
          lastManualEdgeTs = nowMs;
        }
      }

      // 1. Main Power Switch ON/OFF visual color & tilt + status LEDs
      powerTargetAngle = circuit.powerOn ? -0.28 : 0.28;
      pwrPaddle.material = circuit.powerOn ? rockerMatsOn : rockerMatsOff;

      const hasFault = sim.diagnostics.some((d) => d.severity === 'error');
      pwr5vMat.emissiveIntensity = circuit.powerOn ? 1.25 : 0.0;
      pwr5vMat.color.setHex(circuit.powerOn ? 0x18c45e : 0x0f2116);
      pwrFltMat.emissiveIntensity = circuit.powerOn && hasFault ? 1.7 : 0.0;
      pwrFltMat.color.setHex(circuit.powerOn && hasFault ? 0xff2824 : 0x14181e);

      // 2. Clock mode labeled buttons, trigger plunger, freq knob & OLED Scope
      modeButtonMeshes.manual.material =
        circuit.clock.mode === 'manual' ? modeKeycapMats.manual.active : modeKeycapMats.manual.idle;
      modeButtonMeshes['single-step'].material =
        circuit.clock.mode === 'single-step'
          ? modeKeycapMats['single-step'].active
          : modeKeycapMats['single-step'].idle;
      modeButtonMeshes.auto.material =
        circuit.clock.mode === 'auto' ? modeKeycapMats.auto.active : modeKeycapMats.auto.idle;
      pulseBtn.material = circuit.pulse.running ? pulseKeycapActive : pulseKeycapIdle;

      if (circuit.clock.mode === 'manual') {
        holdPlunger.material =
          holdPressed || circuit.clock.level === 1 ? plungerMats.holdActive : plungerMats.holdIdle;
      } else if (circuit.clock.mode === 'single-step') {
        holdPlunger.material = plungerMats.stepIdle;
      } else {
        holdPlunger.material = circuit.clock.autoRunning
          ? plungerMats.runActive
          : plungerMats.runIdle;
      }

      const activeFreq = circuit.pulse.running ? circuit.pulse.frequencyHz : circuit.clock.frequencyHz;
      const freqIdx = Math.max(
        0,
        FREQ_PRESETS_HZ.findIndex((f) => Math.abs(f - activeFreq) < 0.05)
      );
      freqKnobTargetAngle = -((freqIdx / (FREQ_PRESETS_HZ.length - 1)) * 2.4 - 1.2);

      updateScopeCanvas(nowMs, 0, true);

      // 3. 7-Segment Display segments (DISP1 LTS542 Common-Anode)
      const disp = sim.displays?.DISP1;
      const segKeys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'] as const;
      for (const k of segKeys) {
        const lit = Boolean(circuit.powerOn && disp?.segments?.[k]);
        sevenSegMats[k].color.setHex(lit ? 0xff3024 : 0x201515);
        sevenSegMats[k].emissiveIntensity = lit ? 1.85 : 0.0;
      }

      // 4. 16x Output Monitor LEDs (L0 - L15):
      // Strictly NO LIGHT (dark unlit charcoal-smoke 0x14181e) when output is 0 / Z / OFF,
      // and vivid crimson RED (0xff1e1e) when output is 1 (true)!
      for (let i = 0; i < 16; i++) {
        const lvl: LogicLevel = sim.ledStates?.[i] ?? 'Z';
        const mat = ledMats[i];
        const halo = ledHaloMeshes[i];
        if (!circuit.powerOn || lvl === 0 || lvl === 'Z') {
          mat.color.setHex(0x14181e);
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0.0;
          mat.roughness = 0.45;
          mat.clearcoat = 0.22;
          halo.visible = false;
        } else if (lvl === 1) {
          mat.color.setHex(0xff1e1e);
          mat.emissive.setHex(0xff0814);
          mat.emissiveIntensity = 2.25;
          mat.roughness = 0.12;
          mat.clearcoat = 0.96;
          halo.material = ledRedHaloMat;
          halo.visible = true;
        } else {
          mat.color.setHex(0xffb424);
          mat.emissive.setHex(0xe07800);
          mat.emissiveIntensity = 1.5;
          mat.roughness = 0.15;
          mat.clearcoat = 0.9;
          halo.material = ledAmberHaloMat;
          halo.visible = true;
        }
      }

      // 5. 16x Toggle Switch levers + mini LEDs
      for (let i = 0; i < 16; i++) {
        const hi = circuit.switches[i] === 1;
        switchTargetAngles[i] = hi ? -0.44 : 0.44;
        switchLedMats[i].color.setHex(circuit.powerOn && hi ? 0x26e880 : 0x16241b);
        switchLedMats[i].emissiveIntensity = circuit.powerOn && hi ? 1.35 : 0.0;
      }

      // 6. Placed 3D DIP ICs & 3D Patch Cords
      rebuildPlacedICs();
      rebuildWires();

      if (!stateRef.current.wiringFrom) {
        updateLiveWiringPreview(null);
      }

      requestRender();
    };

    // ================= RAYCASTING & INTERACTIVE DRAGGING =================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTs = 0;
    let lastWireClick = { id: '', at: 0 };

    const setPointerFromEvent = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getFirstHit = (): { action: InteractableAction; label: string } | null => {
      raycaster.setFromCamera(pointerNdc, camera);
      const targets = [...interactables, ...dynamicInteractables];
      const hits = raycaster.intersectObjects(targets, false);
      const visibleHits: Array<{ action: InteractableAction; label: string; distance: number }> = [];
      for (const h of hits) {
        if (!h.object.visible) continue;
        const action = h.object.userData?.action as InteractableAction | undefined;
        if (action) {
          visibleHits.push({
            action,
            label: String(h.object.userData?.label ?? ''),
            distance: h.distance,
          });
        }
      }
      if (visibleHits.length === 0) return null;
      // If a ZIF cam-lock lever is directly under the cursor behind an overhead jumper cord,
      // prioritize the lever so users can always release/lock sockets effortlessly.
      if (visibleHits[0].action.type === 'wire') {
        const leverHitMatch = visibleHits.find(
          (vh) => vh.action.type === 'zif-lever' && vh.distance - visibleHits[0].distance < 1.2
        );
        if (leverHitMatch) {
          return { action: leverHitMatch.action, label: leverHitMatch.label };
        }
      }
      return { action: visibleHits[0].action, label: visibleHits[0].label };
    };

    const showICDropTargets = (pinCount: number, excludeSocketId: ZIFSocketId) => {
      for (const sockId of ALL_ZIF_SOCKETS) {
        const frame = zifDropTargetMeshes.get(sockId);
        const bounds = zifWorldBounds.get(sockId);
        if (!frame || !bounds) continue;
        if (sockId === excludeSocketId) {
          frame.visible = false;
          continue;
        }
        const check = canDropICIntoSocket(
          leverState,
          prevOccupiedSet,
          sockId,
          pinCount <= bounds.maxPins
        );
        frame.visible = check.allowed;
      }
    };

    const hideAllICDropTargets = () => {
      for (const frame of zifDropTargetMeshes.values()) {
        frame.visible = false;
      }
      binDropRing.visible = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      setPointerFromEvent(e);

      // Active 3D IC Dragging (only active when its ZIF lever was UP / unlocked!)
      if (draggingIC) {
        const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (!draggingIC.started && dist > 5) {
          draggingIC.started = true;
          controls.enabled = false;
          showICDropTargets(draggingIC.pinCount, draggingIC.fromSocketId);
          renderer.domElement.style.cursor = 'grabbing';
        }
        if (draggingIC.started) {
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(_dragIcPlane, _scratchVecA)) {
            // Compute proximity to the 3D Dustbin so the IC smoothly zooms out (shrinks) as it approaches the bin
            const distToBin = Math.hypot(_scratchVecA.x - binPos.x, _scratchVecA.z - binPos.z);
            const prox = Math.max(0, Math.min(1, (1.6 - distToBin) / 1.15));
            const overBin = distToBin < 0.78;
            draggingIC.hoverDustbin = overBin;

            // Zoom out (shrink) the dragged 3D IC from 1.0 down to 0.34 near/over the open Dustbin mouth
            const icScale = 1.0 - prox * 0.66;
            draggingIC.group.scale.setScalar(icScale);
            draggingIC.group.rotation.set(prox * 0.42, 0, -prox * 0.18);
            draggingIC.group.position.set(
              _scratchVecA.x,
              DECK_TOP_Y + 0.62 - prox * 0.14,
              _scratchVecA.z
            );

            binDropRing.visible = prox > 0.15;
            binLidTargetAngle = prox > 0.05 ? -1.24 * Math.min(1, prox * 1.4) : 0;
            binGroup.scale.setScalar(1 + prox * 0.08);

            // Detect hovering over a target ZIF socket
            let hoveredSock: ZIFSocketId | null = null;
            if (!overBin) {
              for (const sockId of ALL_ZIF_SOCKETS) {
                const b = zifWorldBounds.get(sockId);
                if (!b) continue;
                if (
                  Math.abs(_scratchVecA.x - b.cx) <= b.halfW &&
                  Math.abs(_scratchVecA.z - b.cz) <= b.halfD
                ) {
                  hoveredSock = sockId;
                  break;
                }
              }
            }
            draggingIC.hoverSocket = hoveredSock;

            if (overBin) {
              setHoverLabel(`Release to discard ${draggingIC.partNumber} into Dustbin`);
            } else if (hoveredSock && hoveredSock !== draggingIC.fromSocketId) {
              const b = zifWorldBounds.get(hoveredSock)!;
              const check = canDropICIntoSocket(
                leverState,
                prevOccupiedSet,
                hoveredSock,
                draggingIC.pinCount <= b.maxPins
              );
              setHoverLabel(
                check.allowed
                  ? `Release to seat ${draggingIC.partNumber} into ${hoveredSock.replace('ZIF', 'Soc-')}`
                  : check.reason ?? 'Cannot drop here'
              );
            } else {
              setHoverLabel(`Moving ${draggingIC.partNumber} — drop onto an open ZIF socket or Dustbin`);
            }
            requestRender();
          }
        }
        return;
      }

      // Active 3D Patch Cord Dragging (sculpts cord path smoothly!)
      if (draggingWire) {
        const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (!draggingWire.started && dist > 5) {
          draggingWire.started = true;
          controls.enabled = false;
          renderer.domElement.style.cursor = 'grabbing';
        }
        if (draggingWire.started) {
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(_deckPlane, _scratchVecA)) {
            const cur2D = world3DToBoard2D(_scratchVecA.x, _scratchVecA.z, BOARD_WIDTH);
            const midX = (draggingWire.from2D.x + draggingWire.to2D.x) * 0.5;
            const midY = (draggingWire.from2D.y + draggingWire.to2D.y) * 0.5;
            const dx = Math.max(-420, Math.min(420, (cur2D.x - midX) * 1.45));
            const dy = Math.max(-320, Math.min(320, (cur2D.y - midY) * 1.45));
            draggingWire.currentOffset = { dx, dy };
            liveWireDragOverride = { wireId: draggingWire.wireId, dx, dy };
            rebuildWires(true);
            requestRender();
          }
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverTs < 32) return;
      lastHoverTs = now;

      const hit = getFirstHit();
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoverLabel(hit && hit.action.type !== 'terminal' ? hit.label : null);

      if (hit && hit.action.type === 'terminal') {
        const term = terminalRegistry[hit.action.terminalId];
        if (term) {
          const p = board2DToWorld3D(term.x, term.y, 0.078);
          jackHoverRing.position.set(p.x, p.y, p.z);
          jackHoverRing.visible = true;
          if (stateRef.current.wiringFrom) {
            updateLiveWiringPreview({ x: term.x, y: term.y });
          }
          requestRender();
        }
      } else {
        if (jackHoverRing.visible) {
          jackHoverRing.visible = false;
          requestRender();
        }
        if (stateRef.current.wiringFrom) {
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(_deckPlane, _scratchVecA)) {
            const b2d = world3DToBoard2D(_scratchVecA.x, _scratchVecA.z, BOARD_WIDTH);
            updateLiveWiringPreview(b2d);
            requestRender();
          }
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      setPointerFromEvent(e);
      const hit = getFirstHit();
      if (!hit) return;

      const act = hit.action;
      if (act.type === 'clock-trigger') {
        const mode = stateRef.current.project.circuit.clock.mode;
        if (mode === 'manual') {
          holdPressed = true;
          void useLabStore.getState().triggerManualClockPress(true);
          requestRender();
        }
        return;
      }

      if (act.type === 'placed-ic') {
        const check = canMoveOrRemoveIC(leverState, act.socketId);
        if (!check.allowed) {
          // Strict mechanical lock: warn user if they try to drag a locked IC
          useLabStore.getState().setSelectedICInstanceId(act.instanceId);
          showNotice(check.reason ?? 'Release the ZIF socket lever UP first');
          return;
        }
        const info = icGroupByInstance.get(act.instanceId);
        if (info) {
          controls.enabled = false;
          draggingIC = {
            instanceId: act.instanceId,
            fromSocketId: act.socketId,
            partNumber: info.partNumber,
            pinCount: info.pinCount,
            group: info.group,
            restPos: info.restPos,
            started: false,
            hoverSocket: null,
            hoverDustbin: false,
          };
        }
        return;
      }

      if (act.type === 'wire') {
        const wireObj = stateRef.current.project.circuit.wires.find((w) => w.id === act.wireId);
        if (wireObj) {
          const fromG = terminalRegistry[wireObj.from];
          const toG = terminalRegistry[wireObj.to];
          if (fromG && toG) {
            controls.enabled = false;
            draggingWire = {
              wireId: wireObj.id,
              from2D: { x: fromG.x, y: fromG.y },
              to2D: { x: toG.x, y: toG.y },
              started: false,
              currentOffset: wireObj.controlOffset ?? { dx: 0, dy: 0 },
            };
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (holdPressed) {
        holdPressed = false;
        void useLabStore.getState().triggerManualClockPress(false);
        requestRender();
      }

      // Finish 3D IC Dragging
      if (draggingIC) {
        const drag = draggingIC;
        draggingIC = null;
        controls.enabled = true;
        hideAllICDropTargets();
        binGroup.scale.setScalar(1);
        renderer.domElement.style.cursor = 'grab';

        const store = useLabStore.getState();
        if (drag.started) {
          if (drag.hoverDustbin) {
            binLidTargetAngle = -1.24;
            binLidAutoCloseTimer = 0.65;
            drag.group.scale.setScalar(0.08);
            drag.group.position.set(binPos.x, DECK_TOP_Y + 0.25, binPos.z);
            store.removeIC(drag.instanceId);
            showNotice(`Discarded ${drag.partNumber} into IC Dustbin`);
          } else {
            // Reset scale & rotation when returning to socket or seating into new socket
            drag.group.scale.setScalar(1);
            drag.group.rotation.set(0, 0, 0);
            if (drag.hoverSocket && drag.hoverSocket !== drag.fromSocketId) {
              const b = zifWorldBounds.get(drag.hoverSocket);
              const check = canDropICIntoSocket(
                leverState,
                prevOccupiedSet,
                drag.hoverSocket,
                Boolean(b && drag.pinCount <= b.maxPins)
              );
              if (check.allowed) {
                const res = store.moveICToSocket(drag.instanceId, drag.hoverSocket);
                if (!res.ok && res.error) {
                  drag.group.position.copy(drag.restPos);
                  showNotice(res.error);
                } else {
                  showNotice(
                    `Seated ${drag.partNumber} into ${drag.hoverSocket.replace('ZIF', 'Soc-')} (lever clamped)`
                  );
                }
              } else {
                drag.group.position.copy(drag.restPos);
                if (check.reason) showNotice(check.reason);
              }
            } else {
              drag.group.position.copy(drag.restPos);
            }
          }
          binLidTargetAngle = drag.hoverDustbin ? -1.24 : 0;
          requestRender();
          return;
        } else {
          // Simple click on unlocked IC selects it
          drag.group.scale.setScalar(1);
          drag.group.rotation.set(0, 0, 0);
          store.setSelectedICInstanceId(drag.instanceId);
          requestRender();
          return;
        }
      }

      // Finish 3D Patch Cord Dragging
      if (draggingWire) {
        const wDrag = draggingWire;
        draggingWire = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = 'grab';
        const store = useLabStore.getState();

        if (wDrag.started) {
          liveWireDragOverride = null;
          store.updateWireOffset(wDrag.wireId, wDrag.currentOffset.dx, wDrag.currentOffset.dy);
          store.setSelectedWireId(wDrag.wireId);
          rebuildWires(true);
          requestRender();
          return;
        } else {
          // Click or Double-click on 3D wire
          const now = performance.now();
          if (lastWireClick.id === wDrag.wireId && now - lastWireClick.at < 360) {
            lastWireClick = { id: '', at: 0 };
            store.removeWire(wDrag.wireId);
            showNotice('Removed patch cord connection');
          } else {
            lastWireClick = { id: wDrag.wireId, at: now };
            store.setSelectedWireId(wDrag.wireId);
          }
          requestRender();
          return;
        }
      }

      if (e.button !== 0) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Was an OrbitControls camera drag

      setPointerFromEvent(e);
      const hit = getFirstHit();
      const store = useLabStore.getState();

      if (!hit) {
        if (store.wiringFrom) {
          store.cancelWiring();
          updateLiveWiringPreview(null);
          requestRender();
        } else if (store.selectedWireId) {
          store.setSelectedWireId(null);
        }
        return;
      }

      const act = hit.action;
      switch (act.type) {
        case 'power':
          store.togglePower();
          break;
        case 'clock-mode':
          store.setClockMode(act.mode);
          break;
        case 'clock-trigger': {
          const mode = store.project.circuit.clock.mode;
          if (mode === 'single-step') {
            void store.triggerSingleStepClock();
          } else if (mode === 'auto') {
            store.toggleAutoClock();
          }
          break;
        }
        case 'clock-freq-knob': {
          const circuit = store.project.circuit;
          const isPulse = circuit.pulse.running;
          const curHz = isPulse ? circuit.pulse.frequencyHz : circuit.clock.frequencyHz;
          const idx = FREQ_PRESETS_HZ.findIndex((f) => Math.abs(f - curHz) < 0.05);
          const nextHz = FREQ_PRESETS_HZ[(idx + 1) % FREQ_PRESETS_HZ.length];
          if (isPulse) store.setPulseFrequency(nextHz);
          else store.setClockFrequency(nextHz);
          showNotice(`${isPulse ? 'Aux Pulse' : 'Clock'} frequency set to ${nextHz} Hz`);
          break;
        }
        case 'pulse-toggle':
          store.togglePulseGenerator();
          break;
        case 'switch':
          store.toggleSwitch(act.index);
          break;
        case 'zif-lever': {
          leverState = toggleZifLever(leverState, act.socketId);
          publishUnlockedSocketsAttr();
          const num = act.socketId.replace('ZIF', '');
          showNotice(
            leverState[act.socketId]
              ? `Soc-${num} lever OPEN (UP) — IC unlocked and ready to lift/move`
              : `Soc-${num} lever LOCKED (DOWN) — IC clamped securely in socket`
          );
          break;
        }
        case 'zif-empty':
          store.openLibraryForSocket(act.socketId);
          break;
        case 'placed-ic':
          store.setSelectedICInstanceId(act.instanceId);
          break;
        case 'wire':
          store.setSelectedWireId(act.wireId);
          break;
        case 'dustbin': {
          const selId = store.selectedICInstanceId;
          if (!selId) {
            // Friendly lid tap animation when clicked empty
            binLidTargetAngle = -0.85;
            binLidAutoCloseTimer = 0.55;
            showNotice('Unlock a ZIF lever UP and drag its IC into the Dustbin to discard');
            break;
          }
          const ic = store.project.circuit.placedICs.find((x) => x.instanceId === selId);
          if (ic && ic.placement.kind === 'zif') {
            const check = canMoveOrRemoveIC(leverState, ic.placement.socketId);
            if (!check.allowed) {
              showNotice(check.reason ?? 'Release the ZIF socket lever UP before discarding');
              break;
            }
            binLidTargetAngle = -1.18;
            binLidAutoCloseTimer = 0.65;
            store.removeIC(selId);
            showNotice(`Discarded ${ic.partNumber} into IC Dustbin`);
          }
          break;
        }
        case 'terminal':
          store.startOrCompleteWiring(act.terminalId);
          if (!useLabStore.getState().wiringFrom) {
            updateLiveWiringPreview(null);
          }
          break;
      }
      requestRender();
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    // Responsive resize observer — immediately re-render after setSize so buffer never blanks
    const resizeObs = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nw = Math.max(320, Math.floor(entry.contentRect.width));
      const nh = Math.max(240, Math.floor(entry.contentRect.height));
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      controls.update();
      renderer.render(scene, camera);
      requestRender();
    });
    resizeObs.observe(container);

    // Expose camera & sync API to React
    sceneApiRef.current = {
      goToPreset: (presetId: CameraPresetId) => {
        const cfg = CAMERA_PRESETS[presetId];
        const scale =
          presetId === 'sockets'
            ? 1.0
            : computeAspectScale(container.clientWidth, container.clientHeight);
        cameraTransition = {
          pos: new THREE.Vector3(
            cfg.target.x + (cfg.position.x - cfg.target.x) * scale,
            cfg.target.y + (cfg.position.y - cfg.target.y) * scale,
            cfg.target.z + (cfg.position.z - cfg.target.z) * scale
          ),
          target: new THREE.Vector3(cfg.target.x, cfg.target.y, cfg.target.z),
          active: true,
        };
        setActivePreset(presetId);
        requestRender();
      },
      setNavMode: (mode: 'orbit' | 'pan') => {
        controls.mouseButtons.LEFT = mode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
        setNavMode(mode);
      },
      zoomBy: (factor: number) => {
        cameraTransition.active = false;
        _scratchVecA.subVectors(camera.position, controls.target);
        const curLen = _scratchVecA.length();
        const nextLen = Math.max(controls.minDistance, Math.min(controls.maxDistance, curLen * factor));
        _scratchVecA.setLength(nextLen);
        camera.position.copy(controls.target).add(_scratchVecA);
        controls.update();
        requestRender();
      },
      panBy: (dx: number, dz: number) => {
        cameraTransition.active = false;
        const clampedTargetX = Math.max(-7, Math.min(7, controls.target.x + dx));
        const clampedTargetZ = Math.max(-4.5, Math.min(4.5, controls.target.z + dz));
        const actualDx = clampedTargetX - controls.target.x;
        const actualDz = clampedTargetZ - controls.target.z;
        controls.target.x += actualDx;
        controls.target.z += actualDz;
        camera.position.x += actualDx;
        camera.position.z += actualDz;
        controls.update();
        requestRender();
      },
      syncFromStore,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    syncFromStore();
    controls.update();
    renderer.render(scene, camera);
    setReady(true);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      clearDynamicGroup(placedICsGroup, icDisposables);
      clearDynamicGroup(wiresGroup, wireDisposables);
      clearDynamicGroup(previewWireGroup, previewDisposables);
      for (const g of disposedGeos) g.dispose();
      for (const m of disposedExtras) m.dispose();
      for (const t of disposedTextures) t.dispose();
      for (const tex of chipTextureCache.values()) tex.dispose();
      mats.dispose();
      deckTex.dispose();
      brushedBump.dispose();
      contactShadowTex.dispose();
      scopeAsset.texture.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  // Re-sync 3D scene whenever store state updates (never tears down WebGL)
  useEffect(() => {
    sceneApiRef.current?.syncFromStore();
  }, [
    project,
    simulation,
    wiringFrom,
    selectedWireColor,
    selectedWireId,
    selectedWireIds,
    selectedICInstanceId,
  ]);

  return (
    <div
      data-testid="trainer-board-3d"
      data-3d-ready={ready ? 'true' : 'false'}
      data-3d-camera={activePreset}
      data-3d-nav-mode={navMode}
      data-3d-power={project.circuit.powerOn ? 'on' : 'off'}
      data-3d-wires={project.circuit.wires.length}
      data-3d-ics={project.circuit.placedICs.length}
      data-3d-unlocked-sockets={unlockedSocketsList}
      className="relative w-full h-full min-h-[420px] rounded-[6px] overflow-hidden border border-ink/15 bg-[#161a20]"
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal top-left hover / wiring / lock-feedback readout (solid surface, no backdrop-filter) */}
      {(statusNotice || hoverLabel || wiringFrom) && (
        <div
          data-testid="dkt-3d-status-bar"
          className="pointer-events-none absolute top-3 left-3 z-10 px-2.5 py-1 rounded-[4px] bg-[#141920] border border-white/15 text-[11px] font-mono text-[#E5ECF3] shadow-md max-w-[70%] truncate"
        >
          {wiringFrom
            ? `Wiring from ${wiringFrom} — click target jack (Esc to cancel)`
            : statusNotice || hoverLabel}
        </div>
      )}

      {/* Compact Selected 3D Wire Action Bar (Reset Bend / Remove Connection) */}
      {selectedWire && (
        <div
          data-testid="dkt-3d-wire-actions"
          className="absolute top-3 right-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#141920] border border-[#FF6B2B]/60 text-[11px] font-mono text-[#E8EFF7] shadow-md"
        >
          <span className="text-[#FF9E6D] font-semibold">
            {selectedWire.from} ↔ {selectedWire.to}
          </span>
          <span className="text-[#94A6B8] hidden sm:inline">· Drag cord to bend</span>
          <button
            type="button"
            data-testid="dkt-3d-wire-reset"
            onClick={() => useLabStore.getState().updateWireOffset(selectedWire.id, 0, 0)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#232C37] hover:bg-[#2E3A49] text-[#DCE6F0] cursor-pointer"
          >
            <Undo2 className="w-3 h-3" /> Reset
          </button>
          <button
            type="button"
            data-testid="dkt-3d-wire-remove"
            onClick={() => useLabStore.getState().removeWire(selectedWire.id)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#A61E1E] hover:bg-[#C62828] text-white cursor-pointer"
          >
            <Trash2 className="w-3 h-3" /> Remove
          </button>
        </div>
      )}

      {/* Collapsible Bottom 3D Navigation & Camera Dock (solid surface, zero backdrop-filter) */}
      <div
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1"
        data-testid="dkt-3d-camera-dock"
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          aria-label={dockCollapsed ? 'Show 3D view controls' : 'Hide 3D view controls'}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] bg-[#141920] border border-white/15 text-[10px] font-mono uppercase tracking-wider text-[#C6D2DF] hover:text-white hover:border-[#FF5A1F] cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3 h-3" /> View Controls
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" /> Hide Controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] bg-[#141920] border border-white/15 shadow-lg">
            {(['bench', 'top', 'angle', 'sockets'] as CameraPresetId[]).map((presetId) => {
              const cfg = CAMERA_PRESETS[presetId];
              const isActive = activePreset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  data-testid={`camera-preset-${presetId}`}
                  onClick={() => sceneApiRef.current?.goToPreset(presetId)}
                  className={`px-2.5 py-1 rounded-[4px] font-mono text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#FF4D00] text-white'
                      : 'bg-[#1F2731] text-[#CFD9E3] hover:bg-[#2A3442] hover:text-white'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}

            <div className="w-px h-4 bg-white/15 mx-0.5" />

            {/* Orbit vs Pan left-drag mode toggle for effortless laptop/trackpad navigation */}
            <button
              type="button"
              data-testid="dkt-3d-nav-toggle"
              onClick={() => sceneApiRef.current?.setNavMode(navMode === 'orbit' ? 'pan' : 'orbit')}
              title={
                navMode === 'orbit'
                  ? 'Left-drag rotates view — click to switch to Pan'
                  : 'Left-drag pans view — click to switch to Orbit'
              }
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] font-mono text-[10.5px] font-semibold cursor-pointer ${
                navMode === 'pan'
                  ? 'bg-[#1E6E9E] text-white'
                  : 'bg-[#1F2731] text-[#CFD9E3] hover:bg-[#2A3442] hover:text-white'
              }`}
            >
              {navMode === 'orbit' ? (
                <>
                  <Orbit className="w-3 h-3" /> Orbit
                </>
              ) : (
                <>
                  <Hand className="w-3 h-3" /> Pan
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="dkt-3d-zoom-out"
              onClick={() => sceneApiRef.current?.zoomBy(1.18)}
              title="Zoom Out"
              aria-label="Zoom Out"
              className="p-1 rounded-[4px] bg-[#1F2731] text-[#CFD9E3] hover:bg-[#2A3442] hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-testid="dkt-3d-zoom-in"
              onClick={() => sceneApiRef.current?.zoomBy(0.84)}
              title="Zoom In"
              aria-label="Zoom In"
              className="p-1 rounded-[4px] bg-[#1F2731] text-[#CFD9E3] hover:bg-[#2A3442] hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => sceneApiRef.current?.goToPreset('bench')}
              title="Reset 3D Camera"
              aria-label="Reset 3D Camera"
              className="p-1 rounded-[4px] bg-[#1F2731] text-[#CFD9E3] hover:bg-[#2A3442] hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
