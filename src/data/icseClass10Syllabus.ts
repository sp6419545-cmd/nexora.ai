import { Chapter } from '../types';

/**
 * Official CISCE ICSE Class 10 Board Syllabus across all 10 subjects:
 * Physics, Chemistry, Biology, Mathematics, English Language, English Literature,
 * Hindi, Computer Science (Computer Applications), History & Civics, Geography.
 */
export const ICSE_CLASS_10_CHAPTERS: Chapter[] = [
  // ================= PHYSICS (CLASS 10 ICSE) =================
  {
    id: 'c10-phy-force-work',
    classLevel: '10',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Force, Work, Energy, Power & Machines',
    description: 'Principle of moments, centre of gravity, uniform circular motion, work-energy theorem, levers, pulleys & mechanical advantage.',
    summary:
      'Rotational equilibrium: sum of clockwise moments equals sum of anticlockwise moments. For an ideal machine, $\\text{MA} = \\text{VR}$ and efficiency $\\eta = \\text{MA}/\\text{VR} = 1$.',
    formulaSheet: [
      '\\tau = F \\times d \\quad (\\text{Clockwise} = \\text{Anticlockwise})',
      'W = Fs\\cos\\theta, \\quad K = \\frac{1}{2}mv^2, \\quad U = mgh',
      '\\eta = \\frac{\\text{MA}}{\\text{VR}} \\times 100\\%',
    ],
    topics: [
      {
        id: 'c10-phy-fw-1',
        title: 'Torque, Equilibrium, Work-Energy Theorem & Simple Machines',
        durationMinutes: 30,
        shortNotes: 'Block-and-tackle with $n$ pulleys has $\\text{VR} = n$. Centripetal force points toward the centre.',
        content:
          'Class I, II, and III levers differ by fulcrum/load/effort position: Class II always has $\\text{MA} > 1$ (force multiplier), whereas Class III always has $\\text{MA} < 1$ (speed multiplier).',
      },
    ],
  },
  {
    id: 'c10-phy-light-lens',
    classLevel: '10',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Refraction of Light, Lenses & Electromagnetic Spectrum',
    description: 'Snell’s law, refractive index, real/apparent depth, total internal reflection, thin lens formula, lens power & EM spectrum.',
    summary:
      'Snell’s law: $\\frac{\\sin i}{\\sin r} = \\mu$. Thin lens equation: $\\frac{1}{v} - \\frac{1}{u} = \\frac{1}{f}$, linear magnification $m = \\frac{v}{u}$, Power $P = \\frac{1}{f(\\text{m})}$ in Dioptres.',
    formulaSheet: [
      '\\mu = \\frac{\\sin i}{\\sin r} = \\frac{c}{v} = \\frac{\\text{Real Depth}}{\\text{Apparent Depth}}',
      '\\sin i_c = \\frac{1}{\\mu}',
      '\\frac{1}{v} - \\frac{1}{u} = \\frac{1}{f}, \\quad P = \\frac{1}{f(\\text{m})}',
    ],
    topics: [
      {
        id: 'c10-phy-ll-1',
        title: 'Refraction, Total Internal Reflection (TIR) & Thin Lenses',
        durationMinutes: 30,
        shortNotes: 'TIR occurs only when light goes from denser to rarer medium with $i > i_c$.',
        content:
          'A convex lens forms a virtual magnified erect image only when object is within $F$; a concave lens always forms a virtual, erect, diminished image.',
      },
    ],
    solvedExamples: [
      {
        problem: 'A convex lens has a focal length of $+25\\text{ cm}$. Calculate its optical power in Dioptres.',
        solution: '$f = 0.25\\text{ m} \\implies P = \\frac{1}{0.25} = +4\\text{ D}$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c10-phy-sound-elec-calorimetry',
    classLevel: '10',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Sound, Current Electricity, Household Circuits, Electromagnetism, Calorimetry & Radioactivity',
    description: 'Echoes, resonance, Ohm’s law, series/parallel resistors, fuse/MCB, Fleming’s rules, specific heat capacity, alpha/beta/gamma decay.',
    summary:
      'Minimum distance for distinct echo in air is $17\\text{ m}$. Ohm’s law $V = IR$; heat dissipated $H = I^2Rt$. Principle of Calorimetry: Heat lost = Heat gained ($Q = mc\\Delta T$). Nuclear decay conserves mass number $A$ and atomic number $Z$.',
    formulaSheet: [
      'd = \\frac{vt}{2}, \\quad V = IR, \\quad P = VI = I^2R = \\frac{V^2}{R}',
      'Q = mc\\Delta T, \\quad Q = mL',
      '_Z^A X \\xrightarrow{\\alpha} {}_{Z-2}^{A-4}Y + {}_2^4\\text{He}',
    ],
    topics: [
      {
        id: 'c10-phy-se-1',
        title: 'Current Electricity, Domestic Wiring, Motors & Transformers',
        durationMinutes: 30,
        shortNotes: 'Fuse wire has low melting point and high resistivity (Sn-Pb alloy), always on the live wire.',
        content:
          'Covers EMF vs terminal voltage ($V = \\mathcal{E} - Ir$), colour coding (Brown = Live, Light Blue = Neutral, Green/Yellow = Earth), Fleming’s Left & Right Hand Rules, and Lenz’s law.',
      },
      {
        id: 'c10-phy-se-2',
        title: 'Calorimetry, Latent Heat & Modern Radioactivity',
        durationMinutes: 25,
        shortNotes: 'High specific heat of water ($4200\\text{ J kg}^{-1}\\text{ K}^{-1}$) makes it ideal for cooling radiators.',
        content:
          'Beta emission increases atomic number $Z$ by $1$ ($n \\to p + e^- + \\bar{\\nu}$); gamma rays carry zero mass and zero charge.',
      },
    ],
  },

  // ================= CHEMISTRY (CLASS 10 ICSE) =================
  {
    id: 'c10-chem-periodic-bonding',
    classLevel: '10',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Periodic Properties, Chemical Bonding & Acids, Bases and Salts',
    description: 'Periodic trends (atomic size, IE, EA, EN), coordinate bonding, pH scale, strong/weak electrolytes, and salt preparation.',
    summary:
      'Across a period left to right: atomic size decreases while ionization potential, electron affinity, and electronegativity increase. Hydronium ion $\\text{H}_3\\text{O}^+$ and Ammonium ion $\\text{NH}_4^+$ contain coordinate covalent bonds.',
    topics: [
      {
        id: 'c10-chem-pb-1',
        title: 'Periodic Trends, Ionic/Covalent/Coordinate Bonds & Salts',
        durationMinutes: 30,
        shortNotes: 'Halogens have highest electron affinity (Cl > F); Alkali metals have lowest ionization energy.',
        content:
          'Explains amphoteric oxides ($\text{ZnO}, \\text{Al}_2\\text{O}_3, \\text{PbO}$), neutralisation, titration, and lab preparation of insoluble and soluble salts.',
      },
    ],
  },
  {
    id: 'c10-chem-mole-electrolysis',
    classLevel: '10',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Analytical Chemistry, Mole Concept, Stoichiometry, Electrolysis & Metallurgy',
    description: 'Action of NaOH/NH4OH on cations, Gay-Lussac’s law, empirical/molecular formula, electroplating, Bayer’s & Hall-Héroult process.',
    summary:
      '1 mole occupies $22.4\\text{ L}$ at STP. Molecular formula $= n \\times \\text{Empirical formula}$. In electrolysis, cations migrate to cathode (reduction) and anions to anode (oxidation).',
    formulaSheet: [
      'n = \\frac{\\text{Given Mass}}{\\text{Molar Mass}} = \\frac{\\text{Volume at STP (L)}}{22.4}',
      '\\text{Molecular Mass} = 2 \\times \\text{Vapour Density}',
    ],
    topics: [
      {
        id: 'c10-chem-me-1',
        title: 'Mole Calculations, Preferential Discharge & Aluminium Extraction',
        durationMinutes: 30,
        shortNotes: 'Cryolite ($\text{Na}_3\\text{AlF}_6$) lowers fusion temperature of alumina from $2050^\\circ\\text{C}$ to $950^\\circ\\text{C}$ and boosts conductivity.',
        content:
          'Covers identification of $\\text{Ca}^{2+}, \\text{Fe}^{2+}, \\text{Fe}^{3+}, \\text{Cu}^{2+}, \\text{Zn}^{2+}, \\text{Pb}^{2+}$ precipitates with $\\text{NaOH}$ and $\\text{NH}_4\\text{OH}$, and electrorefining of copper.',
      },
    ],
  },
  {
    id: 'c10-chem-compounds-organic',
    classLevel: '10',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Study of Compounds (HCl, NH₃, HNO₃, H₂SO₄) & Organic Chemistry',
    description: 'Fountain experiment, Haber’s process, Ostwald’s process, Contact process, IUPAC nomenclature, alkanes, alkenes, alkynes, alcohols & carboxylic acids.',
    summary:
      'Haber process: $\\text{N}_2 + 3\\text{H}_2 \\rightleftharpoons 2\\text{NH}_3$ (Fe catalyst, $450\\text{–}500^\\circ\\text{C}$). Contact process uses $\\text{V}_2\\text{O}_5$ for $\\text{SO}_3$. Organic homologous series differ by $-\\text{CH}_2-$ ($14\\text{ u}$).',
    formulaSheet: [
      '\\text{Alkanes: } C_nH_{2n+2}, \\quad \\text{Alkenes: } C_nH_{2n}, \\quad \\text{Alkynes: } C_nH_{2n-2}',
    ],
    topics: [
      {
        id: 'c10-chem-co-1',
        title: 'Industrial Chemistry (Haber, Ostwald, Contact) & IUPAC Hydrocarbons',
        durationMinutes: 30,
        shortNotes: 'Conc. H₂SO₄ acts as a dehydrating agent charring cane sugar; ethene decolorizes bromine water.',
        content:
          'Covers lab preparation and tests for HCl, Ammonia, Nitric acid (brown ring test), Sulphuric acid, plus substitution vs addition reactions and esterification.',
      },
    ],
  },

  // ================= BIOLOGY (CLASS 10 ICSE) =================
  {
    id: 'c10-bio-cell-genetics-plant',
    classLevel: '10',
    subjectId: 'biology',
    board: 'ICSE',
    title: 'Cell Division, Genetics, Absorption by Roots, Transpiration & Photosynthesis',
    description: 'Mitosis vs meiosis, Mendel’s monohybrid/dihybrid crosses, turgidity, plasmolysis, potometer, light & dark photosynthesis reactions, plant hormones.',
    summary:
      'Mitosis produces 2 identical diploid daughter cells for growth; meiosis produces 4 haploid gametes. Photosynthesis splits water in grana and reduces $\\text{CO}_2$ in stroma.',
    topics: [
      {
        id: 'c10-bio-cgp-1',
        title: 'Cell Cycle, Mendelian Inheritance & Plant Physiology',
        durationMinutes: 30,
        shortNotes: 'Mendel’s F₂ monohybrid phenotypic ratio is $3:1$; genotypic ratio is $1:2:1$. Auxins govern phototropism.',
        content:
          'Covers chromosome structure (DNA + histones), sex determination (XX/XY), sex-linked disorders (haemophilia, colour blindness), guttation vs transpiration, and chemical coordination in plants.',
      },
    ],
  },
  {
    id: 'c10-bio-human-systems',
    classLevel: '10',
    subjectId: 'biology',
    board: 'ICSE',
    title: 'Circulatory, Excretory, Nervous, Endocrine & Reproductive Systems',
    description: 'Heart valves & cardiac cycle, nephron & ultrafiltration, brain & eye/ear sense organs, hormonal disorders, human reproduction & population.',
    summary:
      'Blood flows RA → RV → lungs → LA → LV → aorta. Nephron carries out ultrafiltration in Bowman’s capsule and selective reabsorption in PCT/loop of Henle. Myopia is corrected by concave lens; hypermetropia by convex lens.',
    topics: [
      {
        id: 'c10-bio-hs-1',
        title: 'Heart, Nephron, Reflex Arc, Eye-Ear Defects & Hormones',
        durationMinutes: 30,
        shortNotes: 'Semicircular canals balance dynamic equilibrium; organ of Corti in cochlea enables hearing.',
        content:
          'Includes blood clotting cascade, ADH/insulin/thyroxine deficiency & hypersecretion disorders, human male/female gametes, placenta, and environmental pollution.',
      },
    ],
  },

  // ================= MATHEMATICS (CLASS 10 ICSE) =================
  {
    id: 'c10-math-commercial-algebra',
    classLevel: '10',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'GST, Banking, Shares & Dividends, Linear Inequations & Quadratic Equations',
    description: 'CGST/SGST/IGST, Recurring Deposit interest, market vs nominal value of shares, linear inequations, discriminant, remainder/factor theorems.',
    summary:
      'RD Interest $I = P \\cdot \\frac{n(n+1)}{2 \\times 12} \\cdot \\frac{r}{100}$. Quadratic Formula: $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$. Roots are real if $D \\ge 0$.',
    formulaSheet: [
      'I = P \\cdot \\frac{n(n+1)}{24} \\cdot \\frac{r}{100}, \\quad MV = P\\cdot n + I',
      'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
    ],
    topics: [
      {
        id: 'c10-math-ca-1',
        title: 'Commercial Arithmetic, Matrices, AP/GP & Quadratic Equations',
        durationMinutes: 30,
        shortNotes: 'AP nth term $T_n = a + (n-1)d$; GP nth term $T_n = a r^{n-1}$.',
        content:
          'Covers matrix multiplication ($AB \\ne BA$ in general), componendo-dividendo in proportion, remainder/factor theorems, and quadratic word problems.',
      },
    ],
  },
  {
    id: 'c10-math-coord-geometry',
    classLevel: '10',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Coordinate Geometry, Similarity, Circles, Loci & Mensuration',
    description: 'Section & midpoint formulae, slope of straight line, BPT/similarity, cyclic quadrilaterals, tangent-secant theorem, cone & sphere.',
    summary:
      'Line equation: $y - y_1 = m(x - x_1)$. Opposite angles of a cyclic quadrilateral sum to $180^\\circ$. Tangent is perpendicular to radius at point of contact.',
    formulaSheet: [
      'm = \\frac{y_2 - y_1}{x_2 - x_1}, \\quad m_1 m_2 = -1 \\text{ (perpendicular)}',
      'V_{\\text{cone}} = \\frac{1}{3}\\pi r^2 h, \\quad V_{\\text{sphere}} = \\frac{4}{3}\\pi r^3',
    ],
    topics: [
      {
        id: 'c10-math-cg-1',
        title: 'Reflections, Straight Lines, Circle Theorems & 3D Mensuration',
        durationMinutes: 30,
        shortNotes: 'Angle subtended by an arc at the centre is double the angle subtended at the remaining circumference.',
        content:
          'Includes reflection across axes and origin, alternate segment theorem, $PA \\cdot PB = PT^2$, and conversion of solid shapes.',
      },
    ],
  },
  {
    id: 'c10-math-trig-stats',
    classLevel: '10',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Trigonometrical Identities, Heights & Distances, Statistics & Probability',
    description: 'Pythagorean identities, angles of elevation & depression, mean (direct/short-cut/step-deviation), median/quartiles by ogive, mode by histogram, probability.',
    summary:
      '$\\sin^2\\theta + \\cos^2\\theta = 1$, $1 + \\tan^2\\theta = \\sec^2\\theta$, $1 + \\cot^2\\theta = \\csc^2\\theta$. Probability $0 \\le P(E) \\le 1$.',
    formulaSheet: [
      '1 + \\tan^2\\theta = \\sec^2\\theta, \\quad 1 + \\cot^2\\theta = \\csc^2\\theta',
      'P(E) = \\frac{n(E)}{n(S)}, \\quad P(\\bar{E}) = 1 - P(E)',
    ],
    topics: [
      {
        id: 'c10-math-ts-1',
        title: 'Identities, Heights & Distances, Ogives & Elementary Probability',
        durationMinutes: 25,
        shortNotes: 'Plot cumulative frequency against upper class boundaries to draw a less-than ogive for median and quartiles.',
        content:
          'Covers rigorous trigonometric identity proofs, two-triangle elevation numericals, grouped mean methods, and card/coin/dice sample spaces.',
      },
    ],
  },

  // ================= ENGLISH LANGUAGE (CLASS 10 ICSE) =================
  {
    id: 'c10-englang-board',
    classLevel: '10',
    subjectId: 'english',
    board: 'ICSE',
    title: 'ICSE Board Paper 1: Essays, Formal Letters, Notice, Email, Precis & Grammar',
    description: 'Board-pattern argumentative/story/picture composition, formal/informal letters, Notice & Email, 50-word grid summary & Question 5 grammar.',
    summary:
      'ICSE Paper 1 (80 marks, 2 hours): Q1 Composition (20 marks), Q2 Letter (10), Q3 Notice + Email (5+5), Q4 Comprehension + 50-word Precis (20), Q5 Grammar — Tense, Prepositions, Synthesis & Transformation (20).',
    topics: [
      {
        id: 'c10-englang-1',
        title: 'Board Grammar Precision: Tenses, Phrasal Verbs & Sentence Transformation',
        durationMinutes: 25,
        shortNotes: 'Watch out for "Lest...should", "As soon as <-> No sooner...than", "Not only...but also", and Direct-Indirect shifts.',
        content:
          'Practice full ICSE Question 5 transformations without using "and", "but", or "so" in Part (c) synthesis.',
      },
      {
        id: 'c10-englang-2',
        title: 'Board Format Mastery: Composition, Letters, Notice & Email',
        durationMinutes: 25,
        shortNotes: 'Adhere strictly to word limits and layout conventions: sender address, date, receiver, subject, salutation, body, subscription.',
        content:
          'Structure argumentative essays clearly for or against the motion—never straddle both sides ambiguously.',
      },
    ],
  },

  // ================= ENGLISH LITERATURE (CLASS 10 ICSE) =================
  {
    id: 'c10-englit-caesar-treasure',
    classLevel: '10',
    subjectId: 'english',
    board: 'ICSE',
    title: 'Julius Caesar (Acts III–V) & Treasure Chest Board Selection',
    description: 'Assassination & Forum speeches (Act III), Tent Scene & Ghost (Act IV), Philippi (Act V), With the Photographer, The Elevator, The Pedestrian, Haunted Houses, Power of Music.',
    summary:
      'ICSE Board Literature analyzes Mark Antony’s rhetorical mastery ("Friends, Romans, countrymen"), Brutus’s tragic idealism at Sardis and Philippi, and prescribed Treasure Chest prose & poems.',
    topics: [
      {
        id: 'c10-englit-1',
        title: 'Julius Caesar: Forum Speeches (Act III) to Battle of Philippi (Act V)',
        durationMinutes: 30,
        shortNotes: 'Antony shifts public loyalty using irony ("Brutus is an honourable man"), Caesar’s mantle, and his will.',
        content:
          'Trace the disintegration of the triumvirate vs conspirators in Acts IV & V, ending with Antony calling Brutus "the noblest Roman of them all".',
      },
      {
        id: 'c10-englit-2',
        title: 'Treasure Chest Board Prose & Poems (Class 10 Syllabus)',
        durationMinutes: 25,
        shortNotes: 'Stories: With the Photographer, The Elevator, The Girl Who Can, The Pedestrian, The Last Lesson. Poems: Haunted Houses, The Glove and the Lions, When Great Trees Fall, A Considerable Speck, The Power of Music.',
        content:
          'Analyze Alphonse Daudet’s linguistic patriotism in The Last Lesson, Ray Bradbury’s dystopian warning in The Pedestrian, and Robert Frost’s appreciation of intellect in A Considerable Speck.',
      },
    ],
  },

  // ================= HINDI (CLASS 10 ICSE) =================
  {
    id: 'c10-hindi-board',
    classLevel: '10',
    subjectId: 'hindi',
    board: 'ICSE',
    title: 'ICSE बोर्ड हिंदी: व्याकरण, निबंध-पत्र एवं साहित्य (गद्य/पद्य/एकांकी)',
    description: 'बोर्ड परीक्षा हेतु निबंध, पत्र, अपठित गद्यांश, व्याकरण (लोकोक्तियाँ, वाच्य, काल, शुद्ध वाक्य) तथा साहित्य सागर व एकांकी संचय के बोर्ड अध्याय।',
    summary:
      'ICSE कक्षा 10 हिंदी प्रश्न-पत्र दो खंडों (भाषा 40 अंक व साहित्य 40 अंक) में विभाजित होता है। सटीक वर्तनी, मुहावरे तथा पाठगत उद्धरण उच्च अंक दिलाते हैं।',
    topics: [
      {
        id: 'c10-hindi-1',
        title: 'खंड (क) भाषा: निबंध, पत्र, गद्यांश व संपूर्ण व्याकरण',
        durationMinutes: 25,
        shortNotes: 'तद्भव-तत्सम, विलोम, पर्यायवाची, अनेक शब्दों के लिए एक शब्द, वाच्य परिवर्तन एवं वाक्य-संशोधन।',
        content:
          'निबंध (250 शब्द) और पत्र लेखन (120 शब्द) में विषय-अनुरूप विराम-चिह्न और शुद्ध हिंदी शब्दावली का अभ्यास।',
      },
      {
        id: 'c10-hindi-2',
        title: 'खंड (ख) साहित्य: साहित्य सागर व एकांकी संचय',
        durationMinutes: 25,
        shortNotes: 'भीड़ में खोया आदमी, भोलाराम का जीव, संदेह, स्वर्ग बना सकते हैं, विनय के पद, सूखी डाली, महाभारत की एक साँझ।',
        content:
          'प्रत्येक पाठ के उद्देश्य, प्रमुख पात्रों के चरित्र-चित्रण एवं बोर्ड अवतरण-आधारित प्रश्नों का अभ्यास।',
      },
    ],
  },

  // ================= COMPUTER SCIENCE (CLASS 10 ICSE) =================
  {
    id: 'c10-comp-java',
    classLevel: '10',
    subjectId: 'computer_science',
    board: 'ICSE',
    title: 'User-Defined Methods, Constructors, Encapsulation, Arrays & String Handling',
    description: 'Function overloading, pure/impure & call by value/reference, default & parameterized constructors, wrapper classes, 1D/2D arrays (searching & sorting), String library.',
    summary:
      'CISCE Class 10 Java covers method overloading (same name, different parameter signatures), Bubble/Selection sort, Linear/Binary search, `String` methods (`length()`, `charAt()`, `substring()`, `compareTo()`), and wrapper boxing/unboxing.',
    topics: [
      {
        id: 'c10-comp-1',
        title: 'Methods, Constructors, Encapsulation & Wrapper Classes',
        durationMinutes: 30,
        shortNotes: 'Constructors share the class name, have no return type (not even void), and run automatically on `new`.',
        content:
          'Covers `public`, `private`, `protected` visibility, `Integer.parseInt()`, `Character.isLetterOrDigit()`, and autoboxing.',
      },
      {
        id: 'c10-comp-2',
        title: 'Arrays (Linear/Binary Search, Bubble/Selection Sort) & String Manipulation',
        durationMinutes: 30,
        shortNotes: 'Binary search requires a sorted array ($O(\\log n)$); `substring(a, b)` extracts characters from index `a` to `b - 1`.',
        content:
          'Practice ICSE 15-mark Board programming questions on palindromes, Pig Latin, double-dimension matrix sums, and sorting.',
      },
    ],
  },

  // ================= HISTORY & CIVICS (CLASS 10 ICSE) =================
  {
    id: 'c10-hist-board',
    classLevel: '10',
    subjectId: 'history_civics',
    board: 'ICSE',
    title: 'Indian National Movement (1857–1947), World Wars, UN & Union Government',
    description: 'Revolt of 1857, INC, Partition of Bengal, Gandhi’s movements, INA, Independence, WWI/WWII, UN & NAM, Union Parliament, President, PM & Supreme Court.',
    summary:
      'Civics: Union Parliament (Lok Sabha & Rajya Sabha), Union Executive (President, PM, Cabinet), Judiciary (Supreme Court & High Courts). History: First War of Independence (1857) through 1947 Independence + Contemporary World.',
    topics: [
      {
        id: 'c10-hist-1',
        title: 'Indian National Movement (1857–1947) & Contemporary World (WWI, WWII, UN)',
        durationMinutes: 30,
        shortNotes: 'Key milestones: 1885 INC, 1905 Partition of Bengal, 1920 Non-Cooperation, 1930 Dandi March, 1942 Quit India.',
        content:
          'Covers causes/consequences of WWI & WWII, rise of fascism/Nazism, UN organs (General Assembly, Security Council, ICJ), and Non-Aligned Movement.',
      },
      {
        id: 'c10-hist-2',
        title: 'Civics: Union Legislature, Executive & Judiciary (Supreme/High Courts)',
        durationMinutes: 25,
        shortNotes: 'Money Bills can originate ONLY in Lok Sabha; Supreme Court exercises Original, Appellate, Advisory & Judicial Review jurisdiction.',
        content:
          'Understand quorum (1/10th), Question Hour, No-Confidence Motion, Emergency powers of President, and writs protecting Fundamental Rights.',
      },
    ],
  },

  // ================= GEOGRAPHY (CLASS 10 ICSE) =================
  {
    id: 'c10-geo-board',
    classLevel: '10',
    subjectId: 'geography',
    board: 'ICSE',
    title: 'Toposheets, Climate, Soils, Vegetation, Water, Minerals, Agriculture, Industries & Transport',
    description: '4-figure & 6-figure grid references, drainage & settlement patterns, India’s monsoon, Alluvial/Black/Red/Laterite soils, rainwater harvesting, crops & waste management.',
    summary:
      'ICSE Paper 2 Part I covers Survey of India topographical sheet interpretation (6-figure grid, RF scale, contour landforms) and Map of India; Part II covers India’s Climate, Soils, Forests, Water, Minerals, Agriculture, Manufacturing & Waste Management.',
    topics: [
      {
        id: 'c10-geo-1',
        title: 'Topographic Maps (4 & 6-Figure Grids), Climate & Soils of India',
        durationMinutes: 30,
        shortNotes: 'Eastings increase eastward, Northings increase northward ("Always read Eastings before Northings"). Regur (Black) soil suits cotton.',
        content:
          'Covers Southwest Monsoon onset & retreating monsoon, soil conservation methods (contour ploughing, terrace farming, shelter belts), and tropical evergreen vs deciduous forests.',
      },
      {
        id: 'c10-geo-2',
        title: 'Water Resources, Minerals, Agriculture, Industries, Transport & Waste',
        durationMinutes: 25,
        shortNotes: 'Hirakud, Bhakra Nangal, Jharia coal, Digboi oil, Golden Quadrilateral & Sustainable Waste Segregation (3Rs).',
        content:
          'Compare Kharif (Rice, Cotton), Rabi (Wheat, Mustard), and Zaid crops alongside Iron-Steel (TISCO, Bhilai, Rourkela) and Petrochemical belts.',
      },
    ],
  },
];
