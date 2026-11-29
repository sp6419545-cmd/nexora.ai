import { AiStudioQuality, AiStudioScene } from '../types';
import { STUDIO_QUALITY_PRESETS, wrapSubtitleLines } from './studioUtils';

export interface SceneAudioClip {
  sceneNumber: number;
  audioDataUrl?: string;
}

interface PaletteColors {
  bgTop: string;
  bgBottom: string;
  accent: string;
  secondary: string;
  glow: string;
}

const PALETTES: Record<AiStudioScene['palette'], PaletteColors> = {
  indigo: {
    bgTop: '#0b1026',
    bgBottom: '#1e1b4b',
    accent: '#818cf8',
    secondary: '#38bdf8',
    glow: 'rgba(129, 140, 248, 0.28)',
  },
  emerald: {
    bgTop: '#061a19',
    bgBottom: '#064e3b',
    accent: '#34d399',
    secondary: '#22d3ee',
    glow: 'rgba(52, 211, 153, 0.26)',
  },
  amber: {
    bgTop: '#1c1208',
    bgBottom: '#451a03',
    accent: '#fbbf24',
    secondary: '#fb7185',
    glow: 'rgba(251, 191, 36, 0.26)',
  },
  rose: {
    bgTop: '#1f0b18',
    bgBottom: '#4c0519',
    accent: '#f472b6',
    secondary: '#a78bfa',
    glow: 'rgba(244, 114, 182, 0.28)',
  },
  cyan: {
    bgTop: '#071926',
    bgBottom: '#0c4a6e',
    accent: '#38bdf8',
    secondary: '#34d399',
    glow: 'rgba(56, 189, 248, 0.28)',
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth: number = 4
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 13;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSceneDiagram(
  ctx: CanvasRenderingContext2D,
  scene: AiStudioScene,
  progress: number,
  timeSec: number,
  pal: PaletteColors
) {
  const cx = 270;
  const cy = 440;

  ctx.save();
  switch (scene.diagramType) {
    case 'rocket_thrust': {
      // Starfield moving gently downward as rocket rises
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 79 + 41) % 460) + 40;
        const sy = ((i * 113 + timeSec * 70) % 340) + 250;
        ctx.fillStyle = i % 3 === 0 ? '#a5f3fc' : 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 2) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      const hoverY = Math.sin(timeSec * 4) * 8 - progress * 22;
      const ry = cy - 10 + hoverY;

      // Exhaust plume downward
      const flameLen = 58 + Math.sin(timeSec * 22) * 14;
      const grad = ctx.createLinearGradient(cx, ry + 56, cx, ry + 56 + flameLen);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.45, '#f97316');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx - 16, ry + 56);
      ctx.quadraticCurveTo(cx, ry + 64 + flameLen, cx + 16, ry + 56);
      ctx.closePath();
      ctx.fill();

      // Rocket fins
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(cx - 22, ry + 26);
      ctx.lineTo(cx - 44, ry + 58);
      ctx.lineTo(cx - 20, ry + 52);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 22, ry + 26);
      ctx.lineTo(cx + 44, ry + 58);
      ctx.lineTo(cx + 20, ry + 52);
      ctx.closePath();
      ctx.fill();

      // Rocket hull
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cx, ry - 72);
      ctx.quadraticCurveTo(cx + 28, ry - 26, cx + 22, ry + 52);
      ctx.lineTo(cx - 22, ry + 52);
      ctx.quadraticCurveTo(cx - 28, ry - 26, cx, ry - 72);
      ctx.closePath();
      ctx.fill();

      // Nose cone & window
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(cx, ry - 72);
      ctx.quadraticCurveTo(cx + 18, ry - 44, cx + 17, ry - 32);
      ctx.lineTo(cx - 17, ry - 32);
      ctx.quadraticCurveTo(cx - 18, ry - 44, cx, ry - 72);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(cx, ry - 2, 12, 0, Math.PI * 2);
      ctx.fill();

      // Force vectors: Action (Exhaust Down) vs Reaction (Thrust Up)
      drawArrow(ctx, cx + 96, ry + 35, cx + 96, ry - 65, '#34d399', 5);
      drawArrow(ctx, cx - 96, ry + 15, cx - 96, ry + 115, '#fb923c', 5);

      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#34d399';
      ctx.fillText('THRUST ↑', cx + 96, ry - 76);
      ctx.fillStyle = '#fb923c';
      ctx.fillText('EXHAUST ↓', cx - 96, ry + 134);
      break;
    }

    case 'force_vectors': {
      // Ground & sliding block
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(75, cy + 58);
      ctx.lineTo(465, cy + 58);
      ctx.stroke();

      const slide = Math.sin(progress * Math.PI) * 52 - 20;
      const bx = cx + slide - 48;
      const by = cy - 28;
      ctx.fillStyle = pal.accent;
      drawRoundedRect(ctx, bx, by, 96, 84, 16);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('m', bx + 48, by + 48);

      drawArrow(ctx, bx + 96, by + 42, bx + 184, by + 42, '#34d399', 5);
      drawArrow(ctx, bx, by + 42, bx - 68, by + 42, '#fb7185', 4);
      drawArrow(ctx, bx + 48, by, bx + 48, by - 76, '#38bdf8', 4);
      drawArrow(ctx, bx + 48, by + 84, bx + 48, by + 148, '#fbbf24', 4);

      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = '#34d399';
      ctx.fillText('F_net', bx + 148, by + 28);
      ctx.fillStyle = '#fb7185';
      ctx.fillText('Friction', bx - 44, by + 28);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('N', bx + 64, by - 64);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('mg', bx + 68, by + 138);
      break;
    }

    case 'wave_optics': {
      // Animated sine wave + prism/axis
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, cy);
      ctx.lineTo(480, cy);
      ctx.stroke();

      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = 60; x <= 480; x += 4) {
        const y = cy + Math.sin((x - 60) * 0.036 - timeSec * 5) * 68;
        if (x === 60) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 60; x <= 480; x += 4) {
        const y = cy + Math.cos((x - 60) * 0.036 - timeSec * 5) * 40;
        if (x === 60) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Wavelength λ   |   v = f · λ', cx, cy + 108);
      break;
    }

    case 'circuit_flow': {
      // Glowing rectangular loop with electron dots
      const x0 = 120;
      const y0 = 335;
      const w = 300;
      const h = 195;

      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 5;
      drawRoundedRect(ctx, x0, y0, w, h, 24);
      ctx.stroke();

      // Battery box left, Resistor/Lamp right
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x0 - 22, y0 + 62, 44, 70);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0 - 18, y0 + 82);
      ctx.lineTo(x0 + 18, y0 + 82);
      ctx.moveTo(x0 - 10, y0 + 104);
      ctx.lineTo(x0 + 10, y0 + 104);
      ctx.stroke();

      // Glowing bulb right
      const glowPulse = 0.65 + 0.35 * Math.sin(timeSec * 6);
      ctx.fillStyle = `rgba(250, 204, 21, ${0.25 * glowPulse})`;
      ctx.beginPath();
      ctx.arc(x0 + w, y0 + h / 2, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(x0 + w, y0 + h / 2, 18, 0, Math.PI * 2);
      ctx.fill();

      // Animated current dots
      const perim = 2 * (w + h);
      for (let i = 0; i < 8; i++) {
        const d = ((i / 8) * perim + timeSec * 140) % perim;
        let dx = x0;
        let dy = y0;
        if (d < w) {
          dx = x0 + d;
          dy = y0;
        } else if (d < w + h) {
          dx = x0 + w;
          dy = y0 + (d - w);
        } else if (d < 2 * w + h) {
          dx = x0 + w - (d - w - h);
          dy = y0 + h;
        } else {
          dx = x0;
          dy = y0 + h - (d - 2 * w - h);
        }
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(dx, dy, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('V = I × R   (Current Flow)', cx, y0 + h + 38);
      break;
    }

    case 'molecular_cycle': {
      // Central nucleus + 3 orbiting nodes
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(cx, cy, 34 + Math.sin(timeSec * 4) * 3, 0, Math.PI * 2);
      ctx.fill();

      const labels = ['Input', 'Reaction', 'Output'];
      for (let i = 0; i < 3; i++) {
        const ang = timeSec * 1.1 + (i * Math.PI * 2) / 3;
        const nx = cx + Math.cos(ang) * 98;
        const ny = cy + Math.sin(ang) * 98;
        ctx.fillStyle = pal.secondary;
        ctx.beginPath();
        ctx.arc(nx, ny, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(labels[i], nx, ny + 4);
      }
      break;
    }

    case 'geometry_proof': {
      const tx = cx - 75;
      const ty = cy + 68;
      const base = 155;
      const height = 120;

      ctx.strokeStyle = pal.secondary;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + base, ty);
      ctx.lineTo(tx, ty - height);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right-angle marker
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.strokeRect(tx, ty - 22, 22, 22);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('a', tx - 18, ty - height / 2);
      ctx.fillText('b', tx + base / 2, ty + 24);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('c = √(a² + b²)', tx + base / 2 + 28, ty - height / 2 - 14);
      break;
    }

    default: {
      // timeline_concept: glowing vertical concept chain
      const nodes = scene.callouts.slice(0, 3);
      nodes.forEach((label, idx) => {
        const ny = 335 + idx * 96;
        const active = idx <= Math.floor(progress * nodes.length);
        if (idx < nodes.length - 1) {
          ctx.strokeStyle = active ? pal.accent : 'rgba(255,255,255,0.2)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(cx, ny + 22);
          ctx.lineTo(cx, ny + 74);
          ctx.stroke();
        }
        ctx.fillStyle = active ? pal.accent : 'rgba(255,255,255,0.12)';
        drawRoundedRect(ctx, 105, ny - 22, 330, 48, 14);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${idx + 1}. ${label}`, cx, ny + 7);
      });
      break;
    }
  }
  ctx.restore();
}

function renderFrame(
  ctx: CanvasRenderingContext2D,
  title: string,
  scenes: AiStudioScene[],
  sceneIdx: number,
  sceneProgress: number,
  elapsedSec: number,
  totalSec: number,
  subtitlesEnabled: boolean = true,
  canvasWidth: number = 540,
  canvasHeight: number = 960
) {
  const width = 540;
  const height = 960;
  const scene = scenes[sceneIdx] || scenes[0];
  const pal = PALETTES[scene.palette] || PALETTES.indigo;

  ctx.save();
  ctx.scale(canvasWidth / width, canvasHeight / height);

  // Gradient Background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, pal.bgTop);
  bg.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Ambient Orb
  const orb = ctx.createRadialGradient(width * 0.5, 420, 20, width * 0.5, 420, 280);
  orb.addColorStop(0, pal.glow);
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 120, width, 600);

  // Brand & Top Progress Strip
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  drawRoundedRect(ctx, 32, 26, width - 64, 6, 3);
  ctx.fill();

  const totalPct = Math.min(1, Math.max(0.02, elapsedSec / Math.max(1, totalSec)));
  ctx.fillStyle = pal.accent;
  drawRoundedRect(ctx, 32, 26, (width - 64) * totalPct, 6, 3);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NAXORA AI STUDIO', 34, 58);

  ctx.textAlign = 'right';
  ctx.fillStyle = pal.secondary;
  ctx.fillText(`Scene ${sceneIdx + 1}/${scenes.length}`, width - 34, 58);

  // Title & Scene Heading
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(title.slice(0, 44), width / 2, 108);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px system-ui, sans-serif';
  const headingLines = wrapSubtitleLines(scene.heading, 24).slice(0, 2);
  headingLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, 152 + idx * 34);
  });

  // Animated Vector Stage Box
  ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 28, 224, width - 56, 425, 28);
  ctx.fill();
  ctx.stroke();

  drawSceneDiagram(ctx, scene, sceneProgress, elapsedSec, pal);

  // Formula / Primary Badge inside card bottom
  if (scene.formula) {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    drawRoundedRect(ctx, 90, 592, width - 180, 40, 12);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(scene.formula.slice(0, 34), width / 2, 617);
  }

  // Callout Chips Row
  const callouts = scene.callouts.slice(0, 3);
  if (callouts.length > 0 && scene.diagramType !== 'timeline_concept') {
    const chipGap = 10;
    const chipWidth = (width - 64 - chipGap * (callouts.length - 1)) / callouts.length;
    callouts.forEach((chip, idx) => {
      const cx = 32 + idx * (chipWidth + chipGap);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, cx, 672, chipWidth, 44, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(chip.slice(0, 20), cx + chipWidth / 2, 699);
    });
  }

  // Subtitle Card at Bottom (only when subtitlesEnabled)
  if (subtitlesEnabled) {
    const subLines = wrapSubtitleLines(scene.subtitle || scene.narration, 34);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 28, 742, width - 56, 174, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const startY = 812 - ((subLines.length - 1) * 15);
    subLines.forEach((line, i) => {
      ctx.fillText(line, width / 2, startY + i * 32);
    });
  }
  ctx.restore();
}

async function decodeDataUrlAudio(
  audioCtx: AudioContext,
  dataUrl?: string
): Promise<AudioBuffer | null> {
  if (!dataUrl || !dataUrl.startsWith('data:audio/')) return null;
  try {
    const res = await fetch(dataUrl);
    const arrayBuffer = await res.arrayBuffer();
    return await audioCtx.decodeAudioData(arrayBuffer);
  } catch {
    return null;
  }
}

export async function renderExplainerVideoWebm(params: {
  title: string;
  scenes: AiStudioScene[];
  audioClips: SceneAudioClip[];
  quality?: AiStudioQuality;
  subtitlesEnabled?: boolean;
  onProgress?: (pct: number) => void;
}): Promise<{ blob: Blob; durationSec: number }> {
  const {
    title,
    scenes,
    audioClips,
    quality = '720p',
    subtitlesEnabled = true,
    onProgress,
  } = params;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  const preset = STUDIO_QUALITY_PRESETS[quality] || STUDIO_QUALITY_PRESETS['720p'];
  const canvas = document.createElement('canvas');
  canvas.width = preset.width;
  canvas.height = preset.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas renderer.');
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const dest = audioCtx.createMediaStreamDestination();
  const clipByScene = new Map(audioClips.map((c) => [c.sceneNumber, c.audioDataUrl]));

  interface TimelineSegment {
    sceneIndex: number;
    startSec: number;
    durationSec: number;
    buffer: AudioBuffer | null;
  }

  const segments: TimelineSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const buffer = await decodeDataUrlAudio(audioCtx, clipByScene.get(sc.sceneNumber));
    const dur = buffer ? Math.max(3.5, buffer.duration + 0.35) : Math.max(4.5, sc.durationSec || 7);
    segments.push({
      sceneIndex: i,
      startSec: cursor,
      durationSec: dur,
      buffer,
    });
    cursor += dur;
  }

  const totalSec = Math.max(3, cursor);
  const canvasStream = canvas.captureStream(24);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const preferredMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const recorder = selectedMime
    ? new MediaRecorder(combinedStream, { mimeType: selectedMime, videoBitsPerSecond: preset.bitrate })
    : new MediaRecorder(combinedStream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // Render initial frame before starting capture
  renderFrame(ctx, title, scenes, 0, 0, 0, totalSec, subtitlesEnabled, preset.width, preset.height);

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const out = new Blob(chunks, { type: selectedMime || 'video/webm' });
      if (out.size === 0) {
        reject(new Error('Rendered video produced an empty stream.'));
      } else {
        resolve(out);
      }
    };
    recorder.onerror = () => reject(new Error('MediaRecorder failed while encoding video.'));
  });

  // Schedule all decoded scene audio clips against AudioContext time
  const baseAudioTime = audioCtx.currentTime + 0.08;
  const activeSources: AudioBufferSourceNode[] = [];
  for (const seg of segments) {
    if (seg.buffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = seg.buffer;
      src.connect(dest);
      src.start(baseAudioTime + seg.startSec);
      activeSources.push(src);
    }
  }

  recorder.start(250);
  const startWallMs = performance.now();

  try {
    await new Promise<void>((resolve) => {
      const tick = () => {
        const elapsedSec = (performance.now() - startWallMs) / 1000;
        const pct = Math.min(99, Math.round((elapsedSec / totalSec) * 100));
        onProgress?.(pct);

        let activeSeg = segments[segments.length - 1];
        for (const seg of segments) {
          if (elapsedSec >= seg.startSec && elapsedSec < seg.startSec + seg.durationSec) {
            activeSeg = seg;
            break;
          }
        }
        const localProgress = Math.min(
          1,
          Math.max(0, (elapsedSec - activeSeg.startSec) / Math.max(0.1, activeSeg.durationSec))
        );

        renderFrame(
          ctx,
          title,
          scenes,
          activeSeg.sceneIndex,
          localProgress,
          elapsedSec,
          totalSec,
          subtitlesEnabled,
          preset.width,
          preset.height
        );

        if (elapsedSec >= totalSec) {
          resolve();
        } else {
          setTimeout(tick, 40);
        }
      };
      tick();
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    const blob = await recordingDone;
    onProgress?.(100);
    return { blob, durationSec: Math.round(totalSec) };
  } finally {
    for (const src of activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    combinedStream.getTracks().forEach((t) => t.stop());
    try {
      await audioCtx.close();
    } catch {
      // ignore
    }
  }
}
