export interface PhotosynthesisParams {
  lightIntensityPct: number; // 0..100
  co2Ppm: number; // 100..1200
  temperatureC: number; // 5..45
  waterAvailabilityPct: number; // 0..100
}

export interface PhotosynthesisResult {
  ratePct: number;
  oxygenBubblesPerMin: number;
  glucoseMgPerHour: number;
  limitingFactor: 'Light' | 'CO2' | 'Temperature' | 'Water' | 'Optimal Balance';
  statusLabel: string;
}

export function simulatePhotosynthesis(params: PhotosynthesisParams): PhotosynthesisResult {
  const light = Math.max(0, Math.min(100, params.lightIntensityPct));
  const co2 = Math.max(50, Math.min(1500, params.co2Ppm));
  const temp = Math.max(0, Math.min(55, params.temperatureC));
  const water = Math.max(0, Math.min(100, params.waterAvailabilityPct));

  // Light saturation around 75%
  const lightFactor = Math.min(1, light / 75);
  // CO2 saturation around 850 ppm (ambient ~400 ppm yields ~0.59)
  const co2Factor = Math.min(1, Math.max(0, (co2 - 50) / 800));
  // Water & stomatal closure below 30%
  const waterFactor = water < 20 ? water / 40 : Math.min(1, water / 65);
  // Enzyme temperature bell curve: peak 25-33 C, denatures steeply above 38 C
  let tempFactor = 0;
  if (temp >= 5 && temp <= 28) {
    tempFactor = (temp - 5) / 23;
  } else if (temp > 28 && temp <= 35) {
    tempFactor = 1;
  } else if (temp > 35 && temp <= 48) {
    tempFactor = Math.max(0, 1 - (temp - 35) / 11);
  } else {
    tempFactor = 0;
  }

  // Blackman's Law of Limiting Factors (softened slightly for realism)
  const minFactor = Math.min(lightFactor, co2Factor, tempFactor, waterFactor);
  const avgOther = (lightFactor + co2Factor + tempFactor + waterFactor) / 4;
  const combined = minFactor <= 0.02 ? 0 : Math.min(1, minFactor * 0.85 + avgOther * 0.15 * minFactor);
  const ratePct = Math.round(combined * 100);
  const oxygenBubblesPerMin = Math.round(combined * 64);
  const glucoseMgPerHour = Math.round(combined * 420 * 10) / 10;

  let limitingFactor: PhotosynthesisResult['limitingFactor'] = 'Optimal Balance';
  if (minFactor < 0.88) {
    const candidates: Array<{ name: PhotosynthesisResult['limitingFactor']; val: number }> = [
      { name: 'Light', val: lightFactor },
      { name: 'CO2', val: co2Factor },
      { name: 'Temperature', val: tempFactor },
      { name: 'Water', val: waterFactor },
    ];
    candidates.sort((a, b) => a.val - b.val);
    limitingFactor = candidates[0].name;
  }

  let statusLabel = 'Steady Photosynthesis';
  if (temp > 40) {
    statusLabel = 'Enzyme Denaturation (High Heat)';
  } else if (ratePct === 0) {
    statusLabel = 'Halted (Critical Limiting Factor)';
  } else if (ratePct >= 85) {
    statusLabel = 'Peak Calvin Cycle Yield';
  } else if (water < 25) {
    statusLabel = 'Stomata Closed (Water Stress)';
  }

  return {
    ratePct,
    oxygenBubblesPerMin,
    glucoseMgPerHour,
    limitingFactor,
    statusLabel,
  };
}

export interface RespirationParams {
  glucoseUnits: number; // 1..10 molecules
  oxygenAvailablePct: number; // 0..100
  exerciseLoadPct: number; // 0..100
}

export interface RespirationResult {
  aerobicSharePct: number;
  anaerobicSharePct: number;
  atpPerGlucose: number;
  totalAtpMolecules: number;
  lacticAcidUnits: number;
  co2Units: number;
  pathwayLabel: 'Aerobic Respiration' | 'Mixed Aerobic + Anaerobic' | 'Anaerobic Fermentation';
}

export function simulateRespiration(params: RespirationParams): RespirationResult {
  const glucose = Math.max(1, Math.min(20, Math.round(params.glucoseUnits)));
  const oxygen = Math.max(0, Math.min(100, params.oxygenAvailablePct));
  const load = Math.max(0, Math.min(100, params.exerciseLoadPct));

  // Oxygen demand increases with exercise load; if oxygen supply >= demand ratio, high aerobic share
  const oxygenDemand = 25 + load * 0.7; // 25..95
  const aerobicRatio = oxygen <= 5 ? 0 : Math.min(1, oxygen / oxygenDemand);
  const aerobicSharePct = Math.round(aerobicRatio * 100);
  const anaerobicSharePct = 100 - aerobicSharePct;

  // 38 ATP per glucose aerobic, 2 ATP per glucose anaerobic
  const atpPerGlucose = Math.round((aerobicRatio * 38 + (1 - aerobicRatio) * 2) * 10) / 10;
  const totalAtpMolecules = Math.round(glucose * atpPerGlucose);
  const lacticAcidUnits = Math.round(glucose * (1 - aerobicRatio) * 2 * 10) / 10;
  const co2Units = Math.round(glucose * aerobicRatio * 6 * 10) / 10;

  let pathwayLabel: RespirationResult['pathwayLabel'] = 'Aerobic Respiration';
  if (aerobicSharePct <= 15) {
    pathwayLabel = 'Anaerobic Fermentation';
  } else if (aerobicSharePct < 80) {
    pathwayLabel = 'Mixed Aerobic + Anaerobic';
  }

  return {
    aerobicSharePct,
    anaerobicSharePct,
    atpPerGlucose,
    totalAtpMolecules,
    lacticAcidUnits,
    co2Units,
    pathwayLabel,
  };
}

export interface PunnettSquareResult {
  mode: 'monohybrid' | 'dihybrid';
  gametes1: string[];
  gametes2: string[];
  grid: string[][];
  genotypeCounts: Array<{ genotype: string; count: number; pct: number }>;
  phenotypeCounts: Array<{ phenotype: string; count: number; pct: number }>;
  dominantCount: number;
  recessiveCount: number;
}

function normalizeTwoCharAllele(a: string, b: string): string {
  // Put uppercase allele before lowercase for canonical genotype display (e.g. Tt)
  const isAUpper = a === a.toUpperCase() && a !== a.toLowerCase();
  const isBUpper = b === b.toUpperCase() && b !== b.toLowerCase();
  if (isAUpper && !isBUpper) return `${a}${b}`;
  if (!isAUpper && isBUpper) return `${b}${a}`;
  return [a, b].sort().join('');
}

function getDihybridGametes(genotype4: string): string[] {
  const g = genotype4.trim();
  const a1 = g[0] || 'R';
  const a2 = g[1] || 'r';
  const b1 = g[2] || 'Y';
  const b2 = g[3] || 'y';
  return [`${a1}${b1}`, `${a1}${b2}`, `${a2}${b1}`, `${a2}${b2}`];
}

export function calculatePunnettCross(
  parent1: string,
  parent2: string,
  dominantLabel = 'Dominant Phenotype',
  recessiveLabel = 'Recessive Phenotype'
): PunnettSquareResult {
  const p1 = parent1.trim().replace(/[^a-zA-Z]/g, '');
  const p2 = parent2.trim().replace(/[^a-zA-Z]/g, '');

  if (p1.length === 4 && p2.length === 4) {
    const gametes1 = getDihybridGametes(p1);
    const gametes2 = getDihybridGametes(p2);
    const genotypeMap = new Map<string, number>();
    const phenotypeMap = new Map<string, number>();
    const grid: string[][] = [];

    for (const g1 of gametes1) {
      const row: string[] = [];
      for (const g2 of gametes2) {
        const locus1 = normalizeTwoCharAllele(g1[0], g2[0]);
        const locus2 = normalizeTwoCharAllele(g1[1], g2[1]);
        const child = `${locus1}${locus2}`;
        row.push(child);
        genotypeMap.set(child, (genotypeMap.get(child) || 0) + 1);

        const dom1 = /[A-Z]/.test(locus1);
        const dom2 = /[A-Z]/.test(locus2);
        const pheno = `${dom1 ? 'Dom-1' : 'Rec-1'} · ${dom2 ? 'Dom-2' : 'Rec-2'}`;
        phenotypeMap.set(pheno, (phenotypeMap.get(pheno) || 0) + 1);
      }
      grid.push(row);
    }

    const total = 16;
    const genotypeCounts = Array.from(genotypeMap.entries())
      .map(([genotype, count]) => ({
        genotype,
        count,
        pct: Math.round((count / total) * 1000) / 10,
      }))
      .sort((a, b) => b.count - a.count);
    const phenotypeCounts = Array.from(phenotypeMap.entries())
      .map(([phenotype, count]) => ({
        phenotype,
        count,
        pct: Math.round((count / total) * 1000) / 10,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      mode: 'dihybrid',
      gametes1,
      gametes2,
      grid,
      genotypeCounts,
      phenotypeCounts,
      dominantCount: genotypeCounts
        .filter((g) => /[A-Z]/.test(g.genotype))
        .reduce((acc, g) => acc + g.count, 0),
      recessiveCount: genotypeCounts
        .filter((g) => !/[A-Z]/.test(g.genotype))
        .reduce((acc, g) => acc + g.count, 0),
    };
  }

  // Monohybrid default
  const a1 = p1[0] || 'T';
  const a2 = p1[1] || a1.toLowerCase();
  const b1 = p2[0] || 'T';
  const b2 = p2[1] || b1.toLowerCase();
  const gametes1 = [a1, a2];
  const gametes2 = [b1, b2];
  const genotypeMap = new Map<string, number>();
  const grid: string[][] = [];
  let dominantCount = 0;
  let recessiveCount = 0;

  for (const g1 of gametes1) {
    const row: string[] = [];
    for (const g2 of gametes2) {
      const child = normalizeTwoCharAllele(g1, g2);
      row.push(child);
      genotypeMap.set(child, (genotypeMap.get(child) || 0) + 1);
      if (/[A-Z]/.test(child)) {
        dominantCount += 1;
      } else {
        recessiveCount += 1;
      }
    }
    grid.push(row);
  }

  const total = 4;
  const genotypeCounts = Array.from(genotypeMap.entries()).map(([genotype, count]) => ({
    genotype,
    count,
    pct: Math.round((count / total) * 100),
  }));
  const phenotypeCounts = [
    { phenotype: dominantLabel, count: dominantCount, pct: Math.round((dominantCount / total) * 100) },
    { phenotype: recessiveLabel, count: recessiveCount, pct: Math.round((recessiveCount / total) * 100) },
  ].filter((p) => p.count > 0);

  return {
    mode: 'monohybrid',
    gametes1,
    gametes2,
    grid,
    genotypeCounts,
    phenotypeCounts,
    dominantCount,
    recessiveCount,
  };
}

export interface BioSystemInfo {
  id: string;
  name: string;
  organs: string[];
  primaryFunction: string;
  keyMechanism: string;
  icseNotes: string;
  colorHex: string;
  bodyZoneY: number;
}

export const HUMAN_BODY_SYSTEMS: BioSystemInfo[] = [
  {
    id: 'circulatory',
    name: 'Circulatory System',
    organs: ['Heart', 'Arteries (Aorta)', 'Veins (Vena Cava)', 'Capillaries', 'Blood (RBC, WBC, Platelets)'],
    primaryFunction: 'Transports oxygen, nutrients, hormones, and metabolic waste across every tissue.',
    keyMechanism: 'Double circulation: Pulmonary circuit oxygenates blood in lungs; Systemic circuit pumps O2-rich blood to body.',
    icseNotes: 'Human heart has 4 chambers preventing mixing of oxygenated and deoxygenated blood. SAN acts as natural pacemaker.',
    colorHex: '#e11d48',
    bodyZoneY: 34,
  },
  {
    id: 'respiratory',
    name: 'Respiratory System',
    organs: ['Nasal Cavity', 'Pharynx & Larynx', 'Trachea', 'Bronchi & Bronchioles', 'Alveoli (Lungs)', 'Diaphragm'],
    primaryFunction: 'Performs external gaseous exchange (O2 intake, CO2 removal) and supplies oxygen for ATP synthesis.',
    keyMechanism: 'During inhalation, diaphragm flattens and external intercostal muscles lift ribs, lowering thoracic pressure.',
    icseNotes: '300+ million moist thin-walled alveoli create a vast diffusion surface rich in capillaries.',
    colorHex: '#0284c7',
    bodyZoneY: 29,
  },
  {
    id: 'nervous',
    name: 'Nervous System',
    organs: ['Brain (Cerebrum, Cerebellum, Medulla)', 'Spinal Cord', 'Cranial & Spinal Nerves', 'Sensory Neurons'],
    primaryFunction: 'Coordinates voluntary movement, thought, memory, reflex arcs, and homeostatic reflexes.',
    keyMechanism: 'Electrochemical action potentials travel down myelinated axons and cross synapses via neurotransmitters.',
    icseNotes: 'Reflex arc: Receptor -> Sensory Neuron -> Spinal Cord Interneuron -> Motor Neuron -> Effector.',
    colorHex: '#7c3aed',
    bodyZoneY: 13,
  },
  {
    id: 'digestive',
    name: 'Digestive System',
    organs: ['Buccal Cavity (Amylase)', 'Oesophagus', 'Stomach (Pepsin + HCl)', 'Liver & Pancreas', 'Small Intestine (Villi)', 'Large Intestine'],
    primaryFunction: 'Breaks complex macromolecules into absorbable glucose, amino acids, fatty acids, and glycerol.',
    keyMechanism: 'Peristalsis moves bolus; bile emulsifies fats; intestinal villi maximize nutrient absorption into blood & lacteals.',
    icseNotes: 'Starch digestion starts in mouth via salivary amylase; complete absorption occurs in the ileum.',
    colorHex: '#d97706',
    bodyZoneY: 46,
  },
  {
    id: 'excretory',
    name: 'Excretory System',
    organs: ['Kidneys (~1M Nephrons each)', 'Ureters', 'Urinary Bladder', 'Urethra'],
    primaryFunction: 'Filters nitrogenous wastes (urea) and regulates water-salt balance (osmoregulation).',
    keyMechanism: 'Ultrafiltration in Bowman capsule -> Selective reabsorption in PCT/Henle loop -> Tubular secretion in DCT.',
    icseNotes: 'ADH hormone from posterior pituitary controls water permeability of collecting ducts.',
    colorHex: '#059669',
    bodyZoneY: 49,
  },
  {
    id: 'endocrine',
    name: 'Endocrine System',
    organs: ['Pituitary (Master Gland)', 'Thyroid (Thyroxine)', 'Pancreas (Islets)', 'Adrenal Glands', 'Gonads'],
    primaryFunction: 'Secretes chemical messengers (hormones) directly into blood for slow, sustained regulation.',
    keyMechanism: 'Negative feedback loops maintain blood glucose (Insulin/Glucagon) and metabolic rate (Thyroxine).',
    icseNotes: 'Adrenaline triggers fight-or-flight response: elevated heart rate, dilated pupils, glycogenolysis.',
    colorHex: '#db2777',
    bodyZoneY: 22,
  },
];

export interface CellOrganelle {
  id: string;
  name: string;
  presentIn: 'both' | 'animal' | 'plant';
  role: string;
  structure: string;
  colorHex: string;
}

export const CELL_ORGANELLES: CellOrganelle[] = [
  {
    id: 'nucleus',
    name: 'Nucleus',
    presentIn: 'both',
    role: 'Control center storing chromatin/DNA, regulating gene expression and cell division.',
    structure: 'Double nuclear membrane with nuclear pores enclosing nucleoplasm and dense nucleolus.',
    colorHex: '#6366f1',
  },
  {
    id: 'mitochondria',
    name: 'Mitochondria',
    presentIn: 'both',
    role: 'Site of aerobic cellular respiration (Krebs cycle & oxidative phosphorylation), generating ATP.',
    structure: 'Double membrane with folded inner cristae containing ATP synthase and mitochondrial DNA.',
    colorHex: '#f97316',
  },
  {
    id: 'chloroplast',
    name: 'Chloroplast',
    presentIn: 'plant',
    role: 'Captures solar photons via chlorophyll to synthesize glucose during photosynthesis.',
    structure: 'Double envelope with stacked thylakoids (grana) connected by stroma lamellae.',
    colorHex: '#16a34a',
  },
  {
    id: 'cell_wall',
    name: 'Cellulose Cell Wall',
    presentIn: 'plant',
    role: 'Provides rigid mechanical support, fixed shape, and prevents osmotic bursting.',
    structure: 'Non-living permeable layer composed of cross-linked cellulose microfibrils outside membrane.',
    colorHex: '#15803d',
  },
  {
    id: 'vacuole',
    name: 'Central Vacuole',
    presentIn: 'plant',
    role: 'Maintains cell turgidity, stores cell sap, mineral ions, anthocyanins, and wastes.',
    structure: 'Large membrane-bound sac surrounded by a selectively permeable tonoplast membrane.',
    colorHex: '#0ea5e9',
  },
  {
    id: 'er',
    name: 'Endoplasmic Reticulum (Rough & Smooth)',
    presentIn: 'both',
    role: 'Rough ER synthesizes and folds secretory proteins; Smooth ER synthesizes lipids and detoxifies.',
    structure: 'Interconnected flattened cisternae and tubular membranes continuous with the nuclear envelope.',
    colorHex: '#8b5cf6',
  },
  {
    id: 'golgi',
    name: 'Golgi Apparatus',
    presentIn: 'both',
    role: 'Modifies, sorts, packages proteins/lipids into secretory vesicles and forms lysosomes.',
    structure: 'Stack of curved membrane-bound cisternae with cis (receiving) and trans (shipping) faces.',
    colorHex: '#ec4899',
  },
  {
    id: 'centrosome',
    name: 'Centrosome & Centrioles',
    presentIn: 'animal',
    role: 'Organizes microtubules and forms spindle fibers during animal cell mitosis and meiosis.',
    structure: 'Pair of perpendicular barrel-shaped triplets (9+0 microtubule arrangement).',
    colorHex: '#eab308',
  },
  {
    id: 'lysosome',
    name: 'Lysosomes',
    presentIn: 'both',
    role: 'Digests worn-out organelles (autophagy) and engulfed pathogens using hydrolytic enzymes.',
    structure: 'Single-membrane spherical vesicles containing acidic digestive enzymes (often called suicide bags).',
    colorHex: '#ef4444',
  },
  {
    id: 'ribosome',
    name: 'Ribosomes (80S)',
    presentIn: 'both',
    role: 'Translates mRNA codons into polypeptide chains (protein synthesis factories).',
    structure: 'Non-membranous ribonucleoprotein complexes with large (60S) and small (40S) subunits.',
    colorHex: '#14b8a6',
  },
];

export interface MicrobeProfile {
  id: string;
  name: string;
  kingdom: string;
  sizeRange: string;
  exampleSpecies: string;
  structureNotes: string;
  beneficialRoles: string;
  diseaseNotes: string;
  accentHex: string;
}

export const MICROORGANISM_PROFILES: MicrobeProfile[] = [
  {
    id: 'bacteria',
    name: 'Bacteria (Prokaryote)',
    kingdom: 'Monera',
    sizeRange: '0.5 – 5.0 µm',
    exampleSpecies: 'Lactobacillus, Rhizobium, Vibrio cholerae',
    structureNotes: 'Unicellular, no membrane-bound nucleus (nucleoid DNA + plasmids), peptidoglycan cell wall, optional flagella.',
    beneficialRoles: 'Curd fermentation, nitrogen fixation in legume root nodules, antibiotic synthesis, gut vitamin K.',
    diseaseNotes: 'Tuberculosis, typhoid, cholera (treated with targeted antibiotics).',
    accentHex: '#059669',
  },
  {
    id: 'virus',
    name: 'Virus (Acellular)',
    kingdom: 'Borderline Living / Non-living',
    sizeRange: '20 – 300 nm',
    exampleSpecies: 'Bacteriophage T4, Influenza, SARS-CoV-2',
    structureNotes: 'DNA or RNA core enclosed in a protein capsid (some with lipid envelope & glycoprotein spikes). No ribosomes.',
    beneficialRoles: 'Phage therapy against resistant bacteria; gene-delivery vectors in biotechnology.',
    diseaseNotes: 'Obligate intracellular parasites causing influenza, measles, polio, dengue (prevented via vaccines).',
    accentHex: '#e11d48',
  },
  {
    id: 'fungi',
    name: 'Fungi (Yeast & Moulds)',
    kingdom: 'Fungi',
    sizeRange: '3 – 50 µm (hyphae multicellular)',
    exampleSpecies: 'Saccharomyces cerevisiae (Yeast), Penicillium',
    structureNotes: 'Eukaryotic chitin cell walls; lack chlorophyll (saprophytic/heterotrophic). Yeast reproduces by budding.',
    beneficialRoles: 'Bread & ethanol fermentation, Penicillin antibiotic discovery, organic decomposition.',
    diseaseNotes: 'Ringworm, candidiasis, wheat rust.',
    accentHex: '#d97706',
  },
  {
    id: 'protozoa',
    name: 'Protozoa',
    kingdom: 'Protista',
    sizeRange: '10 – 200 µm',
    exampleSpecies: 'Amoeba proteus, Paramecium, Plasmodium',
    structureNotes: 'Unicellular eukaryotic heterotrophs moving via pseudopodia, cilia, or flagella with contractile vacuoles.',
    beneficialRoles: 'Aquatic food chain primary consumers regulating bacterial blooms.',
    diseaseNotes: 'Malaria (Plasmodium via female Anopheles), Amoebic dysentery.',
    accentHex: '#7c3aed',
  },
  {
    id: 'algae',
    name: 'Microalgae',
    kingdom: 'Protista / Plantae',
    sizeRange: '5 – 100 µm',
    exampleSpecies: 'Chlamydomonas, Spirogyra, Diatoms',
    structureNotes: 'Photosynthetic eukaryotes possessing chlorophyll a/b and silica or cellulose walls.',
    beneficialRoles: 'Produces ~50% of Earth atmospheric oxygen, bio-fertilizers (Nostoc/Anabaena), omega-3 biofuel.',
    diseaseNotes: 'Rare harmful algal blooms (eutrophication oxygen depletion).',
    accentHex: '#0284c7',
  },
];

export interface OrganDiagramData {
  id:
    | 'heart'
    | 'digestive'
    | 'lungs'
    | 'brain'
    | 'nervous'
    | 'plant_cell'
    | 'animal_cell'
    | 'blood_cells'
    | 'kidney'
    | 'eye'
    | 'leaf';
  title: string;
  subtitle: string;
  category: 'human_system' | 'cellular' | 'organ';
  hotspots: Array<{
    id: string;
    label: string;
    x: number;
    y: number;
    description: string;
  }>;
}

export const ORGAN_DIAGRAMS: OrganDiagramData[] = [
  {
    id: 'heart',
    title: 'Human Heart (Longitudinal Section)',
    subtitle: 'Four-chambered muscular double pump with oxygenated & deoxygenated circuits',
    category: 'human_system',
    hotspots: [
      { id: 'ra', label: 'Right Atrium', x: 31, y: 37, description: 'Collects deoxygenated blood returning from body via superior and inferior vena cava; houses SAN pacemaker.' },
      { id: 'rv', label: 'Right Ventricle', x: 36, y: 63, description: 'Contracts to propel deoxygenated blood through the pulmonary semilunar valve into the pulmonary trunk.' },
      { id: 'la', label: 'Left Atrium', x: 69, y: 37, description: 'Receives oxygen-rich blood arriving from both lungs via four pulmonary veins.' },
      { id: 'lv', label: 'Left Ventricle', x: 65, y: 66, description: 'Thickest myocardial wall (~3x right ventricle); generates high systemic pressure into the aorta.' },
      { id: 'aorta', label: 'Aortic Arch', x: 56, y: 14, description: 'Largest elastic artery carrying oxygenated blood upward to head/arms and downward to trunk.' },
      { id: 'pulmonary', label: 'Pulmonary Artery', x: 43, y: 24, description: 'Only artery carrying deoxygenated blood in adults; branches to left and right lungs.' },
      { id: 'septum', label: 'Interventricular Septum', x: 50, y: 79, description: 'Muscular wall preventing mixing of oxygenated left-heart and deoxygenated right-heart blood.' },
    ],
  },
  {
    id: 'digestive',
    title: 'Human Digestive System',
    subtitle: 'Alimentary canal & accessory glands for enzymatic breakdown and absorption',
    category: 'human_system',
    hotspots: [
      { id: 'mouth', label: 'Buccal Cavity & Salivary Glands', x: 50, y: 11, description: 'Mechanical mastication plus salivary amylase (ptyalin) converting starch into maltose.' },
      { id: 'oesophagus', label: 'Oesophagus (Peristalsis)', x: 50, y: 27, description: 'Muscular food pipe pushing chewed bolus downward via rhythmic peristaltic waves.' },
      { id: 'liver', label: 'Liver & Gallbladder', x: 35, y: 42, description: 'Secretes alkaline bile stored in gallbladder to emulsify fats into tiny micelles; detoxifies portal blood.' },
      { id: 'stomach', label: 'Stomach (Gastric Juice)', x: 62, y: 45, description: 'Churns food with HCl (kills microbes, pH ~1.8) and pepsin enzyme to digest proteins into peptones.' },
      { id: 'pancreas', label: 'Pancreas', x: 56, y: 55, description: 'Releases trypsin, pancreatic amylase, and lipase into the duodenum while islets secrete insulin.' },
      { id: 'small_intestine', label: 'Small Intestine (Villi)', x: 50, y: 69, description: 'Coiled 6m tube completing digestion; finger-like villi & lacteals absorb glucose, amino acids & fatty acids.' },
      { id: 'large_intestine', label: 'Large Intestine (Colon)', x: 32, y: 76, description: 'Absorbs remaining water and electrolytes; compacts undigested fibre before egestion.' },
    ],
  },
  {
    id: 'lungs',
    title: 'Human Respiratory System',
    subtitle: 'Conducting airways, bronchial tree & alveolar gas exchange',
    category: 'human_system',
    hotspots: [
      { id: 'nasal', label: 'Nasal Cavity & Pharynx', x: 50, y: 11, description: 'Warms, moistens, and filters dust/pathogens using nasal hairs and ciliated mucous lining.' },
      { id: 'trachea', label: 'Trachea (C-Shaped Cartilage)', x: 50, y: 27, description: 'Windpipe kept open at all times by incomplete C-shaped hyaline cartilage rings.' },
      { id: 'bronchus', label: 'Bronchi & Bronchioles', x: 36, y: 43, description: 'Trachea bifurcates into left & right bronchi, branching into finer bronchioles inside pleural lungs.' },
      { id: 'alveoli', label: 'Alveoli (Air Sacs)', x: 70, y: 55, description: 'Single-cell-thick moist sacs surrounded by capillaries where O2 diffuses into blood and CO2 diffuses out.' },
      { id: 'diaphragm', label: 'Muscular Diaphragm', x: 50, y: 84, description: 'Contracts & flattens during inhalation to expand thoracic volume and lower intrapulmonary pressure.' },
    ],
  },
  {
    id: 'brain',
    title: 'Human Brain (Sagittal & Functional Regions)',
    subtitle: 'Central command center for cognition, motor coordination & vital reflexes',
    category: 'human_system',
    hotspots: [
      { id: 'cerebrum', label: 'Cerebrum (Cerebral Cortex)', x: 48, y: 26, description: 'Convoluted gyri/sulci; governs conscious thought, memory, intelligence, vision, speech & voluntary movement.' },
      { id: 'corpus', label: 'Corpus Callosum', x: 49, y: 40, description: 'Thick myelinated nerve tract bridging and synchronizing left and right cerebral hemispheres.' },
      { id: 'hypothalamus', label: 'Hypothalamus & Pituitary', x: 39, y: 55, description: 'Maintains body temperature, hunger, thirst & directs pituitary endocrine secretions.' },
      { id: 'cerebellum', label: 'Cerebellum ("Little Brain")', x: 70, y: 63, description: 'Foliated posterior lobe maintaining posture, equilibrium, and smooth muscular coordination.' },
      { id: 'medulla', label: 'Pons & Medulla Oblongata', x: 55, y: 78, description: 'Brainstem centers regulating involuntary heartbeat, breathing rate, blood pressure & swallowing.' },
    ],
  },
  {
    id: 'nervous',
    title: 'Human Nervous System & Neuron',
    subtitle: 'CNS command network and multipolar myelinated neuron transmission',
    category: 'human_system',
    hotspots: [
      { id: 'cns', label: 'Central Nervous System (Brain & Spinal Cord)', x: 24, y: 28, description: 'Integrates sensory input and coordinates rapid motor commands and spinal reflex arcs.' },
      { id: 'dendrites', label: 'Dendrites', x: 52, y: 31, description: 'Branched cytoplasmic projections receiving chemical signals from neighboring neurons.' },
      { id: 'cyton', label: 'Cell Body (Cyton / Soma)', x: 64, y: 40, description: 'Houses the prominent nucleus, Nissl granules, and organelles sustaining neuronal metabolism.' },
      { id: 'myelin', label: 'Axon & Myelin Sheath', x: 76, y: 58, description: 'Long insulated nerve fibre; Schwann-cell myelin speeds up saltatory impulse conduction.' },
      { id: 'synapse', label: 'Axon Terminals (Synapse)', x: 85, y: 77, description: 'Releases neurotransmitters across the synaptic cleft to stimulate the next neuron or effector muscle.' },
    ],
  },
  {
    id: 'plant_cell',
    title: 'Plant Cell (Eukaryotic Ultrastructure)',
    subtitle: 'Cellulose-walled photosynthetic cell with large central vacuole',
    category: 'cellular',
    hotspots: [
      { id: 'cell_wall', label: 'Cellulose Cell Wall', x: 14, y: 20, description: 'Rigid outer protective boundary made of cellulose microfibrils giving fixed polygonal shape.' },
      { id: 'vacuole', label: 'Central Vacuole (Tonoplast)', x: 40, y: 52, description: 'Large sap-filled chamber maintaining osmotic turgor pressure against the cell wall.' },
      { id: 'nucleus', label: 'Peripheral Nucleus & Nucleolus', x: 74, y: 36, description: 'Pushed aside by the central vacuole; stores chromosomal DNA and coordinates transcription.' },
      { id: 'chloroplast', label: 'Chloroplasts (Grana)', x: 28, y: 28, description: 'Double-membrane green plastids containing chlorophyll in stacked thylakoid grana.' },
      { id: 'mitochondria', label: 'Mitochondria', x: 68, y: 72, description: 'Generates cellular ATP through aerobic oxidation of synthesized sugars.' },
      { id: 'golgi', label: 'Golgi Dictyosomes & ER', x: 73, y: 56, description: 'Packages cell-wall polysaccharides and secretory proteins into transport vesicles.' },
    ],
  },
  {
    id: 'animal_cell',
    title: 'Animal Cell (Eukaryotic Ultrastructure)',
    subtitle: 'Flexible plasma-membrane cell with centrosome and dense organelles',
    category: 'cellular',
    hotspots: [
      { id: 'membrane', label: 'Plasma Membrane', x: 17, y: 45, description: 'Selectively permeable phospholipid bilayer enclosing cytoplasm without a rigid cell wall.' },
      { id: 'nucleus', label: 'Central Nucleus & Nucleolus', x: 50, y: 48, description: 'Double-pored nuclear envelope housing DNA chromatin and dense rRNA-making nucleolus.' },
      { id: 'mitochondria', label: 'Mitochondria', x: 29, y: 32, description: 'Powerhouse organelle with folded cristae producing high-energy ATP molecules.' },
      { id: 'er', label: 'Rough & Smooth ER', x: 64, y: 38, description: 'Ribosome-studded Rough ER folds proteins; Smooth ER synthesizes membrane lipids.' },
      { id: 'golgi', label: 'Golgi Apparatus', x: 68, y: 66, description: 'Modifies, sorts, and packages enzymes into vesicles and primary lysosomes.' },
      { id: 'centrosome', label: 'Centrosome & Centrioles', x: 35, y: 25, description: 'Paired microtubule cylinders unique to animal cells forming mitotic spindle fibres.' },
      { id: 'lysosome', label: 'Lysosomes', x: 33, y: 69, description: 'Hydrolytic enzyme sacs digesting aged organelles and engulfed foreign bacteria.' },
    ],
  },
  {
    id: 'blood_cells',
    title: 'Human Blood Cells & Plasma',
    subtitle: 'Formed cellular elements suspended in straw-coloured liquid plasma',
    category: 'cellular',
    hotspots: [
      { id: 'rbc', label: 'Erythrocytes (Red Blood Cells)', x: 27, y: 42, description: 'Biconcave enucleated discs packed with haemoglobin transporting O2 as oxyhaemoglobin.' },
      { id: 'neutrophil', label: 'Phagocytic WBC (Neutrophil)', x: 55, y: 30, description: 'Multi-lobed nucleus leucocyte that engulfs and destroys invading bacteria by phagocytosis.' },
      { id: 'lymphocyte', label: 'Lymphocyte (Antibody WBC)', x: 75, y: 44, description: 'Large round-nucleus WBC producing specific antibodies and mediating adaptive immunity.' },
      { id: 'platelets', label: 'Thrombocytes (Platelets)', x: 60, y: 73, description: 'Tiny cell fragments releasing thromboplastin to initiate fibrin blood clotting at wounds.' },
      { id: 'plasma', label: 'Blood Plasma Matrix', x: 34, y: 76, description: '90% water solution carrying glucose, amino acids, hormones, fibrinogen, and dissolved CO2.' },
    ],
  },
  {
    id: 'kidney',
    title: 'Nephron & Kidney Filtration',
    subtitle: 'Ultrafiltration and selective reabsorption unit',
    category: 'organ',
    hotspots: [
      { id: 'bowman', label: 'Bowman Capsule & Glomerulus', x: 28, y: 28, description: 'High-pressure capillary tuft filters water, glucose, salts, and urea into capsule.' },
      { id: 'pct', label: 'Proximal Convoluted Tubule', x: 46, y: 44, description: 'Reabsorbs 100% of glucose, amino acids, and ~65% of water & NaCl.' },
      { id: 'henle', label: 'Loop of Henle', x: 52, y: 74, description: 'Hairpin loop creating medullary osmotic gradient for water conservation.' },
      { id: 'collecting', label: 'Collecting Duct', x: 76, y: 52, description: 'Final water reabsorption regulated by ADH hormone; drains urine to renal pelvis.' },
    ],
  },
  {
    id: 'eye',
    title: 'Human Eye (Optical Section)',
    subtitle: 'Photoreceptor focusing apparatus',
    category: 'organ',
    hotspots: [
      { id: 'cornea', label: 'Cornea', x: 18, y: 50, description: 'Transparent anterior bulge providing primary refraction of incoming light rays.' },
      { id: 'lens', label: 'Crystalline Lens', x: 32, y: 50, description: 'Flexible biconvex protein lens adjusted by ciliary muscles for accommodation.' },
      { id: 'retina', label: 'Retina (Rods & Cones)', x: 78, y: 44, description: 'Light-sensitive neural layer: Rods for dim light, Cones for colour vision.' },
      { id: 'optic', label: 'Optic Nerve (Blind Spot)', x: 85, y: 62, description: 'Transmits action potentials to visual cortex; exit zone lacks photoreceptors.' },
    ],
  },
  {
    id: 'leaf',
    title: 'Leaf Cross-Section (Transverse)',
    subtitle: 'Solar factory optimized for gas exchange',
    category: 'organ',
    hotspots: [
      { id: 'cuticle', label: 'Waxy Cuticle & Upper Epidermis', x: 50, y: 15, description: 'Waterproof lipid layer minimizing cuticular transpiration loss while transmitting light.' },
      { id: 'palisade', label: 'Palisade Mesophyll', x: 48, y: 36, description: 'Tightly packed columnar cells packed with chloroplasts for maximal light capture.' },
      { id: 'vascular', label: 'Vascular Bundle (Xylem/Phloem)', x: 26, y: 58, description: 'Xylem delivers H2O & minerals upward; Phloem translocates sucrose bi-directionally.' },
      { id: 'stomata', label: 'Guard Cells & Stoma', x: 64, y: 84, description: 'Kidney-shaped guard cells regulate CO2 entry and transpirational water vapour exit.' },
    ],
  },
];

export interface BioExperiment {
  id: string;
  title: string;
  aim: string;
  reagents: string[];
  steps: string[];
  observation: string;
  conclusion: string;
}

export const BIO_LAB_EXPERIMENTS: BioExperiment[] = [
  {
    id: 'starch_iodine',
    title: 'Starch Test on Green Leaf (Photosynthesis)',
    aim: 'Demonstrate that chlorophyll and sunlight are essential for starch formation.',
    reagents: ['Potted geranium leaf (partially black-taped)', 'Boiling water', 'Ethanol (water bath)', 'Iodine solution'],
    steps: [
      'Destarch potted plant in darkness for 48 hours; cover half a leaf with black paper strip.',
      'Expose plant to bright sunlight for 5 hours, then detach the experimental leaf.',
      'Boil leaf in water for 2 min to kill cells, then heat in warm ethanol bath to extract chlorophyll.',
      'Rinse softened colourless leaf in warm water and flood with dilute iodine solution.',
    ],
    observation: 'The sunlight-exposed region turns deep blue-black; the covered region remains pale yellow-brown.',
    conclusion: 'Starch is synthesized only in regions exposed to light containing chlorophyll.',
  },
  {
    id: 'osmosis_potato',
    title: 'Potato Osmoscope Experiment',
    aim: 'Prove endosmosis across a living semi-permeable membrane.',
    reagents: ['Peeled raw potato cup', '25% concentrated sucrose solution', 'Petri dish with pure water', 'Indicator pin'],
    steps: [
      'Peel a fresh potato, flatten its base, and scoop a deep hollow cavity.',
      'Pour 25% sugar solution halfway into the cavity and mark initial meniscus with a pin.',
      'Stand the potato osmoscope inside a beaker containing pure distilled water.',
      'Leave undisturbed for 90 minutes and inspect solution height relative to the pin.',
    ],
    observation: 'The sugar solution level inside the potato cavity rises significantly above the marker pin.',
    conclusion: 'Water molecules move from higher water potential (beaker) to lower water potential (cavity) across living cell membranes by endosmosis.',
  },
  {
    id: 'hydrilla_oxygen',
    title: 'Oxygen Evolution in Hydrilla',
    aim: 'Verify that aquatic green plants evolve O2 gas during photosynthesis.',
    reagents: ['Fresh Hydrilla sprigs', 'Glass funnel & inverted test tube', 'Sodium bicarbonate pinch', 'Glowing splinter'],
    steps: [
      'Place submerged Hydrilla sprigs beneath an inverted glass funnel inside a water beaker.',
      'Invert a water-filled test tube over the funnel stem without trapping air.',
      'Add a pinch of NaHCO3 (CO2 source) and illuminate under bright light.',
      'Once gas displaces water at top of tube, test gas with a glowing wooden splinter.',
    ],
    observation: 'Continuous gas bubbles stream upward; the glowing splinter bursts back into bright flame.',
    conclusion: 'Oxygen is released as a direct byproduct of photolysis of water in light-dependent reactions.',
  },
  {
    id: 'potometer_transpiration',
    title: 'Ganong Potometer (Transpiration Rate)',
    aim: 'Measure rate of water uptake proportional to leaf transpiration under varying airflow.',
    reagents: ['Fresh leafy shoot cut underwater', 'Ganong capillary potometer', 'Coloured water & air bubble'],
    steps: [
      'Fix a freshly cut leafy twig airtight into the water-filled potometer reservoir.',
      'Introduce a single small air bubble into the graduated horizontal capillary tube.',
      'Record distance travelled by the bubble per minute in still air vs gentle fan breeze.',
      'Reset the bubble using the vertical water reservoir stopcock between trials.',
    ],
    observation: 'Air bubble migrates roughly 2.4x faster under moving breeze than in humid still air.',
    conclusion: 'Wind sweeps away the humid boundary layer around stomata, steeply increasing the transpiration pull.',
  },
];

export interface BioQuizQuestion {
  id: string;
  chapter: string;
  classLevel: '8' | '9' | '10';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const BIO_LAB_QUIZ_QUESTIONS: BioQuizQuestion[] = [
  {
    id: 'bq1',
    chapter: 'Cell & Organelles',
    classLevel: '9',
    question: 'Which membrane-bound organelle contains stacked thylakoids called grana for light-dependent photosynthesis?',
    options: ['Mitochondrion', 'Chloroplast', 'Golgi Apparatus', 'Lysosome'],
    correctIndex: 1,
    explanation: 'Chloroplasts house chlorophyll molecules inside stacked thylakoid discs (grana) where photolysis occurs.',
  },
  {
    id: 'bq2',
    chapter: 'Transport & Absorption',
    classLevel: '8',
    question: 'Upward movement of water and dissolved mineral salts from root hairs to leaves occurs mainly through:',
    options: ['Phloem sieve tubes', 'Xylem tracheids and vessels', 'Parenchyma cortex', 'Companion cells'],
    correctIndex: 1,
    explanation: 'Xylem vessels form continuous lignified tubes conducting water upward driven by transpiration pull.',
  },
  {
    id: 'bq3',
    chapter: 'Circulatory System',
    classLevel: '10',
    question: 'Which heart valve guards the opening between the left atrium and the left ventricle?',
    options: ['Tricuspid valve', 'Pulmonary semilunar valve', 'Bicuspid (Mitral) valve', 'Aortic semilunar valve'],
    correctIndex: 2,
    explanation: 'The bicuspid (mitral) valve ensures unidirectional flow of oxygenated blood from left atrium to left ventricle.',
  },
  {
    id: 'bq4',
    chapter: 'Genetics & Heredity',
    classLevel: '10',
    question: 'In a monohybrid cross between two heterozygous tall pea plants (Tt × Tt), what is the expected phenotypic ratio?',
    options: ['1 : 1', '1 : 2 : 1', '3 : 1', '9 : 3 : 3 : 1'],
    correctIndex: 2,
    explanation: 'Genotypes TT, Tt, and Tt show the dominant tall phenotype (3), while tt is dwarf (1), giving a 3:1 ratio.',
  },
  {
    id: 'bq5',
    chapter: 'Excretory System',
    classLevel: '10',
    question: 'Ultrafiltration of blood plasma into Bowman capsule takes place primarily because:',
    options: [
      'Efferent arteriole is wider than afferent arteriole',
      'Afferent arteriole is wider than efferent arteriole',
      'Collecting duct pumps urea actively',
      'ADH opens glomerular pores',
    ],
    correctIndex: 1,
    explanation: 'A wider afferent arteriole entering and narrower efferent arteriole leaving generates high hydrostatic pressure inside the glomerulus.',
  },
  {
    id: 'bq6',
    chapter: 'Respiration',
    classLevel: '9',
    question: 'During intense sprinting when muscle oxygen supply lags behind demand, glucose breaks down into:',
    options: ['Ethanol + CO2 + 38 ATP', 'Lactic acid + 2 ATP', 'Pyruvate + 36 ATP', 'Citric acid + O2'],
    correctIndex: 1,
    explanation: 'Skeletal muscles perform anaerobic lactic acid fermentation yielding 2 ATP per glucose molecule.',
  },
  {
    id: 'bq7',
    chapter: 'Microorganisms',
    classLevel: '8',
    question: 'Which symbiotic bacterium inside leguminous root nodules converts atmospheric nitrogen into usable nitrates?',
    options: ['Lactobacillus', 'Rhizobium', 'Penicillium', 'Streptococcus'],
    correctIndex: 1,
    explanation: 'Rhizobium fixes atmospheric N2 into ammonia/nitrates inside root nodules of peas and beans.',
  },
  {
    id: 'bq8',
    chapter: 'Nervous System & Sense Organs',
    classLevel: '10',
    question: 'Which structure adjusts the focal length of the eye lens so near and distant objects focus crisply on the retina?',
    options: ['Iris sphincter', 'Ciliary body & suspensory ligaments', 'Choroid layer', 'Fovea centralis'],
    correctIndex: 1,
    explanation: 'Contraction or relaxation of ciliary muscles alters tension on suspensory ligaments, changing lens curvature (accommodation).',
  },
];
