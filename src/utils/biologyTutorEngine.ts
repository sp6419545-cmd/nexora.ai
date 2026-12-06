export interface BiologyDiagramResult {
  id: string;
  title: string;
  caption: string;
  keyLabels: string[];
  svgMarkup: string;
}

export interface BiologyTutorReply {
  answer: string;
  diagram?: BiologyDiagramResult;
  topicMatched: string;
}

interface BioTopicEntry {
  id: string;
  keywords: string[];
  title: string;
  definition: string;
  mechanism: string[];
  keyPoints: string[];
  diagramBuilder?: () => BiologyDiagramResult;
}

function svgHeader(viewBox: string, title: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${title}" class="w-full h-auto rounded-xl bg-slate-950 border border-slate-800">`;
}

export function buildCellSvgDiagram(): BiologyDiagramResult {
  const svgMarkup = [
    svgHeader('0 0 640 360', 'Labelled Eukaryotic Plant Cell Diagram'),
    '<rect x="20" y="20" width="600" height="320" rx="28" fill="#064e3b" stroke="#34d399" stroke-width="5"/>',
    '<rect x="34" y="34" width="572" height="292" rx="20" fill="#0f172a" stroke="#6ee7b7" stroke-width="2" stroke-dasharray="6 4"/>',
    // Vacuole
    '<ellipse cx="220" cy="185" rx="120" ry="88" fill="#0284c7" fill-opacity="0.28" stroke="#38bdf8" stroke-width="2.5"/>',
    '<text x="220" y="185" text-anchor="middle" fill="#bae6fd" font-size="14" font-weight="bold">Large Central Vacuole</text>',
    '<text x="220" y="204" text-anchor="middle" fill="#7dd3fc" font-size="11">(Turgidity &amp; Cell Sap)</text>',
    // Nucleus
    '<circle cx="445" cy="135" r="56" fill="#4f46e5" fill-opacity="0.35" stroke="#a5b4fc" stroke-width="3"/>',
    '<circle cx="452" cy="132" r="18" fill="#818cf8" fill-opacity="0.7"/>',
    '<text x="445" y="102" text-anchor="middle" fill="#e0e7ff" font-size="13" font-weight="bold">Nucleus</text>',
    '<text x="452" y="136" text-anchor="middle" fill="#ffffff" font-size="10">Nucleolus</text>',
    // Chloroplast
    '<ellipse cx="425" cy="255" rx="52" ry="24" fill="#15803d" stroke="#4ade80" stroke-width="2"/>',
    '<line x1="395" y1="255" x2="455" y2="255" stroke="#86efac" stroke-width="2" stroke-dasharray="8 6"/>',
    '<text x="425" y="294" text-anchor="middle" fill="#86efac" font-size="12" font-weight="bold">Chloroplast (Photosynthesis)</text>',
    // Mitochondrion
    '<ellipse cx="145" cy="76" rx="48" ry="20" fill="#b45309" fill-opacity="0.5" stroke="#fbbf24" stroke-width="2"/>',
    '<path d="M108 76 Q125 65 140 76 T175 76" fill="none" stroke="#fde68a" stroke-width="2"/>',
    '<text x="245" y="80" fill="#fde68a" font-size="12" font-weight="bold">Mitochondrion (ATP)</text>',
    // Ribosomes
    '<circle cx="345" cy="80" r="4" fill="#f472b6"/><circle cx="358" cy="86" r="4" fill="#f472b6"/><circle cx="332" cy="90" r="4" fill="#f472b6"/>',
    '<text x="345" y="65" text-anchor="middle" fill="#f9a8d4" font-size="11">Ribosomes</text>',
    // Wall & membrane label
    '<text x="320" y="352" text-anchor="middle" fill="#6ee7b7" font-size="12" font-weight="bold">Outer Cellulose Cell Wall + Inner Plasma Membrane</text>',
    '</svg>',
  ].join('');
  return {
    id: 'cell',
    title: 'Plant Cell Ultrastructure (Labelled Diagram)',
    caption: 'Key eukaryotic plant cell organelles: Cell Wall, Plasma Membrane, Nucleus, Vacuole, Chloroplast, and Mitochondrion.',
    keyLabels: ['Cell Wall', 'Plasma Membrane', 'Nucleus', 'Large Vacuole', 'Chloroplast', 'Mitochondrion', 'Ribosomes'],
    svgMarkup,
  };
}

export function buildHeartSvgDiagram(): BiologyDiagramResult {
  const svgMarkup = [
    svgHeader('0 0 640 360', 'Human Heart 4-Chamber Double Circulation Diagram'),
    // Four chambers
    '<rect x="130" y="75" width="160" height="95" rx="14" fill="#1d4ed8" fill-opacity="0.4" stroke="#60a5fa" stroke-width="2.5"/>',
    '<rect x="130" y="180" width="160" height="120" rx="18" fill="#1e40af" fill-opacity="0.55" stroke="#3b82f6" stroke-width="2.5"/>',
    '<rect x="350" y="75" width="160" height="95" rx="14" fill="#b91c1c" fill-opacity="0.4" stroke="#f87171" stroke-width="2.5"/>',
    '<rect x="350" y="180" width="160" height="120" rx="18" fill="#991b1b" fill-opacity="0.55" stroke="#ef4444" stroke-width="3.5"/>',
    // Septum
    '<rect x="302" y="75" width="36" height="225" rx="8" fill="#475569"/>',
    '<text x="320" y="192" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="bold" transform="rotate(-90 320 192)">SEPTUM</text>',
    // Chamber labels
    '<text x="210" y="116" text-anchor="middle" fill="#bfdbfe" font-size="13" font-weight="bold">Right Atrium</text>',
    '<text x="210" y="136" text-anchor="middle" fill="#93c5fd" font-size="11">(Deoxygenated)</text>',
    '<text x="210" y="238" text-anchor="middle" fill="#dbeafe" font-size="13" font-weight="bold">Right Ventricle</text>',
    '<text x="210" y="256" text-anchor="middle" fill="#93c5fd" font-size="11">→ Lungs (Pulm. Artery)</text>',
    '<text x="430" y="116" text-anchor="middle" fill="#fecaca" font-size="13" font-weight="bold">Left Atrium</text>',
    '<text x="430" y="136" text-anchor="middle" fill="#fca5a5" font-size="11">(From Lungs)</text>',
    '<text x="430" y="238" text-anchor="middle" fill="#fee2e2" font-size="13" font-weight="bold">Left Ventricle</text>',
    '<text x="430" y="256" text-anchor="middle" fill="#fca5a5" font-size="11">→ Body (Aorta)</text>',
    // Valves
    '<rect x="190" y="166" width="40" height="16" rx="4" fill="#facc15"/>',
    '<text x="155" y="178" text-anchor="end" fill="#fde047" font-size="10" font-weight="bold">Tricuspid</text>',
    '<rect x="410" y="166" width="40" height="16" rx="4" fill="#facc15"/>',
    '<text x="485" y="178" fill="#fde047" font-size="10" font-weight="bold">Bicuspid (Mitral)</text>',
    // Vessels top
    '<text x="210" y="42" text-anchor="middle" fill="#60a5fa" font-size="12" font-weight="bold">↑ Vena Cava &amp; Pulmonary Artery</text>',
    '<text x="430" y="42" text-anchor="middle" fill="#f87171" font-size="12" font-weight="bold">↑ Pulmonary Vein &amp; Systemic Aorta</text>',
    '<text x="320" y="340" text-anchor="middle" fill="#cbd5e1" font-size="12" font-weight="bold">Blue = Deoxygenated Side | Red = Oxygenated Side (Double Circulation)</text>',
    '</svg>',
  ].join('');
  return {
    id: 'heart',
    title: 'Human Heart & Double Circulation (Labelled Schematic)',
    caption: 'Deoxygenated blood enters Right Atrium → Right Ventricle → Lungs. Oxygenated blood returns to Left Atrium → Left Ventricle → Aorta.',
    keyLabels: ['Right Atrium', 'Right Ventricle', 'Tricuspid Valve', 'Left Atrium', 'Left Ventricle', 'Bicuspid Valve', 'Septum', 'Aorta'],
    svgMarkup,
  };
}

export function buildNephronSvgDiagram(): BiologyDiagramResult {
  const svgMarkup = [
    svgHeader('0 0 640 360', 'Labelled Kidney Nephron Structure'),
    // Bowman's capsule & glomerulus
    '<circle cx="115" cy="120" r="46" fill="none" stroke="#facc15" stroke-width="5"/>',
    '<circle cx="115" cy="120" r="24" fill="#ef4444" fill-opacity="0.6" stroke="#fca5a5" stroke-width="2.5"/>',
    '<text x="115" y="56" text-anchor="middle" fill="#fde047" font-size="12" font-weight="bold">Bowman’s Capsule &amp; Glomerulus</text>',
    '<text x="115" y="185" text-anchor="middle" fill="#fca5a5" font-size="11">(Ultrafiltration)</text>',
    // PCT -> Loop of Henle -> DCT -> Collecting Duct
    '<path d="M161 120 Q205 85 245 120 Q275 150 275 260 Q275 305 320 305 Q365 305 365 215 Q365 120 420 120 Q465 120 495 140" fill="none" stroke="#38bdf8" stroke-width="8" stroke-linecap="round"/>',
    '<rect x="495" y="70" width="28" height="250" rx="8" fill="#10b981" fill-opacity="0.35" stroke="#34d399" stroke-width="3"/>',
    '<text x="235" y="92" text-anchor="middle" fill="#bae6fd" font-size="12" font-weight="bold">PCT (Selective Reabsorption)</text>',
    '<text x="320" y="334" text-anchor="middle" fill="#7dd3fc" font-size="12" font-weight="bold">Loop of Henle (Water &amp; NaCl Concentration)</text>',
    '<text x="425" y="96" text-anchor="middle" fill="#bae6fd" font-size="12" font-weight="bold">DCT (Tubular Secretion)</text>',
    '<text x="515" y="54" text-anchor="middle" fill="#6ee7b7" font-size="12" font-weight="bold">Collecting Duct</text>',
    '<text x="540" y="210" fill="#a7f3d0" font-size="11" font-weight="bold">ADH regulates</text>',
    '<text x="540" y="226" fill="#a7f3d0" font-size="11" font-weight="bold">H₂O reabsorption</text>',
    '</svg>',
  ].join('');
  return {
    id: 'nephron',
    title: 'Nephron — Functional Unit of the Kidney',
    caption: 'Urine formation proceeds via (1) Ultrafiltration in Glomerulus/Bowman’s capsule, (2) Selective Reabsorption in PCT/Loop of Henle, and (3) Tubular Secretion in DCT.',
    keyLabels: ['Glomerulus', "Bowman's Capsule", 'PCT', 'Loop of Henle', 'DCT', 'Collecting Duct'],
    svgMarkup,
  };
}

export function buildPhotosynthesisSvgDiagram(): BiologyDiagramResult {
  const svgMarkup = [
    svgHeader('0 0 640 360', 'Photosynthesis Chloroplast Diagram'),
    '<ellipse cx="320" cy="180" rx="250" ry="125" fill="#064e3b" stroke="#34d399" stroke-width="4"/>',
    '<rect x="145" y="120" width="140" height="120" rx="16" fill="#15803d" stroke="#86efac" stroke-width="2"/>',
    '<text x="215" y="155" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="bold">Thylakoids / Grana</text>',
    '<text x="215" y="176" text-anchor="middle" fill="#dcfce7" font-size="11">Light Reaction</text>',
    '<text x="215" y="196" text-anchor="middle" fill="#fde047" font-size="11">H₂O → O₂ + ATP + NADPH</text>',
    '<rect x="350" y="120" width="160" height="120" rx="16" fill="#0f766e" stroke="#5eead4" stroke-width="2"/>',
    '<text x="430" y="155" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="bold">Stroma (Calvin Cycle)</text>',
    '<text x="430" y="176" text-anchor="middle" fill="#ccfbf1" font-size="11">Light-Independent</text>',
    '<text x="430" y="196" text-anchor="middle" fill="#bae6fd" font-size="11">CO₂ → Glucose (C₆H₁₂O₆)</text>',
    '<line x1="285" y1="165" x2="350" y2="165" stroke="#fde047" stroke-width="3"/>',
    '<text x="317" y="156" text-anchor="middle" fill="#fde047" font-size="10" font-weight="bold">ATP, NADPH</text>',
    '<text x="110" y="42" fill="#fde047" font-size="13" font-weight="bold">☀ Sunlight + 6H₂O → O₂↑</text>',
    '<text x="320" y="340" text-anchor="middle" fill="#a7f3d0" font-size="13" font-weight="bold">Overall: 6CO₂ + 12H₂O —(Light, Chlorophyll)→ C₆H₁₂O₆ + 6O₂ + 6H₂O</text>',
    '</svg>',
  ].join('');
  return {
    id: 'photosynthesis',
    title: 'Photosynthesis Inside the Chloroplast',
    caption: 'Light reactions in Grana produce ATP, NADPH and release O₂ from water; Calvin cycle in Stroma fixes CO₂ into glucose.',
    keyLabels: ['Chloroplast', 'Thylakoid Grana', 'Stroma', 'Light Reaction', 'Calvin Cycle'],
    svgMarkup,
  };
}

export function buildReflexArcSvgDiagram(): BiologyDiagramResult {
  const svgMarkup = [
    svgHeader('0 0 640 320', 'Human Reflex Arc Pathway Diagram'),
    '<rect x="30" y="110" width="120" height="75" rx="14" fill="#7c2d12" stroke="#fb923c" stroke-width="2.5"/>',
    '<text x="90" y="144" text-anchor="middle" fill="#ffedd5" font-size="13" font-weight="bold">Receptor</text>',
    '<text x="90" y="164" text-anchor="middle" fill="#fed7aa" font-size="11">(Skin / Stimulus)</text>',
    '<circle cx="320" cy="148" r="78" fill="#312e81" stroke="#a5b4fc" stroke-width="3"/>',
    '<text x="320" y="138" text-anchor="middle" fill="#e0e7ff" font-size="13" font-weight="bold">Spinal Cord</text>',
    '<text x="320" y="158" text-anchor="middle" fill="#c7d2fe" font-size="11">(Relay / Association Neuron)</text>',
    '<rect x="490" y="110" width="120" height="75" rx="14" fill="#065f46" stroke="#34d399" stroke-width="2.5"/>',
    '<text x="550" y="144" text-anchor="middle" fill="#d1fae5" font-size="13" font-weight="bold">Effector</text>',
    '<text x="550" y="164" text-anchor="middle" fill="#a7f3d0" font-size="11">(Muscle Pulls Away)</text>',
    '<path d="M150 130 L244 130" stroke="#38bdf8" stroke-width="4" marker-end="url(#arrow)"/>',
    '<text x="197" y="116" text-anchor="middle" fill="#7dd3fc" font-size="11" font-weight="bold">Sensory Neuron →</text>',
    '<path d="M396 165 L490 165" stroke="#f472b6" stroke-width="4"/>',
    '<text x="443" y="190" text-anchor="middle" fill="#f9a8d4" font-size="11" font-weight="bold">Motor Neuron →</text>',
    '<text x="320" y="295" text-anchor="middle" fill="#cbd5e1" font-size="12" font-weight="bold">Pathway: Stimulus → Receptor → Sensory Neuron → Spinal Cord → Motor Neuron → Effector</text>',
    '</svg>',
  ].join('');
  return {
    id: 'reflex_arc',
    title: 'Reflex Arc Neural Pathway',
    caption: 'Automatic involuntary response bypassing conscious brain delay for rapid protection.',
    keyLabels: ['Receptor', 'Sensory Neuron', 'Spinal Cord (Relay Neuron)', 'Motor Neuron', 'Effector Muscle'],
    svgMarkup,
  };
}

export function buildFlowerSvgDiagram(): BiologyDiagramResult {
  const svgMarkup = [
    svgHeader('0 0 640 340', 'Structure of a Bisexual Angiosperm Flower'),
    '<ellipse cx="320" cy="240" rx="52" ry="60" fill="#15803d" stroke="#4ade80" stroke-width="3"/>',
    '<circle cx="320" cy="245" r="20" fill="#fef08a" stroke="#eab308" stroke-width="2"/>',
    '<text x="320" y="250" text-anchor="middle" fill="#713f12" font-size="11" font-weight="bold">Ovule</text>',
    '<text x="320" y="318" text-anchor="middle" fill="#86efac" font-size="12" font-weight="bold">Ovary (Ripens into Fruit) &amp; Ovules (Seeds)</text>',
    '<rect x="308" y="95" width="24" height="90" fill="#22c55e" stroke="#86efac" stroke-width="2"/>',
    '<ellipse cx="320" cy="88" rx="30" ry="14" fill="#facc15" stroke="#fde047" stroke-width="2"/>',
    '<text x="320" y="58" text-anchor="middle" fill="#fde047" font-size="12" font-weight="bold">Stigma → Style → Ovary (Carpel / Pistil)</text>',
    // Stamens
    '<line x1="210" y1="220" x2="210" y2="115" stroke="#fbbf24" stroke-width="4"/>',
    '<ellipse cx="210" cy="108" rx="22" ry="12" fill="#f97316"/>',
    '<text x="140" y="112" text-anchor="middle" fill="#fdba74" font-size="12" font-weight="bold">Anther (Pollen)</text>',
    '<text x="145" y="168" text-anchor="middle" fill="#fed7aa" font-size="11">Filament (Stamen)</text>',
    // Petal
    '<path d="M405 220 Q505 140 430 85 Q380 140 405 220" fill="#ec4899" fill-opacity="0.35" stroke="#f472b6" stroke-width="2.5"/>',
    '<text x="515" y="140" text-anchor="middle" fill="#f9a8d4" font-size="12" font-weight="bold">Petal (Corolla)</text>',
    '<text x="515" y="158" text-anchor="middle" fill="#fbcfe8" font-size="10">Attracts pollinators</text>',
    '</svg>',
  ].join('');
  return {
    id: 'flower',
    title: 'Longitudinal Section of a Typical Flower',
    caption: 'Male whorl (Androecium = Stamen: Anther + Filament) and Female whorl (Gynoecium = Carpel: Stigma, Style, Ovary).',
    keyLabels: ['Stigma', 'Style', 'Ovary', 'Ovule', 'Anther', 'Filament', 'Petal'],
    svgMarkup,
  };
}

const BIO_KNOWLEDGE_ENTRIES: BioTopicEntry[] = [
  {
    id: 'photosynthesis',
    keywords: ['photosynthesis', 'chloroplast', 'chlorophyll', 'calvin', 'light reaction', 'stroma', 'thylakoid', 'stomata'],
    title: 'Photosynthesis in Plants',
    definition: 'Photosynthesis is the anabolic process by which green plants containing chlorophyll synthesize glucose from CO₂ and H₂O using sunlight energy, releasing oxygen as a by-product.',
    mechanism: [
      'Light-dependent stage (Grana/Thylakoids): Chlorophyll absorbs photons, splits water (photolysis) into H⁺, e⁻, and O₂, forming ATP and NADPH.',
      'Light-independent stage (Stroma / Calvin Cycle): ATP and NADPH reduce CO₂ into glucose (C₆H₁₂O₆), later stored as starch.',
      'Equation: 6CO₂ + 12H₂O —(Light & Chlorophyll)→ C₆H₁₂O₆ + 6O₂↑ + 6H₂O.',
    ],
    keyPoints: [
      'Guard cells regulate stomatal opening via K⁺ ion uptake and turgidity changes.',
      'Limiting factors (Blackman’s Law): Light intensity, CO₂ concentration, temperature, and water.',
    ],
    diagramBuilder: buildPhotosynthesisSvgDiagram,
  },
  {
    id: 'heart',
    keywords: ['heart', 'cardiac', 'systole', 'diastole', 'ventricle', 'atrium', 'aorta', 'double circulation', 'pacemaker', 'sa node', 'valves'],
    title: 'Human Heart & Cardiac Cycle',
    definition: 'The human heart is a four-chambered muscular pump driving double circulation: pulmonary circulation (Heart ↔ Lungs) and systemic circulation (Heart ↔ Body).',
    mechanism: [
      'Atrial Systole (~0.1 s): SA node triggers both atria to contract, pushing blood through tricuspid (right) and bicuspid/mitral (left) valves.',
      'Ventricular Systole (~0.3 s): Ventricles contract; AV valves snap shut ("LUB" sound), opening semilunar valves to aorta & pulmonary artery.',
      'Joint Diastole (~0.4 s): Chambers relax; semilunar valves snap shut ("DUP" sound) preventing backflow.',
    ],
    keyPoints: [
      'Left ventricle has the thickest muscular wall because it pumps blood at high pressure to the entire body.',
      'SA node in the right atrium sets the natural cardiac rhythm (~72 beats/min).',
    ],
    diagramBuilder: buildHeartSvgDiagram,
  },
  {
    id: 'nephron',
    keywords: ['nephron', 'kidney', 'excretion', 'ultrafiltration', 'bowman', 'glomerulus', 'adh', 'vasopressin', 'urine', 'osmoregulation'],
    title: 'Nephron Structure & Urine Formation',
    definition: 'Nephrons are the microscopic structural and functional filtration units (~1 million per kidney) responsible for nitrogenous waste excretion and osmoregulation.',
    mechanism: [
      'Ultrafiltration: High blood pressure inside the glomerulus forces water, urea, glucose, and salts into Bowman’s capsule.',
      'Selective Reabsorption: Proximal convoluted tubule (PCT) reabsorbs 100% glucose/amino acids and most water; Loop of Henle concentrates salts.',
      'Tubular Secretion & Water Balance: Distal convoluted tubule secretes excess H⁺/K⁺; ADH increases collecting duct permeability to conserve water.',
    ],
    keyPoints: [
      'ADH (Antidiuretic Hormone) deficiency causes Diabetes insipidus (excess dilute urine).',
      'Normal filtrate excludes large plasma proteins and RBCs.',
    ],
    diagramBuilder: buildNephronSvgDiagram,
  },
  {
    id: 'cell',
    keywords: ['cell', 'organelle', 'mitochondria', 'mitochondrion', 'nucleus', 'ribosome', 'lysosome', 'golgi', 'endoplasmic', 'plant cell', 'animal cell'],
    title: 'Eukaryotic Cell Structure & Organelles',
    definition: 'The cell is the basic structural and functional unit of life. Eukaryotic cells possess membrane-bound organelles coordinated by a true nucleus.',
    mechanism: [
      'Nucleus: Houses chromosomal DNA and nucleolus; directs protein synthesis and cell division.',
      'Mitochondria: Double-membrane organelle performing aerobic respiration (Krebs cycle & oxidative phosphorylation) to produce ATP.',
      'Ribosomes & ER/Golgi: Ribosomes synthesize polypeptides; ER folds/transports them; Golgi modifies and packages secretions.',
    ],
    keyPoints: [
      'Plant cells possess a cellulose cell wall, chloroplasts, and a large central vacuole.',
      'Animal cells lack cell walls/plastids and possess centrosomes with centrioles for spindle formation.',
    ],
    diagramBuilder: buildCellSvgDiagram,
  },
  {
    id: 'nervous',
    keywords: ['neuron', 'reflex', 'reflex arc', 'brain', 'cerebellum', 'cerebrum', 'medulla', 'synapse', 'nervous system'],
    title: 'Nervous System & Reflex Action',
    definition: 'The nervous system coordinates rapid electrical communication via neurons. A reflex action is an immediate, involuntary response mediated primarily by the spinal cord.',
    mechanism: [
      'Reflex Arc Path: Stimulus → Receptor → Sensory (Afferent) Neuron → Spinal Cord Relay Neuron → Motor (Efferent) Neuron → Effector muscle/gland.',
      'Synaptic Transmission: Electrical impulse arriving at axon terminal triggers neurotransmitter release across the synaptic cleft.',
    ],
    keyPoints: [
      'Cerebrum governs intelligence, memory, and voluntary perception.',
      'Cerebellum coordinates posture & balance; Medulla oblongata controls breathing & heartbeat.',
    ],
    diagramBuilder: buildReflexArcSvgDiagram,
  },
  {
    id: 'mitosis_meiosis',
    keywords: ['mitosis', 'meiosis', 'cell division', 'chromosome', 'metaphase', 'anaphase', 'crossing over', 'prophase'],
    title: 'Mitosis vs Meiosis Cell Division',
    definition: 'Mitosis is equational division producing two genetically identical diploid daughter cells for growth and repair; Meiosis is reductional division producing four haploid gametes.',
    mechanism: [
      'Mitosis (1 division): Prophase → Metaphase (equatorial alignment) → Anaphase (sister chromatids separate) → Telophase & Cytokinesis.',
      'Meiosis I: Homologous chromosomes pair (synapsis) and undergo crossing over in Prophase I, halving chromosome number (2n → n).',
      'Meiosis II: Resembles mitosis, separating sister chromatids to yield 4 genetically distinct haploid cells.',
    ],
    keyPoints: [
      'Crossing over in Pachytene of Prophase I creates genetic recombination.',
      'Mitosis preserves chromosome number; Meiosis halves it to maintain constant species count after fertilization.',
    ],
    diagramBuilder: buildCellSvgDiagram,
  },
  {
    id: 'flower',
    keywords: ['flower', 'pollination', 'fertilization', 'stamen', 'carpel', 'pistil', 'ovary', 'ovule', 'stigma', 'anther'],
    title: 'Flower Structure & Plant Reproduction',
    definition: 'In angiosperms, the flower is the specialized reproductive shoot containing male stamens (androecium) and female carpels (gynoecium).',
    mechanism: [
      'Pollination transfers pollen grains from anther to stigma (self or cross-pollination).',
      'Pollen tube grows down the style into the ovule; double fertilization yields a diploid zygote (embryo) and triploid endosperm.',
      'After fertilization, the ovule turns into the seed and the ovary matures into the fruit.',
    ],
    keyPoints: [
      'Sepals protect the bud; Petals attract insect pollinators; Stamens produce pollen; Ovary houses ovules.',
    ],
    diagramBuilder: buildFlowerSvgDiagram,
  },
  {
    id: 'genetics',
    keywords: ['mendel', 'genetics', 'monohybrid', 'dihybrid', 'allele', 'genotype', 'phenotype', 'dna', 'dominance'],
    title: "Mendelian Genetics & DNA Structure",
    definition: "Mendel's laws describe how discrete alleles segregate and assort across generations, physically encoded on DNA double helices.",
    mechanism: [
      'Law of Dominance & Segregation: Heterozygote (Tt) expresses dominant phenotype; alleles separate cleanly during gamete formation (F₂ ratio 3:1 phenotype, 1:2:1 genotype).',
      'Law of Independent Assortment: Two unlinked traits assort independently producing 9:3:3:1 dihybrid F₂ ratio.',
      'DNA Pairing Rule: Adenine pairs with Thymine (2 H-bonds); Guanine pairs with Cytosine (3 H-bonds).',
    ],
    keyPoints: [
      'Sex determination in humans: XX = female, XY = male (determined by paternal sperm).',
    ],
  },
];

export function generateBiologySvgDiagram(topicPrompt: string): BiologyDiagramResult | null {
  const lower = (topicPrompt || '').toLowerCase();
  for (const entry of BIO_KNOWLEDGE_ENTRIES) {
    if (entry.diagramBuilder && entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.diagramBuilder();
    }
  }
  return null;
}

export function solveBiologyQuery(queryText: string): BiologyTutorReply | null {
  const q = (queryText || '').trim();
  if (!q) return null;
  const lower = q.toLowerCase();

  let bestEntry: BioTopicEntry | null = null;
  let bestHits = 0;

  for (const entry of BIO_KNOWLEDGE_ENTRIES) {
    let hits = 0;
    for (const kw of entry.keywords) {
      if (lower.includes(kw)) hits += kw.includes(' ') ? 3 : 2;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestEntry = entry;
    }
  }

  if (!bestEntry || bestHits === 0) return null;

  const diagram = bestEntry.diagramBuilder ? bestEntry.diagramBuilder() : undefined;
  const answer = [
    `**${bestEntry.title}**`,
    '',
    `**Definition:** ${bestEntry.definition}`,
    '',
    `**Key Process & Mechanism:**`,
    ...bestEntry.mechanism.map((step, i) => `${i + 1}. ${step}`),
    '',
    `**Exam Takeaways:**`,
    ...bestEntry.keyPoints.map((pt) => `• ${pt}`),
  ].join('\n');

  return {
    answer,
    diagram,
    topicMatched: bestEntry.title,
  };
}
