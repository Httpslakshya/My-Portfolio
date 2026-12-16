import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  ArrowUpRight,
  BatteryCharging,
  Bot,
  ChevronRight,
  Compass,
  Disc3,
  HelpCircle,
  Lamp,
  MessageSquare,
  Monitor,
  Moon,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { gsap, lockScroll } from '../lib/motion';
import { playlist, projects } from '../data/portfolio';
import { useUI } from '../lib/uiContext';
import { openCosmo } from './Cosmo';
import { roomAudio } from '../services/roomAudio';
import { achievements } from '../services/achievements';
import { chessStore, FEN_TO_GLYPH, type ChessMoveRecord } from '../services/chessStore';
import { focusStudio } from '../services/focusStore';
import '../styles/room3d.css';

type CameraPresetKey = 'overview' | 'pc' | 'chess' | 'music' | 'bed';
type CosmoSpot = 'chess' | 'dock' | 'pc' | 'music';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: 'Overview', pos: [0.85, 4.25, 6.45], target: [0.0, 0.95, 0.15] },
  pc: { label: 'PC Setup', pos: [0.55, 1.82, -0.45], target: [0.50, 1.05, -2.55] },
  chess: { label: 'Chess & Cosmo', pos: [-0.25, 1.65, -0.15], target: [-1.85, 0.72, -0.15] },
  music: { label: 'Music Corner', pos: [-0.15, 1.75, 1.50], target: [2.10, 0.96, 0.25] },
  bed: { label: 'Bed & Art', pos: [0.45, 1.95, -1.25], target: [-0.45, 1.05, 2.65] },
};

const NAV_PRESETS: CameraPresetKey[] = ['overview', 'pc', 'chess', 'music'];

const RGB_VIBES = [
  { name: 'Cyber Cyan', c1: 0x3ad6f2, c2: 0xd94cb8 },
  { name: 'Matrix Green', c1: 0x9eff55, c2: 0x26d99a },
  { name: 'Sunset Ember', c1: 0xff8a3d, c2: 0xb85dff },
] as const;

const FEATURED_VINYL_INDICES = [0, 1, 3] as const;
const CHESS_SQ_SIZE = 0.052;

interface TourStep {
  preset: CameraPresetKey;
  cosmo: CosmoSpot;
  durationSec: number;
  title: string;
  caption: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    preset: 'overview',
    cosmo: 'dock',
    durationSec: 10,
    title: '01 // OVERVIEW',
    caption: 'Welcome to Lakshya’s dark cutaway workspace — AI engineering, chess & DHH vinyls.',
  },
  {
    preset: 'pc',
    cosmo: 'pc',
    durationSec: 13,
    title: '02 // WORKSTATION & MATRIX',
    caption: 'Dual monitors stream live telemetry & shipped projects — send COSMO here to go full Matrix.',
  },
  {
    preset: 'chess',
    cosmo: 'chess',
    durationSec: 13,
    title: '03 // LONDON SYSTEM TABLE',
    caption: 'Challenge COSMO in chess — every move syncs live between the 3D table and 2D page.',
  },
  {
    preset: 'music',
    cosmo: 'music',
    durationSec: 14,
    title: '04 // VINYL & AUDIO-REACTIVE HEX',
    caption: 'Records spin on the gramophone while the hex panels pulse to the beat and COSMO dances.',
  },
  {
    preset: 'bed',
    cosmo: 'dock',
    durationSec: 10,
    title: '05 // LATE-NIGHT MODE',
    caption: 'Toggle Night Lights-Out or start a 25-minute Focus Sprint with COSMO anytime.',
  },
];

type HotspotId = 'monitors' | 'pc' | 'cosmo' | 'dock' | 'chess' | 'gramophone' | 'bed';

const HOTSPOT_DEFS: { id: HotspotId; label: string }[] = [
  { id: 'monitors', label: 'Projects' },
  { id: 'pc', label: 'Hack PC' },
  { id: 'cosmo', label: 'COSMO' },
  { id: 'dock', label: 'Dock' },
  { id: 'chess', label: 'Play Chess' },
  { id: 'gramophone', label: 'Spin Vinyl' },
  { id: 'bed', label: 'Night Mode' },
];

type InteractiveTag =
  | { kind: 'monitor'; label: string; cursor: string }
  | { kind: 'pc'; label: string; cursor: string }
  | { kind: 'cosmo'; label: string; cursor: string }
  | { kind: 'dock'; label: string; cursor: string }
  | { kind: 'chess'; label: string; cursor: string }
  | { kind: 'gramophone'; label: string; cursor: string }
  | { kind: 'vinyl'; index: number; label: string; cursor: string }
  | { kind: 'lamp'; label: string; cursor: string }
  | { kind: 'hex'; label: string; cursor: string }
  | { kind: 'bed'; label: string; cursor: string };

const COLOR_TYPE_MAP = new Map<string, string>();
void COLOR_TYPE_MAP;

function formatClockMMSS(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function squareToRankFile(sq: string): { rank: number; file: number } {
  return {
    file: sq.charCodeAt(0) - 97, // a..h -> 0..7
    rank: Number(sq[1]) - 1, // 1..8 -> 0..7
  };
}

function rankFileToLocalXZ(rank: number, file: number): { x: number; z: number } {
  return {
    x: (3.5 - rank) * CHESS_SQ_SIZE,
    z: -((-3.5 + file) * CHESS_SQ_SIZE),
  };
}

function easeOutCubic(t: number): number {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function resolveInteractiveTag(obj: THREE.Object3D | null): { tag: InteractiveTag; root: THREE.Object3D } | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const name = cur.name;
    if (name === 'monitor_left' || name === 'monitor_right') {
      return {
        tag: { kind: 'monitor', label: 'Monitors · Browse Projects', cursor: 'Projects' },
        root: cur,
      };
    }
    if (name === 'pc_tower') {
      return {
        tag: { kind: 'pc', label: 'PC Tower · Call COSMO & Projects', cursor: 'Inspect' },
        root: cur,
      };
    }
    if (name === 'cosmo') {
      return { tag: { kind: 'cosmo', label: 'COSMO · Wave & Chat', cursor: 'Chat' }, root: cur };
    }
    if (name === 'cosmo_dock') {
      return { tag: { kind: 'dock', label: 'Charging Dock · Call / Return COSMO', cursor: 'Dock' }, root: cur };
    }
    if (name === 'chess_board' || name === 'chess_table') {
      return { tag: { kind: 'chess', label: 'London System · Play vs COSMO', cursor: 'Play' }, root: cur };
    }
    if (name === 'gramophone') {
      return { tag: { kind: 'gramophone', label: 'Gramophone · Play / Pause vinyl', cursor: 'Play' }, root: cur };
    }
    if (name === 'amber_lamp' || name === 'nightstand') {
      return { tag: { kind: 'lamp', label: 'Warm Lamp · Toggle light', cursor: 'Light' }, root: cur };
    }
    if (name === 'wall_hex_panels') {
      return { tag: { kind: 'hex', label: 'Wall Panels · Cycle RGB vibe', cursor: 'Vibe' }, root: cur };
    }
    if (name === 'bed' || name === 'bed_tapestry') {
      return { tag: { kind: 'bed', label: 'Bed & Tapestry · Toggle Night Mode', cursor: 'Night' }, root: cur };
    }
    if (name.startsWith('vinyl_record_')) {
      const idx = Number(name.replace('vinyl_record_', ''));
      const track = playlist[idx];
      if (!Number.isNaN(idx) && track) {
        const title = track.songTitle ? `${track.name} (${track.songTitle})` : track.name;
        return {
          tag: { kind: 'vinyl', index: idx, label: `${title} — ${track.artist}`, cursor: 'Spin' },
          root: cur,
        };
      }
    }
    cur = cur.parent;
  }
  return null;
}

export default function Room3D({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openCase } = useUI();
  const mountRef = useRef<HTMLDivElement>(null);

  const audioSnap = useSyncExternalStore(roomAudio.subscribe, roomAudio.getSnapshot);
  const studioSnap = useSyncExternalStore(focusStudio.subscribe, focusStudio.getSnapshot);
  const chessSnap = useSyncExternalStore(chessStore.subscribe, chessStore.getSnapshot);
  const passportSnap = useSyncExternalStore(achievements.subscribe, achievements.getSnapshot);

  const isPlaying = audioSnap.playing;
  const activeTrackIdx = audioSnap.trackIndex;
  const vibeIdx = studioSnap.vibeIdx;
  const lampsOn = studioSnap.lampsOn;
  const nightMode = studioSnap.nightMode;

  const [progress, setProgress] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [preset, setPreset] = useState<CameraPresetKey>('overview');
  const [drawer, setDrawer] = useState<'projects' | 'chess' | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ label: string; cursor: string; x: number; y: number } | null>(null);

  const [cosmoSpot, setCosmoSpot] = useState<CosmoSpot>('chess');
  const [cosmoBarOpen, setCosmoBarOpen] = useState(false);
  const [hotspotsOn, setHotspotsOn] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStepIdx, setTourStepIdx] = useState(0);

  // Refs synced to the Three.js render loop
  const playingRef = useRef(false);
  const audioModeRef = useRef(audioSnap.mode);
  const cosmoSpotRef = useRef<CosmoSpot>('chess');
  const drawerRef = useRef<'projects' | 'chess' | null>(null);
  const lampsOnRef = useRef(true);
  const nightModeRef = useRef(false);
  const vibeIdxRef = useRef(0);
  const focusPhaseRef = useRef(studioSnap.phase);
  const focusSecondsRef = useRef(studioSnap.secondsLeft);
  const terminalFeedRef = useRef(studioSnap.terminalFeed);
  const passportCountRef = useRef(passportSnap.unlocked.length);
  const activeProjIdxRef = useRef(studioSnap.activeProjectIdx);
  const audioTitleRef = useRef(audioSnap.track.songTitle ?? audioSnap.track.name);
  const hotspotsOnRef = useRef(false);
  const hotspotPinRefs = useRef<Record<HotspotId, HTMLButtonElement | null>>({
    monitors: null,
    pc: null,
    cosmo: null,
    dock: null,
    chess: null,
    gramophone: null,
    bed: null,
  });

  const hoveredVinylRef = useRef<string | null>(null);
  const cosmoWaveRef = useRef(0);
  const cosmoFlipRef = useRef(0);
  const cosmoChessGestureRef = useRef(0);
  const cosmoChessMoodRef = useRef<'neutral' | 'happy' | 'oops'>('neutral');
  const cosmoChessMoodTimerRef = useRef(0);
  const pointerNdcRef = useRef({ x: 0, y: 0 });
  const movePresetRef = useRef<((key: CameraPresetKey) => void) | null>(null);
  const playVinylAnimRef = useRef<((idx: number) => void) | null>(null);
  const syncChessBoard3DRef = useRef<
    ((board: ReturnType<typeof chessStore.getBoard>, lastEvent: ChessMoveRecord | null) => void) | null
  >(null);

  useEffect(() => {
    playingRef.current = isPlaying;
    audioModeRef.current = audioSnap.mode;
    audioTitleRef.current = audioSnap.track.songTitle ?? audioSnap.track.name;
  }, [isPlaying, audioSnap.mode, audioSnap.track]);

  useEffect(() => {
    cosmoSpotRef.current = cosmoSpot;
    if (open && cosmoSpot === 'pc') {
      achievements.unlock('matrix_mode');
    }
  }, [open, cosmoSpot]);

  useEffect(() => {
    drawerRef.current = drawer;
  }, [drawer]);

  useEffect(() => {
    lampsOnRef.current = lampsOn;
    nightModeRef.current = nightMode;
    vibeIdxRef.current = vibeIdx;
    focusPhaseRef.current = studioSnap.phase;
    focusSecondsRef.current = studioSnap.secondsLeft;
    terminalFeedRef.current = studioSnap.terminalFeed;
    activeProjIdxRef.current = studioSnap.activeProjectIdx;
  }, [lampsOn, nightMode, vibeIdx, studioSnap]);

  useEffect(() => {
    passportCountRef.current = passportSnap.unlocked.length;
  }, [passportSnap.unlocked.length]);

  useEffect(() => {
    hotspotsOnRef.current = hotspotsOn;
  }, [hotspotsOn]);

  // Unlock studio badge on entry & follow Focus phase transitions
  useEffect(() => {
    if (!open) return;
    achievements.unlock('studio_3d');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (studioSnap.phase === 'focus') {
      setCosmoSpot('pc');
    } else if (studioSnap.phase === 'break') {
      setCosmoSpot('music');
    }
  }, [open, studioSnap.phase]);

  // Sync shared 2D <-> 3D chess moves live
  useEffect(() => {
    if (!open || !loaded) return;
    syncChessBoard3DRef.current?.(chessStore.getBoard(), chessSnap.lastEvent);
  }, [open, loaded, chessSnap.revision, chessSnap.lastEvent]);

  // 60s Guided Room Tour controller
  useEffect(() => {
    if (!open || !tourActive) return;
    const step = TOUR_STEPS[tourStepIdx];
    if (!step) {
      setTourActive(false);
      return;
    }
    movePresetRef.current?.(step.preset);
    setCosmoSpot(step.cosmo);
    if (step.preset === 'music' && !roomAudio.getSnapshot().playing) {
      playVinylAnimRef.current?.(0);
    }
    const timer = window.setTimeout(() => {
      if (tourStepIdx + 1 < TOUR_STEPS.length) {
        setTourStepIdx((i) => i + 1);
      } else {
        setTourActive(false);
        movePresetRef.current?.('overview');
      }
    }, step.durationSec * 1000);
    return () => window.clearTimeout(timer);
  }, [open, tourActive, tourStepIdx]);

  useEffect(() => {
    if (!open) {
      setTourActive(false);
      setHotspotsOn(false);
      return;
    }
    lockScroll(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (drawer) setDrawer(null);
        else if (tourActive) setTourActive(false);
        else onClose();
      } else if (e.key === '1') movePresetRef.current?.('overview');
      else if (e.key === '2') movePresetRef.current?.('pc');
      else if (e.key === '3') movePresetRef.current?.('chess');
      else if (e.key === '4') movePresetRef.current?.('music');
      else if (e.key === '5') movePresetRef.current?.('bed');
      else if (e.key.toLowerCase() === 'c') setCosmoSpot((s) => (s === 'dock' ? 'chess' : 'dock'));
      else if (e.key.toLowerCase() === 'f') cosmoFlipRef.current = 1.0;
      else if (e.key.toLowerCase() === 'l') focusStudio.setLampsOn(!focusStudio.getSnapshot().lampsOn);
      else if (e.key.toLowerCase() === 'h' || e.key === '?') setHotspotsOn((h) => !h);
      else if (e.key === ' ') {
        e.preventDefault();
        roomAudio.toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      lockScroll(false);
    };
  }, [open, drawer, tourActive, onClose]);

  useEffect(() => {
    if (!open) return;
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    // Scene & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090f);
    scene.fog = new THREE.FogExp2(0x07090f, 0.036);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 55);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.42;

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.34, 0.92);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // Live interactive lights
    const hemi = new THREE.HemisphereLight(0x7c90bf, 0x111520, 0.85);
    scene.add(hemi);

    const pcLight = new THREE.PointLight(0x3ad6f2, 1.05, 5.2, 1.5);
    pcLight.position.set(0.52, 1.55, -2.55);
    scene.add(pcLight);

    const magLight = new THREE.PointLight(0xd94cb8, 0.8, 4.4, 1.5);
    magLight.position.set(0.25, 0.65, -2.25);
    scene.add(magLight);

    const chessLight = new THREE.PointLight(0x45d6d6, 1.1, 4.0, 1.4);
    chessLight.position.set(-1.74, 1.95, -0.15);
    scene.add(chessLight);

    const amberLight = new THREE.PointLight(0xf2a255, 1.4, 4.6, 1.4);
    amberLight.position.set(2.24, 1.34, 1.18);
    scene.add(amberLight);

    const bedLight = new THREE.PointLight(0xf29f54, 1.05, 4.2, 1.4);
    bedLight.position.set(-1.58, 0.78, 2.75);
    scene.add(bedLight);

    // Dock light starts dimmed because Cosmo starts at the Chess corner
    const dockLight = new THREE.PointLight(0x7ee852, 0.04, 3.2, 1.5);
    dockLight.position.set(-1.68, 0.48, -2.48);
    scene.add(dockLight);

    // Full 360 OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.minDistance = 1.65;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.20;
    controls.update();

    movePresetRef.current = (key: CameraPresetKey) => {
      const cfg = CAMERA_PRESETS[key];
      setPreset(key);
      gsap.to(camera.position, {
        x: cfg.pos[0],
        y: cfg.pos[1],
        z: cfg.pos[2],
        duration: 1.05,
        ease: 'power3.inOut',
      });
      gsap.to(controls.target, {
        x: cfg.target[0],
        y: cfg.target[1],
        z: cfg.target[2],
        duration: 1.05,
        ease: 'power3.inOut',
        onUpdate: () => controls.update(),
      });
    };

    // Animated node references
    let gramRecord: THREE.Object3D | null = null;
    let gramRecordLabelMesh: THREE.Mesh | null = null;
    let monitorLeftMesh: THREE.Mesh | null = null;
    let monitorRightMesh: THREE.Mesh | null = null;
    let origScreenMatL: THREE.Material | THREE.Material[] | null = null;
    let origScreenMatR: THREE.Material | THREE.Material[] | null = null;
    const tonearmParts: { obj: THREE.Object3D; baseY: number }[] = [];
    let cosmoNode: THREE.Object3D | null = null;
    let cosmoHead: THREE.Object3D | null = null;
    let cosmoArmL: THREE.Object3D | null = null;
    let cosmoArmR: THREE.Object3D | null = null;
    let cosmoLegL: THREE.Object3D | null = null;
    let cosmoLegR: THREE.Object3D | null = null;
    let cosmoCape: THREE.Object3D | null = null;
    let cosmoThruster: THREE.Object3D | null = null;
    const cosmoEyes: THREE.Object3D[] = [];
    const dockBars: THREE.Object3D[] = [];
    const dockEmissiveMats: THREE.MeshStandardMaterial[] = [];
    const hexPanels: THREE.Mesh[] = [];
    const lampEmissives: THREE.MeshStandardMaterial[] = [];

    // 3D Chess pieces state synced cleanly with shared chessStore (2D <-> 3D)
    interface ChessPiece3D {
      obj: THREE.Object3D;
      pieceColor: 'w' | 'b';
      pieceType: string;
      initRank: number;
      initFile: number;
      rank: number;
      file: number;
      baseY: number;
      targetX: number;
      targetZ: number;
      hopTimer: number;
    }
    const chessPieces3D: ChessPiece3D[] = [];
    const hotspotAnchors = new Map<HotspotId, THREE.Vector3>();
    const projTmp = new THREE.Vector3();

    // Cosmo flight waypoints
    const cosmoWaypoints: Record<CosmoSpot, { pos: THREE.Vector3; yaw: number }> = {
      chess: { pos: new THREE.Vector3(-2.24, 0.48, -0.15), yaw: 0.28 },
      dock: { pos: new THREE.Vector3(-1.68, 0.14, -2.48), yaw: -1.15 },
      pc: { pos: new THREE.Vector3(1.15, 0.88, -1.95), yaw: 1.65 },
      music: { pos: new THREE.Vector3(1.38, 0.62, 0.35), yaw: -0.25 },
    };
    const cosmoCurPos = cosmoWaypoints.chess.pos.clone();
    const cosmoFlightFrom = cosmoWaypoints.chess.pos.clone();
    let cosmoCurYaw = cosmoWaypoints.chess.yaw;
    let cosmoFlightFromYaw = cosmoWaypoints.chess.yaw;
    let cosmoActiveTarget: CosmoSpot = 'chess';
    let cosmoFlightT = 1;

    const vinylRecords: {
      idx: number;
      obj: THREE.Object3D;
      baseX: number;
      baseY: number;
      baseZ: number;
    }[] = [];
    const pickables: THREE.Object3D[] = [];
    const wallNorthObjs: THREE.Object3D[] = [];
    const wallSouthObjs: THREE.Object3D[] = [];
    const wallWestObjs: THREE.Object3D[] = [];
    const wallEastObjs: THREE.Object3D[] = [];

    // Live animated green Matrix hacking CanvasTextures for PC monitors when Cosmo visits PC
    const createMatrixScreen = (title: string, seedOffset: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 288;
      const ctx = canvas.getContext('2d')!;
      const cols = 32;
      const drops = Array.from({ length: cols }, (_, i) => ((i * 7 + seedOffset) % 18) * 16);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0x9eff70),
        emissiveIntensity: 1.05,
        roughness: 0.22,
      });
      return { canvas, ctx, cols, drops, tex, mat, title };
    };
    const matrixLeft = createMatrixScreen('COSMO://KERNEL_OVERRIDE', 3);
    const matrixRight = createMatrixScreen('ROOT@LAKSHYA.OS // TRACE_04', 11);
    const liveLeft = createMatrixScreen('LAKSHYA.OS // TERMINAL TELEMETRY', 0);
    const liveRight = createMatrixScreen('SHIPPED SYSTEMS // SHOWCASE', 0);
    liveLeft.mat.emissive.setHex(0xdff8ff);
    liveLeft.mat.emissiveIntensity = 0.85;
    liveRight.mat.emissive.setHex(0xe8ffd6);
    liveRight.mat.emissiveIntensity = 0.85;
    let matrixAccum = 0;
    let liveScreenAccum = 99;
    let lastLiveProj = -1;
    let isMatrixActive = false;

    const renderLiveLeftScreen = (timeSec: number, audioLevel: number) => {
      const { ctx, canvas, tex } = liveLeft;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = 'rgba(131, 230, 238, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

      ctx.fillStyle = '#0d1520';
      ctx.fillRect(10, 10, canvas.width - 20, 34);
      ctx.fillStyle = '#83e6ee';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('LAKSHYA.OS // LIVE STUDIO', 22, 32);

      const clk = new Date().toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      ctx.fillStyle = '#c4f96b';
      ctx.textAlign = 'right';
      ctx.fillText(`IST ${clk} · ${passportCountRef.current}/6 BADGES`, canvas.width - 22, 32);
      ctx.textAlign = 'left';

      const feed = terminalFeedRef.current;
      ctx.font = '12px monospace';
      feed.slice(-5).forEach((entry, i) => {
        ctx.fillStyle = i === feed.slice(-5).length - 1 ? '#d7e6dc' : '#7b948e';
        ctx.fillText(entry.slice(0, 52), 22, 74 + i * 24);
      });

      // Audio / Focus telemetry bar at bottom
      ctx.fillStyle = 'rgba(196, 249, 107, 0.08)';
      ctx.fillRect(22, 206, canvas.width - 44, 52);
      ctx.strokeStyle = 'rgba(196, 249, 107, 0.25)';
      ctx.strokeRect(22, 206, canvas.width - 44, 52);

      const phaseLabel =
        focusPhaseRef.current === 'focus'
          ? `FOCUS SPRINT ${formatClockMMSS(focusSecondsRef.current)}`
          : focusPhaseRef.current === 'break'
            ? `BREAK TIME ${formatClockMMSS(focusSecondsRef.current)}`
            : playingRef.current
              ? `AUDIO // ${audioTitleRef.current.toUpperCase()}`
              : 'STATUS // STANDBY · READY';
      ctx.fillStyle = '#c4f96b';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(phaseLabel.slice(0, 38), 34, 229);

      for (let b = 0; b < 18; b++) {
        const barH = playingRef.current
          ? Math.max(4, Math.round((0.2 + audioLevel * 0.8) * (8 + ((Math.sin(timeSec * 8 + b) + 1) * 10))))
          : 4;
        ctx.fillStyle = b % 2 === 0 ? '#83e6ee' : '#c4f96b';
        ctx.fillRect(34 + b * 23, 248 - barH, 14, barH);
      }
      tex.needsUpdate = true;
    };

    const renderLiveRightScreen = (projIdx: number) => {
      const p = projects[projIdx % projects.length] ?? projects[0];
      const { ctx, canvas, tex } = liveRight;
      ctx.fillStyle = '#070b11';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const accentHex = p.accent === 'phosphor' ? '#c4f96b' : p.accent === 'signal' ? '#83e6ee' : '#b794f4';
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

      ctx.fillStyle = accentHex;
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`0${(projIdx % projects.length) + 1} // ${p.status} · ${p.year}`, 26, 40);

      ctx.fillStyle = '#f2f6ef';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(p.name, 26, 76);

      ctx.fillStyle = '#97ab9f';
      ctx.font = '12px monospace';
      ctx.fillText(p.label.slice(0, 44), 26, 98);

      const bullet = p.highlights[0] ?? p.description;
      const line1 = bullet.slice(0, 56);
      const line2 = bullet.slice(56, 112);
      ctx.fillStyle = '#d4e2d8';
      ctx.font = '13px sans-serif';
      ctx.fillText(`▸ ${line1}`, 26, 134);
      if (line2) ctx.fillText(`  ${line2}`, 26, 154);

      let chipX = 26;
      ctx.font = 'bold 11px monospace';
      for (const tech of p.stack.slice(0, 4)) {
        const w = Math.min(130, tech.length * 7.2 + 16);
        if (chipX + w > canvas.width - 26) break;
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(chipX, 184, w, 24);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(chipX, 184, w, 24);
        ctx.fillStyle = accentHex;
        ctx.fillText(tech.slice(0, 14), chipX + 8, 200);
        chipX += w + 8;
      }

      ctx.fillStyle = '#83e6ee';
      ctx.font = '11px monospace';
      ctx.fillText('TAP MONITOR TO INSPECT CASE STUDY  [AUTO-ROTATING]', 26, 250);
      tex.needsUpdate = true;
    };

    const stepMatrixScreen = (scr: ReturnType<typeof createMatrixScreen>, timeSec: number) => {
      const { ctx, canvas, cols, drops, tex, title } = scr;
      ctx.fillStyle = 'rgba(2, 12, 5, 0.22)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.font = 'bold 14px monospace';
      const glyphs = '01アイウエオカキクケコ#$%@*+<>';
      for (let i = 0; i < cols; i++) {
        const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
        const x = i * (canvas.width / cols) + 2;
        const y = drops[i];
        ctx.fillStyle = Math.random() > 0.85 ? '#d8ffbe' : '#42f56c';
        ctx.fillText(ch, x, y);
        if (y > canvas.height && Math.random() > 0.92) drops[i] = 0;
        else drops[i] += 15;
      }

      ctx.fillStyle = 'rgba(3, 18, 8, 0.86)';
      ctx.fillRect(14, 14, canvas.width - 28, 46);
      ctx.strokeStyle = '#5cff7a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(14, 14, canvas.width - 28, 46);

      ctx.fillStyle = '#a8ff78';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(title, 26, 36);

      const pct = Math.floor((timeSec * 22) % 100);
      ctx.fillStyle = '#5cff7a';
      ctx.font = '12px monospace';
      ctx.fillText(`PAYLOAD INJECT // ${String(pct).padStart(2, '0')}%  [COSMO_LINK: OK]`, 26, 52);

      tex.needsUpdate = true;
    };

    // Preload album label textures
    const texLoader = new THREE.TextureLoader();
    const albumTextures = new Map<number, THREE.Texture>();
    playlist.forEach((item, idx) => {
      const tex = texLoader.load(item.src);
      tex.colorSpace = THREE.SRGBColorSpace;
      albumTextures.set(idx, tex);
    });

    const flyingDiscGroup = new THREE.Group();
    flyingDiscGroup.visible = false;
    const discGeo = new THREE.CylinderGeometry(0.136, 0.136, 0.006, 32);
    const discMat = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.28, metalness: 0.18 });
    const flyingDiscBody = new THREE.Mesh(discGeo, discMat);
    const labelGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.007, 24);
    const labelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: albumTextures.get(0) ?? null,
      roughness: 0.35,
    });
    const flyingDiscLabel = new THREE.Mesh(labelGeo, labelMat);
    flyingDiscGroup.add(flyingDiscBody, flyingDiscLabel);
    scene.add(flyingDiscGroup);

    let vinylAnim: {
      idx: number;
      elapsed: number;
      sleeveStartPos: THREE.Vector3;
      turntablePos: THREE.Vector3;
    } | null = null;

    const triggerVinylSequence = (idx: number) => {
      roomAudio.setTrack(idx);

      const rec = vinylRecords.find((r) => r.idx === idx);
      if (!rec || !gramRecord) return;

      for (const r of vinylRecords) {
        r.obj.position.set(r.baseX, r.baseY, r.baseZ);
        r.obj.rotation.set(0, 0, 0);
      }

      const tex = albumTextures.get(idx) ?? null;
      labelMat.map = tex;
      labelMat.needsUpdate = true;

      const sleeveWorld = new THREE.Vector3();
      rec.obj.getWorldPosition(sleeveWorld);
      const gramWorld = new THREE.Vector3();
      gramRecord.getWorldPosition(gramWorld);

      vinylAnim = {
        idx,
        elapsed: 0,
        sleeveStartPos: sleeveWorld,
        turntablePos: gramWorld,
      };
      flyingDiscGroup.visible = false;
    };

    playVinylAnimRef.current = triggerVinylSequence;

    // 3D Chess Board Sync Helpers (driven by shared 2D <-> 3D chessStore)
    syncChessBoard3DRef.current = (board, lastEvent) => {
      if (!chessPieces3D.length) return;
      const targets: { rank: number; file: number; color: 'w' | 'b'; type: string }[] = [];
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const sq = board[r]?.[f];
          if (sq) {
            targets.push({ rank: 7 - r, file: f, color: sq.color, type: sq.type });
          }
        }
      }

      const usedPieces = new Set<ChessPiece3D>();
      const matchedTargets = new Set<number>();

      // Pass 1: Keep already-aligned pieces stationary
      targets.forEach((tgt, idx) => {
        const stay = chessPieces3D.find(
          (p) =>
            !usedPieces.has(p) &&
            p.pieceColor === tgt.color &&
            p.pieceType === tgt.type &&
            p.rank === tgt.rank &&
            p.file === tgt.file
        );
        if (stay) {
          usedPieces.add(stay);
          matchedTargets.add(idx);
          stay.obj.visible = true;
        }
      });

      // Pass 2: Pair relocated pieces (smooth hop for the latest destination square)
      const movedTo = lastEvent ? squareToRankFile(lastEvent.to) : null;
      targets.forEach((tgt, idx) => {
        if (matchedTargets.has(idx)) return;
        const candidate =
          chessPieces3D.find(
            (p) => !usedPieces.has(p) && p.obj.visible && p.pieceColor === tgt.color && p.pieceType === tgt.type
          ) ?? chessPieces3D.find((p) => !usedPieces.has(p) && p.pieceColor === tgt.color && p.pieceType === tgt.type);
        if (candidate) {
          usedPieces.add(candidate);
          candidate.obj.visible = true;
          candidate.rank = tgt.rank;
          candidate.file = tgt.file;
          const xz = rankFileToLocalXZ(tgt.rank, tgt.file);
          candidate.targetX = xz.x;
          candidate.targetZ = xz.z;
          const isJustMoved = movedTo && movedTo.rank === tgt.rank && movedTo.file === tgt.file;
          if (isJustMoved) {
            candidate.hopTimer = 1.0;
          } else {
            candidate.obj.position.set(xz.x, candidate.baseY, xz.z);
          }
        }
      });

      // Pass 3: Hide captured pieces
      for (const p of chessPieces3D) {
        if (!usedPieces.has(p)) {
          p.obj.visible = false;
          p.rank = -1;
          p.file = -1;
        }
      }

      if (lastEvent) {
        if (lastEvent.color === 'b') cosmoChessGestureRef.current = 1.0;
        if (lastEvent.gameOver === 'b_win' || lastEvent.inCheck) {
          cosmoChessMoodRef.current = 'happy';
          cosmoChessMoodTimerRef.current = 2.0;
          cosmoWaveRef.current = 1.0;
        } else if (lastEvent.gameOver === 'w_win') {
          cosmoChessMoodRef.current = 'oops';
          cosmoChessMoodTimerRef.current = 2.5;
        }
      }
    };

    const loader = new GLTFLoader();
    loader.load(
      '/models/dark_room.glb',
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;

        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mat = child.material as THREE.MeshStandardMaterial;
            if (mat && mat.name === 'mat_pc_glass') {
              mat.transparent = true;
              mat.opacity = 0.16;
              mat.roughness = 0.08;
              mat.depthWrite = false;
            }
            if (mat && (mat.name === 'mat_amber_shade' || mat.name === 'mat_amber_glow' || mat.name === 'mat_bed_warm_glow')) {
              if (!lampEmissives.includes(mat)) lampEmissives.push(mat);
            }
            if (mat && (mat.name === 'mat_dock_green' || mat.name === 'mat_dock_cyan')) {
              if (!dockEmissiveMats.includes(mat)) {
                mat.emissiveIntensity = 0.06;
                dockEmissiveMats.push(mat);
              }
            }
            if (child.name.startsWith('hex_panel_') && !child.name.endsWith('_core')) {
              child.material = mat.clone();
              hexPanels.push(child);
            }
          }

          if (child.name === 'monitor_left_screen' && child instanceof THREE.Mesh) {
            monitorLeftMesh = child;
            origScreenMatL = child.material;
          } else if (child.name === 'monitor_right_screen' && child instanceof THREE.Mesh) {
            monitorRightMesh = child;
            origScreenMatR = child.material;
          } else if (child.name === 'gramophone_record') {
            gramRecord = child;
            const ttGeo = new THREE.CylinderGeometry(0.050, 0.050, 0.002, 24);
            const ttMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: albumTextures.get(0) ?? null,
              roughness: 0.38,
            });
            gramRecordLabelMesh = new THREE.Mesh(ttGeo, ttMat);
            gramRecordLabelMesh.position.y = 0.004;
            child.add(gramRecordLabelMesh);
          } else if (
            child.name === 'gram_tonearm_1' ||
            child.name === 'gram_soundbox' ||
            child.name === 'gram_needle'
          ) {
            tonearmParts.push({ obj: child, baseY: child.position.y });
          } else if (child.name === 'cosmo') {
            cosmoNode = child;
            cosmoWaypoints.chess.pos.copy(child.position);
            cosmoWaypoints.chess.yaw = child.rotation.y;
            cosmoCurPos.copy(child.position);
            cosmoFlightFrom.copy(child.position);
            cosmoCurYaw = child.rotation.y;
            cosmoFlightFromYaw = child.rotation.y;
          } else if (child.name === 'cosmo_head_group') cosmoHead = child;
          else if (child.name === 'cosmo_arm_l') cosmoArmL = child;
          else if (child.name === 'cosmo_arm_r') cosmoArmR = child;
          else if (child.name === 'cosmo_leg_l') cosmoLegL = child;
          else if (child.name === 'cosmo_leg_r') cosmoLegR = child;
          else if (child.name === 'cosmo_cape') cosmoCape = child;
          else if (child.name === 'cosmo_thruster') cosmoThruster = child;
          else if (child.name.startsWith('cosmo_eye_')) cosmoEyes.push(child);
          else if (child.name === 'cosmo_dock') {
            cosmoWaypoints.dock.pos.set(child.position.x, child.position.y + 0.14, child.position.z);
          } else if (child.name.startsWith('cosmo_dock_bar_')) dockBars.push(child);
          else if (child.name.startsWith('vinyl_record_')) {
            const idx = Number(child.name.replace('vinyl_record_', ''));
            if (!Number.isNaN(idx)) {
              vinylRecords.push({
                idx,
                obj: child,
                baseX: child.position.x,
                baseY: child.position.y,
                baseZ: child.position.z,
              });
            }
          } else if (/^chess_piece_\d+_\d+_[a-zA-Z]$/.test(child.name)) {
            const parts = child.name.split('_');
            const rank = Number(parts[2]);
            const file = Number(parts[3]);
            const pieceChar = parts[4];
            chessPieces3D.push({
              obj: child,
              pieceColor: pieceChar === pieceChar.toUpperCase() ? 'w' : 'b',
              pieceType: pieceChar.toLowerCase(),
              initRank: rank,
              initFile: file,
              rank,
              file,
              baseY: child.position.y,
              targetX: child.position.x,
              targetZ: child.position.z,
              hopTimer: 0,
            });
          }

          if (
            child.name === 'room_wall_north' ||
            child.name === 'room_base_n' ||
            child.name === 'wall_hex_panels' ||
            child.name === 'wall_shelf_pc' ||
            child.name.startsWith('poster_pc_')
          ) {
            wallNorthObjs.push(child);
          } else if (
            child.name === 'room_wall_south' ||
            child.name === 'room_base_s' ||
            child.name === 'bed_tapestry' ||
            child.name === 'room_door'
          ) {
            wallSouthObjs.push(child);
          } else if (
            child.name === 'room_wall_west' ||
            child.name === 'room_base_w' ||
            child.name === 'chess_spotlight' ||
            child.name.startsWith('poster_west_')
          ) {
            wallWestObjs.push(child);
          } else if (child.name === 'room_wall_east' || child.name === 'room_base_e') {
            wallEastObjs.push(child);
          }

          if (
            child.name === 'monitor_left' ||
            child.name === 'monitor_right' ||
            child.name === 'pc_tower' ||
            child.name === 'cosmo' ||
            child.name === 'cosmo_dock' ||
            child.name === 'chess_board' ||
            child.name === 'chess_table' ||
            child.name === 'gramophone' ||
            child.name === 'amber_lamp' ||
            child.name === 'nightstand' ||
            child.name === 'wall_hex_panels' ||
            child.name === 'bed' ||
            child.name === 'bed_tapestry' ||
            child.name.startsWith('vinyl_record_')
          ) {
            pickables.push(child);
          }
        });

        scene.add(model);
        model.updateWorldMatrix(true, true);

        // Anchor 3D positions for Touch Hotspots (?)
        const getCenter = (names: string[], yOffset: number) => {
          const acc = new THREE.Vector3();
          let count = 0;
          const v = new THREE.Vector3();
          for (const nm of names) {
            const o = model.getObjectByName(nm);
            if (o) {
              o.getWorldPosition(v);
              acc.add(v);
              count += 1;
            }
          }
          if (!count) return null;
          acc.divideScalar(count);
          acc.y += yOffset;
          return acc;
        };
        const setAnchor = (id: HotspotId, names: string[], yOff: number) => {
          const p = getCenter(names, yOff);
          if (p) hotspotAnchors.set(id, p);
        };
        setAnchor('monitors', ['monitor_left', 'monitor_right'], 0.24);
        setAnchor('pc', ['pc_tower'], 0.34);
        setAnchor('dock', ['cosmo_dock'], 0.28);
        setAnchor('chess', ['chess_board'], 0.16);
        setAnchor('gramophone', ['gramophone'], 0.36);
        setAnchor('bed', ['bed'], 0.38);

        // Apply live dual-monitor canvases immediately & sync shared 2D/3D chess state
        renderLiveLeftScreen(0, 0);
        renderLiveRightScreen(activeProjIdxRef.current);
        if (monitorLeftMesh) monitorLeftMesh.material = liveLeft.mat;
        if (monitorRightMesh) monitorRightMesh.material = liveRight.mat;
        syncChessBoard3DRef.current?.(chessStore.getBoard(), null);

        setProgress(100);
        setLoaded(true);
      },
      (evt) => {
        if (evt.total > 0) {
          setProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      },
      (err) => {
        if (disposed) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load 3D room model.');
      }
    );

    // Raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const updateRay = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      pointerNdcRef.current.x = pointer.x;
      pointerNdcRef.current.y = pointer.y;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, true);
      if (hits.length > 0) return resolveInteractiveTag(hits[0].object);
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const match = updateRay(e.clientX, e.clientY);
      if (match) {
        hoveredVinylRef.current = match.tag.kind === 'vinyl' ? match.root.name : null;
        setHoverInfo({
          label: match.tag.label,
          cursor: match.tag.cursor,
          x: e.clientX,
          y: e.clientY,
        });
      } else {
        hoveredVinylRef.current = null;
        setHoverInfo(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 6) return;
      const match = updateRay(e.clientX, e.clientY);
      if (!match) return;

      const { tag } = match;
      if (tag.kind === 'monitor') {
        setDrawer('projects');
      } else if (tag.kind === 'pc') {
        setCosmoSpot('pc');
        setDrawer('projects');
      } else if (tag.kind === 'chess') {
        setCosmoSpot('chess');
        cosmoChessGestureRef.current = 0.85;
        setDrawer('chess');
      } else if (tag.kind === 'dock') {
        setCosmoSpot((s) => (s === 'dock' ? 'chess' : 'dock'));
      } else if (tag.kind === 'cosmo') {
        if (cosmoSpotRef.current === 'chess') {
          cosmoChessGestureRef.current = 1.0;
        }
        cosmoWaveRef.current = 1.0;
        openCosmo('Hey COSMO! What are you up to in your room?');
      } else if (tag.kind === 'gramophone') {
        roomAudio.toggle();
      } else if (tag.kind === 'vinyl') {
        triggerVinylSequence(tag.index);
      } else if (tag.kind === 'lamp') {
        focusStudio.setLampsOn(!lampsOnRef.current);
      } else if (tag.kind === 'hex') {
        focusStudio.setVibeIdx(vibeIdxRef.current + 1);
      } else if (tag.kind === 'bed') {
        focusStudio.setNightMode(!nightModeRef.current);
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      const match = updateRay(e.clientX, e.clientY);
      if (match && match.tag.kind === 'cosmo') {
        cosmoFlipRef.current = 1.0;
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    });
    resizeObs.observe(container);

    const tmpColor = new THREE.Color();
    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      // 1. Gramophone spinning disc
      if (gramRecord && playingRef.current) {
        gramRecord.rotation.y += dt * 1.45;
      }

      // 2. Vinyl sleeve-out -> disc-out -> turntable drop choreography
      let tonearmLift = 0;
      if (vinylAnim) {
        vinylAnim.elapsed += dt;
        const e = vinylAnim.elapsed;
        const rec = vinylRecords.find((r) => r.idx === vinylAnim!.idx);

        if (rec) {
          if (e < 0.55) {
            const p = easeOutCubic(e / 0.55);
            rec.obj.position.set(rec.baseX - 0.34 * p, rec.baseY + 0.04 * p, rec.baseZ);
            rec.obj.rotation.set(0, -0.32 * p, 0.26 * p);
          } else if (e < 1.10) {
            rec.obj.position.set(rec.baseX - 0.34, rec.baseY + 0.04, rec.baseZ);
            rec.obj.rotation.set(0, -0.32, 0.26);
          } else if (e < 1.60) {
            const p = easeInOutCubic((e - 1.10) / 0.50);
            rec.obj.position.set(rec.baseX - 0.34 * (1 - p), rec.baseY + 0.04 * (1 - p), rec.baseZ);
            rec.obj.rotation.set(0, -0.32 * (1 - p), 0.26 * (1 - p));
          } else {
            rec.obj.position.set(rec.baseX, rec.baseY, rec.baseZ);
            rec.obj.rotation.set(0, 0, 0);
          }
        }

        if (e < 1.65) {
          tonearmLift = Math.sin(THREE.MathUtils.clamp((e - 0.25) / 1.4, 0, 1) * Math.PI) * 0.042;
        }

        const sx = vinylAnim.sleeveStartPos.x - 0.34;
        const sy = vinylAnim.sleeveStartPos.y + 0.04;
        const sz = vinylAnim.sleeveStartPos.z;
        const midX = sx - 0.28;
        const midY = sy + 0.08;
        const midZ = sz + 0.05;

        if (e >= 0.45 && e < 1.00) {
          const p = easeOutCubic((e - 0.45) / 0.55);
          flyingDiscGroup.visible = true;
          flyingDiscGroup.position.set(
            THREE.MathUtils.lerp(sx, midX, p),
            THREE.MathUtils.lerp(sy, midY, p),
            THREE.MathUtils.lerp(sz, midZ, p)
          );
          flyingDiscGroup.rotation.set(0, p * 1.2, (1 - p) * (Math.PI * 0.44));
        } else if (e >= 1.00 && e < 1.62) {
          const p = easeInOutCubic((e - 1.00) / 0.62);
          flyingDiscGroup.visible = true;
          flyingDiscGroup.position.set(
            THREE.MathUtils.lerp(midX, vinylAnim.turntablePos.x, p),
            THREE.MathUtils.lerp(midY, vinylAnim.turntablePos.y + 0.01, p) + Math.sin(p * Math.PI) * 0.22,
            THREE.MathUtils.lerp(midZ, vinylAnim.turntablePos.z, p)
          );
          flyingDiscGroup.rotation.set(0, 1.2 + p * 4.2, 0);
        } else if (e >= 1.62) {
          flyingDiscGroup.visible = false;
          if (gramRecordLabelMesh) {
            const m = gramRecordLabelMesh.material as THREE.MeshStandardMaterial;
            m.map = albumTextures.get(vinylAnim.idx) ?? null;
            m.needsUpdate = true;
          }
          if (e >= 1.80) {
            vinylAnim = null;
          }
        }
      }

      for (const part of tonearmParts) {
        part.obj.position.y = part.baseY + tonearmLift;
      }

      // 3. Smooth 3D Chess Piece glide + hop animation
      for (const p of chessPieces3D) {
        if (!p.obj.visible) continue;
        p.obj.position.x += (p.targetX - p.obj.position.x) * Math.min(1, dt * 11);
        p.obj.position.z += (p.targetZ - p.obj.position.z) * Math.min(1, dt * 11);
        if (p.hopTimer > 0) {
          p.hopTimer = Math.max(0, p.hopTimer - dt * 2.4);
          p.obj.position.y = p.baseY + Math.sin(p.hopTimer * Math.PI) * 0.055;
        } else {
          p.obj.position.y = p.baseY;
        }
      }

      // 4. Multi-waypoint Cosmo flight + DJ Auto-Dance + Chess Thinking/Move Gestures + Flip
      if (cosmoNode) {
        const desiredSpot = cosmoSpotRef.current;
        if (desiredSpot !== cosmoActiveTarget) {
          cosmoFlightFrom.copy(cosmoCurPos);
          cosmoFlightFromYaw = cosmoCurYaw;
          cosmoActiveTarget = desiredSpot;
          cosmoFlightT = 0;
        }

        const wp = cosmoWaypoints[cosmoActiveTarget];
        if (cosmoFlightT < 1) {
          cosmoFlightT = Math.min(1, cosmoFlightT + dt * 0.95);
        }
        const s = easeInOutCubic(cosmoFlightT);
        const isFlying = cosmoFlightT > 0.02 && cosmoFlightT < 0.98;
        const arcHeight = Math.sin(s * Math.PI) * 0.52;

        cosmoCurPos.lerpVectors(cosmoFlightFrom, wp.pos, s);
        cosmoCurYaw = THREE.MathUtils.lerp(cosmoFlightFromYaw, wp.yaw, s);

        let flipHop = 0;
        let flipPitch = 0;
        if (cosmoFlipRef.current > 0) {
          cosmoFlipRef.current = Math.max(0, cosmoFlipRef.current - dt * 1.15);
          const fp = 1.0 - cosmoFlipRef.current;
          flipHop = Math.sin(fp * Math.PI) * 0.42;
          flipPitch = fp * Math.PI * 2;
        }

        let waveHop = 0;
        let waveSpin = 0;
        if (cosmoWaveRef.current > 0) {
          cosmoWaveRef.current = Math.max(0, cosmoWaveRef.current - dt * 0.9);
          const wpProg = 1.0 - cosmoWaveRef.current;
          waveHop = Math.sin(wpProg * Math.PI) * 0.12;
          waveSpin = Math.sin(wpProg * Math.PI * 2) * 0.28;
        }

        if (cosmoChessGestureRef.current > 0) {
          cosmoChessGestureRef.current = Math.max(0, cosmoChessGestureRef.current - dt * 1.35);
        }
        if (cosmoChessMoodTimerRef.current > 0) {
          cosmoChessMoodTimerRef.current = Math.max(0, cosmoChessMoodTimerRef.current - dt);
          if (cosmoChessMoodTimerRef.current === 0) cosmoChessMoodRef.current = 'neutral';
        }

        // Cosmo dances automatically ONLY when at the Music/DJ corner AND music is playing
        const dancing = cosmoActiveTarget === 'music' && playingRef.current && !isFlying;
        const atChess = cosmoActiveTarget === 'chess' && !isFlying;
        const chessActive = atChess && drawerRef.current === 'chess';
        // Periodic idle pondering cycle when sitting at the chess table
        const ponderCycle = atChess ? Math.max(0, Math.sin(t * 0.65)) : 0;
        const reachAmt = Math.sin(cosmoChessGestureRef.current * Math.PI);
        const sleepy = nightModeRef.current && cosmoActiveTarget === 'dock' && !isFlying;

        const hoverBob = dancing
          ? Math.abs(Math.sin(t * 7.2)) * 0.045
          : Math.sin(t * 2.2) * (cosmoActiveTarget === 'dock' ? 0.018 : 0.012);
        const danceSway = dancing ? Math.sin(t * 3.6) * 0.14 : 0;
        const chessLeanForward = atChess ? 0.05 + ponderCycle * 0.08 + reachAmt * 0.14 : 0;
        const chessHop = reachAmt * 0.045;

        cosmoNode.position.set(
          cosmoCurPos.x + (atChess ? reachAmt * 0.09 : 0),
          cosmoCurPos.y + arcHeight + hoverBob + waveHop + flipHop + chessHop,
          cosmoCurPos.z
        );
        const oopsShake = cosmoChessMoodRef.current === 'oops' ? Math.sin(t * 14) * 0.18 : 0;
        cosmoNode.rotation.y = cosmoCurYaw + waveSpin + danceSway + oopsShake;
        cosmoNode.rotation.z = isFlying
          ? -Math.sin(s * Math.PI) * 0.24
          : dancing
            ? Math.sin(t * 3.6) * 0.08
            : -chessLeanForward + flipPitch;
        cosmoNode.rotation.x = chessActive ? 0.06 : 0;

        if (cosmoHead) {
          const lookBiasY = pointerNdcRef.current.x * 0.22;
          const lookBiasX = -pointerNdcRef.current.y * 0.12;
          cosmoHead.rotation.y = dancing
            ? Math.sin(t * 3.6) * 0.22
            : atChess
              ? Math.sin(t * 0.85) * 0.20 + lookBiasY * 0.5
              : Math.sin(t * 0.7) * 0.18 + lookBiasY;
          cosmoHead.rotation.x = dancing
            ? Math.sin(t * 7.2) * 0.12
            : atChess
              ? 0.10 + ponderCycle * 0.14 + reachAmt * 0.12
              : Math.sin(t * 1.1) * 0.05 + lookBiasX;
        }

        if (cosmoArmL) {
          cosmoArmL.rotation.x = dancing
            ? -0.55 + Math.sin(t * 7.2) * 0.45
            : cosmoWaveRef.current > 0
              ? -0.75 + Math.sin(t * 14.0) * 0.35
              : atChess
                ? -0.18 - ponderCycle * 0.22
                : Math.sin(t * 1.8) * 0.08;
        }
        if (cosmoArmR) {
          cosmoArmR.rotation.x =
            cosmoWaveRef.current > 0
              ? -1.05 + Math.sin(t * 14.0) * 0.48
              : dancing
                ? -0.55 - Math.sin(t * 7.2) * 0.45
                : atChess
                  ? -0.22 - ponderCycle * 0.32 - reachAmt * 0.85
                  : -Math.sin(t * 1.8) * 0.08;
        }

        if (cosmoLegL && cosmoLegR) {
          const kick = isFlying ? 0.22 : dancing ? Math.sin(t * 7.2) * 0.18 : 0;
          cosmoLegL.rotation.x = kick;
          cosmoLegR.rotation.x = -kick;
        }

        if (cosmoCape) {
          cosmoCape.rotation.z = isFlying
            ? -0.48 - Math.sin(t * 14) * 0.08
            : -0.32 + Math.sin(t * (dancing ? 7.2 : 2.5)) * 0.05;
        }

        const blinkPhase = t % 4.1;
        const isBlinking = blinkPhase > 3.94;
        const targetEyeScaleY = isBlinking
          ? 0.12
          : sleepy || cosmoChessMoodRef.current === 'oops'
            ? 0.40
            : dancing || cosmoChessMoodRef.current === 'happy'
              ? 1.14
              : 1.0;
        for (const eye of cosmoEyes) {
          eye.scale.y += (targetEyeScaleY - eye.scale.y) * Math.min(1, dt * 26);
        }

        if (cosmoThruster) {
          const boost = isFlying || cosmoFlipRef.current > 0 ? 0.30 : dancing ? 0.16 : 0.08;
          const pulse = 1.0 + Math.sin(t * 8.0) * boost;
          cosmoThruster.scale.set(pulse, 1.0, pulse);
        }
      }

      // 5. Charging dock lights & bars: bright when Cosmo is docked, dimmed/off when Cosmo is away
      const dockActive = cosmoActiveTarget === 'dock' && cosmoFlightT > 0.6;
      dockLight.intensity += ((dockActive ? 0.95 : 0.04) - dockLight.intensity) * Math.min(1, dt * 7);
      for (const m of dockEmissiveMats) {
        const targetEmissive = dockActive ? 1.45 : 0.06;
        m.emissiveIntensity += (targetEmissive - m.emissiveIntensity) * Math.min(1, dt * 7);
      }
      dockBars.forEach((bar, idx) => {
        if (dockActive) {
          const activeStep = Math.floor((t * 2.5) % 4);
          const lit = idx <= activeStep ? 1.18 : 0.78;
          bar.scale.set(lit, 1, lit);
        } else {
          bar.scale.set(1, 1, 1);
        }
      });

      // 6. Vinyl shelf hover slide-out
      for (const rec of vinylRecords) {
        if (vinylAnim && vinylAnim.idx === rec.idx) continue;
        const isHovered = hoveredVinylRef.current === rec.obj.name;
        const targetX = isHovered ? rec.baseX - 0.14 : rec.baseX;
        rec.obj.position.x += (targetX - rec.obj.position.x) * Math.min(1, dt * 12);
      }

      // 7. Live dual monitors + Green Matrix when COSMO visits PC or Focus sprint is active
      const energy = roomAudio.getAudioEnergy(t);
      const cosmoAtPc = cosmoSpotRef.current === 'pc' || focusPhaseRef.current === 'focus';
      if (cosmoAtPc !== isMatrixActive) {
        isMatrixActive = cosmoAtPc;
        if (monitorLeftMesh) {
          monitorLeftMesh.material = isMatrixActive ? matrixLeft.mat : liveLeft.mat;
        }
        if (monitorRightMesh) {
          monitorRightMesh.material = isMatrixActive ? matrixRight.mat : liveRight.mat;
        }
      }
      if (isMatrixActive) {
        matrixAccum += dt;
        if (matrixAccum >= 0.06) {
          matrixAccum = 0;
          stepMatrixScreen(matrixLeft, t);
          stepMatrixScreen(matrixRight, t + 1.5);
        }
      } else {
        liveScreenAccum += dt;
        const projIdx =
          activeProjIdxRef.current > 0
            ? activeProjIdxRef.current
            : Math.floor(t / 5.5) % projects.length;
        if (liveScreenAccum >= 0.35 || projIdx !== lastLiveProj) {
          liveScreenAccum = 0;
          lastLiveProj = projIdx;
          renderLiveLeftScreen(t, energy.level);
          renderLiveRightScreen(projIdx);
        }
      }

      const vibe = RGB_VIBES[vibeIdxRef.current];
      const focusDim = focusPhaseRef.current === 'focus' ? 0.65 : 1.0;
      const nightFactor = (nightModeRef.current ? 0.42 : 1.0) * focusDim;
      const lampFactor = lampsOnRef.current ? 1.0 : 0.06;

      hemi.intensity += (0.85 * nightFactor - hemi.intensity) * Math.min(1, dt * 6);
      amberLight.intensity += (1.4 * lampFactor - amberLight.intensity) * Math.min(1, dt * 8);
      bedLight.intensity += ((nightModeRef.current ? 1.25 : 0.95) * lampFactor - bedLight.intensity) * Math.min(1, dt * 8);

      const audioBoost = playingRef.current && audioModeRef.current === 'track' ? energy.bass * 0.65 : 0;
      tmpColor.setHex(isMatrixActive ? 0x4dff6a : vibe.c1);
      pcLight.color.lerp(tmpColor, Math.min(1, dt * 6));
      pcLight.intensity += (1.05 + audioBoost - pcLight.intensity) * Math.min(1, dt * 10);
      tmpColor.setHex(isMatrixActive ? 0x1fbf4b : vibe.c2);
      magLight.color.lerp(tmpColor, Math.min(1, dt * 6));
      magLight.intensity += (0.8 + audioBoost * 0.8 - magLight.intensity) * Math.min(1, dt * 10);

      // Audio-reactive Hex Wall Panels
      hexPanels.forEach((panel, idx) => {
        const m = panel.material as THREE.MeshStandardMaterial;
        const targetHex = isMatrixActive ? 0x4dff6a : idx % 2 === 0 ? vibe.c1 : vibe.c2;
        tmpColor.setHex(targetHex);
        m.emissive.lerp(tmpColor, Math.min(1, dt * 6));
        const band = idx % 2 === 0 ? energy.bass : energy.mid;
        const baseStrength = nightModeRef.current ? 0.65 : 0.92;
        const targetEmissive = playingRef.current
          ? baseStrength + band * (audioModeRef.current === 'track' ? 1.55 : 0.45)
          : baseStrength;
        m.emissiveIntensity += (targetEmissive - m.emissiveIntensity) * Math.min(1, dt * 14);
      });

      lampEmissives.forEach((mat) => {
        const targetStrength = lampsOnRef.current ? 1.15 : 0.08;
        mat.emissiveIntensity += (targetStrength - mat.emissiveIntensity) * Math.min(1, dt * 8);
      });

      // 8. Auto-hide cutaway wall between camera and room center
      const showNorth = camera.position.z > -2.95;
      const showSouth = camera.position.z < 2.95;
      const showWest = camera.position.x > -2.45;
      const showEast = camera.position.x < 2.45;
      for (const o of wallNorthObjs) o.visible = showNorth;
      for (const o of wallSouthObjs) o.visible = showSouth;
      for (const o of wallWestObjs) o.visible = showWest;
      for (const o of wallEastObjs) o.visible = showEast;

      controls.update();

      // 9. Project 3D Touch Hotspots when `?` toggle is active
      if (hotspotsOnRef.current && container) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        if (cosmoNode) {
          hotspotAnchors.set(
            'cosmo',
            new THREE.Vector3(cosmoNode.position.x, cosmoNode.position.y + 0.34, cosmoNode.position.z)
          );
        }
        for (const def of HOTSPOT_DEFS) {
          const pin = hotspotPinRefs.current[def.id];
          const anchor = hotspotAnchors.get(def.id);
          if (!pin || !anchor) continue;
          projTmp.copy(anchor).project(camera);
          const sx = (projTmp.x * 0.5 + 0.5) * cw;
          const sy = (-projTmp.y * 0.5 + 0.5) * ch;
          const outOfView = projTmp.z > 1 || sx < 24 || sx > cw - 24 || sy < 72 || sy > ch - 72;
          if (outOfView) {
            pin.style.opacity = '0';
            pin.style.pointerEvents = 'none';
          } else {
            pin.style.opacity = '1';
            pin.style.pointerEvents = 'auto';
            pin.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      }

      composer.render();
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      composer.dispose();
      discGeo.dispose();
      discMat.dispose();
      labelGeo.dispose();
      labelMat.dispose();
      matrixLeft.tex.dispose();
      matrixLeft.mat.dispose();
      matrixRight.tex.dispose();
      matrixRight.mat.dispose();
      liveLeft.tex.dispose();
      liveLeft.mat.dispose();
      liveRight.tex.dispose();
      liveRight.mat.dispose();
      void origScreenMatL;
      void origScreenMatR;
      albumTextures.forEach((t) => t.dispose());
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            for (const val of Object.values(m)) {
              if (val instanceof THREE.Texture) val.dispose();
            }
            m.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [open]);

  if (!open) return null;

  const activeTrack = audioSnap.track;
  const tourStep = TOUR_STEPS[tourStepIdx] ?? TOUR_STEPS[0];

  const handleHotspotClick = (id: HotspotId) => {
    setHotspotsOn(false);
    if (id === 'monitors') {
      movePresetRef.current?.('pc');
      setDrawer('projects');
    } else if (id === 'pc') {
      movePresetRef.current?.('pc');
      setCosmoSpot('pc');
    } else if (id === 'cosmo') {
      cosmoWaveRef.current = 1.0;
      openCosmo('Hey COSMO! Show me around Lakshya’s 3D room.');
    } else if (id === 'dock') {
      setCosmoSpot('dock');
    } else if (id === 'chess') {
      movePresetRef.current?.('chess');
      setCosmoSpot('chess');
      setDrawer('chess');
    } else if (id === 'gramophone') {
      movePresetRef.current?.('music');
      roomAudio.toggle();
    } else if (id === 'bed') {
      movePresetRef.current?.('bed');
      focusStudio.setNightMode(!nightMode);
    }
  };

  return (
    <div
      className={`room3d-overlay ${studioSnap.phase === 'focus' ? 'is-focus-dim' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Interactive 3D Room"
    >
      <div
        className="room3d-canvas-wrap"
        ref={mountRef}
        data-cursor={hoverInfo ? hoverInfo.cursor : undefined}
      >
        {!loaded && (
          <div className="room3d-loader">
            <div className="room3d-loader-card">
              <p className="room3d-loader-kicker">LAKSHYA.OS // 3D SPACE</p>
              <h2 className="room3d-loader-title">
                {loadError ? 'Failed to load room' : 'Loading Cutaway Room…'}
              </h2>
              {loadError ? (
                <p style={{ marginTop: 12, color: '#ff7b7b', fontSize: 13 }}>{loadError}</p>
              ) : (
                <>
                  <div className="room3d-loader-bar">
                    <i style={{ width: `${progress}%` }} />
                  </div>
                  <div className="room3d-loader-pct">
                    <span>BAKING SCENE &amp; SHADERS</span>
                    <span>{progress}%</span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {loaded && hotspotsOn && (
          <div className="room3d-hotspots-layer" aria-label="3D room interactive hotspots">
            {HOTSPOT_DEFS.map((def) => (
              <button
                key={def.id}
                ref={(el) => {
                  hotspotPinRefs.current[def.id] = el;
                }}
                type="button"
                className="room3d-hotspot-pin"
                onClick={() => handleHotspotClick(def.id)}
              >
                <i />
                <span>{def.label}</span>
              </button>
            ))}
          </div>
        )}

        <div className="room3d-top">
          <div className="room3d-badge">
            <i className="room3d-badge-dot" />
            <div>
              <strong className="room3d-title-full">DARK CUTAWAY ROOM</strong>
              <strong className="room3d-title-short">3D ROOM</strong>
              <span> · ORBIT, ZOOM &amp; CLICK OBJECTS</span>
            </div>
          </div>

          <div className="room3d-presets" aria-label="Camera views">
            {NAV_PRESETS.map((key) => (
              <button
                key={key}
                className={`room3d-preset-btn ${preset === key ? 'is-active' : ''}`}
                onClick={() => movePresetRef.current?.(key)}
              >
                {CAMERA_PRESETS[key].label}
              </button>
            ))}
          </div>

          <div className="room3d-top-actions">
            <button
              className={`room3d-icon-btn ${tourActive ? 'is-active' : ''}`}
              onClick={() => {
                if (tourActive) {
                  setTourActive(false);
                } else {
                  setDrawer(null);
                  setTourStepIdx(0);
                  setTourActive(true);
                }
              }}
              title="60s Guided Room Tour"
              aria-label="Toggle 60s guided tour"
            >
              <Compass size={15} />
            </button>
            <button
              className={`room3d-icon-btn ${hotspotsOn ? 'is-active' : ''}`}
              onClick={() => setHotspotsOn((h) => !h)}
              title="Toggle 3D Tap Hotspots (?)"
              aria-label="Toggle hotspots"
            >
              <HelpCircle size={15} />
            </button>
            <button
              className={`room3d-icon-btn ${cosmoSpot === 'dock' ? 'is-active' : ''}`}
              onClick={() => setCosmoSpot((s) => (s === 'dock' ? 'chess' : 'dock'))}
              title="Send COSMO to Charging Dock (C)"
              aria-label="Toggle COSMO dock"
            >
              <BatteryCharging size={15} />
            </button>
            <button
              className="room3d-icon-btn"
              onClick={() => focusStudio.setVibeIdx(vibeIdx + 1)}
              title={`RGB Vibe: ${RGB_VIBES[vibeIdx].name}`}
              aria-label="Cycle RGB vibe"
            >
              <Sparkles size={15} />
            </button>
            <button
              className={`room3d-icon-btn ${lampsOn ? 'is-active' : ''}`}
              onClick={() => focusStudio.setLampsOn(!lampsOn)}
              title="Toggle Warm Lamps (L)"
              aria-label="Toggle lamps"
            >
              <Lamp size={15} />
            </button>
            <button
              className={`room3d-icon-btn ${nightMode ? 'is-active' : ''}`}
              onClick={() => focusStudio.setNightMode(!nightMode)}
              title="Toggle Night Mode"
              aria-label="Toggle night mode"
            >
              <Moon size={15} />
            </button>
            <button className="room3d-close" onClick={onClose} aria-label="Exit 3D Room">
              <X size={15} />
              <span className="room3d-close-full">Exit Room</span>
              <span className="room3d-close-short">Exit</span>
            </button>
          </div>
        </div>

        {/* Left HUD stack: COSMO action bar + Studio Focus Sprint pill */}
        <div className="room3d-subbar">
          <div className={`room3d-cosmo-bar ${cosmoBarOpen ? 'is-open' : ''}`} aria-label="COSMO actions">
            <button
              className="room3d-cosmo-toggle"
              onClick={() => setCosmoBarOpen((o) => !o)}
              aria-expanded={cosmoBarOpen}
              aria-label="Toggle COSMO controls"
            >
              <Bot size={12} />
              <span>COSMO</span>
              <ChevronRight size={12} className="room3d-cosmo-chev" />
            </button>
            {cosmoBarOpen && (
              <div className="room3d-cosmo-options">
                <button
                  className={`room3d-cosmo-btn ${cosmoSpot === 'chess' ? 'is-active' : ''}`}
                  onClick={() => setCosmoSpot('chess')}
                >
                  Chess
                </button>
                <button
                  className={`room3d-cosmo-btn ${cosmoSpot === 'dock' ? 'is-active' : ''}`}
                  onClick={() => setCosmoSpot('dock')}
                >
                  Dock
                </button>
                <button
                  className={`room3d-cosmo-btn ${cosmoSpot === 'pc' ? 'is-active' : ''}`}
                  onClick={() => setCosmoSpot('pc')}
                >
                  <Monitor size={11} /> PC
                </button>
                <button
                  className={`room3d-cosmo-btn ${cosmoSpot === 'music' ? 'is-active' : ''}`}
                  onClick={() => setCosmoSpot('music')}
                >
                  <Music size={11} /> DJ
                </button>
                <button
                  className="room3d-cosmo-btn"
                  onClick={() => {
                    cosmoFlipRef.current = 1.0;
                  }}
                  title="360° Backflip (F)"
                >
                  Flip
                </button>
                <button
                  className="room3d-cosmo-btn"
                  onClick={() => {
                    cosmoWaveRef.current = 1.0;
                    openCosmo('Hey COSMO! Show me around Lakshya’s 3D room.');
                  }}
                >
                  <MessageSquare size={11} /> Chat
                </button>
              </div>
            )}
          </div>

          <div
            className={`room3d-focus-pill ${studioSnap.phase !== 'idle' ? `is-${studioSnap.phase}` : ''}`}
            aria-label="Focus Studio Timer"
          >
            <button
              type="button"
              className="room3d-focus-main"
              onClick={() => {
                if (studioSnap.phase === 'idle') focusStudio.startFocus();
                else focusStudio.stopFocus();
              }}
              title="Toggle 25/5 Pomodoro Focus with COSMO"
            >
              <Timer size={12} />
              <span>
                {studioSnap.phase === 'idle'
                  ? 'FOCUS 25:00'
                  : `${studioSnap.phase.toUpperCase()} ${formatClockMMSS(studioSnap.secondsLeft)}`}
              </span>
            </button>
            {studioSnap.phase === 'focus' && (
              <button
                type="button"
                className="room3d-focus-skip"
                onClick={() => focusStudio.startBreak()}
                title="Switch to 5m DJ Break"
              >
                Break
              </button>
            )}
          </div>
        </div>

        {tourActive && (
          <div className="room3d-tour-banner" role="region" aria-label="Guided 3D room tour">
            <div className="room3d-tour-meta">
              <span>{tourStep.title}</span>
              <div className="room3d-tour-actions">
                <button
                  type="button"
                  onClick={() => {
                    if (tourStepIdx + 1 < TOUR_STEPS.length) setTourStepIdx((i) => i + 1);
                    else {
                      setTourActive(false);
                      movePresetRef.current?.('overview');
                    }
                  }}
                >
                  Next →
                </button>
                <button type="button" onClick={() => setTourActive(false)} aria-label="Stop tour">
                  Stop
                </button>
              </div>
            </div>
            <p>{tourStep.caption}</p>
            <div className="room3d-tour-progress">
              <i style={{ width: `${((tourStepIdx + 1) / TOUR_STEPS.length) * 100}%` }} />
            </div>
          </div>
        )}

        {drawer === 'projects' && (
          <aside className="room3d-drawer" aria-label="Monitor Projects">
            <div className="room3d-drawer-head">
              <div>
                <span>WORKSTATION // DISPLAYS</span>
                <h3>Shipped Systems</h3>
              </div>
              <button className="room3d-drawer-close" onClick={() => setDrawer(null)} aria-label="Close panel">
                <X size={14} />
              </button>
            </div>
            <div className="room3d-proj-list">
              {projects.map((p, idx) => (
                <button
                  key={p.id}
                  className={`room3d-proj-item ${studioSnap.activeProjectIdx === idx ? 'is-shown' : ''}`}
                  onMouseEnter={() => focusStudio.setActiveProjectIdx(idx)}
                  onClick={() => {
                    focusStudio.setActiveProjectIdx(idx);
                    openCase(p);
                  }}
                >
                  <div>
                    <strong>{p.name}</strong>
                    <small>{p.label}</small>
                  </div>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          </aside>
        )}

        {drawer === 'chess' && <RoomMiniChess onClose={() => setDrawer(null)} />}

        <div className="room3d-bottom">
          <div className="room3d-hints">
            <span>
              <b>1-5</b> Views
            </span>
            <span>
              <b>COSMO (F)</b> Flip / Wave
            </span>
            <span>
              <b>?</b> Hotspots
            </span>
            <span>
              <b>HEX / LAMP</b> Lights
            </span>
            <span>
              <b>VINYLS</b> Spin Audio
            </span>
          </div>

          <div className="room3d-turntable-wrap">
            <div className="room3d-vinyl-picks" aria-label="Featured vinyl records">
              {FEATURED_VINYL_INDICES.map((idx) => {
                const item = playlist[idx];
                return (
                  <button
                    key={item.name}
                    className={`room3d-vinyl-pill ${activeTrackIdx === idx && isPlaying ? 'is-playing' : ''}`}
                    onClick={() => playVinylAnimRef.current?.(idx)}
                    title={`Play ${item.songTitle ?? item.name} — ${item.artist}`}
                  >
                    <Disc3 size={12} />
                    <span>{item.songTitle ?? item.name}</span>
                  </button>
                );
              })}
            </div>

            <div className={`room3d-now-playing ${isPlaying ? 'is-spinning' : ''}`}>
              <img src={activeTrack.src} alt={activeTrack.name} />
              <div className="room3d-now-meta">
                <span>
                  {audioSnap.mode === 'ambient'
                    ? 'FOCUS AMBIENT'
                    : isPlaying
                      ? 'NOW SPINNING'
                      : 'ON TURNTABLE'}
                </span>
                <strong>
                  {audioSnap.mode === 'ambient'
                    ? 'Lofi Synth Studio Loop'
                    : activeTrack.songTitle
                      ? `${activeTrack.songTitle} · ${activeTrack.name}`
                      : activeTrack.name}
                </strong>
                <small>{audioSnap.mode === 'ambient' ? 'COSMO Focus Soundscape' : activeTrack.artist}</small>
              </div>
              <button
                className="room3d-audio-btn"
                onClick={() => roomAudio.toggle()}
                aria-label={isPlaying ? 'Pause vinyl' : 'Play vinyl'}
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {hoverInfo && (
        <div className="room3d-hover-pill" style={{ left: hoverInfo.x, top: hoverInfo.y }}>
          {hoverInfo.label}
          <em>[{hoverInfo.cursor}]</em>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* In-Room Playable Mini Chess vs COSMO (Synced 2D <-> 3D)            */
/* ------------------------------------------------------------------ */

function RoomMiniChess({ onClose }: { onClose: () => void }) {
  const chessSnap = useSyncExternalStore(chessStore.subscribe, chessStore.getSnapshot);
  const [selected, setSelected] = useState<string | null>(null);

  const board = useMemo(() => chessStore.getBoard(), [chessSnap.fen]);
  const legalTargets = useMemo(
    () => (selected ? chessStore.legalTargets(selected) : []),
    [selected, chessSnap.fen]
  );

  const onSquare = (sq: string) => {
    if (chessSnap.isGameOver || chessSnap.turn !== 'w') return;

    if (selected && legalTargets.includes(sq)) {
      chessStore.playUserMove(selected, sq);
      setSelected(null);
      return;
    }

    const piece = chessStore.getPiece(sq);
    if (piece && piece.color === 'w') setSelected(sq);
    else setSelected(null);
  };

  return (
    <aside className="room3d-drawer" aria-label="Play Chess with COSMO">
      <div className="room3d-drawer-head">
        <div>
          <span>CHESS CORNER // SYNCED WITH 2D BOARD</span>
          <h3>You vs COSMO</h3>
        </div>
        <button className="room3d-drawer-close" onClick={onClose} aria-label="Close chess panel">
          <X size={14} />
        </button>
      </div>
      <div className="room3d-mini-board">
        {board.flatMap((row, r) =>
          row.map((sq, c) => {
            const name = 'abcdefgh'[c] + (8 - r);
            const isSel = selected === name;
            const isHint = legalTargets.includes(name);
            const isLast = chessSnap.lastMove?.from === name || chessSnap.lastMove?.to === name;
            const glyph = sq ? FEN_TO_GLYPH[sq.color === 'w' ? sq.type.toUpperCase() : sq.type] : '';
            return (
              <button
                key={name}
                className={`room3d-mini-sq ${(r + c) % 2 === 0 ? 'is-light' : 'is-dark'}${isSel ? ' is-sel' : ''}${
                  isHint ? ' is-hint' : ''
                }${isLast ? ' is-last' : ''}`}
                onClick={() => onSquare(name)}
                aria-label={name}
              >
                {glyph && <span className={sq!.color === 'w' ? 'w-pc' : 'b-pc'}>{glyph}</span>}
              </button>
            );
          })
        )}
      </div>
      <div className="room3d-chess-status">
        <span>{chessSnap.status.text}</span>
        <button
          className="room3d-chess-reset"
          onClick={() => {
            setSelected(null);
            chessStore.reset('london');
          }}
        >
          <RotateCcw size={11} style={{ display: 'inline', marginRight: 4 }} />
          Reset
        </button>
      </div>
    </aside>
  );
}
