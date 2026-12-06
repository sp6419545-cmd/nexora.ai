import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Atom,
  FlaskConical,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Info,
  Sliders,
  ChevronLeft,
  ChevronRight,
  BookOpenCheck,
  Search,
  X,
} from 'lucide-react';
import { PERIODIC_ELEMENTS, PeriodicElement } from '../../data/mockData';
import { calculateProjectileMotion, calculateMolecularWeight } from '../../utils/mathUtils';
import {
  calculateMotionDynamics,
  createInitialMotionState,
  getBohrAtomStructure,
  MOTION_SURFACE_PRESETS,
  MotionSimulationState,
  stepMotionSimulation,
} from '../../utils/virtualLabPhysics';
import { useApp } from '../../context/AppContext';

interface LabGuideStep {
  title: string;
  instruction: string;
  formulaHint: string;
}

const LAB_GUIDES: Record<
  'motion' | 'projectile' | 'optics' | 'periodic' | 'molecular_weight',
  LabGuideStep[]
> = {
  motion: [
    {
      title: 'Step 1: Set Block Mass & Surface Friction (μ)',
      instruction:
        'Choose a surface preset (Ice, Wood, Asphalt, Concrete) or drag Mass (kg) and Friction (μ) to set Normal Force N = m·g and max static friction f_max = μ·N.',
      formulaHint: 'f_max = μ · N = μ · m · g',
    },
    {
      title: 'Step 2: Apply Horizontal Force & Press Play',
      instruction:
        'Increase Applied Force (N) above f_max and press Play Simulation. Watch how net force F_net = F_app − f produces real-time acceleration a = F_net / m.',
      formulaHint: 'Newton’s Second Law: F_net = m · a',
    },
    {
      title: 'Step 3: Observe Equilibrium vs. Deceleration',
      instruction:
        'While moving, drop Applied Force below friction or to 0 N—watch the friction vector oppose motion until the block decelerates smoothly to rest.',
      formulaHint: 'KE = ½ · m · v²   |   Momentum p = m · v',
    },
  ],
  optics: [
    {
      title: 'Step 1: Aim Incident Laser Ray (θ₁)',
      instruction:
        'Drag the Incident Angle (θ₁) slider to set the incoming red laser angle relative to the vertical dashed Normal line (try 35° or 45°).',
      formulaHint: 'Incident angle θ₁ is measured from the Normal, not the surface.',
    },
    {
      title: 'Step 2: Select Refractive Medium (n₂)',
      instruction:
        'Choose Water (1.33), Crown Glass (1.50), Flint Glass (1.65), or Diamond (2.42) to change optical density below the interface.',
      formulaHint: 'Higher refractive index n₂ slows light down (v = c / n₂).',
    },
    {
      title: 'Step 3: Observe Bending Toward Normal',
      instruction:
        'Watch the green refracted ray bend closer to the Normal line as n₂ increases—compare θ₂ numerically on the canvas.',
      formulaHint: 'Snell’s Law: n₁ · sin(θ₁) = n₂ · sin(θ₂)',
    },
    {
      title: 'Step 4: Compare & Ask AI Tutor',
      instruction:
        'Set θ₁ = 60° and compare Water vs. Diamond, then click "Ask AI Tutor about this Lab" for the full derivation.',
      formulaHint: 'Critical angle & speed ratio follow directly from n₁/n₂.',
    },
  ],
  projectile: [
    {
      title: 'Step 1: Set Launch Velocity & Angle',
      instruction:
        'Adjust Launch Velocity (m/s) and Angle (°) sliders to observe the parabolic trajectory curve in real time.',
      formulaHint: 'On flat ground, 45° maximizes horizontal range R.',
    },
    {
      title: 'Step 2: Switch Planetary Gravity (g)',
      instruction:
        'Select Moon (1.62 m/s²) or Mars (3.72 m/s²) to see how lower gravity stretches range and peak height.',
      formulaHint: 'R = (u² · sin 2θ) / g   |   H = (u² · sin²θ) / (2g)',
    },
    {
      title: 'Step 3: Verify Analytical Readouts',
      instruction:
        'Compare the red Apex dot and green Landing dot on the canvas against Max Height (H), Range (R), and Flight Time (T).',
      formulaHint: 'Horizontal velocity u·cos(θ) stays constant throughout flight.',
    },
  ],
  periodic: [
    {
      title: 'Step 1: Search or Filter by Element Family',
      instruction:
        'Search any element by name/symbol or filter by Category (Nonmetals, Noble Gases, Alkali Metals, Halogens) to explore periodic trends.',
      formulaHint: 'Elements in the same Group share outer valence electron counts.',
    },
    {
      title: 'Step 2: Explore Bohr Atomic Structure',
      instruction:
        'Click any element tile (e.g., Carbon C, Sodium Na, Chlorine Cl) to visualize its K, L, M, N electron shells, nucleus protons/neutrons, and valence electrons.',
      formulaHint: 'Shell capacity = 2n² (K=2, L=8, M=18, N=32)',
    },
    {
      title: 'Step 3: Compare Electronegativity & Bonding',
      instruction:
        'Compare valence shells and electronegativity of Halogens (F, Cl) vs. Alkali Metals (Li, Na) to predict ionic vs. covalent bonding.',
      formulaHint: 'ΔEN > 1.7 typically predicts strongly ionic character.',
    },
    {
      title: 'Step 4: Practice Formula Stoichiometry',
      instruction:
        'Switch to the Molecular Weight Calculator tab to combine selected elements into real compounds like H2SO4 or NaCl.',
      formulaHint: 'Molar Mass = Σ (atom count × atomic mass in g/mol).',
    },
  ],
  molecular_weight: [
    {
      title: 'Step 1: Enter Chemical Formula',
      instruction:
        'Type any standard formula using element symbols and counts (e.g., H2SO4, C6H12O6, NaCl, CaCO3).',
      formulaHint: 'Capitalize element symbols accurately (e.g., Cl, not cl).',
    },
    {
      title: 'Step 2: Inspect Mass Breakdown',
      instruction:
        'Click Calculate Mass to inspect individual elemental contributions and total g/mol molar mass.',
      formulaHint: 'Moles n = Given Mass (g) / Molar Mass (g/mol).',
    },
  ],
};

function drawForceArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  labelAbove = true
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;

  const angle = Math.atan2(dy, dx);
  const headLen = 9;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, (x1 + x2) / 2, labelAbove ? y1 - 10 : y1 + 18);
  ctx.restore();
}

function getMotionStatusBadge(status: MotionSimulationState['status']): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'accelerating':
      return {
        label: 'Accelerating',
        classes: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
      };
    case 'decelerating':
      return {
        label: 'Decelerating',
        classes: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
      };
    case 'constant_velocity':
      return {
        label: 'Constant Velocity',
        classes: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
      };
    default:
      return {
        label: 'Static Equilibrium',
        classes: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
      };
  }
}

export const VirtualLabsView: React.FC = () => {
  const { openAiTutorWithContext, activeClass } = useApp();
  const [activeTab, setActiveTab] = useState<'physics' | 'chemistry'>('physics');

  // Physics Simulation States
  const [physicsSim, setPhysicsSim] = useState<'motion' | 'projectile' | 'optics'>('motion');

  // Motion Simulator States
  const [massKg, setMassKg] = useState<number>(8);
  const [appliedForceN, setAppliedForceN] = useState<number>(60);
  const [frictionCoeff, setFrictionCoeff] = useState<number>(0.25);
  const [motionPlaying, setMotionPlaying] = useState<boolean>(false);
  const [motionState, setMotionState] = useState<MotionSimulationState>(() =>
    createInitialMotionState({ massKg: 8, appliedForceN: 60, frictionCoeff: 0.25 })
  );

  // Projectile & Optics States
  const [velocity, setVelocity] = useState<number>(25);
  const [angle, setAngle] = useState<number>(45);
  const [gravity, setGravity] = useState<number>(9.8);
  const [refractiveIndex, setRefractiveIndex] = useState<number>(1.5);
  const [incidentAngle, setIncidentAngle] = useState<number>(30);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Chemistry States
  const [chemTool, setChemTool] = useState<'periodic' | 'molecular_weight'>('periodic');
  const [selectedElement, setSelectedElement] = useState<PeriodicElement>(
    PERIODIC_ELEMENTS.find((e) => e.number === 6) || PERIODIC_ELEMENTS[0]
  );
  const [elementFilter, setElementFilter] = useState<string>('all');
  const [elementSearch, setElementSearch] = useState<string>('');
  const [formulaInput, setFormulaInput] = useState<string>('H2SO4');
  const [computedWeight, setComputedWeight] = useState<any>(() =>
    calculateMolecularWeight('H2SO4')
  );

  // Step-by-Step Instructional Overlay State
  const [showLabGuide, setShowLabGuide] = useState<boolean>(true);
  const [guideStepIndex, setGuideStepIndex] = useState<number>(0);

  const activeGuideKey: keyof typeof LAB_GUIDES =
    activeTab === 'physics' ? physicsSim : chemTool;
  const activeGuideSteps = LAB_GUIDES[activeGuideKey];
  const clampedStepIndex = Math.min(guideStepIndex, activeGuideSteps.length - 1);
  const currentGuideStep = activeGuideSteps[clampedStepIndex];

  useEffect(() => {
    setGuideStepIndex(0);
  }, [activeTab, physicsSim, chemTool]);

  // Keep instant dynamics synchronized whenever Motion sliders change while paused
  const motionParams = useMemo(
    () => ({ massKg, appliedForceN, frictionCoeff }),
    [massKg, appliedForceN, frictionCoeff]
  );

  useEffect(() => {
    if (motionPlaying) return;
    setMotionState((prev) => {
      const dyn = calculateMotionDynamics(motionParams, prev.velocityMs);
      return {
        ...prev,
        accelerationMs2: dyn.accelerationMs2,
        netForceN: dyn.netForceN,
        frictionForceN: dyn.frictionForceN,
        normalForceN: dyn.normalForceN,
        maxFrictionN: dyn.maxFrictionN,
        kineticEnergyJ: Number((0.5 * dyn.massKg * prev.velocityMs * prev.velocityMs).toFixed(2)),
        momentumKgMs: Number((dyn.massKg * prev.velocityMs).toFixed(2)),
        status: dyn.status,
      };
    });
  }, [motionParams, motionPlaying]);

  // Real-time Motion Physics Loop
  useEffect(() => {
    if (activeTab !== 'physics' || physicsSim !== 'motion' || !motionPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTime) / 1000));
      lastTime = now;
      setMotionState((prev) => stepMotionSimulation(prev, motionParams, dt));
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeTab, physicsSim, motionPlaying, motionParams]);

  // Motion Simulator Canvas Rendering
  useEffect(() => {
    if (activeTab !== 'physics' || physicsSim !== 'motion') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Deep space / lab backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#04091b');
    bgGrad.addColorStop(1, '#0b1538');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const groundY = height - 88;

    // Subtle lab grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < width; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, groundY);
      ctx.stroke();
    }
    for (let gy = 40; gy < groundY; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    // Surface material band
    const surfaceColor =
      frictionCoeff <= 0.1
        ? 'rgba(34, 211, 238, 0.2)'
        : frictionCoeff <= 0.35
          ? 'rgba(245, 158, 11, 0.16)'
          : 'rgba(148, 163, 184, 0.22)';
    ctx.fillStyle = surfaceColor;
    ctx.fillRect(0, groundY, width, height - groundY);

    ctx.strokeStyle =
      frictionCoeff <= 0.1 ? '#22d3ee' : frictionCoeff <= 0.35 ? '#f59e0b' : '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(width, groundY);
    ctx.stroke();

    // Rolling distance markers every 5 meters
    const pxPerMeter = 18;
    const cameraOffsetM = Math.max(0, motionState.positionM - 18);
    const startMeter = Math.floor(cameraOffsetM / 5) * 5;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (let m = startMeter; m <= startMeter + 40; m += 5) {
      const mx = 70 + (m - cameraOffsetM) * pxPerMeter;
      if (mx < 12 || mx > width - 12) continue;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx, groundY);
      ctx.lineTo(mx, groundY + 10);
      ctx.stroke();
      ctx.fillText(`${m}m`, mx, groundY + 24);
    }

    // Surface texture ticks proportional to friction
    const roughnessStep = Math.max(8, Math.round(36 - frictionCoeff * 28));
    const scrollPx = (cameraOffsetM * pxPerMeter) % roughnessStep;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.2;
    for (let sx = -scrollPx; sx < width; sx += roughnessStep) {
      ctx.beginPath();
      ctx.moveTo(sx, groundY + 2);
      ctx.lineTo(sx - 5, groundY + 8);
      ctx.stroke();
    }

    // Block Geometry
    const blockSize = Math.round(52 + Math.min(36, massKg * 0.75));
    const blockW = blockSize + 18;
    const blockH = blockSize;
    const blockCenterX = Math.min(width - 140, 70 + (motionState.positionM - cameraOffsetM) * pxPerMeter);
    const blockX = blockCenterX - blockW / 2;
    const blockY = groundY - blockH;

    // Glow shadow under block
    ctx.fillStyle = 'rgba(124, 58, 237, 0.28)';
    ctx.fillRect(blockX - 4, groundY - 4, blockW + 8, 6);

    // Mass Block
    const boxGrad = ctx.createLinearGradient(blockX, blockY, blockX + blockW, blockY + blockH);
    boxGrad.addColorStop(0, '#4f46e5');
    boxGrad.addColorStop(1, '#7c3aed');
    ctx.fillStyle = boxGrad;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(blockX, blockY, blockW, blockH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px ui-sans-serif, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${massKg} kg`, blockCenterX, blockY + blockH / 2 + 5);

    // Scaled Horizontal Force Vectors
    const scaleN = 0.72;
    const maxLen = 140;
    const appliedLen = Math.min(maxLen, Math.abs(appliedForceN) * scaleN);
    const frictionLen = Math.min(maxLen, Math.abs(motionState.frictionForceN) * scaleN);
    const netLen = Math.min(maxLen, Math.abs(motionState.netForceN) * scaleN);

    const midY = blockY + blockH / 2;
    if (appliedLen > 4) {
      const dir = appliedForceN >= 0 ? 1 : -1;
      drawForceArrow(
        ctx,
        blockCenterX + dir * (blockW / 2 + 4),
        midY - 10,
        blockCenterX + dir * (blockW / 2 + 4 + appliedLen),
        midY - 10,
        '#22d3ee',
        `F_app ${appliedForceN}N`,
        true
      );
    }

    if (frictionLen > 4) {
      const fDir = motionState.frictionForceN >= 0 ? 1 : -1;
      drawForceArrow(
        ctx,
        blockCenterX + fDir * (blockW / 2 + 4),
        groundY - 10,
        blockCenterX + fDir * (blockW / 2 + 4 + frictionLen),
        groundY - 10,
        '#f59e0b',
        `f ${Math.abs(motionState.frictionForceN)}N`,
        false
      );
    }

    if (netLen > 4) {
      const nDir = motionState.netForceN >= 0 ? 1 : -1;
      drawForceArrow(
        ctx,
        blockCenterX,
        blockY - 22,
        blockCenterX + nDir * netLen,
        blockY - 22,
        '#10b981',
        `F_net ${motionState.netForceN}N`,
        true
      );
    }

    // Live Canvas HUD bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(14, 14, width - 28, 34, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `t=${motionState.timeS.toFixed(2)}s   x=${motionState.positionM.toFixed(1)}m   v=${motionState.velocityMs.toFixed(2)} m/s   a=${motionState.accelerationMs2.toFixed(2)} m/s²`,
      26,
      35
    );
  }, [activeTab, physicsSim, motionState, massKg, appliedForceN, frictionCoeff]);

  // Projectile Motion Canvas Rendering
  useEffect(() => {
    if (activeTab !== 'physics' || physicsSim !== 'projectile') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);

    for (let x = 40; x < width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height - 30);
      ctx.stroke();
    }
    for (let y = 30; y < height - 30; y += 30) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, height - 30);
    ctx.lineTo(width - 20, height - 30);
    ctx.stroke();

    const { maxHeight, range, trajectoryPoints } = calculateProjectileMotion(
      velocity,
      angle,
      gravity
    );

    const maxRangeTarget = Math.max(range * 1.2, 50);
    const maxHtTarget = Math.max(maxHeight * 1.4, 25);
    const scaleX = (width - 80) / maxRangeTarget;
    const scaleY = (height - 60) / maxHtTarget;

    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 3;
    ctx.beginPath();

    trajectoryPoints.forEach((pt, idx) => {
      const cx = 40 + pt.x * scaleX;
      const cy = height - 30 - pt.y * scaleY;
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    const apexX = 40 + (range / 2) * scaleX;
    const apexY = height - 30 - maxHeight * scaleY;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(apexX, apexY, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px monospace';
    ctx.fillText(`Apex: ${maxHeight}m`, apexX - 25, apexY - 10);

    const landX = 40 + range * scaleX;
    const landY = height - 30;
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(landX, landY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(`Range: ${range}m`, landX - 30, landY + 20);

    ctx.fillStyle = '#4f46e5';
    ctx.beginPath();
    ctx.arc(40, height - 30, 8, 0, Math.PI * 2);
    ctx.fill();
  }, [activeTab, physicsSim, velocity, angle, gravity]);

  // Optics / Snell's Law Canvas
  useEffect(() => {
    if (activeTab !== 'physics' || physicsSim !== 'optics') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const midY = height / 2;

    ctx.fillStyle = 'rgba(241, 245, 249, 0.05)';
    ctx.fillRect(0, 0, width, midY);

    ctx.fillStyle = 'rgba(99, 102, 241, 0.15)';
    ctx.fillRect(0, midY, width, height - midY);

    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(width / 2, 20);
    ctx.lineTo(width / 2, height - 20);
    ctx.stroke();
    ctx.setLineDash([]);

    const rad1 = (incidentAngle * Math.PI) / 180;
    const sin2 = Math.sin(rad1) / refractiveIndex;
    const isTotalInternal = sin2 > 1;
    const rad2 = isTotalInternal ? 0 : Math.asin(sin2);
    const refractAngleDeg = isTotalInternal ? 0 : Number(((rad2 * 180) / Math.PI).toFixed(1));

    const cx = width / 2;
    const cy = midY;
    const rayLength = 160;

    const incX = cx - rayLength * Math.sin(rad1);
    const incY = cy - rayLength * Math.cos(rad1);

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(incX, incY);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    if (!isTotalInternal) {
      const refX = cx + rayLength * Math.sin(rad2);
      const refY = cy + rayLength * Math.cos(rad2);

      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(refX, refY);
      ctx.stroke();
    }

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px sans-serif';
    ctx.fillText('Medium 1: Air (n₁ = 1.0)', 20, 30);
    ctx.fillText(`Medium 2: Dense (n₂ = ${refractiveIndex})`, 20, midY + 30);
    ctx.fillText(`θ₁ (Incident) = ${incidentAngle}°`, cx - 110, cy - 30);
    ctx.fillText(`θ₂ (Refracted) = ${refractAngleDeg}°`, cx + 30, cy + 40);
  }, [activeTab, physicsSim, refractiveIndex, incidentAngle]);

  const handleComputeWeight = () => {
    try {
      const res = calculateMolecularWeight(formulaInput.trim());
      setComputedWeight(res);
    } catch {}
  };

  const filteredElements = useMemo(() => {
    const query = elementSearch.trim().toLowerCase();
    return PERIODIC_ELEMENTS.filter((el) => {
      const matchesCat = elementFilter === 'all' || el.category === elementFilter;
      if (!matchesCat) return false;
      if (!query) return true;
      return (
        el.name.toLowerCase().includes(query) ||
        el.symbol.toLowerCase().includes(query) ||
        String(el.number) === query
      );
    });
  }, [elementFilter, elementSearch]);

  const bohrStructure = useMemo(
    () => getBohrAtomStructure(selectedElement.number, selectedElement.mass),
    [selectedElement.number, selectedElement.mass]
  );

  const motionBadge = getMotionStatusBadge(motionState.status);

  return (
    <div className="space-y-6 pb-12 overflow-x-hidden">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-[#04091b] via-[#131138] to-[#1e1042] text-white border border-purple-500/30 shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-xs font-semibold backdrop-blur-md">
              <Atom className="w-3.5 h-3.5" />
              <span>Interactive STEM Simulation Lab</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Virtual Physics &amp; Chemistry Lab
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Real-time force &amp; friction motion simulator, projectile kinematics, Snell&apos;s law optics, Bohr atomic structure explorer, and stoichiometry calculators.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openAiTutorWithContext({
                module: 'question_solver',
                subjectId: activeTab === 'physics' ? 'physics' : 'chemistry',
                classLevel: activeClass,
                prompt:
                  activeTab === 'physics'
                    ? physicsSim === 'motion'
                      ? `Explain Newton's laws and friction motion for mass ${massKg} kg, applied force ${appliedForceN} N, and coefficient of friction mu = ${frictionCoeff}.`
                      : physicsSim === 'projectile'
                        ? `Explain projectile motion equations for velocity ${velocity} m/s, angle ${angle} degrees, and gravity ${gravity} m/s^2.`
                        : `Explain Snell's law refraction for refractive index ${refractiveIndex} and incident angle ${incidentAngle} degrees.`
                    : chemTool === 'periodic'
                      ? `Explain the Bohr atomic structure, shell configuration (${bohrStructure.shellNotation}), and chemical properties of ${selectedElement.name} (${selectedElement.symbol}, Z=${selectedElement.number}).`
                      : `Calculate molar mass of ${formulaInput || 'H2SO4'}`,
                autoSend: true,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:opacity-95 text-white text-xs font-bold shadow-md transition-all shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Ask AI Tutor about this Lab</span>
          </button>
        </div>
      </div>

      {/* 2. Top Laboratory Switcher + Guide Overlay Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            data-testid="lab-tab-physics"
            onClick={() => setActiveTab('physics')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
              activeTab === 'physics'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Atom className="w-4 h-4" />
            <span>Physics Simulation Lab</span>
          </button>

          <button
            type="button"
            data-testid="lab-tab-chemistry"
            onClick={() => setActiveTab('chemistry')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
              activeTab === 'chemistry'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>Chemistry Virtual Lab</span>
          </button>
        </div>

        <button
          type="button"
          data-testid="toggle-lab-guide-btn"
          onClick={() => setShowLabGuide((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
            showLabGuide
              ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <BookOpenCheck className="w-3.5 h-3.5" />
          <span>{showLabGuide ? 'Hide Step Guide' : 'Show Step Guide'}</span>
        </button>
      </div>

      {/* Interactive Step-by-Step Instructional Overlay Card */}
      {showLabGuide && currentGuideStep && (
        <div
          data-testid="lab-instructional-overlay"
          role="region"
          aria-label="Experiment step-by-step instructional guide"
          className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-sky-50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-900 border border-indigo-200 dark:border-indigo-800/70 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white text-[10px] font-extrabold uppercase tracking-wider tabular-nums">
                Step {clampedStepIndex + 1} of {activeGuideSteps.length}
              </span>
              <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                {currentGuideStep.title}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={clampedStepIndex === 0}
                onClick={() => setGuideStepIndex((i) => Math.max(0, i - 1))}
                aria-label="Previous experiment step"
                className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={clampedStepIndex >= activeGuideSteps.length - 1}
                onClick={() =>
                  setGuideStepIndex((i) => Math.min(activeGuideSteps.length - 1, i + 1))
                }
                aria-label="Next experiment step"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowLabGuide(false)}
                aria-label="Dismiss step guide"
                className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {currentGuideStep.instruction}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-100/70 dark:bg-indigo-950/70 px-2.5 py-1 rounded-lg">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>{currentGuideStep.formulaHint}</span>
            </span>
            <div className="flex items-center gap-1.5">
              {activeGuideSteps.map((s, idx) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setGuideStepIndex(idx)}
                  aria-label={`Jump to step ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === clampedStepIndex
                      ? 'w-5 bg-indigo-600'
                      : 'w-2 bg-slate-300 dark:bg-slate-700 hover:bg-indigo-400'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Physics Simulation Section */}
      {activeTab === 'physics' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="physics-sim-motion"
              onClick={() => setPhysicsSim('motion')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                physicsSim === 'motion'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Motion Simulator (Force &amp; Friction)
            </button>
            <button
              type="button"
              data-testid="physics-sim-projectile"
              onClick={() => setPhysicsSim('projectile')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                physicsSim === 'projectile'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Projectile Motion
            </button>
            <button
              type="button"
              data-testid="physics-sim-optics"
              onClick={() => setPhysicsSim('optics')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                physicsSim === 'optics'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Snell&apos;s Law Optics
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Canvas Display */}
            <div className="lg:col-span-2 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-md flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800 text-xs">
                <span className="font-bold text-slate-200">
                  {physicsSim === 'motion'
                    ? 'Force, Mass & Friction Dynamics Track'
                    : physicsSim === 'projectile'
                      ? '2D Kinematics Trajectory Canvas'
                      : 'Ray Optics Snell Refraction Interface'}
                </span>
                <div className="flex items-center gap-2">
                  {physicsSim === 'motion' && (
                    <span
                      data-testid="motion-status-badge"
                      className={`px-2.5 py-0.5 rounded-md border text-[10px] font-extrabold uppercase tracking-wide ${motionBadge.classes}`}
                    >
                      {motionBadge.label}
                    </span>
                  )}
                  <span className="text-cyan-400 font-mono text-[11px]">
                    Real-Time Physics Engine
                  </span>
                </div>
              </div>

              <div className="relative w-full aspect-video flex items-center justify-center bg-slate-950 rounded-xl overflow-hidden border border-slate-800">
                <canvas
                  ref={canvasRef}
                  data-testid="physics-lab-canvas"
                  width={640}
                  height={360}
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                {physicsSim === 'motion' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="motion-play-pause-btn"
                      onClick={() => setMotionPlaying((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:opacity-95 text-white font-bold cursor-pointer"
                    >
                      {motionPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause Motion</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Play Simulation</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      data-testid="motion-reset-btn"
                      onClick={() => {
                        setMotionPlaying(false);
                        setMotionState(createInitialMotionState(motionParams));
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Track</span>
                    </button>
                  </div>
                ) : (
                  <span>Calculated live via analytical physics equations</span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMotionPlaying(false);
                    setMassKg(8);
                    setAppliedForceN(60);
                    setFrictionCoeff(0.25);
                    setMotionState(
                      createInitialMotionState({ massKg: 8, appliedForceN: 60, frictionCoeff: 0.25 })
                    );
                    setVelocity(25);
                    setAngle(45);
                    setGravity(9.8);
                    setRefractiveIndex(1.5);
                    setIncidentAngle(30);
                  }}
                  className="flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Defaults</span>
                </button>
              </div>
            </div>

            {/* Controls Panel */}
            <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
                <span>Physical Parameters</span>
              </h3>

              {physicsSim === 'motion' ? (
                <div className="space-y-4 text-xs font-semibold">
                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Object Mass (m):</span>
                      <span
                        data-testid="motion-mass-value"
                        className="font-mono tabular-nums text-indigo-600 dark:text-cyan-400 font-bold"
                      >
                        {massKg} kg
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Object Mass in kg"
                      data-testid="motion-mass-slider"
                      min={1}
                      max={50}
                      step={1}
                      value={massKg}
                      onChange={(e) => setMassKg(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Applied Force (F_app):</span>
                      <span
                        data-testid="motion-force-value"
                        className="font-mono tabular-nums text-indigo-600 dark:text-cyan-400 font-bold"
                      >
                        {appliedForceN} N
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Applied Force in Newtons"
                      data-testid="motion-force-slider"
                      min={0}
                      max={300}
                      step={2}
                      value={appliedForceN}
                      onChange={(e) => setAppliedForceN(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Friction Coefficient (μ):</span>
                      <span
                        data-testid="motion-friction-value"
                        className="font-mono tabular-nums text-indigo-600 dark:text-cyan-400 font-bold"
                      >
                        {frictionCoeff.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Friction Coefficient mu"
                      data-testid="motion-friction-slider"
                      min={0}
                      max={0.9}
                      step={0.01}
                      value={frictionCoeff}
                      onChange={(e) => setFrictionCoeff(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {MOTION_SURFACE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setFrictionCoeff(preset.mu)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                            Math.abs(frictionCoeff - preset.mu) < 0.015
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Kinematics & Force Readouts */}
                  <div
                    data-testid="motion-telemetry-panel"
                    className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 font-mono text-[11px] tabular-nums"
                  >
                    <div className="flex justify-between">
                      <span className="text-slate-500">Normal Force (N):</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {motionState.normalForceN} N
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Friction Force (f):</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {motionState.frictionForceN} N
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Net Force (F_net):</span>
                      <span
                        data-testid="motion-net-force-readout"
                        className="font-bold text-emerald-600 dark:text-emerald-400"
                      >
                        {motionState.netForceN} N
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Acceleration (a):</span>
                      <span
                        data-testid="motion-accel-readout"
                        className="font-bold text-indigo-600 dark:text-cyan-300"
                      >
                        {motionState.accelerationMs2} m/s²
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Velocity / Position:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {motionState.velocityMs.toFixed(2)} m/s • {motionState.positionM.toFixed(1)} m
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">KE / Momentum:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {motionState.kineticEnergyJ} J • {motionState.momentumKgMs} kg·m/s
                      </span>
                    </div>
                  </div>
                </div>
              ) : physicsSim === 'projectile' ? (
                <div className="space-y-4 text-xs font-semibold">
                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Launch Velocity:</span>
                      <span className="font-mono text-indigo-600 font-bold">{velocity} m/s</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={50}
                      value={velocity}
                      onChange={(e) => setVelocity(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Launch Angle:</span>
                      <span className="font-mono text-indigo-600 font-bold">{angle}°</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={85}
                      value={angle}
                      onChange={(e) => setAngle(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Gravity (g):</span>
                      <span className="font-mono text-indigo-600 font-bold">{gravity} m/s²</span>
                    </div>
                    <select
                      value={gravity}
                      onChange={(e) => setGravity(Number(e.target.value))}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                    >
                      <option value={9.8}>Earth (9.8 m/s²)</option>
                      <option value={1.62}>Moon (1.62 m/s²)</option>
                      <option value={3.72}>Mars (3.72 m/s²)</option>
                      <option value={24.79}>Jupiter (24.79 m/s²)</option>
                    </select>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Max Height (H):</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {calculateProjectileMotion(velocity, angle, gravity).maxHeight} m
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Horizontal Range (R):</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {calculateProjectileMotion(velocity, angle, gravity).range} m
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Flight Duration (T):</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {calculateProjectileMotion(velocity, angle, gravity).timeOfFlight} s
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 text-xs font-semibold">
                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Incident Angle (θ₁):</span>
                      <span className="font-mono text-indigo-600 font-bold">{incidentAngle}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      value={incidentAngle}
                      onChange={(e) => setIncidentAngle(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                      <span>Refractive Index (n₂):</span>
                      <span className="font-mono text-indigo-600 font-bold">{refractiveIndex}</span>
                    </div>
                    <select
                      value={refractiveIndex}
                      onChange={(e) => setRefractiveIndex(Number(e.target.value))}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                    >
                      <option value={1.33}>Water (n = 1.33)</option>
                      <option value={1.5}>Crown Glass (n = 1.50)</option>
                      <option value={1.65}>Flint Glass (n = 1.65)</option>
                      <option value={2.42}>Diamond (n = 2.42)</option>
                    </select>
                  </div>

                  <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-[11px] text-indigo-800 dark:text-indigo-200 space-y-1">
                    <p className="font-bold">Snell&apos;s Law Formula:</p>
                    <p className="font-mono">n₁ · sin(θ₁) = n₂ · sin(θ₂)</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Chemistry Virtual Lab Section */}
      {activeTab === 'chemistry' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="chem-tool-periodic"
              onClick={() => setChemTool('periodic')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                chemTool === 'periodic'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Periodic Table &amp; Atomic Structure
            </button>
            <button
              type="button"
              data-testid="chem-tool-molecular"
              onClick={() => setChemTool('molecular_weight')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                chemTool === 'molecular_weight'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Molecular Weight Calculator
            </button>
          </div>

          {chemTool === 'periodic' ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Elements Grid */}
              <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    Periodic Elements Explorer ({filteredElements.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        data-testid="periodic-search-input"
                        value={elementSearch}
                        onChange={(e) => setElementSearch(e.target.value)}
                        placeholder="Search element..."
                        className="pl-7 pr-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 outline-none w-36 sm:w-44"
                      />
                    </div>
                    <select
                      aria-label="Element Category Filter"
                      value={elementFilter}
                      onChange={(e) => setElementFilter(e.target.value)}
                      className="text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      <option value="all">All Categories</option>
                      <option value="nonmetal">Nonmetals</option>
                      <option value="noble_gas">Noble Gases</option>
                      <option value="alkali_metal">Alkali Metals</option>
                      <option value="alkaline_earth">Alkaline Earth</option>
                      <option value="transition_metal">Transition Metals</option>
                      <option value="halogen">Halogens</option>
                    </select>
                  </div>
                </div>

                {filteredElements.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No elements match your search or category filter.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                    {filteredElements.map((el) => {
                      const isSelected = selectedElement.number === el.number;
                      return (
                        <button
                          key={el.number}
                          type="button"
                          data-testid={`element-tile-${el.symbol}`}
                          onClick={() => setSelectedElement(el)}
                          className={`p-2 rounded-xl text-center border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-600 text-white border-emerald-500 scale-105 shadow-md'
                              : 'bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span
                            className={`text-[9px] block font-mono ${
                              isSelected ? 'text-emerald-100' : 'text-slate-400'
                            }`}
                          >
                            {el.number}
                          </span>
                          <span className="text-base font-extrabold block">{el.symbol}</span>
                          <span className="text-[8px] truncate block opacity-85">{el.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Element Detail Card with Interactive Bohr Atomic Structure */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Atomic No. {selectedElement.number}
                    </span>
                    <h3
                      data-testid="selected-element-heading"
                      className="text-2xl font-black text-slate-900 dark:text-slate-100"
                    >
                      {selectedElement.name} ({selectedElement.symbol})
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 uppercase shrink-0">
                    {selectedElement.category.replace('_', ' ')}
                  </span>
                </div>

                {/* Bohr Atomic Structure SVG Visualizer */}
                <div
                  data-testid="bohr-atom-visualizer"
                  className="p-3.5 rounded-2xl bg-[#04091b] border border-purple-500/30 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-cyan-300">Bohr Atomic Structure</span>
                    <span className="font-mono text-purple-200 bg-purple-500/20 px-2 py-0.5 rounded">
                      Shells: {bohrStructure.shellNotation}
                    </span>
                  </div>

                  <div className="flex items-center justify-center">
                    <svg
                      viewBox="0 0 240 240"
                      className="w-48 h-48 sm:w-52 sm:h-52"
                      role="img"
                      aria-label={`Bohr model of ${selectedElement.name} showing shells ${bohrStructure.shellNotation}`}
                    >
                      <defs>
                        <radialGradient id="bohrNucleusGrad" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#38bdf8" />
                          <stop offset="100%" stopColor="#7c3aed" />
                        </radialGradient>
                      </defs>

                      {/* Orbital Shells */}
                      {bohrStructure.shells.map((shell, sIdx) => {
                        const totalShells = Math.max(1, bohrStructure.shells.length);
                        const minR = 34;
                        const maxR = 104;
                        const radius =
                          totalShells === 1
                            ? 62
                            : minR + ((maxR - minR) * sIdx) / (totalShells - 1);

                        return (
                          <g key={shell.label}>
                            <circle
                              cx={120}
                              cy={120}
                              r={radius}
                              fill="none"
                              stroke="rgba(148, 163, 184, 0.32)"
                              strokeWidth={1.25}
                              strokeDasharray={sIdx % 2 === 1 ? '4 3' : undefined}
                            />
                            {Array.from({ length: shell.electrons }).map((_, eIdx) => {
                              const theta =
                                (2 * Math.PI * eIdx) / Math.max(1, shell.electrons) - Math.PI / 2;
                              const ex = 120 + radius * Math.cos(theta);
                              const ey = 120 + radius * Math.sin(theta);
                              const isOuter = sIdx === bohrStructure.shells.length - 1;
                              return (
                                <circle
                                  key={`${shell.label}-${eIdx}`}
                                  cx={ex}
                                  cy={ey}
                                  r={isOuter ? 4.2 : 3.4}
                                  fill={isOuter ? '#22d3ee' : '#a78bfa'}
                                  stroke="#04091b"
                                  strokeWidth={1}
                                />
                              );
                            })}
                          </g>
                        );
                      })}

                      {/* Nucleus */}
                      <circle cx={120} cy={120} r={20} fill="url(#bohrNucleusGrad)" />
                      <text
                        x={120}
                        y={117}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="bold"
                        fontFamily="monospace"
                      >
                        {bohrStructure.protons}p⁺
                      </text>
                      <text
                        x={120}
                        y={129}
                        textAnchor="middle"
                        fill="#e0e7ff"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        {bohrStructure.neutrons}n⁰
                      </text>
                    </svg>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono">
                    {bohrStructure.shells.map((sh) => (
                      <span
                        key={sh.label}
                        className="px-2 py-0.5 rounded bg-slate-900 text-slate-200 border border-slate-700"
                      >
                        {sh.label}: {sh.electrons}e⁻
                      </span>
                    ))}
                    <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-500/30 font-bold">
                      Valence: {bohrStructure.valenceElectrons}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400">Atomic Mass:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                      {selectedElement.mass} u
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400">Electron Configuration:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                      {selectedElement.electronConfig}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400">Electronegativity:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                      {selectedElement.electronegativity || 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400">Group &amp; Period:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                      Group {selectedElement.group}, Period {selectedElement.period}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p className="font-bold text-slate-900 dark:text-slate-100 mb-1">
                    Chemical Profile:
                  </p>
                  <p>{selectedElement.summary}</p>
                </div>
              </div>
            </div>
          ) : (
            /* Molecular Weight Calculator */
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs max-w-xl space-y-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Formula Mass &amp; Molecular Weight Calculator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter chemical formula (e.g. H2O, CO2, H2SO4, C6H12O6, NaCl, BaCl2):
              </p>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="text"
                  value={formulaInput}
                  onChange={(e) => setFormulaInput(e.target.value)}
                  placeholder="e.g. C6H12O6"
                  className="flex-1 min-w-0 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold font-mono outline-none text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleComputeWeight}
                  className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer shrink-0"
                >
                  Calculate Mass
                </button>
              </div>

              {computedWeight && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-medium">Total Molar Mass:</span>
                    <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                      {computedWeight.weight} g/mol
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1 text-xs font-mono">
                    {Object.entries(computedWeight.breakdown).map(([elem, data]: [string, any]) => (
                      <div
                        key={elem}
                        className="flex justify-between text-slate-700 dark:text-slate-300"
                      >
                        <span>
                          {elem} × {data.count}:
                        </span>
                        <span>{data.weight.toFixed(3)} g/mol</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
