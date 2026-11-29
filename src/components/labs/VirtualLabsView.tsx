import React, { useState, useRef, useEffect } from 'react';
import {
  Atom,
  FlaskConical,
  Play,
  RotateCcw,
  Sparkles,
  Info,
  Scale,
  Zap,
  Sliders,
} from 'lucide-react';
import { PERIODIC_ELEMENTS, PeriodicElement } from '../../data/mockData';
import { calculateProjectileMotion, calculateMolecularWeight } from '../../utils/mathUtils';

export const VirtualLabsView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'physics' | 'chemistry'>('physics');

  // Physics Simulation States
  const [physicsSim, setPhysicsSim] = useState<'projectile' | 'optics'>('projectile');
  const [velocity, setVelocity] = useState<number>(25);
  const [angle, setAngle] = useState<number>(45);
  const [gravity, setGravity] = useState<number>(9.8);
  const [refractiveIndex, setRefractiveIndex] = useState<number>(1.5); // For optics (e.g. glass)
  const [incidentAngle, setIncidentAngle] = useState<number>(30); // degrees

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Chemistry States
  const [chemTool, setChemTool] = useState<'periodic' | 'molecular_weight'>('periodic');
  const [selectedElement, setSelectedElement] = useState<PeriodicElement>(PERIODIC_ELEMENTS[0]);
  const [elementFilter, setElementFilter] = useState<string>('all');
  const [formulaInput, setFormulaInput] = useState<string>('H2SO4');
  const [computedWeight, setComputedWeight] = useState<any>(() => calculateMolecularWeight('H2SO4'));

  // Projectile Motion Canvas Rendering
  useEffect(() => {
    if (activeTab !== 'physics' || physicsSim !== 'projectile') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear
    ctx.clearRect(0, 0, width, height);

    // Draw Grid & Ground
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

    // Draw Ground
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, height - 30);
    ctx.lineTo(width - 20, height - 30);
    ctx.stroke();

    // Calculate Trajectory
    const { timeOfFlight, maxHeight, range, trajectoryPoints } = calculateProjectileMotion(
      velocity,
      angle,
      gravity
    );

    // Scaling factors
    const maxRangeTarget = Math.max(range * 1.2, 50);
    const maxHtTarget = Math.max(maxHeight * 1.4, 25);
    const scaleX = (width - 80) / maxRangeTarget;
    const scaleY = (height - 60) / maxHtTarget;

    // Draw Path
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

    // Draw Apex Dot
    const apexX = 40 + (range / 2) * scaleX;
    const apexY = height - 30 - maxHeight * scaleY;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(apexX, apexY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Label Apex
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px monospace';
    ctx.fillText(`Apex: ${maxHeight}m`, apexX - 25, apexY - 10);

    // Draw Landing Dot
    const landX = 40 + range * scaleX;
    const landY = height - 30;
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(landX, landY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(`Range: ${range}m`, landX - 30, landY + 20);

    // Launch Cannon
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

    // Medium 1 (Air, n1 = 1.0)
    ctx.fillStyle = 'rgba(241, 245, 249, 0.05)';
    ctx.fillRect(0, 0, width, midY);

    // Medium 2 (Denser medium, n2 = refractiveIndex)
    ctx.fillStyle = 'rgba(99, 102, 241, 0.15)';
    ctx.fillRect(0, midY, width, height - midY);

    // Interface Line
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    // Normal Line (dashed)
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(width / 2, 20);
    ctx.lineTo(width / 2, height - 20);
    ctx.stroke();
    ctx.setLineDash([]);

    // Calculate Refraction (Snell's Law: n1 * sin(θ1) = n2 * sin(θ2))
    const rad1 = (incidentAngle * Math.PI) / 180;
    const sin2 = Math.sin(rad1) / refractiveIndex;
    const isTotalInternal = sin2 > 1;
    const rad2 = isTotalInternal ? 0 : Math.asin(sin2);
    const refractAngleDeg = isTotalInternal ? 0 : Number(((rad2 * 180) / Math.PI).toFixed(1));

    const cx = width / 2;
    const cy = midY;
    const rayLength = 160;

    // Incident Ray (red laser)
    const incX = cx - rayLength * Math.sin(rad1);
    const incY = cy - rayLength * Math.cos(rad1);

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(incX, incY);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Refracted Ray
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

    // Text details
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

  const filteredElements = PERIODIC_ELEMENTS.filter((el) => {
    if (elementFilter === 'all') return true;
    return el.category === elementFilter;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold backdrop-blur-md">
            <Atom className="w-3.5 h-3.5" />
            <span>Interactive STEM Simulation Lab</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Virtual Physics & Chemistry Lab
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Real-time physics kinematics, optics refraction experiments, interactive 118-element periodic table, and stoichiometry calculators.
          </p>
        </div>
      </div>

      {/* 2. Top Laboratory Switcher */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('physics')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all ${
            activeTab === 'physics'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Atom className="w-4 h-4" />
          <span>Physics Simulation Lab</span>
        </button>

        <button
          onClick={() => setActiveTab('chemistry')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all ${
            activeTab === 'chemistry'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <FlaskConical className="w-4 h-4" />
          <span>Chemistry Virtual Lab</span>
        </button>
      </div>

      {/* 3. Physics Simulation Section */}
      {activeTab === 'physics' && (
        <div className="space-y-6">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPhysicsSim('projectile')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                physicsSim === 'projectile'
                  ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100'
              }`}
            >
              Projectile Motion Simulator
            </button>
            <button
              onClick={() => setPhysicsSim('optics')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                physicsSim === 'optics'
                  ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100'
              }`}
            >
              Snell&apos;s Law & Optics Refraction
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Canvas Display */}
            <div className="lg:col-span-2 p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-md flex flex-col justify-between">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-xs">
                <span className="font-bold text-slate-300">
                  {physicsSim === 'projectile'
                    ? '2D Kinematics Trajectory Canvas'
                    : 'Ray Optics Snell Refraction Interface'}
                </span>
                <span className="text-indigo-400 font-mono">Real-Time Canvas Simulation</span>
              </div>

              <div className="relative w-full aspect-video flex items-center justify-center my-3 bg-slate-950 rounded-xl overflow-hidden border border-slate-800">
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={360}
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Distinguish: Real-time simulation calculated via analytical physics equations</span>
                <button
                  onClick={() => {
                    setVelocity(25);
                    setAngle(45);
                    setGravity(9.8);
                    setRefractiveIndex(1.5);
                    setIncidentAngle(30);
                  }}
                  className="flex items-center gap-1 hover:text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              </div>
            </div>

            {/* Controls Panel */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" />
                Physical Parameters
              </h3>

              {physicsSim === 'projectile' ? (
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

                  {/* Calculations Output */}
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
                /* Optics Controls */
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
          <div className="flex items-center gap-2">
            <button
              onClick={() => setChemTool('periodic')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                chemTool === 'periodic'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100'
              }`}
            >
              Interactive Periodic Table
            </button>
            <button
              onClick={() => setChemTool('molecular_weight')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                chemTool === 'molecular_weight'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100'
              }`}
            >
              Molecular Weight & Stoichiometry Balancer
            </button>
          </div>

          {chemTool === 'periodic' ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Elements Grid */}
              <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    Periodic Elements Explorer
                  </h3>
                  <select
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

                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                  {filteredElements.map((el) => {
                    const isSelected = selectedElement.number === el.number;

                    return (
                      <button
                        key={el.number}
                        onClick={() => setSelectedElement(el)}
                        className={`p-2 rounded-xl text-center border transition-all ${
                          isSelected
                            ? 'bg-emerald-600 text-white border-emerald-600 scale-105 shadow-md'
                            : 'bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span className="text-[9px] text-slate-400 block font-mono">{el.number}</span>
                        <span className="text-base font-extrabold block">{el.symbol}</span>
                        <span className="text-[8px] truncate block opacity-80">{el.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Element Detail Card */}
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Atomic No. {selectedElement.number}
                    </span>
                    <h3 className="text-2xl font-black text-slate-900 dark:text-slate-100">
                      {selectedElement.name} ({selectedElement.symbol})
                    </h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 uppercase">
                    {selectedElement.category.replace('_', ' ')}
                  </span>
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
                    <span className="text-slate-400">Group & Period:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                      Group {selectedElement.group}, Period {selectedElement.period}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p className="font-bold text-slate-900 dark:text-slate-100 mb-1">Chemical Profile:</p>
                  <p>{selectedElement.summary}</p>
                </div>
              </div>
            </div>
          ) : (
            /* Molecular Weight Calculator */
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs max-w-xl space-y-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Formula Mass & Molecular Weight Calculator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter chemical formula (e.g. H2O, CO2, H2SO4, C6H12O6, NaCl, BaCl2):
              </p>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={formulaInput}
                  onChange={(e) => setFormulaInput(e.target.value)}
                  placeholder="e.g. C6H12O6"
                  className="flex-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold font-mono outline-none text-slate-900 dark:text-slate-100"
                />
                <button
                  onClick={handleComputeWeight}
                  className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all"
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
                      <div key={elem} className="flex justify-between text-slate-700 dark:text-slate-300">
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
