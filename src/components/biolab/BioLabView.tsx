import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Dna,
  Microscope,
  HeartPulse,
  Leaf,
  FlaskConical,
  HelpCircle,
  Send,
  Sparkles,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Eye,
  Bug,
  Activity,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { runNexoraIntelligenceEngine } from '../../utils/nexoraIntelligenceEngine';
import { MathRenderer } from '../common/MathRenderer';
import {
  HUMAN_BODY_SYSTEMS,
  CELL_ORGANELLES,
  MICROORGANISM_PROFILES,
  ORGAN_DIAGRAMS,
  BIO_LAB_EXPERIMENTS,
  BIO_LAB_QUIZ_QUESTIONS,
  simulatePhotosynthesis,
  simulateRespiration,
  calculatePunnettCross,
  type OrganDiagramData,
} from '../../utils/bioLabEngine';
import {
  BioLab3DModel,
  SPECIMEN_PART_CATALOG,
  type BioSpecimenType,
  type Bio3DPartInfo,
} from './BioLab3DModel';
import { BioLab2DDiagram } from './BioLab2DDiagram';

type BioTabId =
  | 'anatomy'
  | 'cell'
  | 'plant_animal'
  | 'microbes'
  | 'genetics'
  | 'simulations'
  | 'organs_experiments'
  | 'quiz_tutor';

export const BioLabView: React.FC = () => {
  const {
    activeClass,
    recordQuizAttempt,
    awardXp,
    openAiTutorWithContext,
    indexedBooks,
    indexedBookChunks,
    learningMemory,
    recordTopicVisit,
  } = useApp();

  const [activeTab, setActiveTab] = useState<BioTabId>('anatomy');

  // Tab 1: Human Anatomy & Systems
  const [selectedSystemId, setSelectedSystemId] = useState<string>('circulatory');
  const selectedSystem = useMemo(
    () => HUMAN_BODY_SYSTEMS.find((s) => s.id === selectedSystemId) || HUMAN_BODY_SYSTEMS[0],
    [selectedSystemId]
  );

  // Tab 2: 2D / 3D Cell Lab
  const [cellMode, setCellMode] = useState<'3d' | '2d'>('3d');
  const [specimenType, setSpecimenType] = useState<BioSpecimenType>('animal_cell');
  const [selectedOrganelleId, setSelectedOrganelleId] = useState<string>('nucleus');
  const [selected3DPart, setSelected3DPart] = useState<Bio3DPartInfo | null>(
    SPECIMEN_PART_CATALOG.animal_cell[1]
  );

  const visibleOrganelles = useMemo(() => {
    const kind = specimenType === 'plant_cell' ? 'plant' : 'animal';
    return CELL_ORGANELLES.filter((o) => o.presentIn === 'both' || o.presentIn === kind);
  }, [specimenType]);

  const activeOrganelle = useMemo(
    () =>
      visibleOrganelles.find((o) => o.id === selectedOrganelleId) || visibleOrganelles[0],
    [visibleOrganelles, selectedOrganelleId]
  );

  // Tab 3: Plant & Animal Biology
  const [stomataOpenPct, setStomataOpenPct] = useState<number>(72);
  const [transpirationWind, setTranspirationWind] = useState<'calm' | 'breeze' | 'warm_wind'>('breeze');
  const [animalSection, setAnimalSection] = useState<'tissues' | 'vertebrates'>('tissues');

  // Tab 4: Microorganisms Explorer
  const [selectedMicrobeId, setSelectedMicrobeId] = useState<string>('bacteria');
  const [magnificationX, setMagnificationX] = useState<number>(1000);
  const selectedMicrobe = useMemo(
    () =>
      MICROORGANISM_PROFILES.find((m) => m.id === selectedMicrobeId) ||
      MICROORGANISM_PROFILES[0],
    [selectedMicrobeId]
  );

  // Tab 5: Genetics & Heredity Punnett Square
  const [crossMode, setCrossMode] = useState<'monohybrid' | 'dihybrid'>('monohybrid');
  const [parent1, setParent1] = useState<string>('Tt');
  const [parent2, setParent2] = useState<string>('Tt');
  const punnettResult = useMemo(
    () =>
      calculatePunnettCross(
        crossMode === 'dihybrid' ? (parent1.length === 4 ? parent1 : 'RrYy') : parent1.slice(0, 2) || 'Tt',
        crossMode === 'dihybrid' ? (parent2.length === 4 ? parent2 : 'RrYy') : parent2.slice(0, 2) || 'Tt',
        'Dominant Trait (e.g., Tall / Round)',
        'Recessive Trait (e.g., Dwarf / Wrinkled)'
      ),
    [crossMode, parent1, parent2]
  );

  // Tab 6: Photosynthesis & Cellular Respiration Simulations
  const [lightPct, setLightPct] = useState<number>(68);
  const [co2Ppm, setCo2Ppm] = useState<number>(480);
  const [tempC, setTempC] = useState<number>(27);
  const [waterPct, setWaterPct] = useState<number>(80);
  const photoSim = useMemo(
    () =>
      simulatePhotosynthesis({
        lightIntensityPct: lightPct,
        co2Ppm,
        temperatureC: tempC,
        waterAvailabilityPct: waterPct,
      }),
    [lightPct, co2Ppm, tempC, waterPct]
  );

  const [glucoseUnits, setGlucoseUnits] = useState<number>(4);
  const [oxygenPct, setOxygenPct] = useState<number>(75);
  const [exerciseLoadPct, setExerciseLoadPct] = useState<number>(40);
  const respSim = useMemo(
    () =>
      simulateRespiration({
        glucoseUnits,
        oxygenAvailablePct: oxygenPct,
        exerciseLoadPct,
      }),
    [glucoseUnits, oxygenPct, exerciseLoadPct]
  );

  // Tab 7: Labelled Human Organs + Virtual Experiments
  const [selectedOrganId, setSelectedOrganId] = useState<OrganDiagramData['id']>('heart');
  const activeOrganDiagram = useMemo(
    () => ORGAN_DIAGRAMS.find((o) => o.id === selectedOrganId) || ORGAN_DIAGRAMS[0],
    [selectedOrganId]
  );
  const [selectedHotspotId, setSelectedHotspotId] = useState<string>(
    ORGAN_DIAGRAMS[0].hotspots[0].id
  );
  const activeHotspot = useMemo(
    () =>
      activeOrganDiagram.hotspots.find((h) => h.id === selectedHotspotId) ||
      activeOrganDiagram.hotspots[0],
    [activeOrganDiagram, selectedHotspotId]
  );

  const [selectedExpId, setSelectedExpId] = useState<string>(BIO_LAB_EXPERIMENTS[0].id);
  const [expStepIndex, setExpStepIndex] = useState<number>(0);
  const activeExperiment = useMemo(
    () => BIO_LAB_EXPERIMENTS.find((e) => e.id === selectedExpId) || BIO_LAB_EXPERIMENTS[0],
    [selectedExpId]
  );

  // Tab 8: ICSE Bio Quiz + Inline AI Biology Tutor
  const [quizClassFilter, setQuizClassFilter] = useState<'all' | '8' | '9' | '10'>('all');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const filteredQuizQuestions = useMemo(() => {
    if (quizClassFilter === 'all') return BIO_LAB_QUIZ_QUESTIONS;
    return BIO_LAB_QUIZ_QUESTIONS.filter((q) => q.classLevel === quizClassFilter);
  }, [quizClassFilter]);

  const quizScore = useMemo(() => {
    let correct = 0;
    filteredQuizQuestions.forEach((q) => {
      if (quizAnswers[q.id] === q.correctIndex) correct += 1;
    });
    return {
      correct,
      total: filteredQuizQuestions.length,
      pct:
        filteredQuizQuestions.length > 0
          ? Math.round((correct / filteredQuizQuestions.length) * 100)
          : 0,
    };
  }, [filteredQuizQuestions, quizAnswers]);

  const handleSubmitBioQuiz = async () => {
    if (quizSubmitted) return;
    setQuizSubmitted(true);
    const total = filteredQuizQuestions.length;
    if (total === 0) return;
    recordQuizAttempt({
      quizId: `biolab_quiz_${quizClassFilter}_${Date.now()}`,
      quizTitle: `BIO LAB ICSE Quiz (${quizClassFilter === 'all' ? 'Classes 8–10' : `Class ${quizClassFilter}`})`,
      score: quizScore.correct,
      totalMarks: total,
      correctCount: quizScore.correct,
      totalQuestions: total,
      accuracy: quizScore.pct,
      percentage: quizScore.pct,
      timeTakenSeconds: total * 25,
      answers: { ...quizAnswers },
    });
    const xpReward = Math.max(15, quizScore.correct * 12);
    await awardXp('quiz_completed', `biolab_quiz_${Date.now()}`, `Completed BIO LAB Quiz (${quizScore.correct}/${total})`, {
      subjectId: 'biology',
      classLevel: activeClass,
      correctCount: quizScore.correct,
      percentage: quizScore.pct,
      pointsOverride: xpReward,
    });
  };

  // Inline NEXORA Biology Intelligence Tutor state
  const [tutorInput, setTutorInput] = useState('');
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorMessages, setTutorMessages] = useState<
    Array<{
      id: string;
      sender: 'user' | 'assistant';
      text: string;
      svgDiagram?: string;
      diagramTitle?: string;
    }>
  >([
    {
      id: 'bio-welcome',
      sender: 'assistant',
      text: 'Ask any ICSE Class 8–10 Biology doubt (Plant/Animal cell with diagram, cardiac cycle, nephron filtration, photosynthesis, mitosis vs meiosis, or genetics) to receive a verified step-by-step explanation.',
    },
  ]);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const tutorAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      tutorAbortRef.current?.abort();
    };
  }, []);

  const askBioTutor = async (customPrompt?: string) => {
    const queryText = (customPrompt ?? tutorInput).trim();
    if (!queryText || tutorLoading) return;
    setTutorError(null);
    if (!customPrompt) setTutorInput('');

    const userMsgId = `bio-u-${Date.now()}`;
    setTutorMessages((prev) => [
      ...prev,
      { id: userMsgId, sender: 'user', text: queryText },
    ]);
    setTutorLoading(true);
    try {
      const response = runNexoraIntelligenceEngine({
        prompt: queryText,
        moduleId: 'ai_tutor',
        subjectId: 'biology',
        chapterTitle: selectedSystem?.name || 'ICSE Biology',
        classLevel: activeClass,
        books: indexedBooks,
        bookChunks: indexedBookChunks,
      });

      void recordTopicVisit('biology', selectedSystem?.name || 'Biology Lab');
      setTutorMessages((prev) => [
        ...prev,
        {
          id: `bio-a-${Date.now()}`,
          sender: 'assistant',
          text: response.answer,
          svgDiagram: response.svgDiagram,
          diagramTitle: response.diagramTitle,
        },
      ]);
    } catch (err: any) {
      setTutorError(err?.message || 'Unable to process this biology query offline.');
    } finally {
      setTutorLoading(false);
    }
  };

  const tabs: Array<{ id: BioTabId; label: string; icon: React.ElementType }> = [
    { id: 'anatomy', label: 'Human Anatomy', icon: HeartPulse },
    { id: 'cell', label: '2D/3D Cell & Heart', icon: Microscope },
    { id: 'plant_animal', label: 'Plant & Animal', icon: Leaf },
    { id: 'microbes', label: 'Microorganisms', icon: Bug },
    { id: 'genetics', label: 'Genetics & Punnett', icon: Dna },
    { id: 'simulations', label: 'Bio Simulations', icon: Activity },
    { id: 'organs_experiments', label: '2D Diagrams & Practicals', icon: FlaskConical },
    { id: 'quiz_tutor', label: 'Bio Quiz & AI Tutor', icon: HelpCircle },
  ];

  return (
    <div data-testid="bio-lab-view" className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            NEXORA Life Sciences Studio · ICSE Classes 8–10
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-1">
            BIO LAB — Interactive Biology Laboratory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Explore interactive 3D organelles and anatomy, run physiological simulations, test Punnett crosses, inspect microscope organisms, and practice chapter quizzes.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            openAiTutorWithContext({
              subjectId: 'biology',
              chapterTitle: 'ICSE Biology Interactive Lab',
              classLevel: activeClass,
              prompt: 'Give me a concise high-yield revision summary of Human Circulatory System, Photosynthesis, and Genetics for ICSE exams.',
              autoSend: false,
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>Ask Main AI Tutor</span>
        </button>
      </div>

      {/* Tab Navigation Bar */}
      <div
        role="tablist"
        aria-label="Biology Lab sections"
        className="flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`biolab-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: HUMAN ANATOMY & BODY SYSTEMS */}
      {activeTab === 'anatomy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive SVG Human Silhouette Hotspot Map */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Interactive Human Anatomy Map
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click a region
              </span>
            </div>

            <div className="relative rounded-xl bg-slate-950 border border-slate-800 p-4 flex items-center justify-center">
              <svg viewBox="0 0 220 340" className="w-full max-w-[260px] h-auto" aria-label="Human body systems anatomical map">
                {/* Clean Human Silhouette */}
                <circle cx="110" cy="42" r="24" fill="#1e293b" stroke="#475569" strokeWidth="2" />
                <path
                  d="M84 74 C72 78 62 94 58 148 L72 152 L78 106 L82 204 L76 318 L98 318 L106 218 L114 218 L122 318 L144 318 L138 204 L142 106 L148 152 L162 148 C158 94 148 78 136 74 Z"
                  fill="#1e293b"
                  stroke="#475569"
                  strokeWidth="2"
                />
                {/* Organ schematic overlays */}
                <ellipse cx="110" cy="39" rx="14" ry="11" fill="#7c3aed" opacity="0.55" />
                <ellipse cx="95" cy="108" rx="14" ry="20" fill="#0284c7" opacity="0.45" />
                <ellipse cx="125" cy="108" rx="14" ry="20" fill="#0284c7" opacity="0.45" />
                <circle cx="113" cy="114" r="10" fill="#e11d48" opacity="0.85" />
                <path d="M95 148 Q115 142 125 162 Q105 178 96 164 Z" fill="#d97706" opacity="0.7" />
                <circle cx="94" cy="178" r="6" fill="#059669" opacity="0.8" />
                <circle cx="126" cy="178" r="6" fill="#059669" opacity="0.8" />

                {/* Interactive Hotspot Nodes */}
                {HUMAN_BODY_SYSTEMS.map((sys) => {
                  const yPos = Math.round((sys.bodyZoneY / 100) * 320);
                  const xPos = sys.id === 'excretory' ? 128 : sys.id === 'respiratory' ? 92 : 110;
                  const isSel = sys.id === selectedSystem.id;
                  return (
                    <g
                      key={sys.id}
                      onClick={() => setSelectedSystemId(sys.id)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={xPos}
                        cy={yPos}
                        r={isSel ? 11 : 7}
                        fill={sys.colorHex}
                        stroke="#ffffff"
                        strokeWidth={isSel ? 2.5 : 1.5}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* 6 Body Systems Selector + Deep Details */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {HUMAN_BODY_SYSTEMS.map((sys) => {
                const active = sys.id === selectedSystem.id;
                return (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => setSelectedSystemId(sys.id)}
                    className={`p-3 rounded-xl text-left border transition-all cursor-pointer min-h-[44px] ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full mr-2"
                      style={{ backgroundColor: sys.colorHex }}
                    />
                    <span className="text-xs font-extrabold">{sys.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedSystem.name}
                </h3>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  ICSE High-Yield Module
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Key Organs
                  </p>
                  <p className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">
                    {selectedSystem.organs.join(' · ')}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Primary Function
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {selectedSystem.primaryFunction}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Physiological Mechanism
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {selectedSystem.keyMechanism}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[200px]">
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      Exam Revision Focus
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      {selectedSystem.icseNotes}
                    </p>
                  </div>
                  {selectedSystem.id === 'circulatory' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSpecimenType('human_heart');
                        setSelected3DPart(SPECIMEN_PART_CATALOG.human_heart[0]);
                        setCellMode('3d');
                        setActiveTab('cell');
                      }}
                      className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      Open 3D Heart &amp; Blood Flow →
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 2D / 3D INTERACTIVE CELL & SPECIMEN LAB */}
      {activeTab === 'cell' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'animal_cell', label: 'Animal Cell' },
                  { id: 'plant_cell', label: 'Plant Cell' },
                  { id: 'human_heart', label: '3D Human Heart' },
                  { id: 'dna_helix', label: '3D DNA Double Helix' },
                ] as Array<{ id: BioSpecimenType; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSpecimenType(item.id);
                    const first = SPECIMEN_PART_CATALOG[item.id][0] || null;
                    setSelected3DPart(first);
                  }}
                  className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-bold border cursor-pointer ${
                    specimenType === item.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {(specimenType === 'animal_cell' ||
              specimenType === 'plant_cell' ||
              specimenType === 'human_heart') && (
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  data-testid="biolab-switch-3d"
                  onClick={() => setCellMode('3d')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    cellMode === '3d'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  3D Interactive Model
                </button>
                <button
                  type="button"
                  data-testid="biolab-switch-2d"
                  onClick={() => setCellMode('2d')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    cellMode === '2d'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  2D Labelled Diagram
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              {cellMode === '2d' &&
              (specimenType === 'animal_cell' ||
                specimenType === 'plant_cell' ||
                specimenType === 'human_heart') ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                  {(() => {
                    const targetDiagramId: OrganDiagramData['id'] =
                      specimenType === 'human_heart' ? 'heart' : specimenType;
                    const diag =
                      ORGAN_DIAGRAMS.find((d) => d.id === targetDiagramId) ||
                      ORGAN_DIAGRAMS[0];
                    const activeSpot =
                      diag.hotspots.find((h) => h.id === selectedHotspotId)?.id ||
                      diag.hotspots[0].id;
                    return (
                      <BioLab2DDiagram
                        diagram={diag}
                        selectedHotspotId={activeSpot}
                        onSelectHotspot={(hid) => {
                          setSelectedHotspotId(hid);
                          if (
                            specimenType === 'animal_cell' ||
                            specimenType === 'plant_cell'
                          ) {
                            setSelectedOrganelleId(hid);
                          }
                        }}
                      />
                    );
                  })()}
                </div>
              ) : (
                <BioLab3DModel
                  specimen={specimenType}
                  selectedPartId={selected3DPart?.id || null}
                  onSelectPart={(p) => setSelected3DPart(p)}
                />
              )}
            </div>

            <div className="lg:col-span-5 space-y-4">
              {/* Selected 3D Part Card */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {cellMode === '3d' ? '3D Specimen Inspector' : '2D Organelle Details'}
                </h3>
                {cellMode === '3d' ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {SPECIMEN_PART_CATALOG[specimenType].map((part) => (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => setSelected3DPart(part)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                            selected3DPart?.id === part.id
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {part.label}
                        </button>
                      ))}
                    </div>
                    {selected3DPart && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                        <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          {selected3DPart.label}
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {selected3DPart.summary}
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {visibleOrganelles.map((org) => (
                        <button
                          key={org.id}
                          type="button"
                          onClick={() => setSelectedOrganelleId(org.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                            activeOrganelle.id === org.id
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {org.name}
                        </button>
                      ))}
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                        {activeOrganelle.name}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        <strong>Function:</strong> {activeOrganelle.role}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        <strong>Ultrastructure:</strong> {activeOrganelle.structure}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Plant vs Animal Comparison Table */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
                <p className="font-extrabold text-slate-900 dark:text-white">
                  Plant vs Animal Cell Quick Reference
                </p>
                <div className="grid grid-cols-3 gap-2 font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800 pb-1">
                  <span>Feature</span>
                  <span>Plant Cell</span>
                  <span>Animal Cell</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-slate-700 dark:text-slate-300">
                  <span className="font-semibold">Cell Wall</span>
                  <span>Present (Cellulose)</span>
                  <span>Absent</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-slate-700 dark:text-slate-300">
                  <span className="font-semibold">Plastids</span>
                  <span>Chloroplasts present</span>
                  <span>Absent</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-slate-700 dark:text-slate-300">
                  <span className="font-semibold">Centrosome</span>
                  <span>Absent</span>
                  <span>Present with centrioles</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PLANT ANATOMY & ANIMAL BIOLOGY */}
      {activeTab === 'plant_animal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Interactive Stomata & Vascular Plant Lab */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Plant Anatomy — Stomata &amp; Xylem/Phloem Transport
            </h2>

            <div className="rounded-xl bg-slate-950 p-4 border border-slate-800 flex flex-col sm:flex-row items-center gap-4">
              <svg viewBox="0 0 180 120" className="w-44 h-28 shrink-0">
                <rect width="180" height="120" rx="12" fill="#052e16" />
                {/* Guard cells opening dynamically */}
                <path
                  d={`M50 60 Q90 ${56 - stomataOpenPct * 0.28} 130 60 Q90 ${64 + stomataOpenPct * 0.28} 50 60 Z`}
                  fill="#0f172a"
                  stroke="#86efac"
                  strokeWidth="8"
                />
                <circle cx="72" cy="44" r="4" fill="#4ade80" />
                <circle cx="108" cy="44" r="4" fill="#4ade80" />
                <circle cx="72" cy="76" r="4" fill="#4ade80" />
                <circle cx="108" cy="76" r="4" fill="#4ade80" />
              </svg>
              <div className="space-y-2 flex-1 w-full text-xs text-slate-200">
                <label className="block font-bold">
                  Guard Cell Turgor / Aperture: {stomataOpenPct}%
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={stomataOpenPct}
                    onChange={(e) => setStomataOpenPct(Number(e.target.value))}
                    className="w-full mt-1 accent-emerald-400 cursor-pointer"
                  />
                </label>
                <div className="flex items-center gap-1.5">
                  {(['calm', 'breeze', 'warm_wind'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setTranspirationWind(w)}
                      className={`px-2.5 py-1 rounded-lg font-bold capitalize cursor-pointer ${
                        transpirationWind === w
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {w.replace('_', ' ')}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-emerald-300 tabular-nums">
                  Transpiration Pull:{' '}
                  {Math.round(
                    stomataOpenPct * (transpirationWind === 'warm_wind' ? 1.4 : transpirationWind === 'breeze' ? 1.0 : 0.55)
                  )}{' '}
                  mg H₂O / cm²·hr
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 space-y-1">
                <p className="font-extrabold text-sky-700 dark:text-sky-300">Xylem (Water &amp; Minerals)</p>
                <p className="text-slate-700 dark:text-slate-300">
                  Dead lignified tracheids &amp; vessels; strictly unidirectional flow upward via root pressure, cohesion-tension &amp; transpiration pull.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1">
                <p className="font-extrabold text-amber-700 dark:text-amber-300">Phloem (Sucrose Sap)</p>
                <p className="text-slate-700 dark:text-slate-300">
                  Living sieve tube elements + companion cells; bidirectional ATP-assisted translocation from source leaves to growing sinks &amp; roots.
                </p>
              </div>
            </div>
          </div>

          {/* Animal Biology: Tissues & Vertebrates */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Animal Biology Explorer
              </h2>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setAnimalSection('tissues')}
                  className={`px-2.5 py-1 rounded cursor-pointer ${
                    animalSection === 'tissues' ? 'bg-white dark:bg-slate-900 text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  Animal Tissues
                </button>
                <button
                  type="button"
                  onClick={() => setAnimalSection('vertebrates')}
                  className={`px-2.5 py-1 rounded cursor-pointer ${
                    animalSection === 'vertebrates' ? 'bg-white dark:bg-slate-900 text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  Vertebrate Classes
                </button>
              </div>
            </div>

            {animalSection === 'tissues' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { name: 'Epithelial Tissue', detail: 'Tightly packed protective lining on skin, alveoli, and intestinal villi (squamous, cuboidal, columnar).' },
                  { name: 'Connective Tissue', detail: 'Binds & supports organs: Blood (fluid matrix), Bone (calcium phosphate), Cartilage, Tendons & Ligaments.' },
                  { name: 'Muscular Tissue', detail: 'Contractile actin-myosin fibers: Striated voluntary skeletal, Smooth involuntary visceral, Branched Cardiac.' },
                  { name: 'Nervous Tissue', detail: 'Neurons with dendrites, cyton, and myelinated axon conducting electrical impulses rapidly.' },
                ].map((t) => (
                  <div key={t.name} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1">
                    <p className="font-extrabold text-slate-900 dark:text-white">{t.name}</p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t.detail}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                {[
                  { cls: 'Pisces (Fishes)', trait: '2-chambered heart · Gills · Streamlined scaly body · Cold-blooded (Poikilothermic).' },
                  { cls: 'Amphibia', trait: '3-chambered heart · Moist glandular skin + lungs · Metamorphosis from aquatic tadpole.' },
                  { cls: 'Reptilia', trait: '3-chambered (4 in Crocodile) · Dry epidermal scales · Leathery shelled amniotic eggs.' },
                  { cls: 'Aves (Birds)', trait: '4-chambered heart · Pneumatic hollow bones · Feathers · Warm-blooded (Homeothermic).' },
                  { cls: 'Mammalia', trait: '4-chambered heart · Mammary glands · Hair/fur · Muscular diaphragm · Enucleated RBCs.' },
                ].map((v) => (
                  <div key={v.cls} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-400">{v.cls}: </span>
                    <span className="text-slate-700 dark:text-slate-300">{v.trait}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MICROORGANISMS EXPLORER */}
      {activeTab === 'microbes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-2.5">
            {MICROORGANISM_PROFILES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMicrobeId(m.id)}
                className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                  selectedMicrobe.id === m.id
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">{m.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Kingdom: {m.kingdom} · Size: {m.sizeRange}
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {selectedMicrobe.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Examples: {selectedMicrobe.exampleSpecies}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-slate-500">Microscope Zoom:</span>
                {[400, 1000, 50000].map((mag) => (
                  <button
                    key={mag}
                    type="button"
                    onClick={() => setMagnificationX(mag)}
                    className={`px-2.5 py-1 rounded-lg font-bold tabular-nums cursor-pointer ${
                      magnificationX === mag
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mag >= 1000 ? `${mag / 1000}k×` : `${mag}×`}
                  </button>
                ))}
              </div>
            </div>

            {/* Virtual Microscope Circular Viewport */}
            <div className="rounded-2xl bg-slate-950 p-6 flex flex-col sm:flex-row items-center gap-6 border border-slate-800">
              <div className="w-40 h-40 rounded-full border-4 border-slate-700 bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                <svg
                  viewBox="0 0 120 120"
                  className="w-28 h-28 transition-transform duration-300"
                  style={{
                    transform: `scale(${magnificationX === 50000 ? 1.25 : magnificationX === 1000 ? 1.0 : 0.72})`,
                  }}
                >
                  {selectedMicrobe.id === 'bacteria' && (
                    <>
                      <rect x="30" y="45" width="56" height="28" rx="14" fill="#10b981" stroke="#6ee7b7" strokeWidth="2.5" />
                      <path d="M86 58 Q102 44 114 60" stroke="#a7f3d0" strokeWidth="2.5" fill="none" />
                      <path d="M44 59 Q58 51 72 59" stroke="#064e3b" strokeWidth="2" fill="none" />
                    </>
                  )}
                  {selectedMicrobe.id === 'virus' && (
                    <>
                      <circle cx="60" cy="60" r="24" fill="#e11d48" stroke="#fda4af" strokeWidth="2" />
                      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                        const rad = (deg * Math.PI) / 180;
                        return (
                          <line
                            key={deg}
                            x1={60 + Math.cos(rad) * 24}
                            y1={60 + Math.sin(rad) * 24}
                            x2={60 + Math.cos(rad) * 35}
                            y2={60 + Math.sin(rad) * 35}
                            stroke="#fda4af"
                            strokeWidth="3"
                          />
                        );
                      })}
                    </>
                  )}
                  {selectedMicrobe.id === 'fungi' && (
                    <>
                      <ellipse cx="52" cy="64" rx="22" ry="26" fill="#d97706" stroke="#fde68a" strokeWidth="2" />
                      <circle cx="76" cy="40" r="12" fill="#f59e0b" stroke="#fde68a" strokeWidth="2" />
                      <circle cx="48" cy="62" r="7" fill="#78350f" />
                    </>
                  )}
                  {selectedMicrobe.id === 'protozoa' && (
                    <>
                      <path
                        d="M32 52 C28 30 56 26 70 38 C92 36 96 66 80 82 C68 96 42 94 34 74 C22 68 24 58 32 52 Z"
                        fill="#7c3aed"
                        stroke="#c4b5fd"
                        strokeWidth="2.5"
                      />
                      <circle cx="58" cy="58" r="9" fill="#ddd6fe" />
                      <circle cx="74" cy="70" r="6" fill="#38bdf8" />
                    </>
                  )}
                  {selectedMicrobe.id === 'algae' && (
                    <>
                      <ellipse cx="60" cy="60" rx="24" ry="30" fill="#0284c7" stroke="#7dd3fc" strokeWidth="2" />
                      <path d="M46 44 Q60 66 74 44 Q60 80 46 76" fill="#22c55e" />
                      <path d="M55 30 Q42 14 28 22" stroke="#bae6fd" strokeWidth="2" fill="none" />
                      <path d="M65 30 Q78 14 92 22" stroke="#bae6fd" strokeWidth="2" fill="none" />
                    </>
                  )}
                </svg>
              </div>
              <div className="space-y-2.5 text-xs text-slate-300">
                <p>
                  <strong className="text-white">Cellular Structure: </strong>
                  {selectedMicrobe.structureNotes}
                </p>
                <p>
                  <strong className="text-emerald-400">Beneficial Roles: </strong>
                  {selectedMicrobe.beneficialRoles}
                </p>
                <p>
                  <strong className="text-rose-400">Diseases &amp; Immunity: </strong>
                  {selectedMicrobe.diseaseNotes}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: GENETICS & HEREDITY PUNNETT LAB */}
      {activeTab === 'genetics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Mendelian Genetics Cross Builder
            </h2>

            <div className="flex gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setCrossMode('monohybrid');
                  setParent1('Tt');
                  setParent2('Tt');
                }}
                className={`flex-1 py-2 rounded-lg cursor-pointer ${
                  crossMode === 'monohybrid' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs' : 'text-slate-500'
                }`}
              >
                Monohybrid (2×2)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCrossMode('dihybrid');
                  setParent1('RrYy');
                  setParent2('RrYy');
                }}
                className={`flex-1 py-2 rounded-lg cursor-pointer ${
                  crossMode === 'dihybrid' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs' : 'text-slate-500'
                }`}
              >
                Dihybrid (4×4)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 font-bold text-slate-600 dark:text-slate-300">
                <span>Parent 1 Genotype</span>
                <select
                  value={parent1}
                  onChange={(e) => setParent1(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-900 dark:text-white"
                >
                  {crossMode === 'monohybrid'
                    ? ['TT', 'Tt', 'tt'].map((g) => <option key={g} value={g}>{g}</option>)
                    : ['RRYY', 'RrYy', 'Rryy', 'rrYy', 'rryy'].map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>

              <label className="space-y-1 font-bold text-slate-600 dark:text-slate-300">
                <span>Parent 2 Genotype</span>
                <select
                  value={parent2}
                  onChange={(e) => setParent2(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-900 dark:text-white"
                >
                  {crossMode === 'monohybrid'
                    ? ['TT', 'Tt', 'tt'].map((g) => <option key={g} value={g}>{g}</option>)
                    : ['RRYY', 'RrYy', 'Rryy', 'rrYy', 'rryy'].map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <p className="font-extrabold text-slate-900 dark:text-white">
                Expected Phenotype Ratio
              </p>
              {punnettResult.phenotypeCounts.map((ph) => (
                <div key={ph.phenotype} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 tabular-nums">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{ph.phenotype}</span>
                  <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                    {ph.count}/{punnettResult.grid.flat().length} ({ph.pct}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Punnett Square Matrix ({punnettResult.gametes1.length}×{punnettResult.gametes2.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center font-mono text-xs tabular-nums">
                <thead>
                  <tr>
                    <th className="p-2.5 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500">
                      P1 \ P2
                    </th>
                    {punnettResult.gametes2.map((g2, idx) => (
                      <th
                        key={`${g2}-${idx}`}
                        className="p-2.5 border border-slate-200 dark:border-slate-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-extrabold"
                      >
                        {g2}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {punnettResult.grid.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <th className="p-2.5 border border-slate-200 dark:border-slate-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-extrabold">
                        {punnettResult.gametes1[rIdx]}
                      </th>
                      {row.map((cell, cIdx) => (
                        <td
                          key={`${rIdx}-${cIdx}`}
                          className="p-3 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-sm"
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap gap-3 pt-2 text-xs tabular-nums">
              {punnettResult.genotypeCounts.map((gt) => (
                <div key={gt.genotype} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">
                  <strong>{gt.genotype}</strong>: {gt.count} ({gt.pct}%)
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: PHOTOSYNTHESIS & CELLULAR RESPIRATION SIMULATIONS */}
      {activeTab === 'simulations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Photosynthesis Limiting Factor Simulator */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Photosynthesis Rate Simulator
              </h2>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Light Intensity</span>
                  <span className="tabular-nums font-mono">{lightPct}%</span>
                </div>
                <input type="range" min={0} max={100} value={lightPct} onChange={(e) => setLightPct(Number(e.target.value))} className="w-full accent-amber-500 cursor-pointer" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>CO₂ Concentration</span>
                  <span className="tabular-nums font-mono">{co2Ppm} ppm</span>
                </div>
                <input type="range" min={100} max={1200} step={20} value={co2Ppm} onChange={(e) => setCo2Ppm(Number(e.target.value))} className="w-full accent-sky-500 cursor-pointer" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Leaf Temperature</span>
                  <span className="tabular-nums font-mono">{tempC}°C</span>
                </div>
                <input type="range" min={5} max={50} value={tempC} onChange={(e) => setTempC(Number(e.target.value))} className="w-full accent-rose-500 cursor-pointer" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Soil Water Availability</span>
                  <span className="tabular-nums font-mono">{waterPct}%</span>
                </div>
                <input type="range" min={0} max={100} value={waterPct} onChange={(e) => setWaterPct(Number(e.target.value))} className="w-full accent-emerald-500 cursor-pointer" />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-2 tabular-nums">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Photo Rate</span>
                <p className="text-xl font-black text-slate-900 dark:text-white">{photoSim.ratePct}%</p>
              </div>
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60">
                <span className="text-[11px] font-bold text-sky-700 dark:text-sky-400">O₂ Bubbles/min</span>
                <p className="text-xl font-black text-slate-900 dark:text-white">{photoSim.oxygenBubblesPerMin}</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">Glucose mg/h</span>
                <p className="text-xl font-black text-slate-900 dark:text-white">{photoSim.glucoseMgPerHour}</p>
              </div>
            </div>

            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Status: <strong>{photoSim.statusLabel}</strong> · Limiting Factor: <strong>{photoSim.limitingFactor}</strong>
            </p>
          </div>

          {/* Cellular Respiration ATP Simulator */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Cellular Respiration &amp; ATP Yield Lab
              </h2>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                Aerobic (38 ATP) vs Anaerobic (2 ATP)
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Glucose Molecules Input</span>
                  <span className="tabular-nums font-mono">{glucoseUnits} C₆H₁₂O₆</span>
                </div>
                <input type="range" min={1} max={12} value={glucoseUnits} onChange={(e) => setGlucoseUnits(Number(e.target.value))} className="w-full accent-indigo-500 cursor-pointer" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Tissue O₂ Supply</span>
                  <span className="tabular-nums font-mono">{oxygenPct}%</span>
                </div>
                <input type="range" min={0} max={100} value={oxygenPct} onChange={(e) => setOxygenPct(Number(e.target.value))} className="w-full accent-sky-500 cursor-pointer" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Muscle Exercise Intensity</span>
                  <span className="tabular-nums font-mono">{exerciseLoadPct}%</span>
                </div>
                <input type="range" min={0} max={100} value={exerciseLoadPct} onChange={(e) => setExerciseLoadPct(Number(e.target.value))} className="w-full accent-rose-500 cursor-pointer" />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-2 tabular-nums">
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60">
                <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400">Total ATP</span>
                <p className="text-xl font-black text-slate-900 dark:text-white">{respSim.totalAtpMolecules}</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Aerobic Share</span>
                <p className="text-xl font-black text-slate-900 dark:text-white">{respSim.aerobicSharePct}%</p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60">
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400">Lactic Acid</span>
                <p className="text-xl font-black text-slate-900 dark:text-white">{respSim.lacticAcidUnits}</p>
              </div>
            </div>

            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Active Pathway: <strong>{respSim.pathwayLabel}</strong> · Yield: <strong>{respSim.atpPerGlucose} ATP / glucose</strong>
            </p>
          </div>
        </div>
      )}

      {/* TAB 7: LABELLED HUMAN ORGANS & VIRTUAL EXPERIMENTS */}
      {activeTab === 'organs_experiments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {ORGAN_DIAGRAMS.map((org) => {
                  const shortLabels: Record<OrganDiagramData['id'], string> = {
                    heart: 'Human Heart',
                    digestive: 'Digestive System',
                    lungs: 'Respiratory System',
                    brain: 'Human Brain',
                    nervous: 'Nervous System',
                    plant_cell: 'Plant Cell',
                    animal_cell: 'Animal Cell',
                    blood_cells: 'Blood Cells',
                    kidney: 'Nephron / Kidney',
                    eye: 'Human Eye',
                    leaf: 'Leaf Anatomy',
                  };
                  return (
                    <button
                      key={org.id}
                      type="button"
                      data-testid={`biolab-diagram-btn-${org.id}`}
                      onClick={() => {
                        setSelectedOrganId(org.id);
                        setSelectedHotspotId(org.hotspots[0].id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        activeOrganDiagram.id === org.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {shortLabels[org.id] || org.id}
                    </button>
                  );
                })}
              </div>

              <BioLab2DDiagram
                diagram={activeOrganDiagram}
                selectedHotspotId={activeHotspot.id}
                onSelectHotspot={(hid) => setSelectedHotspotId(hid)}
              />
            </div>

            {/* Virtual Biology Wet-Lab Experiments */}
            <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Virtual Biology Practicals
                </h2>
                <Eye className="w-4 h-4 text-emerald-500" />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {BIO_LAB_EXPERIMENTS.map((exp) => (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => {
                      setSelectedExpId(exp.id);
                      setExpStepIndex(0);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      activeExperiment.id === exp.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {exp.title.split('(')[0].trim()}
                  </button>
                ))}
              </div>

              <div className="space-y-3 text-xs">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {activeExperiment.title}
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  <strong>Aim:</strong> {activeExperiment.aim}
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  <strong>Materials:</strong> {activeExperiment.reagents.join(', ')}
                </p>

                <div className="space-y-1.5 pt-1">
                  {activeExperiment.steps.map((st, idx) => {
                    const done = idx <= expStepIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setExpStepIndex(idx)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          done
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-slate-900 dark:text-white'
                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-500'
                        }`}
                      >
                        <span className="font-bold mr-1.5">Step {idx + 1}:</span>
                        {st}
                      </button>
                    );
                  })}
                </div>

                {expStepIndex >= activeExperiment.steps.length - 1 && (
                  <div className="p-3.5 rounded-xl bg-emerald-600 text-white space-y-1">
                    <p className="font-extrabold">Observation: {activeExperiment.observation}</p>
                    <p className="text-emerald-100">Conclusion: {activeExperiment.conclusion}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: CHAPTER-WISE ICSE BIO QUIZ + LIVE AI BIOLOGY TUTOR */}
      {activeTab === 'quiz_tutor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Chapter-wise ICSE Quiz */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                ICSE Biology Mastery Quiz (XP Connected)
              </h2>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                {(['all', '8', '9', '10'] as const).map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => {
                      setQuizClassFilter(cls);
                      setQuizAnswers({});
                      setQuizSubmitted(false);
                    }}
                    className={`px-2.5 py-1 rounded cursor-pointer ${
                      quizClassFilter === cls
                        ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {cls === 'all' ? 'All Classes' : `Class ${cls}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {filteredQuizQuestions.map((q, qIdx) => {
                const chosen = quizAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      Class {q.classLevel} · {q.chapter}
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const isPicked = chosen === oIdx;
                        const isRight = oIdx === q.correctIndex;
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={quizSubmitted}
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                            className={`text-left px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              quizSubmitted
                                ? isRight
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                                  : isPicked
                                  ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                                : isPicked
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                            }`}
                          >
                            <span>{opt}</span>
                            {quizSubmitted && isRight && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                            {quizSubmitted && isPicked && !isRight && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                        <strong>Explanation:</strong> {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {!quizSubmitted ? (
                <button
                  type="button"
                  onClick={handleSubmitBioQuiz}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Submit &amp; Earn XP
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    Score: {quizScore.correct}/{quizScore.total} ({quizScore.pct}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuizAnswers({});
                      setQuizSubmitted(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Quiz</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Inline NEXORA Biology Intelligence Tutor */}
          <div
            data-testid="biolab-tutor-panel"
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col space-y-3 h-[560px]"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                <span>AI Biology Tutor</span>
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold">
                Offline Verified Active
              </span>
            </div>

            {tutorError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                {tutorError}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {[
                'Explain Plant Cell structure with diagram',
                'Explain cardiac cycle systole & diastole',
                'Difference between mitosis & meiosis',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={tutorLoading}
                  onClick={() => void askBioTutor(preset)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/70 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {tutorMessages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl text-xs leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-emerald-600 text-white ml-8 whitespace-pre-wrap'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 mr-4 space-y-2'
                  }`}
                >
                  {m.sender === 'user' ? (
                    m.text
                  ) : (
                    <>
                      <MathRenderer content={m.text} />
                      {m.svgDiagram && (
                        <div className="mt-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1">
                          {m.diagramTitle && (
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                              {m.diagramTitle}
                            </p>
                          )}
                          <div
                            className="w-full overflow-x-auto [&_svg]:max-w-full [&_svg]:h-auto"
                            dangerouslySetInnerHTML={{ __html: m.svgDiagram }}
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
              {tutorLoading && (
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs mr-8 animate-pulse">
                  Analyzing syllabus &amp; generating explanation...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void askBioTutor();
              }}
              className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
            >
              <input
                type="text"
                data-testid="biolab-tutor-input"
                disabled={tutorLoading}
                value={tutorInput}
                onChange={(e) => setTutorInput(e.target.value)}
                placeholder="Ask any ICSE Biology question or request a diagram..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-emerald-500 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                data-testid="biolab-tutor-send"
                disabled={tutorLoading || !tutorInput.trim()}
                className="p-2.5 min-w-[44px] min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Send biology question"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
