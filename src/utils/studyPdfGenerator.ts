import type { UserInventoryItem } from '../types';

export interface StudyMaterialDocumentBlueprint {
  title: string;
  subtitle: string;
  badge: string;
  sections: Array<{
    heading: string;
    items: string[];
  }>;
}

const STUDY_MATERIAL_BLUEPRINTS: Record<string, StudyMaterialDocumentBlueprint> = {
  premium_digital_notes: {
    title: 'NAXORA Premium Digital Notes',
    subtitle: 'Structured Board & Concept Mastery Pack',
    badge: 'PREMIUM DIGITAL NOTES',
    sections: [
      {
        heading: '1. Core Concept Pillars & Laws',
        items: [
          'Newton Laws of Motion: Inertia (F=0 => a=0), Momentum Rate (F = dp/dt = ma), Action-Reaction pairs.',
          'Work, Power & Energy: W = F*s*cos(theta), Kinetic Energy K = 1/2 m v^2, Potential Energy U = mgh.',
          'Refraction & Optics: Snell Law n1*sin(i) = n2*sin(r), Lens Equation 1/f = 1/v - 1/u, Power P = 100/f(cm).',
          'Current Electricity: Ohm Law V = IR, Series R_eq = R1 + R2, Parallel 1/R_eq = 1/R1 + 1/R2, Heat H = I^2*R*t.',
        ],
      },
      {
        heading: '2. High-Scoring Board Writing Tips',
        items: [
          'Always state the SI unit beside every final numerical result (N, J, W, Ohm, Dioptre).',
          'Draw clean ray diagrams with arrows indicating light propagation direction and normal lines.',
          'Highlight balanced chemical equations with physical state symbols (s), (l), (g), (aq).',
        ],
      },
      {
        heading: '3. Active Recall Checkpoint',
        items: [
          'Explain why mechanical advantage of a single movable pulley equals 2 under ideal frictionless conditions.',
          'Derive the relation between kinetic energy K and linear momentum p: K = p^2 / (2m).',
          'Compare ionic vs covalent bonding by melting point, electrical conductivity, and solubility in water.',
        ],
      },
    ],
  },
  revision_planner: {
    title: 'NAXORA Weekly Revision Planner',
    subtitle: 'High-Retention Spaced Repetition Timetable',
    badge: 'REVISION PLANNER',
    sections: [
      {
        heading: '1. Weekly Study Block Blueprint',
        items: [
          'Monday: Physics Concept Block (45m) + 15 Numerical Problems + 10m Formula Flash Recall.',
          'Tuesday: Chemistry Reactions & Periodic Trends (45m) + Balancing Drill + Error Log Update.',
          'Wednesday: Mathematics Problem Solving (60m) + Geometry Proofs + Timed Accuracy Sprint.',
          'Thursday: Biology Diagrams & Terminology (45m) + English Grammar / Comprehension Practice.',
          'Friday: Cumulative Mixed Revision (50m) + Weak-Topic Repair from Mistake Notebook.',
          'Saturday: Full Timed Chapter Test + Score Analysis + 20m Peer Concept Check.',
          'Sunday: Light Mind-Map Review + Planning Next Week Milestones.',
        ],
      },
      {
        heading: '2. Spaced Repetition Intervals (1 - 3 - 7 - 21 Rule)',
        items: [
          'Day 1: Learn topic deeply and build 1-page summary sheet immediately after class.',
          'Day 3: Re-solve 5 representative questions without looking at notes.',
          'Day 7: Complete 10-minute rapid formula & definition recall test.',
          'Day 21: Attempt board-level mixed questions to lock topic into long-term memory.',
        ],
      },
    ],
  },
  ssl_mind_maps: {
    title: 'NAXORA SSL Visual Mind Maps',
    subtitle: 'Central Concept Hub & Branching Revision Connections',
    badge: 'SSL MIND MAPS',
    sections: [
      {
        heading: 'Branch A: Mechanics -> Energy -> Machines',
        items: [
          'Central Hub: FORCE (F = ma) -> Branches: Torque (tau = F*d) | Pressure (P = F/A) | Momentum (p = mv).',
          'Energy Branch: Work (W = F*s) -> Mechanical Energy Conservation (K + U = const) -> Power (P = W/t).',
          'Machines Branch: Lever Classes I/II/III -> Pulley Systems -> Efficiency eta = (MA / VR) * 100%.',
        ],
      },
      {
        heading: 'Branch B: Matter -> Bonding -> Chemical Reactions',
        items: [
          'Central Hub: ATOMIC STRUCTURE -> Valence Electrons -> Periodic Group & Period Trends.',
          'Bonding Branch: Electrovalent (electron transfer) | Covalent (electron sharing) | Coordinate Bond.',
          'Reaction Branch: Acids, Bases & Salts -> pH Scale (0-14) -> Neutralization & Analytical Tests.',
        ],
      },
      {
        heading: 'Branch C: Algebra -> Geometry -> Trigonometry',
        items: [
          'Central Hub: EQUATIONS -> Linear & Quadratic Roots -> Discriminant D = b^2 - 4ac.',
          'Geometry Branch: Similarity Criteria (AA, SAS, SSS) -> Circle Theorems -> Mensuration Volumes.',
        ],
      },
    ],
  },
  premium_study_planner: {
    title: 'NAXORA Premium Academic Study Planner',
    subtitle: 'Monthly Goal Tracker, Habit Matrix & Pomodoro Log',
    badge: 'PREMIUM STUDY PLANNER',
    sections: [
      {
        heading: '1. Monthly Syllabus Mastery Grid',
        items: [
          'Track every chapter across 5 checkpoints: [ ] Read  [ ] Notes  [ ] Examples  [ ] PYQs  [ ] Tested.',
          'Set 3 Non-Negotiable Daily Targets each morning before opening digital devices.',
          'Target 85%+ accuracy on chapter tests before marking a chapter Mastered.',
        ],
      },
      {
        heading: '2. Deep-Focus Pomodoro Protocol (50 / 10)',
        items: [
          'Block 1 (50 min): Toughest subject first while mental energy is highest.',
          'Break (10 min): Hydrate, stretch, look away from screens (avoid social scrolling).',
          'Block 2 (50 min): Written practice + numerical derivations + mistake logging.',
          'Evening Wrap (15 min): Check NAXORA Study Analytics and prepare tomorrow task queue.',
        ],
      },
    ],
  },
  chapter_revision_notes: {
    title: 'NAXORA Chapter-wise Revision Notes',
    subtitle: 'Concise Exam-Day Chapter Summaries & Key Definitions',
    badge: 'CHAPTER REVISION NOTES',
    sections: [
      {
        heading: 'Chapter 1: Force, Work, Power & Energy',
        items: [
          'Moment of Force (Torque): Turning effect of force about a pivot; SI unit is N*m.',
          'Principle of Moments: Sum of anticlockwise moments equals sum of clockwise moments in equilibrium.',
          'Conservation of Mechanical Energy: For a freely falling body, K + U stays constant = mgh.',
        ],
      },
      {
        heading: 'Chapter 2: Light - Refraction & Lenses',
        items: [
          'Refractive Index mu = c / v = sin(i) / sin(r); increases as wavelength decreases (mu_violet > mu_red).',
          'Total Internal Reflection occurs when light travels denser -> rarer and angle i > critical angle i_c.',
          'Convex lens forms real/inverted images beyond F and virtual/magnified image within F.',
        ],
      },
      {
        heading: 'Chapter 3: Periodic Table & Chemical Bonding',
        items: [
          'Across a period (left -> right): Atomic size decreases, ionization potential & electronegativity increase.',
          'Down a group (top -> bottom): Number of shells increases, metallic character & atomic radius increase.',
        ],
      },
    ],
  },
  subject_mind_maps: {
    title: 'NAXORA Subject-wise Mind Maps Collection',
    subtitle: 'Physics, Chemistry & Mathematics Visual Link Sheets',
    badge: 'SUBJECT MIND MAPS',
    sections: [
      {
        heading: 'Physics Visual Map: Sound, Electricity & Magnetism',
        items: [
          'Sound Waves -> Longitudinal -> Echo (d = v*t/2) -> Resonance -> Loudness (Amplitude), Pitch (Frequency).',
          'Electricity -> Charge Q=ne -> Current I=Q/t -> Potential V=W/Q -> Resistance R=rho*L/A -> Power P=VI.',
          'Electromagnetism -> Right-Hand Thumb Rule -> Fleming Left-Hand (Motor) -> Right-Hand (Generator).',
        ],
      },
      {
        heading: 'Chemistry Visual Map: Mole Concept & Metallurgy',
        items: [
          '1 Mole = 6.022 x 10^23 particles = Molar Mass (g) = 22.4 L of ideal gas at STP.',
          'Empirical Formula -> Molecular Formula = (Empirical Formula)_n where n = Molecular Mass / Empirical Mass.',
        ],
      },
    ],
  },
  important_questions: {
    title: 'NAXORA Important Questions Collection',
    subtitle: 'High-Frequency Exam Questions with Stepwise Hints',
    badge: 'IMPORTANT QUESTIONS',
    sections: [
      {
        heading: 'Section A: High-Yield Physics Questions',
        items: [
          'Q1. A uniform meter rule pivots at 58 cm when a 20 gf weight hangs at 100 cm. Find the mass of the rule. [Ans: 105 gf]',
          'Q2. State two factors affecting the critical angle of a glass-air interface. [Wavelength of light & temperature]',
          'Q3. Three resistors 2 Ohm, 3 Ohm, and 6 Ohm are connected in parallel across 6V. Find total current. [Ans: 6 A]',
        ],
      },
      {
        heading: 'Section B: High-Yield Chemistry & Math Questions',
        items: [
          'Q4. Distinguish between dilute HCl and dilute H2SO4 using a single chemical reagent. [BaCl2 gives white ppt with H2SO4]',
          'Q5. Solve the quadratic equation 2x^2 - 7x + 3 = 0 using the quadratic formula. [Ans: x = 3 or x = 0.5]',
          'Q6. Find the sum of the first 20 terms of the AP: 3, 7, 11, 15, ... [Ans: S_20 = 820]',
        ],
      },
    ],
  },
  exam_prep_planner: {
    title: 'NAXORA 30-Day Exam Preparation Planner',
    subtitle: 'Final Countdown Schedule, Mock Strategy & Revision Milestones',
    badge: 'EXAM PREP PLANNER',
    sections: [
      {
        heading: 'Phase 1 (Days 1-14): High-Weightage Syllabus Closure',
        items: [
          'Complete 2 core chapters per day across Science and Mathematics with solved numericals.',
          'Maintain a dedicated Mistake & Formula Register for rapid last-week review.',
        ],
      },
      {
        heading: 'Phase 2 (Days 15-24): Full-Length Mock Papers & PYQs',
        items: [
          'Attempt 1 full timed 2-hour paper every alternate day under strict exam conditions.',
          'Spend 45 minutes reviewing every wrong or guessed answer immediately after scoring.',
        ],
      },
      {
        heading: 'Phase 3 (Days 25-30): Rapid Recall & Calm Confidence',
        items: [
          'Revise Formula Sheets, SSL Mind Maps, and Chapter Summaries only — avoid starting unfamiliar topics.',
          'Sleep 8 hours daily and keep hydration, stationery, and exam checklist ready.',
        ],
      },
    ],
  },
  formula_sheets: {
    title: 'NAXORA Master Formula Sheets',
    subtitle: 'All-in-One Physics, Chemistry & Mathematics Equation Reference',
    badge: 'FORMULA SHEETS',
    sections: [
      {
        heading: 'Physics Essential Equations',
        items: [
          'Kinematics: v = u + at | s = ut + 1/2 a t^2 | v^2 - u^2 = 2as',
          'Gravitation & Pressure: F = G*m1*m2 / r^2 | P = h*rho*g | Buoyant Force F_b = V*rho*g',
          'Calorimetry: Q = m*c*DeltaT | Latent Heat Q = m*L | Heat Lost = Heat Gained',
          'Electricity: V = IR | P = VI = I^2*R = V^2/R | Electrical Energy E = P*t (1 kWh = 3.6 x 10^6 J)',
        ],
      },
      {
        heading: 'Mathematics Essential Identities',
        items: [
          'Algebra: (a+b)^2 = a^2 + 2ab + b^2 | a^3 - b^3 = (a-b)(a^2 + ab + b^2)',
          'Quadratic Formula: x = (-b +/- sqrt(b^2 - 4ac)) / (2a)',
          'Trigonometry: sin^2(x) + cos^2(x) = 1 | 1 + tan^2(x) = sec^2(x) | 1 + cot^2(x) = cosec^2(x)',
          'Mensuration: Cylinder V = pi*r^2*h | Cone V = (1/3)*pi*r^2*h | Sphere V = (4/3)*pi*r^3',
        ],
      },
    ],
  },
  quick_revision_guides: {
    title: 'NAXORA Quick Revision Guide',
    subtitle: 'Last-Minute High-Impact Flashcards & Rapid Checklists',
    badge: 'QUICK REVISION GUIDE',
    sections: [
      {
        heading: '10-Minute Rapid Check: SI Units & Constants',
        items: [
          'Force: Newton (N) | Work/Energy: Joule (J) | Power: Watt (W) | Frequency: Hertz (Hz)',
          'Charge: Coulomb (C) | Current: Ampere (A) | Potential: Volt (V) | Resistance: Ohm',
          'Speed of light c = 3 x 10^8 m/s | Avogadro Number N_A = 6.022 x 10^23 mol^-1 | g = 9.8 m/s^2',
        ],
      },
      {
        heading: 'Exam-Hall Golden Rules',
        items: [
          'Read all choices carefully in MCQs and eliminate clearly impossible units/magnitudes first.',
          'Show substitution steps clearly in numericals to secure full stepwise credit.',
          'Reserve the final 10 minutes to verify signs, units, diagrams, and question numbering.',
        ],
      },
    ],
  },
};

function sanitizePdfAscii(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u00B2/g, '^2')
    .replace(/\u00B3/g, '^3')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00B1/g, '+/-')
    .replace(/\u0394/g, 'Delta')
    .replace(/\u03C0/g, 'pi')
    .replace(/\u03B8/g, 'theta')
    .replace(/\u03BC/g, 'mu')
    .replace(/\u03A9/g, 'Ohm')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfText(input: string): string {
  return sanitizePdfAscii(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = sanitizePdfAscii(text).split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!word) continue;
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export function resolveStudyMaterialBlueprint(
  item: Pick<UserInventoryItem, 'itemName' | 'itemDescription' | 'effectKey' | 'studyProductType'>
): StudyMaterialDocumentBlueprint {
  const key = (item.effectKey || '').toLowerCase();
  if (STUDY_MATERIAL_BLUEPRINTS[key]) {
    return STUDY_MATERIAL_BLUEPRINTS[key];
  }

  const aliasMap: Record<string, string> = {
    digital_planner: 'premium_study_planner',
    printable_planner: 'exam_prep_planner',
    premium_notes: 'premium_digital_notes',
    mind_maps: 'ssl_mind_maps',
  };
  if (aliasMap[key] && STUDY_MATERIAL_BLUEPRINTS[aliasMap[key]]) {
    return STUDY_MATERIAL_BLUEPRINTS[aliasMap[key]];
  }

  return {
    title: item.itemName || 'NAXORA Premium Study Material',
    subtitle: item.studyProductType || 'Verified Educational Resource',
    badge: (item.studyProductType || 'PREMIUM STUDY MATERIAL').toUpperCase(),
    sections: [
      {
        heading: '1. Study Resource Overview',
        items: [
          item.itemDescription || 'Official NAXORA premium digital study guide unlocked via XP Store.',
          'Review each section actively, highlight formulas, and log practice questions in NAXORA Quiz Lab.',
        ],
      },
      ...STUDY_MATERIAL_BLUEPRINTS.premium_digital_notes.sections.slice(0, 2),
    ],
  };
}

/**
 * Generates a real, standards-compliant PDF-1.4 document binary for built-in
 * Premium Study Materials so purchased digital notes, planners, mind maps,
 * and formula sheets always open and download as authentic `.pdf` files.
 */
export function buildStudyMaterialPdfBytes(params: {
  item: Pick<
    UserInventoryItem,
    | 'itemName'
    | 'itemDescription'
    | 'effectKey'
    | 'studyProductType'
    | 'classLevel'
    | 'subjectId'
    | 'chapterTopic'
    | 'purchasedAt'
  >;
  studentName: string;
}): Uint8Array {
  const { item, studentName } = params;
  const blueprint = resolveStudyMaterialBlueprint(item);
  const classLabel =
    item.classLevel && item.classLevel !== 'common'
      ? `Class ${item.classLevel} (ICSE)`
      : 'Common / All Classes';
  const subjectLabel =
    item.subjectId && item.subjectId !== 'general'
      ? item.subjectId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'All Core Subjects';
  const topicLabel = item.chapterTopic ? ` | Topic: ${item.chapterTopic}` : '';
  const dateLabel = item.purchasedAt
    ? new Date(item.purchasedAt).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const ops: string[] = [];

  // Header Banner Background (deep indigo-slate)
  ops.push('0.09 0.13 0.27 rg');
  ops.push('36 720 523 92 re f');

  // Accent bar on left of header
  ops.push('0.31 0.27 0.90 rg');
  ops.push('36 720 6 92 re f');

  // Header badge text
  ops.push('0.98 0.78 0.24 rg');
  ops.push(`BT /F2 9 Tf 54 792 Td (${escapePdfText(`NAXORA AI  |  ${blueprint.badge}`)}) Tj ET`);

  // Document Title
  ops.push('1 1 1 rg');
  const titleLines = wrapLines(item.itemName || blueprint.title, 48).slice(0, 2);
  let headerY = 770;
  for (const tLine of titleLines) {
    ops.push(`BT /F2 17 Tf 54 ${headerY} Td (${escapePdfText(tLine)}) Tj ET`);
    headerY -= 20;
  }

  // Subtitle / Meta Line inside header
  ops.push('0.80 0.85 0.96 rg');
  ops.push(
    `BT /F1 9.5 Tf 54 731 Td (${escapePdfText(
      `${classLabel}  |  ${subjectLabel}${topicLabel}`
    )}) Tj ET`
  );

  // Student License Strip
  ops.push('0.95 0.96 0.98 rg');
  ops.push('36 690 523 22 re f');
  ops.push('0.22 0.27 0.36 rg');
  ops.push(
    `BT /F1 8.5 Tf 48 698 Td (${escapePdfText(
      `Licensed for: ${studentName || 'NAXORA Scholar'}  |  Unlocked: ${dateLabel}  |  Permanent Inventory Access`
    )}) Tj ET`
  );

  let y = 666;
  const minY = 66;

  // Description intro
  if (item.itemDescription) {
    ops.push('0.25 0.31 0.42 rg');
    for (const line of wrapLines(item.itemDescription, 92)) {
      if (y < minY) break;
      ops.push(`BT /F1 10 Tf 42 ${y} Td (${escapePdfText(line)}) Tj ET`);
      y -= 14;
    }
    y -= 8;
  }

  // Sections
  for (const section of blueprint.sections) {
    if (y < minY + 36) break;

    // Section heading with subtle underline rule
    ops.push('0.18 0.23 0.56 rg');
    ops.push(`BT /F2 12 Tf 42 ${y} Td (${escapePdfText(section.heading)}) Tj ET`);
    y -= 6;
    ops.push('0.84 0.87 0.93 RG 0.7 w');
    ops.push(`42 ${y} m 553 ${y} l S`);
    y -= 15;

    ops.push('0.14 0.17 0.24 rg');
    for (const bullet of section.items) {
      const wrapped = wrapLines(bullet, 86);
      for (let i = 0; i < wrapped.length; i++) {
        if (y < minY) break;
        const prefix = i === 0 ? '-  ' : '   ';
        ops.push(`BT /F1 10 Tf 48 ${y} Td (${escapePdfText(`${prefix}${wrapped[i]}`)}) Tj ET`);
        y -= 14;
      }
      y -= 4;
    }
    y -= 10;
  }

  // Footer
  ops.push('0.84 0.87 0.93 RG 0.5 w');
  ops.push('36 46 m 559 46 l S');
  ops.push('0.45 0.50 0.58 rg');
  ops.push(
    `BT /F1 8.5 Tf 36 32 Td (${escapePdfText(
      'NAXORA AI Learning Platform  |  Protected Premium Study Material  |  For Personal Study Use'
    )}) Tj ET`
  );

  const contentStream = ops.join('\n') + '\n';
  const encoder = new TextEncoder();
  const streamByteLength = encoder.encode(contentStream).length;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLength} >>\nstream\n${contentStream}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }

  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(pdf);
}

export function buildStudyMaterialPdfBlob(params: {
  item: Pick<
    UserInventoryItem,
    | 'itemName'
    | 'itemDescription'
    | 'effectKey'
    | 'studyProductType'
    | 'classLevel'
    | 'subjectId'
    | 'chapterTopic'
    | 'purchasedAt'
  >;
  studentName: string;
}): Blob {
  const bytes = buildStudyMaterialPdfBytes(params);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export function buildStudyMaterialFileName(itemName: string, preferredName?: string): string {
  if (preferredName && preferredName.trim().length > 0) {
    return preferredName.trim();
  }
  const slug = (itemName || 'naxora_study_material')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${slug || 'naxora_study_material'}.pdf`;
}
