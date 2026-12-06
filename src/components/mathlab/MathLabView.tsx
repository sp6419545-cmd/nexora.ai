import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Binary,
  Calculator,
  LineChart,
  FunctionSquare,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Delete,
  Copy,
  Check,
  History,
  Trash2,
  AlertCircle,
  Shapes,
  Percent,
  ArrowLeftRight,
  BookOpen,
  Search,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  solveQuadratic,
  solveLinearEquation,
  solveLinearSystem2x2,
  compileSafeGraphExpression,
  evaluateScientificExpression,
  formatCalculatorResult,
  calculateGeometryShape,
  calculatePercentage,
  convertMeasurementUnit,
  UNIT_CATEGORIES,
  MATH_FORMULA_LIBRARY,
  AngleMode,
  GeometryShape,
  PercentageMode,
  UnitCategory,
} from '../../utils/mathUtils';

interface CalcHistoryItem {
  id: string;
  expression: string;
  result: string;
  angleMode: AngleMode;
}

type MathLabTab =
  | 'grapher'
  | 'calculator'
  | 'equation_solver'
  | 'geometry'
  | 'percentages'
  | 'converter'
  | 'formulas';

type EquationMode = 'linear' | 'quadratic' | 'system2x2';

const GEOMETRY_SHAPES: Array<{ id: GeometryShape; label: string; kind: '2D' | '3D' }> = [
  { id: 'circle', label: 'Circle', kind: '2D' },
  { id: 'square', label: 'Square', kind: '2D' },
  { id: 'rectangle', label: 'Rectangle', kind: '2D' },
  { id: 'triangle', label: 'Triangle', kind: '2D' },
  { id: 'cube', label: 'Cube', kind: '3D' },
  { id: 'cuboid', label: 'Cuboid', kind: '3D' },
  { id: 'cylinder', label: 'Cylinder', kind: '3D' },
  { id: 'cone', label: 'Cone', kind: '3D' },
  { id: 'sphere', label: 'Sphere', kind: '3D' },
];

export const MathLabView: React.FC = () => {
  const { openAiTutorWithContext, activeClass } = useApp();
  const [activeTab, setActiveTab] = useState<MathLabTab>('grapher');

  // Grapher State
  const [formula, setFormula] = useState<string>('sin(x)');
  const [zoom, setZoom] = useState<number>(35); // pixels per unit
  const [graphError, setGraphError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Scientific Calculator State
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [calcInput, setCalcInput] = useState<string>('sin(30) + 2^3');
  const [calcResult, setCalcResult] = useState<string>('8.5');
  const [lastAns, setLastAns] = useState<number>(8.5);
  const [calcMemory, setCalcMemory] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('nexora_calc_memory'));
      return Number.isFinite(saved) ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcHistory, setCalcHistory] = useState<CalcHistoryItem[]>([]);
  const [copiedResult, setCopiedResult] = useState<boolean>(false);
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);
  const calcInputRef = useRef<HTMLInputElement>(null);

  // Algebra & Equations State
  const [eqMode, setEqMode] = useState<EquationMode>('quadratic');
  // Linear: ax + b = c
  const [linA, setLinA] = useState<number>(3);
  const [linB, setLinB] = useState<number>(-6);
  const [linC, setLinC] = useState<number>(9);
  // Quadratic: ax^2 + bx + c = 0
  const [coeffA, setCoeffA] = useState<number>(1);
  const [coeffB, setCoeffB] = useState<number>(-5);
  const [coeffC, setCoeffC] = useState<number>(6);
  // Simultaneous 2x2: a1x + b1y = c1, a2x + b2y = c2
  const [sysA1, setSysA1] = useState<number>(2);
  const [sysB1, setSysB1] = useState<number>(3);
  const [sysC1, setSysC1] = useState<number>(13);
  const [sysA2, setSysA2] = useState<number>(1);
  const [sysB2, setSysB2] = useState<number>(-1);
  const [sysC2, setSysC2] = useState<number>(-1);

  const [eqError, setEqError] = useState<string | null>(null);
  const [quadSolution, setQuadSolution] = useState<ReturnType<typeof solveQuadratic> | null>(() =>
    solveQuadratic(1, -5, 6)
  );
  const [linearSolution, setLinearSolution] = useState<ReturnType<typeof solveLinearEquation> | null>(
    () => solveLinearEquation(3, -6, 9)
  );
  const [systemSolution, setSystemSolution] = useState<ReturnType<typeof solveLinearSystem2x2> | null>(
    () => solveLinearSystem2x2(2, 3, 13, 1, -1, -1)
  );

  // Geometry State
  const [geoShape, setGeoShape] = useState<GeometryShape>('cylinder');
  const [geoDims, setGeoDims] = useState({
    radius: 7,
    side: 6,
    length: 10,
    width: 5,
    height: 12,
    base: 8,
  });

  // Percentage Calculator State
  const [pctMode, setPctMode] = useState<PercentageMode>('percent_of');
  const [pctA, setPctA] = useState<number>(15);
  const [pctB, setPctB] = useState<number>(240);

  // Unit Converter State
  const [unitCat, setUnitCat] = useState<UnitCategory>('length');
  const [unitValue, setUnitValue] = useState<number>(5);
  const [fromUnit, setFromUnit] = useState<string>('km');
  const [toUnit, setToUnit] = useState<string>('m');

  // Formula Library State
  const [formulaSearch, setFormulaSearch] = useState<string>('');
  const [formulaCategory, setFormulaCategory] = useState<string>('All');
  const [copiedFormulaId, setCopiedFormulaId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('nexora_calc_memory', String(calcMemory));
    } catch {
      // Ignore storage quota errors
    }
  }, [calcMemory]);

  // Canvas 2D Function Plotter (safe recursive-descent compiler, zero eval)
  useEffect(() => {
    if (activeTab !== 'grapher') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const originX = width / 2;
    const originY = height / 2;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Grid
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let x = originX % zoom; x < width; x += zoom) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = originY % zoom; y < height; y += zoom) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, originY);
    ctx.lineTo(width, originY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(originX, 0);
    ctx.lineTo(originX, height);
    ctx.stroke();

    // Axis ticks
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    const maxTick = Math.ceil(Math.max(width, height) / (2 * zoom));
    for (let i = -maxTick; i <= maxTick; i++) {
      if (i === 0) continue;
      const xPos = originX + i * zoom;
      if (xPos > 8 && xPos < width - 16) {
        ctx.fillText(`${i}`, xPos - 4, originY + 13);
      }
      const yPos = originY - i * zoom;
      if (yPos > 10 && yPos < height - 8) {
        ctx.fillText(`${i}`, originX + 6, yPos + 4);
      }
    }

    const compiled = compileSafeGraphExpression(formula);
    if (!compiled.fn) {
      setGraphError(compiled.error || 'Invalid function syntax.');
      return;
    }

    setGraphError(null);
    const f = compiled.fn;

    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 3;
    ctx.beginPath();

    let isDrawing = false;
    let prevPy: number | null = null;
    for (let px = 0; px < width; px += 1.5) {
      const xVal = (px - originX) / zoom;
      const yVal = f(xVal);

      if (!Number.isFinite(yVal)) {
        isDrawing = false;
        prevPy = null;
        continue;
      }

      const py = originY - yVal * zoom;
      if (py < -height || py > height * 2) {
        isDrawing = false;
        prevPy = null;
        continue;
      }

      // Break path across vertical asymptotes (e.g. 1/x, tan(x))
      if (prevPy !== null && Math.abs(py - prevPy) > height * 0.75) {
        isDrawing = false;
      }

      if (!isDrawing) {
        ctx.moveTo(px, py);
        isDrawing = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevPy = py;
    }
    ctx.stroke();
  }, [activeTab, formula, zoom]);

  const handleCalculate = (overrideExpr?: string, overrideMode?: AngleMode) => {
    const targetExpr = (overrideExpr ?? calcInput).trim();
    const targetMode = overrideMode ?? angleMode;
    if (!targetExpr) {
      setCalcError('Enter an expression to calculate.');
      return;
    }

    try {
      const numeric = evaluateScientificExpression(targetExpr, targetMode, lastAns);
      const formatted = formatCalculatorResult(numeric);
      setCalcResult(formatted);
      setLastAns(numeric);
      setCalcError(null);
      setJustEvaluated(true);
      setCalcHistory((prev) => [
        {
          id: `calc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          expression: targetExpr,
          result: formatted,
          angleMode: targetMode,
        },
        ...prev.slice(0, 29),
      ]);
    } catch (err: any) {
      setCalcError(err?.message || 'Invalid mathematical expression.');
      setJustEvaluated(false);
    }
  };

  const resolveCurrentNumericValue = (): number | null => {
    const trimmed = calcInput.trim();
    if (trimmed) {
      try {
        const val = evaluateScientificExpression(trimmed, angleMode, lastAns);
        const formatted = formatCalculatorResult(val);
        setCalcResult(formatted);
        setLastAns(val);
        setCalcError(null);
        return val;
      } catch (err: any) {
        setCalcError(err?.message || 'Cannot store invalid expression in memory.');
        return null;
      }
    }
    const parsed = Number(calcResult);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const handleMemoryAdd = () => {
    const val = resolveCurrentNumericValue();
    if (val !== null) {
      setCalcMemory((prev) => Number((prev + val).toPrecision(12)));
    }
  };

  const handleMemorySubtract = () => {
    const val = resolveCurrentNumericValue();
    if (val !== null) {
      setCalcMemory((prev) => Number((prev - val).toPrecision(12)));
    }
  };

  const handleMemoryRecall = () => {
    const formatted = formatCalculatorResult(calcMemory);
    handleAppendToken(formatted);
  };

  const handleMemoryClear = () => {
    setCalcMemory(0);
  };

  const handleToggleAngleMode = (nextMode: AngleMode) => {
    setAngleMode(nextMode);
    if (calcInput.trim()) {
      try {
        const numeric = evaluateScientificExpression(calcInput, nextMode, lastAns);
        const formatted = formatCalculatorResult(numeric);
        setCalcResult(formatted);
        setLastAns(numeric);
        setCalcError(null);
      } catch (err: any) {
        setCalcError(err?.message || 'Invalid expression.');
      }
    }
  };

  const handleAppendToken = (token: string, isOperatorOrPostfix: boolean = false) => {
    setCalcError(null);
    setCalcInput((prev) => {
      if (justEvaluated) {
        setJustEvaluated(false);
        if (isOperatorOrPostfix) {
          return `${calcResult}${token}`;
        }
        return token;
      }
      return `${prev}${token}`;
    });
    calcInputRef.current?.focus();
  };

  const handleBackspace = () => {
    setCalcError(null);
    setJustEvaluated(false);
    setCalcInput((prev) => {
      const tokenSuffixes = [
        'sin⁻¹(',
        'cos⁻¹(',
        'tan⁻¹(',
        'sqrt(',
        'cbrt(',
        'sin(',
        'cos(',
        'tan(',
        'log(',
        'abs(',
        'ln(',
        ' mod ',
        'Ans',
      ];
      for (const suf of tokenSuffixes) {
        if (prev.endsWith(suf)) {
          return prev.slice(0, prev.length - suf.length);
        }
      }
      return prev.slice(0, -1);
    });
    calcInputRef.current?.focus();
  };

  const handleNegate = () => {
    setCalcError(null);
    setJustEvaluated(false);
    setCalcInput((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return '-';
      if (trimmed.startsWith('-(') && trimmed.endsWith(')')) {
        return trimmed.slice(2, -1);
      }
      if (trimmed.startsWith('-')) {
        return trimmed.slice(1);
      }
      if (/^[0-9.]+$/.test(trimmed)) {
        return `-${trimmed}`;
      }
      return `-(${trimmed})`;
    });
  };

  const handleReciprocal = () => {
    setCalcError(null);
    setJustEvaluated(false);
    setCalcInput((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return '1/(';
      return `1/(${trimmed})`;
    });
  };

  const handleCopyResult = async () => {
    try {
      await navigator.clipboard.writeText(calcResult);
      setCopiedResult(true);
      setTimeout(() => setCopiedResult(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleSolveActiveEquation = () => {
    setEqError(null);
    try {
      if (eqMode === 'linear') {
        setLinearSolution(solveLinearEquation(linA, linB, linC));
      } else if (eqMode === 'quadratic') {
        setQuadSolution(solveQuadratic(coeffA, coeffB, coeffC));
      } else {
        setSystemSolution(solveLinearSystem2x2(sysA1, sysB1, sysC1, sysA2, sysB2, sysC2));
      }
    } catch (err: any) {
      setEqError(err?.message || 'Unable to solve equation.');
    }
  };

  const geometryOutput = useMemo(() => {
    try {
      return { result: calculateGeometryShape(geoShape, geoDims), error: null as string | null };
    } catch (err: any) {
      return { result: null, error: err?.message || 'Invalid dimension.' };
    }
  }, [geoShape, geoDims]);

  const percentageOutput = useMemo(() => {
    try {
      return { result: calculatePercentage(pctMode, pctA, pctB), error: null as string | null };
    } catch (err: any) {
      return { result: null, error: err?.message || 'Invalid input.' };
    }
  }, [pctMode, pctA, pctB]);

  const converterOutput = useMemo(() => {
    try {
      return {
        result: convertMeasurementUnit(unitCat, unitValue, fromUnit, toUnit),
        error: null as string | null,
      };
    } catch (err: any) {
      return { result: null, error: err?.message || 'Invalid conversion value.' };
    }
  }, [unitCat, unitValue, fromUnit, toUnit]);

  const formulaCategories = useMemo(
    () => ['All', ...Array.from(new Set(MATH_FORMULA_LIBRARY.map((f) => f.category)))],
    []
  );

  const filteredFormulas = useMemo(() => {
    const q = formulaSearch.trim().toLowerCase();
    return MATH_FORMULA_LIBRARY.filter((item) => {
      const catMatch = formulaCategory === 'All' || item.category === formulaCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.formula.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.variables.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [formulaSearch, formulaCategory]);

  const handleSelectUnitCategory = (cat: UnitCategory) => {
    setUnitCat(cat);
    const units = UNIT_CATEGORIES[cat].units;
    setFromUnit(units[0].id);
    setToUnit(units[Math.min(1, units.length - 1)].id);
  };

  const handleCopyFormula = async (id: string, formulaText: string) => {
    try {
      await navigator.clipboard.writeText(formulaText);
      setCopiedFormulaId(id);
      setTimeout(() => setCopiedFormulaId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const tabs: Array<{ id: MathLabTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'grapher', label: '2D Graph Plotter', icon: LineChart },
    { id: 'calculator', label: 'Scientific Calculator', icon: Calculator },
    { id: 'equation_solver', label: 'Algebra & Equations', icon: FunctionSquare },
    { id: 'geometry', label: 'Geometry', icon: Shapes },
    { id: 'percentages', label: 'Percentages', icon: Percent },
    { id: 'converter', label: 'Unit Converter', icon: ArrowLeftRight },
    { id: 'formulas', label: 'Formula Library', icon: BookOpen },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-300 text-xs font-semibold backdrop-blur-md">
              <Binary className="w-3.5 h-3.5" />
              <span>Interactive Mathematics Workbench</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Mathematics Lab
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Safe 2D function grapher, memory-enabled scientific calculator, linear & quadratic solvers, geometry mensuration, percentage math, unit converter, and ICSE formula reference.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openAiTutorWithContext({
                module: 'question_solver',
                subjectId: 'mathematics',
                classLevel: activeClass,
                prompt:
                  eqMode === 'quadratic'
                    ? `Solve ${coeffA}x^2 + ${coeffB}x + ${coeffC} = 0`
                    : eqMode === 'linear'
                    ? `Solve ${linA}x + ${linB} = ${linC}`
                    : `Explain key ICSE/JEE Mathematics problem-solving formulas and steps.`,
                autoSend: true,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-md transition-colors shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Ask AI Question Solver</span>
          </button>
        </div>
      </div>

      {/* 2. Mode Tabs */}
      <div
        role="tablist"
        aria-label="Mathematics Lab Tools"
        className="flex items-center gap-2 overflow-x-auto sm:flex-wrap border-b border-slate-200 dark:border-slate-800 pb-2.5"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                isActive
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Grapher Screen */}
      {activeTab === 'grapher' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-lg">
              <label
                htmlFor="graph-formula-input"
                className="text-xs font-bold font-mono text-purple-600 dark:text-purple-400 shrink-0"
              >
                y = f(x) =
              </label>
              <input
                id="graph-formula-input"
                type="text"
                value={formula}
                onChange={(e) => setFormula(e.target.value)}
                placeholder="e.g. sin(x), x^2 - 4, 2x + 1, |x|"
                className="flex-1 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none focus:border-purple-500 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 text-[11px] font-semibold flex-wrap">
                {['sin(x)', 'x^2 - 3', 'cos(x)', 'x^3 - x', '1/x', 'abs(x)'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFormula(preset)}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      formula === preset
                        ? 'bg-purple-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-800 pl-2">
                <button
                  type="button"
                  aria-label="Zoom in graph"
                  onClick={() => setZoom((z) => Math.min(z + 5, 80))}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom out graph"
                  onClick={() => setZoom((z) => Math.max(z - 5, 15))}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Reset graph zoom"
                  onClick={() => setZoom(35)}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {graphError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{graphError}</span>
            </div>
          )}

          <div className="relative w-full aspect-video rounded-3xl overflow-hidden border border-slate-800 shadow-xl bg-slate-950 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              data-testid="graph-plotter-canvas"
              width={800}
              height={450}
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      )}

      {/* 4. Scientific Calculator */}
      {activeTab === 'calculator' && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] gap-6 items-start">
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            {/* Mode, Memory Indicator & Utility Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Angle unit"
                className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
              >
                {(['DEG', 'RAD'] as AngleMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={angleMode === mode}
                    onClick={() => handleToggleAngleMode(mode)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-black tracking-wide transition-all cursor-pointer ${
                      angleMode === mode
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  data-testid="calc-memory-badge"
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold tabular-nums border ${
                    calcMemory !== 0
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300/60 dark:border-amber-700/60'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-transparent'
                  }`}
                >
                  M = {formatCalculatorResult(calcMemory)}
                </span>
                <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  Ans = {formatCalculatorResult(lastAns)}
                </span>
                <button
                  type="button"
                  onClick={handleCopyResult}
                  aria-label="Copy result"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  {copiedResult ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Dual-Line LCD Display */}
            <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-2 shadow-inner">
              <input
                ref={calcInputRef}
                type="text"
                aria-label="Mathematical expression"
                value={calcInput}
                onChange={(e) => {
                  setCalcInput(e.target.value);
                  setCalcError(null);
                  setJustEvaluated(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCalculate();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setCalcInput('');
                    setCalcResult('0');
                    setCalcError(null);
                    setJustEvaluated(false);
                  }
                }}
                placeholder="Type expression e.g. sin(30) + 5!"
                className="w-full bg-transparent text-right text-sm font-mono text-slate-300 placeholder-slate-500 outline-none"
              />

              {calcError ? (
                <div
                  role="alert"
                  className="flex items-center justify-end gap-2 text-rose-400 text-xs sm:text-sm font-semibold pt-1"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="text-right">{calcError}</span>
                </div>
              ) : (
                <div
                  data-testid="calc-result"
                  className="text-2xl sm:text-3xl font-black font-mono text-right text-white tabular-nums truncate"
                >
                  {calcResult}
                </div>
              )}
            </div>

            {/* Memory Controls Row */}
            <div className="grid grid-cols-4 gap-1.5 text-xs font-bold font-mono">
              <button
                type="button"
                onClick={handleMemoryClear}
                aria-label="Memory Clear"
                className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                MC
              </button>
              <button
                type="button"
                onClick={handleMemoryRecall}
                aria-label="Memory Recall"
                className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                MR
              </button>
              <button
                type="button"
                onClick={handleMemoryAdd}
                aria-label="Memory Add"
                className="py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 transition-colors cursor-pointer"
              >
                M+
              </button>
              <button
                type="button"
                onClick={handleMemorySubtract}
                aria-label="Memory Subtract"
                className="py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 transition-colors cursor-pointer"
              >
                M-
              </button>
            </div>

            {/* Scientific Functions Grid */}
            <div className="grid grid-cols-6 gap-1.5 text-[11px] sm:text-xs font-bold">
              {[
                { label: 'sin', action: () => handleAppendToken('sin(') },
                { label: 'cos', action: () => handleAppendToken('cos(') },
                { label: 'tan', action: () => handleAppendToken('tan(') },
                { label: 'sin⁻¹', action: () => handleAppendToken('sin⁻¹(') },
                { label: 'cos⁻¹', action: () => handleAppendToken('cos⁻¹(') },
                { label: 'tan⁻¹', action: () => handleAppendToken('tan⁻¹(') },
                { label: 'log', action: () => handleAppendToken('log(') },
                { label: 'ln', action: () => handleAppendToken('ln(') },
                { label: '10ˣ', action: () => handleAppendToken('10^(') },
                { label: 'eˣ', action: () => handleAppendToken('e^(') },
                { label: 'π', action: () => handleAppendToken('π') },
                { label: 'e', action: () => handleAppendToken('e') },
                { label: 'x²', action: () => handleAppendToken('^2', true) },
                { label: 'x³', action: () => handleAppendToken('^3', true) },
                { label: '√', action: () => handleAppendToken('√(') },
                { label: '∛', action: () => handleAppendToken('∛(') },
                { label: 'xʸ', action: () => handleAppendToken('^', true) },
                { label: '1/x', action: handleReciprocal },
                { label: 'x!', action: () => handleAppendToken('!', true) },
                { label: '|x|', action: () => handleAppendToken('abs(') },
                { label: 'mod', action: () => handleAppendToken(' mod ', true) },
                { label: 'Ans', action: () => handleAppendToken('Ans') },
                { label: '(', action: () => handleAppendToken('(') },
                { label: ')', action: () => handleAppendToken(')') },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.action}
                  className="py-2 px-1 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 border border-indigo-200/50 dark:border-indigo-800/40 transition-colors cursor-pointer font-mono"
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Primary Numeric Keypad */}
            <div className="grid grid-cols-4 gap-2 text-sm font-bold font-mono">
              <button
                type="button"
                onClick={() => {
                  setCalcInput('');
                  setCalcResult('0');
                  setCalcError(null);
                  setJustEvaluated(false);
                  calcInputRef.current?.focus();
                }}
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 transition-colors cursor-pointer"
              >
                AC
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Backspace"
                className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Delete className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleAppendToken('%', true)}
                className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
              >
                %
              </button>
              <button
                type="button"
                onClick={() => handleAppendToken(' ÷ ', true)}
                className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 transition-colors cursor-pointer"
              >
                ÷
              </button>

              {['7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleAppendToken(digit)}
                  className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 transition-colors cursor-pointer tabular-nums"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleAppendToken(' × ', true)}
                className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 transition-colors cursor-pointer"
              >
                ×
              </button>

              {['4', '5', '6'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleAppendToken(digit)}
                  className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 transition-colors cursor-pointer tabular-nums"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleAppendToken(' - ', true)}
                className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 transition-colors cursor-pointer"
              >
                −
              </button>

              {['1', '2', '3'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleAppendToken(digit)}
                  className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 transition-colors cursor-pointer tabular-nums"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleAppendToken(' + ', true)}
                className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 transition-colors cursor-pointer"
              >
                +
              </button>

              <button
                type="button"
                onClick={handleNegate}
                className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                +/−
              </button>
              <button
                type="button"
                onClick={() => handleAppendToken('0')}
                className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 transition-colors cursor-pointer tabular-nums"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => handleAppendToken('.')}
                className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 transition-colors cursor-pointer"
              >
                .
              </button>
              <button
                type="button"
                onClick={() => handleCalculate()}
                className="p-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black shadow-md shadow-purple-600/20 transition-colors cursor-pointer"
              >
                =
              </button>
            </div>
          </div>

          {/* Calculation History & Examples Panel */}
          <div className="space-y-4">
            <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    Calculation History
                  </h3>
                </div>
                {calcHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCalcHistory([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {calcHistory.length === 0 ? (
                <div className="py-10 text-center space-y-2 text-xs text-slate-400">
                  <Calculator className="w-8 h-8 mx-auto opacity-40" />
                  <p>No calculations recorded yet.</p>
                  <p className="text-[11px]">
                    Click <strong className="text-slate-600 dark:text-slate-300">=</strong> or press Enter to evaluate expressions and save clickable history.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {calcHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setCalcInput(item.expression);
                        setCalcResult(item.result);
                        setAngleMode(item.angleMode);
                        setCalcError(null);
                        setJustEvaluated(false);
                      }}
                      className="w-full text-left p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-purple-50 dark:hover:bg-purple-950/30 border border-slate-200/70 dark:border-slate-700/70 transition-colors cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                          {item.expression}
                        </p>
                        <p className="text-sm font-black font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          = {item.result}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500 shrink-0">
                        {item.angleMode}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quick Formula Presets
              </h3>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'sin(30°)', expr: 'sin(30)', mode: 'DEG' as AngleMode },
                  { label: 'cos(60°)', expr: 'cos(60)', mode: 'DEG' as AngleMode },
                  { label: 'tan(45°)', expr: 'tan(45)', mode: 'DEG' as AngleMode },
                  { label: 'log(1000)', expr: 'log(1000)', mode: 'DEG' as AngleMode },
                  { label: '5!', expr: '5!', mode: 'DEG' as AngleMode },
                  { label: '√(144) + 2^3', expr: '√(144) + 2^3', mode: 'DEG' as AngleMode },
                  { label: 'sin(π/6) RAD', expr: 'sin(π/6)', mode: 'RAD' as AngleMode },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setCalcInput(preset.expr);
                      setAngleMode(preset.mode);
                      handleCalculate(preset.expr, preset.mode);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-purple-100 dark:hover:bg-purple-950/50 text-slate-700 dark:text-slate-200 text-xs font-mono font-bold transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Algebra & Equations Solver */}
      {activeTab === 'equation_solver' && (
        <div className="max-w-3xl mx-auto p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Algebra &amp; Step-by-Step Equation Solver
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Solve linear equations, quadratic polynomials, and simultaneous 2×2 systems with complete working steps.
              </p>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {[
                { id: 'linear' as EquationMode, label: 'Linear (ax+b=c)' },
                { id: 'quadratic' as EquationMode, label: 'Quadratic' },
                { id: 'system2x2' as EquationMode, label: '2×2 System' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setEqMode(m.id);
                    setEqError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    eqMode === m.id
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {eqMode === 'linear' && (
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor="lin-a" className="text-xs font-bold text-slate-500 block mb-1">
                  Coeff a (x)
                </label>
                <input
                  id="lin-a"
                  type="number"
                  value={linA}
                  onChange={(e) => setLinA(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                />
              </div>
              <div>
                <label htmlFor="lin-b" className="text-xs font-bold text-slate-500 block mb-1">
                  Constant b
                </label>
                <input
                  id="lin-b"
                  type="number"
                  value={linB}
                  onChange={(e) => setLinB(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                />
              </div>
              <div>
                <label htmlFor="lin-c" className="text-xs font-bold text-slate-500 block mb-1">
                  RHS c
                </label>
                <input
                  id="lin-c"
                  type="number"
                  value={linC}
                  onChange={(e) => setLinC(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                />
              </div>
            </div>
          )}

          {eqMode === 'quadratic' && (
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor="quad-a" className="text-xs font-bold text-slate-500 block mb-1">
                  Coeff a (x²)
                </label>
                <input
                  id="quad-a"
                  type="number"
                  value={coeffA}
                  onChange={(e) => setCoeffA(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                />
              </div>
              <div>
                <label htmlFor="quad-b" className="text-xs font-bold text-slate-500 block mb-1">
                  Coeff b (x)
                </label>
                <input
                  id="quad-b"
                  type="number"
                  value={coeffB}
                  onChange={(e) => setCoeffB(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                />
              </div>
              <div>
                <label htmlFor="quad-c" className="text-xs font-bold text-slate-500 block mb-1">
                  Coeff c (Const)
                </label>
                <input
                  id="quad-c"
                  type="number"
                  value={coeffC}
                  onChange={(e) => setCoeffC(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                />
              </div>
            </div>
          )}

          {eqMode === 'system2x2' && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Equation 1: a₁x + b₁y = c₁ &nbsp;|&nbsp; Equation 2: a₂x + b₂y = c₂
              </p>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: 'sys-a1', label: 'a₁ (x)', val: sysA1, set: setSysA1 },
                  { id: 'sys-b1', label: 'b₁ (y)', val: sysB1, set: setSysB1 },
                  { id: 'sys-c1', label: 'c₁ (RHS)', val: sysC1, set: setSysC1 },
                  { id: 'sys-a2', label: 'a₂ (x)', val: sysA2, set: setSysA2 },
                  { id: 'sys-b2', label: 'b₂ (y)', val: sysB2, set: setSysB2 },
                  { id: 'sys-c2', label: 'c₂ (RHS)', val: sysC2, set: setSysC2 },
                ].map((f) => (
                  <div key={f.id}>
                    <label htmlFor={f.id} className="text-xs font-bold text-slate-500 block mb-1">
                      {f.label}
                    </label>
                    <input
                      id={f.id}
                      type="number"
                      value={f.val}
                      onChange={(e) => f.set(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleSolveActiveEquation}
            className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
          >
            Solve Equation Step-by-Step
          </button>

          {eqError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{eqError}</span>
            </div>
          )}

          {eqMode === 'linear' && linearSolution && !eqError && (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-purple-600 dark:text-purple-400 uppercase">
                  Result: {linearSolution.formatted}
                </span>
                <span className="text-xs font-semibold text-slate-500">{linearSolution.status}</span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 font-mono">
                {linearSolution.steps.map((st, idx) => (
                  <p key={idx} className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                    {st}
                  </p>
                ))}
              </div>
            </div>
          )}

          {eqMode === 'quadratic' && quadSolution && !eqError && (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-purple-600 dark:text-purple-400 uppercase">
                  Roots: {quadSolution.roots[0]}, {quadSolution.roots[1]}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  D = {quadSolution.discriminant} ({quadSolution.rootType})
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 font-mono">
                {quadSolution.steps.map((st, idx) => (
                  <p key={idx} className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                    {st}
                  </p>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    openAiTutorWithContext({
                      module: 'question_solver',
                      subjectId: 'mathematics',
                      classLevel: activeClass,
                      prompt: `Solve ${coeffA}x^2 + ${coeffB}x + ${coeffC} = 0`,
                      autoSend: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Explain Full 6-Step Proof in AI Tutor</span>
                </button>
              </div>
            </div>
          )}

          {eqMode === 'system2x2' && systemSolution && !eqError && (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-purple-600 dark:text-purple-400 uppercase">
                  {systemSolution.formatted}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  Δ = {systemSolution.determinant}
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 font-mono">
                {systemSolution.steps.map((st, idx) => (
                  <p key={idx} className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                    {st}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. Geometry & Mensuration */}
      {activeTab === 'geometry' && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] gap-6 items-start">
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
              Select 2D / 3D Shape
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
              {GEOMETRY_SHAPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setGeoShape(s.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition-all cursor-pointer ${
                    geoShape === s.id
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{s.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded ${
                      geoShape === s.id ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    {s.kind}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 capitalize">
                {geoShape} Dimensions &amp; Mensuration
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter positive measurements to compute area, surface area, perimeter, and volume.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {(geoShape === 'circle' || geoShape === 'cylinder' || geoShape === 'cone' || geoShape === 'sphere') && (
                <div>
                  <label htmlFor="geo-radius" className="text-xs font-bold text-slate-500 block mb-1">
                    Radius (r)
                  </label>
                  <input
                    id="geo-radius"
                    type="number"
                    min="0.01"
                    step="any"
                    value={geoDims.radius}
                    onChange={(e) => setGeoDims((d) => ({ ...d, radius: Number(e.target.value) }))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                  />
                </div>
              )}

              {(geoShape === 'square' || geoShape === 'cube') && (
                <div>
                  <label htmlFor="geo-side" className="text-xs font-bold text-slate-500 block mb-1">
                    Side / Edge (a)
                  </label>
                  <input
                    id="geo-side"
                    type="number"
                    min="0.01"
                    step="any"
                    value={geoDims.side}
                    onChange={(e) => setGeoDims((d) => ({ ...d, side: Number(e.target.value) }))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                  />
                </div>
              )}

              {(geoShape === 'rectangle' || geoShape === 'cuboid') && (
                <>
                  <div>
                    <label htmlFor="geo-length" className="text-xs font-bold text-slate-500 block mb-1">
                      Length (l)
                    </label>
                    <input
                      id="geo-length"
                      type="number"
                      min="0.01"
                      step="any"
                      value={geoDims.length}
                      onChange={(e) => setGeoDims((d) => ({ ...d, length: Number(e.target.value) }))}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="geo-width" className="text-xs font-bold text-slate-500 block mb-1">
                      Width (w)
                    </label>
                    <input
                      id="geo-width"
                      type="number"
                      min="0.01"
                      step="any"
                      value={geoDims.width}
                      onChange={(e) => setGeoDims((d) => ({ ...d, width: Number(e.target.value) }))}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                    />
                  </div>
                </>
              )}

              {geoShape === 'triangle' && (
                <div>
                  <label htmlFor="geo-base" className="text-xs font-bold text-slate-500 block mb-1">
                    Base (b)
                  </label>
                  <input
                    id="geo-base"
                    type="number"
                    min="0.01"
                    step="any"
                    value={geoDims.base}
                    onChange={(e) => setGeoDims((d) => ({ ...d, base: Number(e.target.value) }))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                  />
                </div>
              )}

              {(geoShape === 'triangle' ||
                geoShape === 'cuboid' ||
                geoShape === 'cylinder' ||
                geoShape === 'cone') && (
                <div>
                  <label htmlFor="geo-height" className="text-xs font-bold text-slate-500 block mb-1">
                    Height (h)
                  </label>
                  <input
                    id="geo-height"
                    type="number"
                    min="0.01"
                    step="any"
                    value={geoDims.height}
                    onChange={(e) => setGeoDims((d) => ({ ...d, height: Number(e.target.value) }))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                  />
                </div>
              )}
            </div>

            {geometryOutput.error ? (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{geometryOutput.error}</span>
              </div>
            ) : geometryOutput.result ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {geometryOutput.result.summaryMetrics.map((m) => (
                    <div
                      key={m.label}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                    >
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {m.label}
                      </p>
                      <p className="text-xl font-black font-mono text-purple-600 dark:text-purple-400 mt-1 tabular-nums">
                        {m.value}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5">{m.formula}</p>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 font-mono">
                  {geometryOutput.result.steps.map((st, idx) => (
                    <p key={idx} className="bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                      {st}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* 7. Percentages Calculator */}
      {activeTab === 'percentages' && (
        <div className="max-w-2xl mx-auto p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <div className="space-y-2">
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
              Percentage Calculator
            </h3>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'percent_of' as PercentageMode, label: 'What is A% of B?' },
                { id: 'what_percent' as PercentageMode, label: 'A is what % of B?' },
                { id: 'percent_change' as PercentageMode, label: '% Change (A → B)' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPctMode(m.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    pctMode === m.id
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pct-a" className="text-xs font-bold text-slate-500 block mb-1">
                {pctMode === 'percent_of'
                  ? 'Percentage A (%)'
                  : pctMode === 'what_percent'
                  ? 'Part Value A'
                  : 'Original Value A'}
              </label>
              <input
                id="pct-a"
                type="number"
                step="any"
                value={pctA}
                onChange={(e) => setPctA(Number(e.target.value))}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold outline-none"
              />
            </div>

            <div>
              <label htmlFor="pct-b" className="text-xs font-bold text-slate-500 block mb-1">
                {pctMode === 'percent_of'
                  ? 'Base Value B'
                  : pctMode === 'what_percent'
                  ? 'Total Value B'
                  : 'New Value B'}
              </label>
              <input
                id="pct-b"
                type="number"
                step="any"
                value={pctB}
                onChange={(e) => setPctB(Number(e.target.value))}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold outline-none"
              />
            </div>
          </div>

          {percentageOutput.error ? (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{percentageOutput.error}</span>
            </div>
          ) : percentageOutput.result ? (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase">Computed Result</span>
                <span
                  data-testid="percentage-result"
                  className="text-2xl font-black font-mono text-purple-600 dark:text-purple-400 tabular-nums"
                >
                  {percentageOutput.result.formatted}
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 font-mono">
                {percentageOutput.result.steps.map((st, idx) => (
                  <p key={idx} className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                    {st}
                  </p>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* 8. Unit Converter */}
      {activeTab === 'converter' && (
        <div className="max-w-3xl mx-auto p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
              Scientific Unit Converter
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Convert between metric, imperial, temperature, speed, area, and angular units.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(Object.keys(UNIT_CATEGORIES) as UnitCategory[]).map((catKey) => (
              <button
                key={catKey}
                type="button"
                onClick={() => handleSelectUnitCategory(catKey)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  unitCat === catKey
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {UNIT_CATEGORIES[catKey].label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-end">
            <div>
              <label htmlFor="unit-value" className="text-xs font-bold text-slate-500 block mb-1">
                Value
              </label>
              <input
                id="unit-value"
                type="number"
                step="any"
                value={unitValue}
                onChange={(e) => setUnitValue(Number(e.target.value))}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold outline-none"
              />
            </div>

            <div>
              <label htmlFor="unit-from" className="text-xs font-bold text-slate-500 block mb-1">
                From
              </label>
              <select
                id="unit-from"
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
              >
                {UNIT_CATEGORIES[unitCat].units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              aria-label="Swap units"
              onClick={() => {
                setFromUnit(toUnit);
                setToUnit(fromUnit);
              }}
              className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 cursor-pointer flex items-center justify-center"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div>
              <label htmlFor="unit-to" className="text-xs font-bold text-slate-500 block mb-1">
                To
              </label>
              <select
                id="unit-to"
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
              >
                {UNIT_CATEGORIES[unitCat].units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {converterOutput.error ? (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{converterOutput.error}</span>
            </div>
          ) : converterOutput.result ? (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Converted Output
                </p>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {converterOutput.result.formulaNote}
                </p>
              </div>
              <p
                data-testid="unit-converter-result"
                className="text-2xl font-black font-mono text-purple-600 dark:text-purple-400 tabular-nums"
              >
                {converterOutput.result.formatted} {toUnit}
              </p>
            </div>
          ) : null}
        </div>
      )}

      {/* 9. Curated Formula Library */}
      {activeTab === 'formulas' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search mathematics formulas"
                value={formulaSearch}
                onChange={(e) => setFormulaSearch(e.target.value)}
                placeholder="Search formulas (e.g. quadratic, cylinder, pythagoras, CI)..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {formulaCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFormulaCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                    formulaCategory === cat
                      ? 'bg-purple-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredFormulas.length === 0 ? (
            <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No formulas match "{formulaSearch}"
              </p>
              <button
                type="button"
                onClick={() => {
                  setFormulaSearch('');
                  setFormulaCategory('All');
                }}
                className="px-4 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredFormulas.map((item) => (
                <div
                  key={item.id}
                  className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[10px] font-bold">
                        {item.category}
                      </span>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-1">
                        {item.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyFormula(item.id, item.formula)}
                      aria-label={`Copy formula ${item.title}`}
                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {copiedFormulaId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950 text-purple-300 font-mono text-xs font-bold overflow-x-auto">
                    {item.formula}
                  </div>

                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {item.variables}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.notes}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
