import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  FootballBallDesign,
  FootballCustomization,
  FootballHairStyle,
  FootballJerseyPattern,
  FootballPitchSpec,
  FootballPlayerState,
  FootballQuality,
  FootballRefereeState,
} from './footballEngine';

export interface PlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  contactShadow: THREE.Mesh;
  activeRing: THREE.Mesh;
  p2Ring: THREE.Mesh;
  p3Ring: THREE.Mesh;
  phaseOffset: number;
}

export interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  color: THREE.Color;
}

export interface FootballSceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  pmrem: THREE.PMREMGenerator | null;
  envTarget: THREE.WebGLRenderTarget | null;
  isSoftwareGl: boolean;
  pitchMesh: THREE.Mesh;
  ballMesh: THREE.Mesh;
  targetRingMesh: THREE.Mesh;
  netMeshes: THREE.Mesh[];
  crowdMesh: THREE.InstancedMesh;
  crowdBasePositions: Float32Array;
  crowdCount: number;
  playerRigs: Map<string, PlayerRig>;
  refereeRig: PlayerRig;
  particleMesh: THREE.InstancedMesh;
  particles: ParticleSlot[];
  spawnParticleBurst: (
    x: number,
    y: number,
    z: number,
    count: number,
    palette: string[],
    speed: number
  ) => void;
  updateCrowdAndParticles: (
    dt: number,
    elapsed: number,
    celebrating: boolean,
    netPulse: number
  ) => void;
  setQuality: (quality: FootballQuality) => void;
  updateBallDesign: (design: FootballBallDesign) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

export function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(str)) {
        return true;
      }
    }
  } catch {
    // ignore hardware inspection failures
  }
  return false;
}

export function scheduleNextTick(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  cb: () => void
): { cancel: () => void } {
  let cancelled = false;
  let rafId = 0;
  let timerId = 0;

  if (!isSoftwareGl) {
    rafId = window.requestAnimationFrame(() => {
      if (!cancelled) cb();
    });
    return {
      cancel: () => {
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
      },
    };
  }

  const gl = renderer.getContext();
  if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
    gl.flush();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) {
      const poll = () => {
        if (cancelled) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          gl.deleteSync(sync);
          timerId = window.setTimeout(() => {
            if (!cancelled) cb();
          }, 16);
        } else if (status === gl.WAIT_FAILED) {
          gl.deleteSync(sync);
          timerId = window.setTimeout(() => {
            if (!cancelled) cb();
          }, 60);
        } else {
          timerId = window.setTimeout(poll, 4);
        }
      };
      timerId = window.setTimeout(poll, 4);
      return {
        cancel: () => {
          cancelled = true;
          if (timerId) window.clearTimeout(timerId);
        },
      };
    }
  }

  timerId = window.setTimeout(() => {
    if (!cancelled) cb();
  }, 80);

  return {
    cancel: () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
    },
  };
}

function createPitchCanvasTexture(pitch: FootballPitchSpec, maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Lush mowed alternating grass bands
  const bands = 14;
  const bandH = h / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f7a38' : '#258a40';
    ctx.fillRect(0, i * bandH, w, bandH + 1);
  }

  // Subtle turf grain noise
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 1600; i++) {
    const rx = (i * 97) % w;
    const ry = (i * 193) % h;
    ctx.fillRect(rx, ry, 2, 4);
  }

  const padX = 48;
  const padY = 56;
  const fieldW = w - padX * 2;
  const fieldH = h - padY * 2;
  const pxPerMeterX = fieldW / pitch.width;
  const pxPerMeterZ = fieldH / pitch.length;

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 7;

  // Outer touchlines & endlines
  ctx.strokeRect(padX, padY, fieldW, fieldH);

  // Halfway line & center circle
  const midY = padY + fieldH / 2;
  const midX = padX + fieldW / 2;
  ctx.beginPath();
  ctx.moveTo(padX, midY);
  ctx.lineTo(padX + fieldW, midY);
  ctx.stroke();

  const ccR = pitch.centerCircleRadius * pxPerMeterX;
  ctx.beginPath();
  ctx.arc(midX, midY, ccR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(midX, midY, 10, 0, Math.PI * 2);
  ctx.fill();

  // Penalty & Goal boxes (top & bottom)
  const penW = pitch.penaltyBoxWidth * pxPerMeterX;
  const penD = pitch.penaltyBoxDepth * pxPerMeterZ;
  const goalBoxW = pitch.goalWidth * 1.25 * pxPerMeterX;
  const goalBoxD = penD * 0.42;

  ctx.strokeRect(midX - penW / 2, padY, penW, penD);
  ctx.strokeRect(midX - goalBoxW / 2, padY, goalBoxW, goalBoxD);
  ctx.strokeRect(midX - penW / 2, padY + fieldH - penD, penW, penD);
  ctx.strokeRect(midX - goalBoxW / 2, padY + fieldH - goalBoxD, goalBoxW, goalBoxD);

  // Penalty spots
  ctx.beginPath();
  ctx.arc(midX, padY + penD * 0.72, 7, 0, Math.PI * 2);
  ctx.arc(midX, padY + fieldH - penD * 0.72, 7, 0, Math.PI * 2);
  ctx.fill();

  // Corner arcs
  const cR = 26;
  const corners: Array<[number, number, number, number]> = [
    [padX, padY, 0, Math.PI * 0.5],
    [padX + fieldW, padY, Math.PI * 0.5, Math.PI],
    [padX + fieldW, padY + fieldH, Math.PI, Math.PI * 1.5],
    [padX, padY + fieldH, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, cR, a0, a1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createBallTexture(design: FootballBallDesign, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (design === 'neon_pulse') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 10;
    for (let x = 32; x < 512; x += 64) {
      for (let y = 32; y < 256; y += 64) {
        ctx.beginPath();
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (design === 'crimson_strike') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#dc2626';
    for (let x = 0; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 32, 128);
      ctx.lineTo(x, 256);
      ctx.fill();
    }
  } else if (design === 'ocean_wave') {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.5, '#f8fafc');
    grad.addColorStop(1, '#10b981');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#0f172a';
    for (let x = 40; x < 512; x += 80) {
      ctx.fillRect(x, 60, 26, 26);
      ctx.fillRect(x - 20, 170, 26, 26);
    }
  } else if (design === 'golden_cup') {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#fbbf24');
    grad.addColorStop(0.5, '#fef3c7');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#1e1b18';
    for (let x = 32; x < 512; x += 64) {
      for (let y = 32; y < 256; y += 64) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Classic Match Ball pentagon patches
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#111827';
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 8; col++) {
        const cx = col * 64 + (row % 2 === 0 ? 32 : 0);
        const cy = row * 64 + 32;
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
          const px = cx + Math.cos(ang) * 18;
          const py = cy + Math.sin(ang) * 18;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createJerseyTexture(
  primary: string,
  secondary: string,
  pattern: FootballJerseyPattern,
  jerseyNumber: number,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'vertical_stripes') {
    ctx.fillStyle = secondary;
    for (let x = 16; x < 256; x += 48) {
      ctx.fillRect(x, 0, 20, 256);
    }
  } else if (pattern === 'hoops') {
    ctx.fillStyle = secondary;
    for (let y = 24; y < 256; y += 52) {
      ctx.fillRect(0, y, 256, 22);
    }
  } else if (pattern === 'sash') {
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.lineTo(216, 256);
    ctx.lineTo(256, 256);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  } else if (pattern === 'aurora_gradient') {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, primary);
    grad.addColorStop(0.5, '#6366f1');
    grad.addColorStop(1, secondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  // Subtle collar band
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, 256, 18);

  // Back & front jersey number (skip for referee badge number <= 0)
  if (jerseyNumber > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.font = 'bold 74px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const numStr = String(jerseyNumber);
    ctx.strokeText(numStr, 128, 134);
    ctx.fillText(numStr, 128, 134);
  } else {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 4;
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('REF', 128, 134);
    ctx.fillText('REF', 128, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createHoardingTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e3a8a');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 1016, 120);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEXORA 3D STADIUM   •   CHAMPIONS ARENA', 512, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function buildGoalAssembly(
  pitch: FootballPitchSpec,
  sign: 1 | -1,
  netMaterial: THREE.MeshStandardMaterial
): { group: THREE.Group; netMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const zLine = sign * (pitch.length / 2);
  const hw = pitch.goalWidth / 2;
  const gh = pitch.goalHeight;
  const gd = pitch.goalDepth * sign;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.35,
  });

  const postGeo = new THREE.CylinderGeometry(0.085, 0.085, gh, 14);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-hw, gh / 2, zLine);
  leftPost.castShadow = true;

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(hw, gh / 2, zLine);
  rightPost.castShadow = true;

  const crossbarGeo = new THREE.CylinderGeometry(0.085, 0.085, pitch.goalWidth + 0.17, 14);
  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, gh, zLine);
  crossbar.castShadow = true;

  // Rear support base & diagonal struts
  const backBarGeo = new THREE.CylinderGeometry(0.055, 0.055, pitch.goalWidth, 10);
  const backBar = new THREE.Mesh(backBarGeo, postMat);
  backBar.rotation.z = Math.PI / 2;
  backBar.position.set(0, 0.06, zLine + gd);

  const sideBaseGeo = new THREE.CylinderGeometry(0.05, 0.05, pitch.goalDepth, 10);
  const leftBase = new THREE.Mesh(sideBaseGeo, postMat);
  leftBase.rotation.x = Math.PI / 2;
  leftBase.position.set(-hw, 0.06, zLine + gd * 0.5);
  const rightBase = new THREE.Mesh(sideBaseGeo, postMat);
  rightBase.rotation.x = Math.PI / 2;
  rightBase.position.set(hw, 0.06, zLine + gd * 0.5);

  const strutLen = Math.hypot(gh, pitch.goalDepth);
  const strutGeo = new THREE.CylinderGeometry(0.045, 0.045, strutLen, 10);
  const strutAngle = Math.atan2(pitch.goalDepth, gh) * sign;
  const leftStrut = new THREE.Mesh(strutGeo, postMat);
  leftStrut.position.set(-hw, gh / 2, zLine + gd * 0.5);
  leftStrut.rotation.x = strutAngle;
  const rightStrut = new THREE.Mesh(strutGeo, postMat);
  rightStrut.position.set(hw, gh / 2, zLine + gd * 0.5);
  rightStrut.rotation.x = strutAngle;

  // Woven goal net (5-sided open-front box)
  const netGeo = new THREE.BoxGeometry(pitch.goalWidth, gh, pitch.goalDepth, 10, 5, 4);
  // Remove front face so view inside goal is clean
  const netMesh = new THREE.Mesh(netGeo, netMaterial);
  netMesh.position.set(0, gh / 2, zLine + gd * 0.5);

  group.add(leftPost, rightPost, crossbar, backBar, leftBase, rightBase, leftStrut, rightStrut, netMesh);
  return { group, netMesh };
}

function buildHairMesh(style: FootballHairStyle, hairColor: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.72,
    metalness: 0.05,
  });

  if (style === 'buzz') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), mat);
    cap.position.y = 0.02;
    g.add(cap);
  } else if (style === 'spiky') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), mat);
    cap.scale.set(1, 0.7, 1);
    cap.position.y = 0.05;
    g.add(cap);
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 6), mat);
      spike.position.set(i * 0.045, 0.18, 0.01);
      spike.rotation.z = -i * 0.15;
      g.add(spike);
    }
  } else if (style === 'curly_fro') {
    const afro = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 1), mat);
    afro.position.set(0, 0.08, -0.02);
    g.add(afro);
  } else if (style === 'top_bun') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), mat);
    cap.position.y = 0.03;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), mat);
    bun.position.set(0, 0.21, -0.05);
    g.add(cap, bun);
  } else if (style === 'mohawk') {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.16, 0.28), mat);
    ridge.position.set(0, 0.17, 0);
    g.add(ridge);
  } else {
    // short_fade
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.172, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), mat);
    cap.position.set(0, 0.03, -0.01);
    const frontWave = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.12), mat);
    frontWave.position.set(0, 0.14, 0.09);
    g.add(cap, frontWave);
  }
  return g;
}

interface PlayerGeoPool {
  hips: THREE.BoxGeometry;
  torso: THREE.BoxGeometry;
  neck: THREE.CylinderGeometry;
  cranium: THREE.SphereGeometry;
  eye: THREE.SphereGeometry;
  sleeve: THREE.CylinderGeometry;
  forearm: THREE.CylinderGeometry;
  handField: THREE.SphereGeometry;
  handGk: THREE.SphereGeometry;
  thigh: THREE.CylinderGeometry;
  shin: THREE.CylinderGeometry;
  boot: THREE.BoxGeometry;
  contactShadow: THREE.CircleGeometry;
  activeRing: THREE.RingGeometry;
}

function createPlayerGeoPool(): PlayerGeoPool {
  return {
    hips: new THREE.BoxGeometry(0.42, 0.2, 0.26),
    torso: new THREE.BoxGeometry(0.46, 0.52, 0.28),
    neck: new THREE.CylinderGeometry(0.075, 0.085, 0.12, 10),
    cranium: new THREE.SphereGeometry(0.162, 14, 12),
    eye: new THREE.SphereGeometry(0.022, 8, 8),
    sleeve: new THREE.CylinderGeometry(0.072, 0.065, 0.22, 8),
    forearm: new THREE.CylinderGeometry(0.055, 0.048, 0.28, 8),
    handField: new THREE.SphereGeometry(0.055, 8, 8),
    handGk: new THREE.SphereGeometry(0.072, 8, 8),
    thigh: new THREE.CylinderGeometry(0.092, 0.078, 0.36, 8),
    shin: new THREE.CylinderGeometry(0.068, 0.056, 0.36, 8),
    boot: new THREE.BoxGeometry(0.125, 0.09, 0.24),
    contactShadow: new THREE.CircleGeometry(0.42, 18),
    activeRing: new THREE.RingGeometry(0.48, 0.62, 24),
  };
}

function buildPlayerRig(
  player: FootballPlayerState,
  custom: FootballCustomization,
  maxAniso: number,
  geos: PlayerGeoPool
): PlayerRig {
  const isTeamA = player.team === 'A';
  const isGk = player.role === 'gk';

  const teamBPrimary = custom.teamBPrimaryColor || '#dc2626';
  const teamBSecondary = custom.teamBSecondaryColor || '#facc15';

  const primary = isTeamA
    ? isGk
      ? '#eab308'
      : custom.primaryColor
    : isGk
    ? '#14b8a6'
    : teamBPrimary;
  const secondary = isTeamA
    ? isGk
      ? '#1e293b'
      : custom.secondaryColor
    : isGk
    ? '#0f172a'
    : teamBSecondary;
  const shortsCol = isTeamA ? custom.shortsColor : '#18181b';
  const socksCol = isTeamA ? custom.socksColor : teamBPrimary;
  const bootsCol = isTeamA ? custom.bootsColor : '#e2e8f0';
  const hairStyle: FootballHairStyle = isTeamA
    ? player.slotIndex === 0
      ? custom.hairStyle
      : (['short_fade', 'spiky', 'curly_fro', 'buzz'][player.slotIndex % 4] as FootballHairStyle)
    : (['spiky', 'short_fade', 'top_bun', 'buzz'][player.slotIndex % 4] as FootballHairStyle);
  const skinColor =
    player.slotIndex % 2 === 0
      ? isTeamA
        ? custom.skinTone
        : '#c68652'
      : '#b9784c';

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const jerseyTex = createJerseyTexture(
    primary,
    secondary,
    isTeamA ? custom.jerseyPattern : 'sash',
    player.number,
    maxAniso
  );
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    roughness: 0.58,
    metalness: 0.05,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: shortsCol, roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.52 });
  const socksMat = new THREE.MeshStandardMaterial({ color: socksCol, roughness: 0.65 });
  const bootMat = new THREE.MeshStandardMaterial({ color: bootsCol, roughness: 0.35, metalness: 0.25 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.58 });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: isGk ? '#f8fafc' : skinColor,
    roughness: 0.45,
  });

  // Pelvis / Hips root (grounded cleanly so boots touch y = 0)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.86, 0);
  bodyGroup.add(pelvis);

  const hipsMesh = new THREE.Mesh(geos.hips, shortsMat);
  hipsMesh.castShadow = true;
  pelvis.add(hipsMesh);

  // Torso (Jersey)
  const torso = new THREE.Mesh(geos.torso, jerseyMat);
  torso.position.set(0, 0.34, 0);
  torso.castShadow = true;
  pelvis.add(torso);

  // Head + Neck + Eyes + Hairstyle
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  const neck = new THREE.Mesh(geos.neck, skinMat);
  neck.position.y = -0.06;
  const cranium = new THREE.Mesh(geos.cranium, skinMat);
  cranium.position.y = 0.08;
  cranium.castShadow = true;

  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });
  const leftEye = new THREE.Mesh(geos.eye, eyeMat);
  leftEye.position.set(-0.055, 0.085, 0.145);
  const rightEye = new THREE.Mesh(geos.eye, eyeMat);
  rightEye.position.set(0.055, 0.085, 0.145);

  const hair = buildHairMesh(hairStyle, isTeamA ? custom.hairColor : '#1f1916');
  hair.position.y = 0.07;

  head.add(neck, cranium, leftEye, rightEye, hair);
  pelvis.add(head);

  // Shoulders & Arms
  const makeArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.31, 0.52, 0);
    const sleeve = new THREE.Mesh(geos.sleeve, sleeveMat);
    sleeve.position.y = -0.09;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(geos.forearm, skinMat);
    forearm.position.y = -0.32;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(isGk ? geos.handGk : geos.handField, gloveMat);
    hand.position.y = -0.47;
    sh.add(sleeve, forearm, hand);
    return sh;
  };
  const leftShoulder = makeArm(-1);
  const rightShoulder = makeArm(1);
  pelvis.add(leftShoulder, rightShoulder);

  // Hips, Thighs, Knees, Shins, Boots
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, -0.08, 0);

    const thigh = new THREE.Mesh(geos.thigh, shortsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;

    const knee = new THREE.Group();
    knee.position.y = -0.36;

    const shin = new THREE.Mesh(geos.shin, socksMat);
    shin.position.y = -0.18;
    shin.castShadow = true;

    const boot = new THREE.Mesh(geos.boot, bootMat);
    boot.position.set(0, -0.38, 0.045);
    boot.castShadow = true;

    knee.add(shin, boot);
    hip.add(thigh, knee);
    return { hip, knee };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  pelvis.add(leftLeg.hip, rightLeg.hip);

  // Contact shadow disc
  const contactShadow = new THREE.Mesh(
    geos.contactShadow,
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.018;
  root.add(contactShadow);

  // Active control player rings (P1 cyan/gold, P2 rose)
  const activeRing = new THREE.Mesh(
    geos.activeRing,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.025;
  activeRing.visible = player.controlSlot === 'p1';
  root.add(activeRing);

  const p2Ring = new THREE.Mesh(
    geos.activeRing,
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  p2Ring.rotation.x = -Math.PI / 2;
  p2Ring.position.y = 0.025;
  p2Ring.visible = player.controlSlot === 'p2';
  root.add(p2Ring);

  const p3Ring = new THREE.Mesh(
    geos.activeRing,
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  p3Ring.rotation.x = -Math.PI / 2;
  p3Ring.position.y = 0.025;
  p3Ring.visible = player.controlSlot === 'p3';
  root.add(p3Ring);

  return {
    root,
    bodyGroup,
    pelvis,
    torso,
    head,
    leftShoulder,
    rightShoulder,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    contactShadow,
    activeRing,
    p2Ring,
    p3Ring,
    phaseOffset: player.slotIndex * 1.4,
  };
}

function buildRefereeRig(maxAniso: number, geos: PlayerGeoPool): PlayerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const refTex = createJerseyTexture('#111827', '#f8fafc', 'vertical_stripes', 0, maxAniso);
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: refTex,
    roughness: 0.52,
    metalness: 0.08,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#d49a6a', roughness: 0.52 });
  const socksMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.65 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.3, metalness: 0.35 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55 });

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.88, 0);
  bodyGroup.add(pelvis);

  const hipsMesh = new THREE.Mesh(geos.hips, shortsMat);
  hipsMesh.castShadow = true;
  pelvis.add(hipsMesh);

  const torso = new THREE.Mesh(geos.torso, jerseyMat);
  torso.position.set(0, 0.34, 0);
  torso.castShadow = true;
  pelvis.add(torso);

  // Silver whistle accent at referee chest
  const whistleMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
  );
  whistleMesh.position.set(0, 0.42, 0.16);
  pelvis.add(whistleMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  const neck = new THREE.Mesh(geos.neck, skinMat);
  neck.position.y = -0.06;
  const cranium = new THREE.Mesh(geos.cranium, skinMat);
  cranium.position.y = 0.08;
  cranium.castShadow = true;
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });
  const leftEye = new THREE.Mesh(geos.eye, eyeMat);
  leftEye.position.set(-0.055, 0.085, 0.145);
  const rightEye = new THREE.Mesh(geos.eye, eyeMat);
  rightEye.position.set(0.055, 0.085, 0.145);
  const hair = buildHairMesh('buzz', '#1e1b18');
  hair.position.y = 0.07;
  head.add(neck, cranium, leftEye, rightEye, hair);
  pelvis.add(head);

  const makeArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.31, 0.52, 0);
    const sleeve = new THREE.Mesh(geos.sleeve, sleeveMat);
    sleeve.position.y = -0.09;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(geos.forearm, skinMat);
    forearm.position.y = -0.32;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(geos.handField, skinMat);
    hand.position.y = -0.47;
    sh.add(sleeve, forearm, hand);
    return sh;
  };
  const leftShoulder = makeArm(-1);
  const rightShoulder = makeArm(1);
  pelvis.add(leftShoulder, rightShoulder);

  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, -0.08, 0);
    const thigh = new THREE.Mesh(geos.thigh, shortsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    const knee = new THREE.Group();
    knee.position.y = -0.36;
    const shin = new THREE.Mesh(geos.shin, socksMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    const boot = new THREE.Mesh(geos.boot, bootMat);
    boot.position.set(0, -0.38, 0.045);
    boot.castShadow = true;
    knee.add(shin, boot);
    hip.add(thigh, knee);
    return { hip, knee };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  pelvis.add(leftLeg.hip, rightLeg.hip);

  const contactShadow = new THREE.Mesh(
    geos.contactShadow,
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.018;
  root.add(contactShadow);

  const activeRing = new THREE.Mesh(
    geos.activeRing,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.025;
  activeRing.visible = true;
  root.add(activeRing);

  const p2Ring = new THREE.Mesh(geos.activeRing, new THREE.MeshBasicMaterial({ visible: false }));
  p2Ring.visible = false;
  const p3Ring = new THREE.Mesh(geos.activeRing, new THREE.MeshBasicMaterial({ visible: false }));
  p3Ring.visible = false;

  return {
    root,
    bodyGroup,
    pelvis,
    torso,
    head,
    leftShoulder,
    rightShoulder,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    contactShadow,
    activeRing,
    p2Ring,
    p3Ring,
    phaseOffset: 2.7,
  };
}

export function animatePlayerRig(
  rig: PlayerRig,
  player: Pick<FootballPlayerState | FootballRefereeState, 'x' | 'y' | 'z' | 'yaw' | 'animState'>,
  elapsed: number,
  dt: number,
  isP1Active: boolean,
  isP2Active: boolean,
  isP3Active = false
): void {
  rig.root.position.set(player.x, 0, player.z);
  rig.root.rotation.y = player.yaw;
  rig.bodyGroup.position.y = player.y;

  // Ground contact shadow shrinks gently when player jumps
  const shadowScale = Math.max(0.45, 1 - player.y * 0.25);
  rig.contactShadow.scale.setScalar(shadowScale);

  rig.activeRing.visible = isP1Active;
  rig.p2Ring.visible = isP2Active;
  rig.p3Ring.visible = isP3Active;
  if (isP1Active) {
    rig.activeRing.rotation.z = elapsed * 2.2;
  }
  if (isP2Active) {
    rig.p2Ring.rotation.z = -elapsed * 2.2;
  }
  if (isP3Active) {
    rig.p3Ring.rotation.z = elapsed * 2.5;
  }

  let bodyTiltX = 0;
  let bodyTiltZ = 0;
  let pelvisY = 0.86;
  let lHipX = 0;
  let rHipX = 0;
  let lKneeX = 0;
  let rKneeX = 0;
  let lArmX = 0;
  let rArmX = 0;
  let lArmZ = 0.08;
  let rArmZ = -0.08;

  const t = elapsed + rig.phaseOffset;

  switch (player.animState) {
    case 'walk': {
      const s = Math.sin(t * 7.5);
      pelvisY = 0.86 + Math.abs(s) * 0.03;
      lHipX = s * 0.45;
      rHipX = -s * 0.45;
      lKneeX = Math.max(0, -s) * 0.45;
      rKneeX = Math.max(0, s) * 0.45;
      lArmX = -s * 0.35;
      rArmX = s * 0.35;
      bodyTiltX = 0.08;
      break;
    }
    case 'run':
    case 'dribble': {
      const freq = player.animState === 'dribble' ? 12.0 : 11.2;
      const s = Math.sin(t * freq);
      pelvisY = 0.84 + Math.abs(s) * 0.06;
      lHipX = s * 0.78;
      rHipX = -s * 0.78;
      lKneeX = Math.max(0, -s) * 0.85;
      rKneeX = Math.max(0, s) * 0.85;
      lArmX = -s * 0.65;
      rArmX = s * 0.65;
      bodyTiltX = 0.18;
      break;
    }
    case 'sprint': {
      const s = Math.sin(t * 15.5);
      pelvisY = 0.81 + Math.abs(s) * 0.08;
      lHipX = s * 1.05;
      rHipX = -s * 1.05;
      lKneeX = Math.max(0, -s) * 1.05;
      rKneeX = Math.max(0, s) * 1.05;
      lArmX = -s * 0.92;
      rArmX = s * 0.92;
      bodyTiltX = 0.3;
      break;
    }
    case 'pass':
    case 'through_pass':
    case 'shoot':
    case 'power_shot': {
      const isPower = player.animState === 'power_shot';
      rHipX = isPower ? -1.15 : -0.82;
      lHipX = 0.25;
      rKneeX = isPower ? 0.35 : 0.2;
      lArmZ = 0.55;
      rArmX = 0.45;
      bodyTiltX = isPower ? -0.18 : 0.08;
      break;
    }
    case 'slide_tackle': {
      pelvisY = 0.34;
      bodyTiltX = -1.18;
      rHipX = -1.25;
      lHipX = -0.35;
      lKneeX = 0.95;
      lArmZ = 0.7;
      rArmZ = -0.6;
      break;
    }
    case 'tackle': {
      pelvisY = 0.74;
      bodyTiltX = 0.42;
      rHipX = -0.85;
      lHipX = 0.45;
      rKneeX = 0.25;
      break;
    }
    case 'jump': {
      pelvisY = 0.92;
      lHipX = -0.55;
      rHipX = -0.35;
      lKneeX = 0.85;
      rKneeX = 0.75;
      lArmZ = 0.75;
      rArmZ = -0.75;
      break;
    }
    case 'gk_dive_left':
    case 'gk_dive_right': {
      const side = player.animState === 'gk_dive_left' ? 1 : -1;
      pelvisY = 0.52;
      bodyTiltZ = side * 1.15;
      lArmX = -2.4;
      rArmX = -2.4;
      lArmZ = 0.3;
      rArmZ = -0.3;
      break;
    }
    case 'gk_catch': {
      pelvisY = 0.82;
      lArmX = -1.1;
      rArmX = -1.1;
      lArmZ = -0.15;
      rArmZ = 0.15;
      break;
    }
    case 'celebrate_run': {
      const s = Math.sin(t * 13);
      pelvisY = 0.86 + Math.abs(s) * 0.08;
      lHipX = s * 0.8;
      rHipX = -s * 0.8;
      lArmZ = 1.38;
      rArmZ = -1.38; // Airplane wings!
      bodyTiltZ = Math.sin(t * 5) * 0.22;
      break;
    }
    case 'celebrate_jump': {
      const bounce = Math.abs(Math.sin(t * 6.5));
      pelvisY = 0.88 + bounce * 0.55;
      lArmX = -2.7;
      rArmX = -2.7;
      lKneeX = bounce * 0.6;
      rKneeX = bounce * 0.6;
      break;
    }
    case 'celebrate_team': {
      const sway = Math.sin(t * 8);
      pelvisY = 0.86 + Math.abs(sway) * 0.12;
      lArmX = -2.2 + sway * 0.25;
      rArmX = -2.2 - sway * 0.25;
      lArmZ = 0.55;
      rArmZ = -0.55;
      break;
    }
    case 'miss_frustration': {
      pelvisY = 0.8;
      bodyTiltX = 0.25;
      lArmX = -2.5;
      rArmX = -2.5;
      lArmZ = 0.35;
      rArmZ = -0.35;
      break;
    }
    default: {
      // Idle breathing
      const breathe = Math.sin(t * 2.6);
      pelvisY = 0.86 + breathe * 0.015;
      lArmZ = 0.1 + breathe * 0.03;
      rArmZ = -0.1 - breathe * 0.03;
      break;
    }
  }

  const lambda = 16;
  rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, pelvisY, lambda, dt);
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, bodyTiltX, lambda, dt);
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, bodyTiltZ, lambda, dt);

  rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, lHipX, lambda, dt);
  rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, rHipX, lambda, dt);
  rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, lKneeX, lambda, dt);
  rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rKneeX, lambda, dt);

  rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, lArmX, lambda, dt);
  rig.rightShoulder.rotation.x = THREE.MathUtils.damp(rig.rightShoulder.rotation.x, rArmX, lambda, dt);
  rig.leftShoulder.rotation.z = THREE.MathUtils.damp(rig.leftShoulder.rotation.z, lArmZ, lambda, dt);
  rig.rightShoulder.rotation.z = THREE.MathUtils.damp(rig.rightShoulder.rotation.z, rArmZ, lambda, dt);
}

export function buildFootballStadiumScene(params: {
  container: HTMLElement;
  pitch: FootballPitchSpec;
  players: FootballPlayerState[];
  customization: FootballCustomization;
  quality: FootballQuality;
}): FootballSceneContext {
  const { container, pitch, players, customization } = params;
  const width = Math.max(320, container.clientWidth || 900);
  const height = Math.max(240, container.clientHeight || 560);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  const isSoftwareGl = detectSoftwareWebGL(renderer);
  const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1628);
  const fogNear = Math.max(48, pitch.length * 0.85);
  const fogFar = Math.max(140, pitch.length * 2.25);
  scene.fog = new THREE.Fog(0x0b1628, fogNear, fogFar);

  let pmrem: THREE.PMREMGenerator | null = null;
  let envTarget: THREE.WebGLRenderTarget | null = null;
  if (!isSoftwareGl) {
    pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
  }

  const camera = new THREE.PerspectiveCamera(44, width / height, 0.3, 260);
  camera.position.set(-24.4, 14.8, 0);
  camera.lookAt(0, 0.35, 0);

  // Studio & Stadium Floodlighting
  const hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x164e2a, isSoftwareGl ? 1.15 : 0.85);
  scene.add(hemiLight);

  const shadowExtent = Math.max(36, pitch.length * 0.62);
  const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.25);
  keyLight.position.set(24, 34, 18);
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -shadowExtent;
  keyLight.shadow.camera.right = shadowExtent;
  keyLight.shadow.camera.top = shadowExtent;
  keyLight.shadow.camera.bottom = -shadowExtent;
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 120;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.85);
  rimLight.position.set(-22, 18, -22);
  scene.add(rimLight);

  // Outer Stadium Concrete Apron
  const outerApron = new THREE.Mesh(
    new THREE.PlaneGeometry(pitch.width + 22, pitch.length + 22),
    new THREE.MeshStandardMaterial({ color: 0x143524, roughness: 0.92 })
  );
  outerApron.rotation.x = -Math.PI / 2;
  outerApron.position.y = -0.015;
  outerApron.receiveShadow = true;
  scene.add(outerApron);

  // Playable Pitch Surface with crisp field markings
  const pitchTex = createPitchCanvasTexture(pitch, maxAniso);
  const pitchMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(pitch.width + 2.4, pitch.length + 2.4),
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.receiveShadow = true;
  scene.add(pitchMesh);

  // Perimeter LED Hoarding Boards
  const hoardTex = createHoardingTexture(maxAniso);
  const hoardMat = new THREE.MeshStandardMaterial({
    map: hoardTex,
    roughness: 0.4,
    emissive: new THREE.Color(0x0c4a6e),
    emissiveIntensity: 0.35,
  });
  const hw = pitch.width / 2 + 2.2;
  const hl = pitch.length / 2 + 2.6;
  const sideBoardGeo = new THREE.BoxGeometry(0.28, 0.95, pitch.length + 4.4);
  const leftBoard = new THREE.Mesh(sideBoardGeo, hoardMat);
  leftBoard.position.set(-hw, 0.47, 0);
  const rightBoard = new THREE.Mesh(sideBoardGeo, hoardMat);
  rightBoard.position.set(hw, 0.47, 0);
  const endBoardGeo = new THREE.BoxGeometry(pitch.width + 4.4, 0.95, 0.28);
  const topBoard = new THREE.Mesh(endBoardGeo, hoardMat);
  topBoard.position.set(0, 0.47, hl);
  const bottomBoard = new THREE.Mesh(endBoardGeo, hoardMat);
  bottomBoard.position.set(0, 0.47, -hl);
  scene.add(leftBoard, rightBoard, topBoard, bottomBoard);

  // Corner Flags
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
  const flagClothMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    roughness: 0.5,
  });
  const cornerCoords: Array<[number, number]> = [
    [-pitch.width / 2, -pitch.length / 2],
    [pitch.width / 2, -pitch.length / 2],
    [-pitch.width / 2, pitch.length / 2],
    [pitch.width / 2, pitch.length / 2],
  ];
  for (const [cx, cz] of cornerCoords) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 8), flagPoleMat);
    pole.position.set(cx, 0.675, cz);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.24), flagClothMat);
    cloth.position.set(cx + 0.18, 1.2, cz);
    scene.add(pole, cloth);
  }

  // Stadium Tiered Stands around all 4 sides
  const standMatLower = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const standMatUpper = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const standOffsetX = hw + 3.4;
  const standOffsetZ = hl + 3.4;

  for (const side of [-1, 1]) {
    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, pitch.length + 10), standMatLower);
    tier1.position.set(side * standOffsetX, 1.1, 0);
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.4, pitch.length + 12), standMatUpper);
    tier2.position.set(side * (standOffsetX + 3.8), 2.2, 0);
    scene.add(tier1, tier2);

    const end1 = new THREE.Mesh(new THREE.BoxGeometry(pitch.width + 10, 2.2, 3.8), standMatLower);
    end1.position.set(0, 1.1, side * standOffsetZ);
    const end2 = new THREE.Mesh(new THREE.BoxGeometry(pitch.width + 12, 4.4, 4.2), standMatUpper);
    end2.position.set(0, 2.2, side * (standOffsetZ + 3.8));
    scene.add(end1, end2);
  }

  // 4 Floodlight Towers at Stadium Corners
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
  const ledBankMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.9,
  });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * (hw + 6.5);
      const pz = sz * (hl + 6.5);
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 19, 10), pylonMat);
      pylon.position.set(px, 9.5, pz);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 0.55), ledBankMat);
      bank.position.set(px, 19.2, pz);
      bank.lookAt(0, 0, 0);
      scene.add(pylon, bank);
    }
  }

  // Animated InstancedMesh Crowd Spectators seated on stands
  const crowdGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.85, 7);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });
  const maxCrowd = 280;
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, maxCrowd);
  crowdMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const crowdBasePositions = new Float32Array(maxCrowd * 3);
  const crowdPalette = ['#38bdf8', '#f43f5e', '#facc15', '#34d399', '#f8fafc', '#a855f7'];
  let idx = 0;

  for (let row = 0; row < 2; row++) {
    const yBase = row === 0 ? 2.65 : 4.85;
    const xDist = standOffsetX + row * 3.6;
    const zDist = standOffsetZ + row * 3.6;
    // Left & Right side stands
    for (let s = -1; s <= 1 && idx < maxCrowd; s += 2) {
      for (let z = -pitch.length / 2; z <= pitch.length / 2 && idx < maxCrowd; z += 1.45) {
        crowdBasePositions[idx * 3] = s * xDist;
        crowdBasePositions[idx * 3 + 1] = yBase;
        crowdBasePositions[idx * 3 + 2] = z;
        _tmpColor.set(crowdPalette[idx % crowdPalette.length]);
        crowdMesh.setColorAt(idx, _tmpColor);
        idx++;
      }
    }
    // End stands behind goals
    for (let s = -1; s <= 1 && idx < maxCrowd; s += 2) {
      for (let x = -pitch.width / 2; x <= pitch.width / 2 && idx < maxCrowd; x += 1.45) {
        crowdBasePositions[idx * 3] = x;
        crowdBasePositions[idx * 3 + 1] = yBase;
        crowdBasePositions[idx * 3 + 2] = s * zDist;
        _tmpColor.set(crowdPalette[idx % crowdPalette.length]);
        crowdMesh.setColorAt(idx, _tmpColor);
        idx++;
      }
    }
  }
  const crowdCount = idx;
  crowdMesh.count = crowdCount;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  for (let i = 0; i < crowdCount; i++) {
    _dummy.position.set(
      crowdBasePositions[i * 3],
      crowdBasePositions[i * 3 + 1],
      crowdBasePositions[i * 3 + 2]
    );
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, _dummy.matrix);
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  scene.add(crowdMesh);

  // Goalposts & Nets
  const netMaterial = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    wireframe: true,
    transparent: true,
    opacity: 0.48,
  });
  const goalNeg = buildGoalAssembly(pitch, -1, netMaterial);
  const goalPos = buildGoalAssembly(pitch, 1, netMaterial);
  scene.add(goalNeg.group, goalPos.group);
  const netMeshes = [goalNeg.netMesh, goalPos.netMesh];

  // Training Target Ring
  const targetRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.72, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  targetRingMesh.position.set(1.8, 1.15, pitch.length / 2 - 0.15);
  targetRingMesh.visible = false;
  scene.add(targetRingMesh);

  // Match Football Mesh
  let ballTex = createBallTexture(customization.ballDesign, maxAniso);
  const ballMat = new THREE.MeshStandardMaterial({
    map: ballTex,
    roughness: 0.34,
    metalness: 0.08,
  });
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 18), ballMat);
  ballMesh.castShadow = true;
  ballMesh.position.set(0, 0.28, 0);
  scene.add(ballMesh);

  // Articulated 3D Player Rigs + Match Referee Rig
  const playerGeoPool = createPlayerGeoPool();
  const playerRigs = new Map<string, PlayerRig>();
  for (const p of players) {
    const rig = buildPlayerRig(p, customization, maxAniso, playerGeoPool);
    scene.add(rig.root);
    playerRigs.set(p.id, rig);
  }
  const refereeRig = buildRefereeRig(maxAniso, playerGeoPool);
  refereeRig.root.position.set(-3.8, 0, 0);
  scene.add(refereeRig.root);

  // Pooled Particle Ring Buffer (Turf spray + Sparks + Goal Confetti)
  const MAX_PARTICLES = 120;
  const particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const particles: ParticleSlot[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({
      active: false,
      life: 0,
      maxLife: 1,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 0,
      color: new THREE.Color(0xffffff),
    });
    _dummy.position.set(0, -20, 0);
    _dummy.scale.setScalar(0.001);
    _dummy.updateMatrix();
    particleMesh.setMatrixAt(i, _dummy.matrix);
    particleMesh.setColorAt(i, _tmpColor.set(0xffffff));
  }
  scene.add(particleMesh);

  let particleCursor = 0;
  const spawnParticleBurst = (
    x: number,
    y: number,
    z: number,
    count: number,
    palette: string[],
    speed: number
  ) => {
    for (let i = 0; i < count; i++) {
      const slot = particles[particleCursor];
      particleCursor = (particleCursor + 1) % MAX_PARTICLES;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.45 + Math.random() * 0.65;
      slot.x = x;
      slot.y = Math.max(0.08, y);
      slot.z = z;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = 2.2 + Math.random() * speed * 0.75;
      slot.vz = Math.sin(ang) * spd;
      slot.scale = 0.7 + Math.random() * 0.85;
      slot.color.set(palette[i % palette.length]);
    }
  };

  const updateCrowdAndParticles = (
    dt: number,
    elapsed: number,
    celebrating: boolean,
    netPulse: number
  ) => {
    // Animate crowd cheer bounce
    const activeCrowd = crowdMesh.count;
    const stride = celebrating ? 1 : 3;
    for (let i = 0; i < activeCrowd; i += stride) {
      const bx = crowdBasePositions[i * 3];
      const by = crowdBasePositions[i * 3 + 1];
      const bz = crowdBasePositions[i * 3 + 2];
      const jump = celebrating
        ? Math.abs(Math.sin(elapsed * 8.5 + i * 0.6)) * 0.48
        : Math.max(0, Math.sin(elapsed * 2.2 + i * 0.9)) * 0.08;
      _dummy.position.set(bx, by + jump, bz);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      crowdMesh.setMatrixAt(i, _dummy.matrix);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;

    // Gentle net ripple after goal or post impact
    for (const nm of netMeshes) {
      const s = 1 + Math.sin(elapsed * 22) * netPulse * 0.06;
      nm.scale.set(s, 1, 1 + netPulse * 0.08);
    }

    // Update pooled particles
    let anyParticle = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      anyParticle = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -20, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.06) {
        p.y = 0.06;
        p.vy = -p.vy * 0.35;
      }
      const fade = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(p.scale * fade);
      _dummy.updateMatrix();
      particleMesh.setMatrixAt(i, _dummy.matrix);
      particleMesh.setColorAt(i, p.color);
    }
    if (anyParticle) {
      particleMesh.instanceMatrix.needsUpdate = true;
      if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
    }
  };

  const setQuality = (q: FootballQuality) => {
    const resolved = q === 'auto' ? (isSoftwareGl ? 'low' : 'high') : q;
    if (isSoftwareGl) {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      crowdMesh.count = resolved === 'low' ? Math.min(90, crowdCount) : Math.min(180, crowdCount);
      return;
    }
    if (resolved === 'low') {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      crowdMesh.count = Math.min(100, crowdCount);
    } else if (resolved === 'medium') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      keyLight.castShadow = true;
      crowdMesh.count = Math.min(190, crowdCount);
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      keyLight.castShadow = true;
      crowdMesh.count = crowdCount;
    }
  };

  setQuality(params.quality);

  const updateBallDesign = (design: FootballBallDesign) => {
    const nextTex = createBallTexture(design, maxAniso);
    const oldTex = ballMat.map;
    ballMat.map = nextTex;
    ballMat.needsUpdate = true;
    if (oldTex) oldTex.dispose();
    ballTex = nextTex;
  };

  const dispose = () => {
    scene.traverse((obj: THREE.Object3D) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          const tex = (m as THREE.MeshStandardMaterial).map;
          if (tex) tex.dispose();
          m.dispose();
        });
      } else if (mat) {
        const tex = (mat as THREE.MeshStandardMaterial).map;
        if (tex) tex.dispose();
        mat.dispose();
      }
    });
    if (envTarget) envTarget.dispose();
    if (pmrem) pmrem.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  const resize = (nextW: number, nextH: number) => {
    const rw = Math.max(240, nextW);
    const rh = Math.max(200, nextH);
    camera.aspect = rw / rh;
    camera.updateProjectionMatrix();
    renderer.setSize(rw, rh, false);
  };

  // Paint frame 1 immediately so canvas is never blank right after Kick Off
  renderer.render(scene, camera);

  return {
    scene,
    camera,
    renderer,
    pmrem,
    envTarget,
    isSoftwareGl,
    pitchMesh,
    ballMesh,
    targetRingMesh,
    netMeshes,
    crowdMesh,
    crowdBasePositions,
    crowdCount,
    playerRigs,
    refereeRig,
    particleMesh,
    particles,
    spawnParticleBurst,
    updateCrowdAndParticles,
    setQuality,
    updateBallDesign,
    resize,
    dispose,
  };
}
