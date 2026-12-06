import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, ZoomIn, ZoomOut, RotateCcw, Tag } from 'lucide-react';
import type { OrganDiagramData } from '../../utils/bioLabEngine';

interface BioLab2DDiagramProps {
  diagram: OrganDiagramData;
  selectedHotspotId: string;
  onSelectHotspot: (id: string) => void;
}

const renderDetailedDiagramArtwork = (id: OrganDiagramData['id']) => {
  switch (id) {
    case 'heart':
      return (
        <g>
          {/* Superior & Inferior Vena Cava (Deoxygenated Blue) */}
          <path d="M24 10 L30 34" stroke="#38bdf8" strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M28 62 L28 88" stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" fill="none" />
          {/* Pulmonary Trunk & Branches */}
          <path d="M44 52 C44 34 45 24 30 18 M45 26 C55 20 68 18 76 21" stroke="#0ea5e9" strokeWidth="5.5" strokeLinecap="round" fill="none" />
          {/* Aortic Arch (Oxygenated Red) */}
          <path d="M56 54 C56 32 45 12 58 11 C67 11 70 22 68 32" stroke="#ef4444" strokeWidth="6.5" strokeLinecap="round" fill="none" />
          <path d="M53 11 L52 4 M59 11 L60 4 M64 13 L67 6" stroke="#ef4444" strokeWidth="2.8" strokeLinecap="round" />
          {/* Muscular Heart Silhouette */}
          <path
            d="M50 88 C21 71 17 41 31 28 C41 20 49 27 50 30 C51 27 59 20 69 28 C83 41 79 71 50 88 Z"
            fill="#881337"
            stroke="#fda4af"
            strokeWidth="2"
          />
          {/* Right Heart Chambers (Blue tint) */}
          <ellipse cx="33" cy="38" rx="11" ry="9" fill="#1d4ed8" fillOpacity="0.65" stroke="#60a5fa" strokeWidth="1.2" />
          <path d="M24 49 Q37 46 47 52 L48 77 Q30 72 24 49 Z" fill="#1e40af" fillOpacity="0.6" stroke="#60a5fa" strokeWidth="1.2" />
          {/* Left Heart Chambers (Oxygenated Crimson) */}
          <ellipse cx="67" cy="37" rx="10" ry="9" fill="#dc2626" fillOpacity="0.72" stroke="#fca5a5" strokeWidth="1.2" />
          <path d="M53 52 Q64 46 75 49 Q71 74 52 80 Z" fill="#b91c1c" fillOpacity="0.78" stroke="#fca5a5" strokeWidth="1.4" />
          {/* Interventricular Septum */}
          <path d="M50 35 L50 84" stroke="#fecdd3" strokeWidth="4.2" strokeLinecap="round" />
          {/* Flow arrows */}
          <path d="M33 43 L36 56" stroke="#93c5fd" strokeWidth="1.8" strokeDasharray="2 1.5" />
          <path d="M66 42 L63 58" stroke="#fecaca" strokeWidth="1.8" strokeDasharray="2 1.5" />
          <text x="33" y="40" textAnchor="middle" fill="#e0f2fe" fontSize="3.4" fontWeight="bold">RA</text>
          <text x="37" y="67" textAnchor="middle" fill="#e0f2fe" fontSize="3.4" fontWeight="bold">RV</text>
          <text x="67" y="39" textAnchor="middle" fill="#fee2e2" fontSize="3.4" fontWeight="bold">LA</text>
          <text x="63" y="68" textAnchor="middle" fill="#fee2e2" fontSize="3.4" fontWeight="bold">LV</text>
        </g>
      );

    case 'digestive':
      return (
        <g>
          {/* Head & Buccal Cavity */}
          <circle cx="50" cy="11" r="7.5" fill="#334155" stroke="#94a3b8" strokeWidth="1.4" />
          <ellipse cx="50" cy="12" rx="4" ry="2.2" fill="#fb7185" />
          {/* Oesophagus */}
          <rect x="47.5" y="16" width="5" height="22" rx="2" fill="#f97316" fillOpacity="0.75" stroke="#fdba74" strokeWidth="1.2" />
          {/* Liver & Gallbladder */}
          <path d="M27 38 Q42 32 48 42 Q38 49 27 45 Z" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.3" />
          <circle cx="39" cy="46" r="2.2" fill="#10b981" />
          {/* Stomach */}
          <path d="M50 37 C64 36 72 44 65 52 C59 57 49 52 50 45 Z" fill="#d97706" stroke="#fde68a" strokeWidth="1.4" />
          {/* Pancreas */}
          <ellipse cx="56" cy="56" rx="10" ry="3.2" fill="#eab308" fillOpacity="0.82" stroke="#fef08a" strokeWidth="1" />
          {/* Large Intestine Frame */}
          <path
            d="M32 82 L32 62 Q32 58 38 58 L62 58 Q68 58 68 62 L68 82 Q68 86 60 86 L46 86 L46 93"
            fill="none"
            stroke="#c2410c"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Small Intestine Coils */}
          <path
            d="M40 65 Q50 61 59 65 Q41 70 59 73 Q41 77 58 80"
            fill="none"
            stroke="#fb923c"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        </g>
      );

    case 'lungs':
      return (
        <g>
          {/* Nasal / Pharynx & Larynx */}
          <path d="M45 6 Q50 3 55 6 L54 17 L46 17 Z" fill="#38bdf8" fillOpacity="0.45" stroke="#7dd3fc" strokeWidth="1.3" />
          {/* Trachea with C-rings */}
          <rect x="46.5" y="17" width="7" height="22" rx="2" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1.4" />
          {[20, 24, 28, 32, 36].map((y) => (
            <line key={y} x1="46.8" y1={y} x2="53.2" y2={y} stroke="#94a3b8" strokeWidth="1.3" />
          ))}
          {/* Left & Right Lungs */}
          <path d="M46 37 C30 33 19 46 21 67 C22 76 37 78 46 72 Z" fill="#0369a1" fillOpacity="0.68" stroke="#38bdf8" strokeWidth="1.8" />
          <path d="M54 37 C70 33 81 46 79 67 C78 76 63 78 54 72 Z" fill="#0369a1" fillOpacity="0.68" stroke="#38bdf8" strokeWidth="1.8" />
          {/* Bronchial Tree */}
          <path d="M48 37 L34 49 M39 45 L28 56 M34 49 L35 63" stroke="#bae6fd" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M52 37 L66 49 M61 45 L72 56 M66 49 L65 63" stroke="#bae6fd" strokeWidth="2.2" strokeLinecap="round" />
          {/* Alveolar Cluster Inset */}
          <circle cx="70" cy="56" r="3" fill="#e0f2fe" fillOpacity="0.85" />
          <circle cx="74" cy="59" r="2.7" fill="#e0f2fe" fillOpacity="0.85" />
          <circle cx="67" cy="60" r="2.6" fill="#e0f2fe" fillOpacity="0.85" />
          {/* Diaphragm */}
          <path d="M21 83 Q50 72 79 83" fill="none" stroke="#f43f5e" strokeWidth="4.2" strokeLinecap="round" />
        </g>
      );

    case 'brain':
      return (
        <g>
          {/* Cerebrum Lobes */}
          <path
            d="M22 50 C18 31 32 14 54 15 C74 16 83 32 79 49 C74 56 64 56 54 55 C42 54 27 59 22 50 Z"
            fill="#6d28d9"
            fillOpacity="0.82"
            stroke="#ddd6fe"
            strokeWidth="2"
          />
          {/* Gyri folds */}
          <path d="M30 34 Q40 26 49 33 M54 24 Q64 28 70 38 M34 44 Q45 38 56 44" stroke="#c4b5fd" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          {/* Corpus Callosum */}
          <path d="M37 42 Q50 35 62 42" stroke="#fde68a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {/* Hypothalamus & Pituitary */}
          <circle cx="43" cy="54" r="4" fill="#f59e0b" />
          <circle cx="38" cy="59" r="2.4" fill="#ec4899" />
          {/* Cerebellum */}
          <ellipse cx="69" cy="63" rx="12" ry="9" fill="#0d9488" stroke="#99f6e4" strokeWidth="1.6" />
          <path d="M62 60 L75 60 M60 64 L77 64 M63 68 L74 68" stroke="#ccfbf1" strokeWidth="1.1" />
          {/* Pons & Medulla Oblongata */}
          <path d="M49 54 C56 54 58 64 56 86 L50 86 C50 69 47 62 49 54 Z" fill="#a855f7" stroke="#f3e8ff" strokeWidth="1.4" />
        </g>
      );

    case 'nervous':
      return (
        <g>
          {/* Left Panel: CNS Silhouette */}
          <rect x="8" y="10" width="32" height="80" rx="8" fill="#1e1b4b" stroke="#4c1d95" strokeWidth="1.2" />
          <ellipse cx="24" cy="24" rx="8" ry="6" fill="#8b5cf6" stroke="#ddd6fe" strokeWidth="1.3" />
          <line x1="24" y1="30" x2="24" y2="82" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
          {[38, 48, 58, 68, 76].map((y) => (
            <path key={y} d={`M24 ${y} L13 ${y + 4} M24 ${y} L35 ${y + 4}`} stroke="#818cf8" strokeWidth="1.2" />
          ))}
          <text x="24" y="88" textAnchor="middle" fill="#cbd5e1" fontSize="3.4" fontWeight="bold">CNS</text>

          {/* Right Panel: Multipolar Myelinated Neuron */}
          {/* Dendrites */}
          <path d="M58 34 L48 24 M58 37 L45 35 M61 32 L57 20 M66 32 L72 22" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
          {/* Cyton */}
          <polygon points="56,34 66,31 70,41 64,48 56,43" fill="#7c3aed" stroke="#c4b5fd" strokeWidth="1.6" />
          <circle cx="63" cy="39" r="3.4" fill="#fde047" />
          {/* Axon & Myelin Sheaths */}
          <line x1="66" y1="44" x2="85" y2="75" stroke="#a5b4fc" strokeWidth="2.2" />
          <rect x="65" y="47" width="8" height="4.5" rx="2" transform="rotate(56 69 49)" fill="#f59e0b" />
          <rect x="72" y="57" width="8" height="4.5" rx="2" transform="rotate(56 76 59)" fill="#f59e0b" />
          <rect x="78" y="67" width="8" height="4.5" rx="2" transform="rotate(56 82 69)" fill="#f59e0b" />
          {/* Axon Terminals */}
          <path d="M84 74 L91 79 M84 74 L86 84 M84 74 L78 82" stroke="#34d399" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );

    case 'plant_cell':
      return (
        <g>
          <rect x="10" y="14" width="80" height="72" rx="10" fill="#14532d" stroke="#22c55e" strokeWidth="3.5" />
          <rect x="15" y="19" width="70" height="62" rx="6" fill="#0f172a" stroke="#86efac" strokeWidth="1.3" />
          {/* Central Vacuole */}
          <ellipse cx="40" cy="52" rx="21" ry="18" fill="#0284c7" fillOpacity="0.65" stroke="#38bdf8" strokeWidth="1.6" />
          <text x="40" y="53" textAnchor="middle" fill="#e0f2fe" fontSize="3.5" fontWeight="bold">Vacuole</text>
          {/* Peripheral Nucleus */}
          <circle cx="72" cy="36" r="10" fill="#6366f1" stroke="#c7d2fe" strokeWidth="1.5" />
          <circle cx="74" cy="34" r="3.4" fill="#c084fc" />
          {/* Chloroplasts */}
          <ellipse cx="28" cy="28" rx="7" ry="3.8" fill="#16a34a" stroke="#86efac" strokeWidth="1" />
          <ellipse cx="52" cy="26" rx="7" ry="3.8" fill="#16a34a" stroke="#86efac" strokeWidth="1" />
          <ellipse cx="24" cy="70" rx="7" ry="3.8" fill="#16a34a" stroke="#86efac" strokeWidth="1" />
          {/* Mitochondria */}
          <ellipse cx="67" cy="72" rx="6.5" ry="3.5" fill="#f97316" stroke="#fed7aa" strokeWidth="1" />
          {/* Golgi */}
          <path d="M68 53 Q74 50 78 55 M69 57 Q74 54 78 59" stroke="#ec4899" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );

    case 'animal_cell':
      return (
        <g>
          {/* Irregular Plasma Membrane */}
          <ellipse cx="50" cy="50" rx="38" ry="33" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.8" />
          {/* Nucleus + Nucleolus */}
          <circle cx="50" cy="49" r="13" fill="#6366f1" fillOpacity="0.92" stroke="#c7d2fe" strokeWidth="1.5" />
          <circle cx="53" cy="46" r="4.5" fill="#c084fc" />
          {/* ER Folds */}
          <path d="M62 38 Q71 42 64 49 Q72 54 63 60" stroke="#8b5cf6" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          {/* Mitochondria */}
          <ellipse cx="29" cy="33" rx="7.5" ry="4" transform="rotate(-25 29 33)" fill="#f97316" stroke="#fed7aa" strokeWidth="1" />
          <ellipse cx="70" cy="28" rx="7" ry="3.6" transform="rotate(20 70 28)" fill="#f97316" stroke="#fed7aa" strokeWidth="1" />
          {/* Golgi Apparatus */}
          <path d="M63 65 Q70 61 75 66 M62 69 Q70 65 76 70" stroke="#ec4899" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* Centrosome */}
          <rect x="33" y="23" width="6" height="2.2" fill="#eab308" />
          <rect x="35" y="21" width="2.2" height="6" fill="#eab308" />
          {/* Lysosomes */}
          <circle cx="32" cy="69" r="4.8" fill="#ef4444" stroke="#fecaca" strokeWidth="1" />
          <circle cx="23" cy="54" r="3.4" fill="#ef4444" stroke="#fecaca" strokeWidth="1" />
        </g>
      );

    case 'blood_cells':
      return (
        <g>
          {/* Plasma vessel background */}
          <rect x="8" y="14" width="84" height="72" rx="12" fill="#450a0a" fillOpacity="0.65" stroke="#fca5a5" strokeWidth="1.8" />
          {/* RBCs */}
          {[
            { cx: 26, cy: 40, r: 10 },
            { cx: 36, cy: 56, r: 8.5 },
            { cx: 19, cy: 64, r: 7.5 },
          ].map((c, idx) => (
            <g key={idx}>
              <circle cx={c.cx} cy={c.cy} r={c.r} fill="#dc2626" stroke="#f87171" strokeWidth="1.5" />
              <circle cx={c.cx} cy={c.cy} r={c.r * 0.45} fill="#991b1b" />
            </g>
          ))}
          {/* Neutrophil (multi-lobed WBC) */}
          <circle cx="55" cy="31" r="12" fill="#e2e8f0" stroke="#93c5fd" strokeWidth="1.8" />
          <circle cx="51" cy="29" r="3.2" fill="#4f46e5" />
          <circle cx="57" cy="27" r="3.1" fill="#4f46e5" />
          <circle cx="57" cy="35" r="3.2" fill="#4f46e5" />
          {/* Lymphocyte */}
          <circle cx="76" cy="45" r="10.5" fill="#f1f5f9" stroke="#a5b4fc" strokeWidth="1.6" />
          <circle cx="76" cy="45" r="6.8" fill="#4338ca" />
          {/* Platelets */}
          <polygon points="55,72 61,69 65,75 58,78" fill="#fde047" />
          <polygon points="68,66 73,65 74,70 68,71" fill="#facc15" />
          <polygon points="48,77 53,76 54,80 49,81" fill="#fde047" />
        </g>
      );

    case 'kidney':
      return (
        <g>
          <path d="M38 22 C18 22 18 78 44 78 C54 78 54 62 46 54 C42 46 56 38 48 24 Z" fill="#b45309" stroke="#fcd34d" strokeWidth="2" />
          <path d="M28 28 C36 28 38 42 46 44 L52 74 L76 52" stroke="#fde68a" strokeWidth="2.2" fill="none" />
        </g>
      );

    case 'eye':
      return (
        <g>
          <circle cx="52" cy="50" r="30" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
          <ellipse cx="32" cy="50" rx="6" ry="14" fill="#38bdf8" />
          <path d="M78 36 Q84 50 78 64" stroke="#f59e0b" strokeWidth="3" fill="none" />
        </g>
      );

    case 'leaf':
      return (
        <g>
          <rect x="10" y="14" width="80" height="72" rx="8" fill="#14532d" stroke="#4ade80" strokeWidth="2" />
          <rect x="14" y="18" width="72" height="6" fill="#86efac" opacity="0.5" />
          {[22, 34, 46, 58, 70].map((x) => (
            <rect key={x} x={x} y="27" width="8" height="22" rx="2" fill="#22c55e" />
          ))}
          <circle cx="26" cy="58" r="7" fill="#0284c7" stroke="#fbbf24" strokeWidth="2" />
        </g>
      );
  }
};

export const BioLab2DDiagram: React.FC<BioLab2DDiagramProps> = ({
  diagram,
  selectedHotspotId,
  onSelectHotspot,
}) => {
  const [zoom, setZoom] = useState(1);
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const activeHotspot =
    diagram.hotspots.find((h) => h.id === selectedHotspotId) || diagram.hotspots[0];

  const renderSvgStage = (large: boolean) => (
    <div
      data-nx-preserve="true"
      className={`rounded-xl bg-slate-950 border border-slate-800 p-4 overflow-auto flex items-center justify-center ${
        large ? 'min-h-[420px] flex-1' : 'min-h-[280px]'
      }`}
    >
      <svg
        viewBox="0 0 100 100"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        className={`transition-transform duration-200 ${
          large ? 'w-full max-w-[560px]' : 'w-full max-w-[340px]'
        } h-auto`}
        aria-label={diagram.title}
      >
        {renderDetailedDiagramArtwork(diagram.id)}

        {diagram.hotspots.map((hs, i) => {
          const active = activeHotspot?.id === hs.id;
          return (
            <g
              key={hs.id}
              onClick={() => onSelectHotspot(hs.id)}
              className="cursor-pointer"
            >
              <circle
                cx={hs.x}
                cy={hs.y}
                r={active ? 4.8 : 3.6}
                fill={active ? '#10b981' : '#f59e0b'}
                stroke="#ffffff"
                strokeWidth="1"
              />
              <text
                x={hs.x}
                y={hs.y + 1.3}
                textAnchor="middle"
                fill="#0f172a"
                fontSize="3.4"
                fontWeight="bold"
              >
                {i + 1}
              </text>
              {showLabels && (() => {
                const putOnLeft = (hs.x > 26 && hs.x < 46) || hs.x > 66;
                return (
                  <text
                    x={putOnLeft ? hs.x - 4.4 : hs.x + 4.8}
                    y={hs.y + 1.1}
                    textAnchor={putOnLeft ? 'end' : 'start'}
                    fill={active ? '#6ee7b7' : '#e2e8f0'}
                    fontSize="3.0"
                    fontWeight="bold"
                  >
                    {hs.label.split('(')[0].trim()}
                  </text>
                );
              })()}
            </g>
          );
        })}
      </svg>
    </div>
  );

  return (
    <>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">
              {diagram.title}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {diagram.subtitle}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowLabels((s) => !s)}
              title="Toggle diagram labels"
              className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1 ${
                showLabels
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Tag className="w-3 h-3" />
              <span>Labels</span>
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.25).toFixed(2))))}
              aria-label="Zoom out 2D diagram"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.25).toFixed(2))))}
              aria-label="Zoom in 2D diagram"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {zoom !== 1 && (
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset 2D zoom"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              data-testid="biolab-2d-fullscreen-btn"
              onClick={() => setIsFullscreen(true)}
              aria-label="Open 2D diagram full-screen"
              className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {renderSvgStage(false)}

        <div className="flex flex-wrap gap-1.5">
          {diagram.hotspots.map((hs, idx) => (
            <button
              key={hs.id}
              type="button"
              onClick={() => onSelectHotspot(hs.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                activeHotspot?.id === hs.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {idx + 1}. {hs.label}
            </button>
          ))}
        </div>

        {activeHotspot && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
            <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
              {activeHotspot.label}
            </p>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeHotspot.description}
            </p>
          </div>
        )}
      </div>

      {isFullscreen && (
        <div
          data-testid="biolab-2d-fullscreen-modal"
          data-nx-preserve="true"
          className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col p-4 sm:p-6 gap-4"
        >
          <div className="flex items-center justify-between gap-3 text-white">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold">{diagram.title}</h3>
              <p className="text-xs text-slate-300">{diagram.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              <Minimize2 className="w-4 h-4" />
              <span>Exit Full Screen</span>
            </button>
          </div>
          {renderSvgStage(true)}
          {activeHotspot && (
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200">
              <strong className="text-emerald-400">{activeHotspot.label}: </strong>
              {activeHotspot.description}
            </div>
          )}
        </div>
      )}
    </>
  );
};
