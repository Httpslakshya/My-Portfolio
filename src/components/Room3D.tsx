import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Chess } from 'chess.js';
import {
  ArrowUpRight,
  BatteryCharging,
  Bot,
  ChevronRight,
  Disc3,
  Lamp,
  MessageSquare,
  Monitor,
  Moon,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { gsap, lockScroll } from '../lib/motion';
import { londonFen, playlist, projects } from '../data/portfolio';
import { useUI } from '../lib/uiContext';
import { openCosmo } from './Cosmo';
import { roomAudio } from '../services/roomAudio';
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

interface ChessMoveEvent {
  from: string;
  to: string;
  color: 'w' | 'b';
  captured?: string;
  inCheck?: boolean;
  gameOver?: 'w_win' | 'b_win' | 'draw';
}

const FEN_TO_GLYPH: Record<string, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
};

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

  const [progress, setProgress] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [preset, setPreset] = useState<CameraPresetKey>('overview');
  const [drawer, setDrawer] = useState<'projects' | 'chess' | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ label: string; cursor: string; x: number; y: number } | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTrackIdx, setActiveTrackIdx] = useState(0);
  const [cosmoSpot, setCosmoSpot] = useState<CosmoSpot>('chess');
  const [cosmoBarOpen, setCosmoBarOpen] = useState(false);
  const [lampsOn, setLampsOn] = useState(true);
  const [nightMode, setNightMode] = useState(false);
  const [vibeIdx, setVibeIdx] = useState(0);

  // Refs synced to the Three.js render loop
  const playingRef = useRef(false);
  const cosmoSpotRef = useRef<CosmoSpot>('chess');
  const drawerRef = useRef<'projects' | 'chess' | null>(null);
  const lampsOnRef = useRef(true);
  const nightModeRef = useRef(false);
  const vibeIdxRef = useRef(0);
  const hoveredVinylRef = useRef<string | null>(null);
  const cosmoWaveRef = useRef(0);
  const cosmoFlipRef = useRef(0);
  const cosmoChessGestureRef = useRef(0); // reaches over chessboard when playing/opening chess
  const cosmoChessMoodRef = useRef<'neutral' | 'happy' | 'oops'>('neutral');
  const cosmoChessMoodTimerRef = useRef(0);
  const pointerNdcRef = useRef({ x: 0, y: 0 });
  const movePresetRef = useRef<((key: CameraPresetKey) => void) | null>(null);
  const playVinylAnimRef = useRef<((idx: number) => void) | null>(null);
  const applyChessMove3DRef = useRef<((move: ChessMoveEvent) => void) | null>(null);
  const resetChessBoard3DRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    cosmoSpotRef.current = cosmoSpot;
  }, [cosmoSpot]);
  useEffect(() => {
    drawerRef.current = drawer;
  }, [drawer]);
  useEffect(() => {
    lampsOnRef.current = lampsOn;
  }, [lampsOn]);
  useEffect(() => {
    nightModeRef.current = nightMode;
  }, [nightMode]);
  useEffect(() => {
    vibeIdxRef.current = vibeIdx;
  }, [vibeIdx]);

  useEffect(() => {
    if (!open) {
      roomAudio.stop();
      setIsPlaying(false);
      return;
    }
    lockScroll(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (drawer) setDrawer(null);
        else onClose();
      } else if (e.key === '1') movePresetRef.current?.('overview');
      else if (e.key === '2') movePresetRef.current?.('pc');
      else if (e.key === '3') movePresetRef.current?.('chess');
      else if (e.key === '4') movePresetRef.current?.('music');
      else if (e.key === '5') movePresetRef.current?.('bed');
      else if (e.key.toLowerCase() === 'c') setCosmoSpot((s) => (s === 'dock' ? 'chess' : 'dock'));
      else if (e.key.toLowerCase() === 'f') cosmoFlipRef.current = 1.0;
      else if (e.key.toLowerCase() === 'l') setLampsOn((v) => !v);
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying(roomAudio.toggle());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      lockScroll(false);
    };
  }, [open, drawer, onClose]);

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

    // 3D Chess pieces state synced with RoomMiniChess
    interface ChessPiece3D {
      obj: THREE.Object3D;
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
    let matrixAccum = 0;
    let isMatrixActive = false;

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
      setActiveTrackIdx(idx);
      roomAudio.setTrack(idx);
      setIsPlaying(true);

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

    // 3D Chess Board Sync Helpers
    applyChessMove3DRef.current = (move: ChessMoveEvent) => {
      const fromRF = squareToRankFile(move.from);
      const toRF = squareToRankFile(move.to);

      // Hide any captured piece currently on target square
      const victim = chessPieces3D.find((p) => p.obj.visible && p.rank === toRF.rank && p.file === toRF.file);
      if (victim) {
        victim.obj.visible = false;
        victim.rank = -1;
        victim.file = -1;
      }

      // Move active piece to target square with a smooth arc hop
      const mover = chessPieces3D.find((p) => p.obj.visible && p.rank === fromRF.rank && p.file === fromRF.file);
      if (mover) {
        mover.rank = toRF.rank;
        mover.file = toRF.file;
        const xz = rankFileToLocalXZ(toRF.rank, toRF.file);
        mover.targetX = xz.x;
        mover.targetZ = xz.z;
        mover.hopTimer = 1.0;
      }

      // Cosmo physically reacts when he plays a move or sees check/checkmate
      if (move.color === 'b') {
        cosmoChessGestureRef.current = 1.0;
      }
      if (move.gameOver === 'b_win' || move.inCheck) {
        cosmoChessMoodRef.current = 'happy';
        cosmoChessMoodTimerRef.current = 2.0;
        cosmoWaveRef.current = 1.0;
      } else if (move.gameOver === 'w_win') {
        cosmoChessMoodRef.current = 'oops';
        cosmoChessMoodTimerRef.current = 2.5;
      }
    };

    resetChessBoard3DRef.current = () => {
      for (const p of chessPieces3D) {
        p.rank = p.initRank;
        p.file = p.initFile;
        const xz = rankFileToLocalXZ(p.initRank, p.initFile);
        p.targetX = xz.x;
        p.targetZ = xz.z;
        p.obj.position.set(xz.x, p.baseY, xz.z);
        p.obj.visible = true;
        p.hopTimer = 0;
      }
      cosmoChessMoodRef.current = 'neutral';
      cosmoChessMoodTimerRef.current = 0;
      cosmoChessGestureRef.current = 0.8;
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
            chessPieces3D.push({
              obj: child,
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
        setIsPlaying(roomAudio.toggle());
      } else if (tag.kind === 'vinyl') {
        triggerVinylSequence(tag.index);
      } else if (tag.kind === 'lamp') {
        setLampsOn((v) => !v);
      } else if (tag.kind === 'hex') {
        setVibeIdx((v) => (v + 1) % RGB_VIBES.length);
      } else if (tag.kind === 'bed') {
        setNightMode((n) => !n);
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

      // 7. Smooth live lighting state + Green Matrix PC screens when Cosmo visits PC Setup
      const cosmoAtPc = cosmoSpotRef.current === 'pc';
      if (cosmoAtPc !== isMatrixActive) {
        isMatrixActive = cosmoAtPc;
        if (monitorLeftMesh && origScreenMatL) {
          monitorLeftMesh.material = isMatrixActive ? matrixLeft.mat : origScreenMatL;
        }
        if (monitorRightMesh && origScreenMatR) {
          monitorRightMesh.material = isMatrixActive ? matrixRight.mat : origScreenMatR;
        }
      }
      if (isMatrixActive) {
        matrixAccum += dt;
        if (matrixAccum >= 0.06) {
          matrixAccum = 0;
          stepMatrixScreen(matrixLeft, t);
          stepMatrixScreen(matrixRight, t + 1.5);
        }
      }

      const vibe = RGB_VIBES[vibeIdxRef.current];
      const nightFactor = nightModeRef.current ? 0.42 : 1.0;
      const lampFactor = lampsOnRef.current ? 1.0 : 0.06;

      hemi.intensity += (0.85 * nightFactor - hemi.intensity) * Math.min(1, dt * 6);
      amberLight.intensity += (1.4 * lampFactor - amberLight.intensity) * Math.min(1, dt * 8);
      bedLight.intensity += ((nightModeRef.current ? 1.25 : 0.95) * lampFactor - bedLight.intensity) * Math.min(1, dt * 8);

      tmpColor.setHex(isMatrixActive ? 0x4dff6a : vibe.c1);
      pcLight.color.lerp(tmpColor, Math.min(1, dt * 6));
      tmpColor.setHex(isMatrixActive ? 0x1fbf4b : vibe.c2);
      magLight.color.lerp(tmpColor, Math.min(1, dt * 6));

      hexPanels.forEach((panel, idx) => {
        const m = panel.material as THREE.MeshStandardMaterial;
        const targetHex = idx % 2 === 0 ? vibe.c1 : vibe.c2;
        tmpColor.setHex(targetHex);
        m.emissive.lerp(tmpColor, Math.min(1, dt * 6));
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

  const activeTrack = playlist[activeTrackIdx] ?? playlist[0];

  return (
    <div className="room3d-overlay" role="dialog" aria-modal="true" aria-label="Interactive 3D Room">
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
              className={`room3d-icon-btn ${cosmoSpot === 'dock' ? 'is-active' : ''}`}
              onClick={() => setCosmoSpot((s) => (s === 'dock' ? 'chess' : 'dock'))}
              title="Send COSMO to Charging Dock (C)"
              aria-label="Toggle COSMO dock"
            >
              <BatteryCharging size={15} />
            </button>
            <button
              className="room3d-icon-btn"
              onClick={() => setVibeIdx((v) => (v + 1) % RGB_VIBES.length)}
              title={`RGB Vibe: ${RGB_VIBES[vibeIdx].name}`}
              aria-label="Cycle RGB vibe"
            >
              <Sparkles size={15} />
            </button>
            <button
              className={`room3d-icon-btn ${lampsOn ? 'is-active' : ''}`}
              onClick={() => setLampsOn((v) => !v)}
              title="Toggle Warm Lamps (L)"
              aria-label="Toggle lamps"
            >
              <Lamp size={15} />
            </button>
            <button
              className={`room3d-icon-btn ${nightMode ? 'is-active' : ''}`}
              onClick={() => setNightMode((n) => !n)}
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

        {/* COSMO collapsible interactive action bar (collapsed by default; no Dance button) */}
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
              {projects.map((p) => (
                <button
                  key={p.id}
                  className="room3d-proj-item"
                  onClick={() => openCase(p)}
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

        {drawer === 'chess' && (
          <RoomMiniChess
            onClose={() => setDrawer(null)}
            onMove={(ev) => applyChessMove3DRef.current?.(ev)}
            onReset={() => resetChessBoard3DRef.current?.()}
          />
        )}

        <div className="room3d-bottom">
          <div className="room3d-hints">
            <span>
              <b>1-5</b> Views
            </span>
            <span>
              <b>COSMO (F)</b> Flip / Wave
            </span>
            <span>
              <b>DOCK (C)</b> {cosmoSpot === 'dock' ? 'Charging' : 'Summon'}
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
                <span>{isPlaying ? 'NOW SPINNING' : 'ON TURNTABLE'}</span>
                <strong>{activeTrack.songTitle ? `${activeTrack.songTitle} · ${activeTrack.name}` : activeTrack.name}</strong>
                <small>{activeTrack.artist}</small>
              </div>
              <button
                className="room3d-audio-btn"
                onClick={() => setIsPlaying(roomAudio.toggle())}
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
/* In-Room Playable Mini Chess vs COSMO (London System)               */
/* ------------------------------------------------------------------ */

function RoomMiniChess({
  onClose,
  onMove,
  onReset,
}: {
  onClose: () => void;
  onMove: (ev: ChessMoveEvent) => void;
  onReset: () => void;
}) {
  const gameRef = useRef(new Chess(londonFen));
  const [fen, setFen] = useState(londonFen);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState('YOUR MOVE · WHITE');

  const board = useMemo(() => gameRef.current.board(), [fen]);
  const legalTargets = useMemo(
    () =>
      selected
        ? gameRef.current.moves({ square: selected as never, verbose: true }).map((m) => m.to)
        : [],
    [selected, fen]
  );

  const reset = () => {
    gameRef.current = new Chess(londonFen);
    setFen(gameRef.current.fen());
    setSelected(null);
    setStatus('LONDON SYSTEM · YOUR MOVE');
    onReset();
  };

  const onSquare = (sq: string) => {
    const game = gameRef.current;
    if (game.isGameOver() || game.turn() !== 'w') return;

    if (selected && legalTargets.includes(sq as never)) {
      try {
        const moveObj = game.move({ from: selected, to: sq, promotion: 'q' });
        setFen(game.fen());
        setSelected(null);
        const wOver = game.isGameOver()
          ? game.isCheckmate()
            ? 'w_win'
            : 'draw'
          : undefined;
        onMove({
          from: moveObj.from,
          to: moveObj.to,
          color: 'w',
          captured: moveObj.captured,
          inCheck: game.inCheck(),
          gameOver: wOver,
        });
        if (wOver) {
          setStatus(wOver === 'w_win' ? 'CHECKMATE — YOU WIN' : 'DRAW');
          return;
        }
        setStatus('COSMO THINKING…');
        window.setTimeout(() => {
          const moves = game.moves();
          if (!moves.length) return;
          const forcing = game.moves({ verbose: true }).filter((m) => m.captured || m.san.includes('+'));
          const pick = forcing.length
            ? forcing[Math.floor(Math.random() * forcing.length)].san
            : moves[Math.floor(Math.random() * moves.length)];
          const replyObj = game.move(pick);
          setFen(game.fen());
          const bOver = game.isGameOver()
            ? game.isCheckmate()
              ? 'b_win'
              : 'draw'
            : undefined;
          onMove({
            from: replyObj.from,
            to: replyObj.to,
            color: 'b',
            captured: replyObj.captured,
            inCheck: game.inCheck(),
            gameOver: bOver,
          });
          if (bOver) {
            setStatus(bOver === 'b_win' ? 'CHECKMATE — COSMO WINS' : 'DRAW');
          } else {
            setStatus(game.inCheck() ? 'CHECK! YOUR MOVE' : 'YOUR MOVE · WHITE');
          }
        }, 380);
        return;
      } catch {
        setSelected(null);
      }
    }

    const piece = game.get(sq as never);
    if (piece && piece.color === 'w') setSelected(sq);
    else setSelected(null);
  };

  return (
    <aside className="room3d-drawer" aria-label="Play Chess with COSMO">
      <div className="room3d-drawer-head">
        <div>
          <span>CHESS CORNER // LONDON SYSTEM</span>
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
            const isHint = legalTargets.includes(name as never);
            const glyph = sq ? FEN_TO_GLYPH[sq.color === 'w' ? sq.type.toUpperCase() : sq.type] : '';
            return (
              <button
                key={name}
                className={`room3d-mini-sq ${(r + c) % 2 === 0 ? 'is-light' : 'is-dark'}${isSel ? ' is-sel' : ''}${
                  isHint ? ' is-hint' : ''
                }`}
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
        <span>{status}</span>
        <button className="room3d-chess-reset" onClick={reset}>
          <RotateCcw size={11} style={{ display: 'inline', marginRight: 4 }} />
          Reset
        </button>
      </div>
    </aside>
  );
}
