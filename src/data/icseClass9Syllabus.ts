import { Chapter } from '../types';

/**
 * Official CISCE ICSE Class 9 Syllabus across all 10 subjects:
 * Physics, Chemistry, Biology, Mathematics, English Language, English Literature,
 * Hindi, Computer Science (Computer Applications), History & Civics, Geography.
 */
export const ICSE_CLASS_9_CHAPTERS: Chapter[] = [
  // ================= PHYSICS (CLASS 9 ICSE) =================
  {
    id: 'c9-phy-measurements',
    classLevel: '9',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Measurements & Experimentation',
    description: 'SI units, Vernier calipers, micrometer screw gauge, zero error, and simple pendulum.',
    summary:
      'Vernier Least Count = 1 MSD − 1 VSD (standard 0.1 mm). Screw Gauge Least Count = Pitch / Number of circular scale divisions (standard 0.01 mm). Simple pendulum time period $T = 2\\pi\\sqrt{L/g}$.',
    formulaSheet: [
      '\\text{LC (Vernier)} = 1\\text{ MSD} - 1\\text{ VSD} = \\frac{1\\text{ MSD}}{n}',
      '\\text{LC (Screw Gauge)} = \\frac{\\text{Pitch}}{\\text{Total CSD}}',
      'T = 2\\pi\\sqrt{\\frac{l}{g}}',
    ],
    topics: [
      {
        id: 'c9-phy-meas-1',
        title: 'International System of Units (SI) & Order of Magnitude',
        durationMinutes: 20,
        shortNotes: '7 fundamental SI units (m, kg, s, A, K, mol, cd) and metric prefixes from femto to tera.',
        content:
          'Measurement requires a standard unit and a numerical magnitude. Fundamental quantities are independent; derived quantities (force, energy, pressure) are expressed in terms of fundamental units.',
      },
      {
        id: 'c9-phy-meas-2',
        title: 'Vernier Calipers, Screw Gauge & Simple Pendulum',
        durationMinutes: 30,
        shortNotes: 'Observed reading = MSR + (VSR × LC); Corrected reading = Observed reading − Zero error.',
        content:
          'A Vernier caliper measures lengths accurately to $0.01\\text{ cm}$ ($0.1\\text{ mm}$), while a micrometer screw gauge measures wire diameters up to $0.001\\text{ cm}$ ($0.01\\text{ mm}$). The period of a simple pendulum depends on length $l$ and $g$, independent of bob mass.',
      },
    ],
    solvedExamples: [
      {
        problem: 'In a Vernier calipers, $1\\text{ MSD} = 1\\text{ mm}$ and $10\\text{ VSD} = 9\\text{ mm}$. Find its least count.',
        solution: '$\\text{LC} = 1\\text{ mm} - \\frac{9}{10}\\text{ mm} = 0.1\\text{ mm} = 0.01\\text{ cm}$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c9-phy-motion',
    classLevel: '9',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Motion in One Dimension & Laws of Motion',
    description: 'Distance-time & velocity-time graphs, equations of motion, inertia, momentum, and Newton’s laws.',
    summary:
      'Uniformly accelerated motion satisfies $v = u + at$, $s = ut + \\frac{1}{2}at^2$, $v^2 = u^2 + 2as$. Newton’s second law states $F = \\Delta p / \\Delta t = ma$, and universal gravitation obeys $F = GMm/r^2$.',
    formulaSheet: [
      'v = u + at',
      's = ut + \\frac{1}{2}at^2',
      'v^2 - u^2 = 2as',
      'F = ma, \\quad p = mv, \\quad F = G\\frac{Mm}{r^2}',
    ],
    topics: [
      {
        id: 'c9-phy-mot-1',
        title: 'Scalars, Vectors, Graphs & Kinematic Equations',
        durationMinutes: 30,
        shortNotes: 'Slope of s-t graph = velocity; slope of v-t graph = acceleration; area under v-t graph = displacement.',
        content:
          'Displacement is a vector quantity representing the shortest straight-line change in position. For uniform acceleration, equations connect initial velocity $u$, final velocity $v$, acceleration $a$, time $t$, and displacement $s$.',
      },
      {
        id: 'c9-phy-mot-2',
        title: 'Newton’s Laws of Motion & Gravitation',
        durationMinutes: 30,
        shortNotes: 'Mass measures inertia (1st law); action and reaction act on different bodies (3rd law).',
        content:
          'Newton’s Second Law connects force to rate of change of linear momentum: $F = ma$ ($1\\text{ N} = 10^5\\text{ dyne}$). Free fall acceleration $g = GM/R^2 \\approx 9.8\\text{ m/s}^2$.',
      },
    ],
  },
  {
    id: 'c9-phy-fluids',
    classLevel: '9',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Pressure in Fluids, Archimedes’ Principle & Flotation',
    description: 'Hydrostatic pressure, Pascal’s law, hydraulic press, upthrust, and relative density.',
    summary:
      'Pressure at depth $h$ in a fluid of density $\\rho$ is $P = P_0 + h\\rho g$. Archimedes’ principle: Upthrust equals the weight of fluid displaced ($F_B = V\\rho g$).',
    formulaSheet: [
      'P = h\\rho g',
      'F_B = V_{\\text{sub}} \\rho_{\\text{liquid}} g',
      '\\text{RD} = \\frac{W_{\\text{air}}}{W_{\\text{air}} - W_{\\text{water}}}',
    ],
    topics: [
      {
        id: 'c9-phy-flu-1',
        title: 'Pascal’s Law, Atmospheric Pressure & Buoyancy',
        durationMinutes: 25,
        shortNotes: 'Pascal’s law enables hydraulic jacks and brakes; a body floats when its weight equals maximum upthrust.',
        content:
          'Normal atmospheric pressure at sea level equals $76\\text{ cm}$ of mercury ($1.013 \\times 10^5\\text{ Pa}$). A body sinks if its density exceeds fluid density and floats if its average density is less than or equal to fluid density.',
      },
    ],
  },
  {
    id: 'c9-phy-heat-light-sound',
    classLevel: '9',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Heat, Light Reflection, Sound Waves & Electricity-Magnetism',
    description: 'Anomalous expansion of water, spherical mirrors, speed of sound, Ohm-era fundamentals & electromagnetism.',
    summary:
      'Water exhibits maximum density at $4^\\circ\\text{C}$. Mirror formula: $\\frac{1}{u} + \\frac{1}{v} = \\frac{1}{f}$. Sound cannot travel in vacuum; current $I = Q/t$ flows in closed circuits, and a solenoid behaves like a bar magnet.',
    formulaSheet: [
      '\\frac{1}{v} + \\frac{1}{u} = \\frac{1}{f}, \\quad m = -\\frac{v}{u}',
      'I = \\frac{Q}{t}, \\quad V = \\frac{W}{Q}',
    ],
    topics: [
      {
        id: 'c9-phy-hlse-1',
        title: 'Anomalous Expansion of Water, Green-House Effect & Plane/Spherical Mirrors',
        durationMinutes: 25,
        shortNotes: 'Aquatic life survives freezing winters because ice floats and water at lake bottom stays at 4°C.',
        content:
          'Real images are inverted and formed by concave mirrors (except when object is between $P$ and $F$); convex mirrors always form virtual, erect, diminished images.',
      },
      {
        id: 'c9-phy-hlse-2',
        title: 'Propagation of Sound, Static/Current Electricity & Magnetism',
        durationMinutes: 25,
        shortNotes: 'Supersonic speed exceeds Mach 1; magnetic field lines emerge from North pole and enter South pole outside the magnet.',
        content:
          'Covers ultrasonic applications (SONAR), cells in series/parallel, magnetic induction, and electromagnets.',
      },
    ],
  },

  // ================= CHEMISTRY (CLASS 9 ICSE) =================
  {
    id: 'c9-chem-language-changes',
    classLevel: '9',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Language of Chemistry & Chemical Changes',
    description: 'Valency, radicals, molecular mass, balancing equations, and types of chemical reactions.',
    summary:
      'Valency is the combining capacity of an atom or radical. Chemical reactions include direct combination, decomposition, displacement, and double decomposition (precipitation/neutralization).',
    formulaSheet: [
      '\\text{Percentage of Element} = \\frac{\\text{Mass of Element in 1 mol}}{\\text{Molecular Mass}} \\times 100',
    ],
    topics: [
      {
        id: 'c9-chem-lc-1',
        title: 'Radicals, Chemical Equations & Reaction Types',
        durationMinutes: 25,
        shortNotes: 'Thermal decomposition breaks a compound on heating (e.g., $\\text{CaCO}_3 \\to \\text{CaO} + \\text{CO}_2$).',
        content:
          'Balanced chemical equations quantify reactant and product proportions while conserving total mass and atom counts.',
      },
    ],
  },
  {
    id: 'c9-chem-water-atomic',
    classLevel: '9',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Water, Atomic Structure & Chemical Bonding',
    description: 'Solubility, hard & soft water, Bohr atomic model, isotopes, electrovalent and covalent bonding.',
    summary:
      'Octet rule drives chemical bonding: electrovalent (ionic) bonds form by electron transfer (e.g., $\\text{NaCl}$), while covalent bonds form by electron sharing (e.g., $\\text{CH}_4, \\text{H}_2\\text{O}$).',
    topics: [
      {
        id: 'c9-chem-wa-1',
        title: 'Solutions, Water Hardness & Bohr-Bury Electron Distribution',
        durationMinutes: 30,
        shortNotes: 'Maximum electrons in shell $n$ is $2n^2$; outermost shell holds at most 8 electrons.',
        content:
          'Isotopes have same atomic number $Z$ but different mass number $A$ (identical chemical properties). Temporary hardness due to $\\text{Ca(HCO}_3)_2$ is removed by boiling.',
      },
    ],
  },
  {
    id: 'c9-chem-periodic-gas',
    classLevel: '9',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Periodic Table, Hydrogen & Study of Gas Laws',
    description: 'Dobereiner, Newlands, Mendeleev, Modern Periodic Law, Bosch process, Boyle’s & Charles’ laws.',
    summary:
      'Modern Periodic Law: Properties of elements are periodic functions of their atomic numbers. Ideal gas laws: $P_1V_1 = P_2V_2$ (Boyle) and $V_1/T_1 = V_2/T_2$ (Charles, $T$ in Kelvin).',
    formulaSheet: [
      '\\frac{P_1 V_1}{T_1} = \\frac{P_2 V_2}{T_2} \\quad (T(\\text{K}) = t(^\\circ\\text{C}) + 273)',
    ],
    topics: [
      {
        id: 'c9-chem-pg-1',
        title: 'Periodic Trends, Hydrogen & Combined Gas Equation',
        durationMinutes: 30,
        shortNotes: 'Absolute zero is $-273^\\circ\\text{C}$ ($0\\text{ K}$); STP is $273\\text{ K}$ and $760\\text{ mm Hg}$.',
        content:
          'Covers Alkali metals (Group 1), Halogens (Group 17), Noble gases (Group 18), oxidation-reduction in hydrogen reactions, and gas law numericals.',
      },
    ],
  },

  // ================= BIOLOGY (CLASS 9 ICSE) =================
  {
    id: 'c9-bio-cell-tissues',
    classLevel: '9',
    subjectId: 'biology',
    board: 'ICSE',
    title: 'Cell: The Unit of Life & Tissues (Plant & Animal)',
    description: 'Prokaryotic vs eukaryotic cells, cell organelles, meristematic/permanent tissues, epithelial, connective, muscular & nervous tissues.',
    summary:
      'Mitochondria synthesize ATP; ribosomes synthesize proteins; chloroplasts carry out photosynthesis. Plant tissues divide into meristematic and permanent (xylem, phloem, parenchyma, collenchyma, sclerenchyma).',
    topics: [
      {
        id: 'c9-bio-ct-1',
        title: 'Eukaryotic Organelles & Plant-Animal Tissue Classification',
        durationMinutes: 25,
        shortNotes: 'Plant cells possess a cellulose cell wall, plastids, and large central vacuole; animal cells possess centrosomes.',
        content:
          'Detailed comparison of organelles (ER, Golgi body, lysosome, nucleus) and specialized animal tissues (squamous, striated/cardiac muscle, blood, bone, neuron).',
      },
    ],
  },
  {
    id: 'c9-bio-flower-respiration',
    classLevel: '9',
    subjectId: 'biology',
    board: 'ICSE',
    title: 'The Flower, Pollination, Seeds & Respiration in Plants',
    description: 'Floral whorls, self vs cross pollination, double fertilization, seed germination, aerobic & anaerobic respiration.',
    summary:
      'A complete flower has calyx, corolla, androecium, and gynoecium. Epigeal vs hypogeal germination requires water, oxygen, and suitable temperature.',
    topics: [
      {
        id: 'c9-bio-fr-1',
        title: 'Structure of Flower, Fertilization, Germination & Plant Respiration',
        durationMinutes: 25,
        shortNotes: 'Aerobic respiration yields 38 ATP per glucose molecule; anaerobic respiration yields ethanol + $\\text{CO}_2$ + 2 ATP.',
        content:
          'Covers entomophilous vs anemophilous flowers, dicot vs monocot seed structure, and respiration equation $\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2 \\to 6\\text{CO}_2 + 6\\text{H}_2\\text{O} + \\text{Energy}$.',
      },
    ],
  },
  {
    id: 'c9-bio-human-hygiene',
    classLevel: '9',
    subjectId: 'biology',
    board: 'ICSE',
    title: 'Five Kingdom Classification, Nutrition, Skeleton & Skin',
    description: 'Monera to Animalia, digestive enzymes, human axial/appendicular skeleton, skin thermoregulation, and hygiene.',
    summary:
      'Digestive enzymes break starch (amylase), proteins (pepsin/trypsin), and fats (lipase after bile emulsification). The human skeleton contains 206 bones and freely movable synovial joints.',
    topics: [
      {
        id: 'c9-bio-hh-1',
        title: 'Human Digestive System, Teeth, Joints & Thermoregulation',
        durationMinutes: 30,
        shortNotes: 'Human adult dental formula is 2123/2123 (32 teeth); hinge, ball-and-socket, and pivot joints enable movement.',
        content:
          'Covers nutrition balanced diet, vitamin deficiency disorders, alveoli vs skin gas/heat balance, and vector-borne disease prevention.',
      },
    ],
  },

  // ================= MATHEMATICS (CLASS 9 ICSE) =================
  {
    id: 'c9-math-algebra',
    classLevel: '9',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Rational & Irrational Numbers, Expansions & Factorisation',
    description: 'Surds/rationalisation, cubic expansions, middle-term & grouping factorisation, simultaneous linear equations, indices & logarithms.',
    summary:
      'Key identities: $(a\\pm b)^3 = a^3 \\pm b^3 \\pm 3ab(a\\pm b)$, $a^3 \\pm b^3 = (a\\pm b)(a^2 \\mp ab + b^2)$, and $\\log_a(xy) = \\log_a x + \\log_a y$.',
    formulaSheet: [
      '(a+b)^3 = a^3 + b^3 + 3ab(a+b)',
      'a^3 - b^3 = (a-b)(a^2 + ab + b^2)',
      '\\log_a(x^n) = n\\log_a x',
    ],
    topics: [
      {
        id: 'c9-math-alg-1',
        title: 'Irrational Numbers, Expansions, Simultaneous Equations & Logarithms',
        durationMinutes: 30,
        shortNotes: 'If $a^x = N$ ($a > 0, a \\ne 1$), then $\\log_a N = x$. Common logs use base 10.',
        content:
          'Includes rationalising denominators with conjugate surds, solving simultaneous equations by cross-multiplication, and exponent-logarithm conversions.',
      },
    ],
  },
  {
    id: 'c9-math-compound-geometry',
    classLevel: '9',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Compound Interest, Triangles, Mid-Point Theorem & Circle Chords',
    description: 'Growing/depreciating CI, congruence of triangles (SSS, SAS, ASA, RHS), mid-point & equal intercept theorems, Pythagoras theorem.',
    summary:
      'Compound interest over variable annual rates: $A = P(1+r_1/100)(1+r_2/100)$. Mid-point theorem: line joining midpoints of two sides is parallel to and half the third side.',
    formulaSheet: [
      'A = P\\left(1 + \\frac{r}{100}\\right)^n',
      '\\text{Area of Triangle (Heron)} = \\sqrt{s(s-a)(s-b)(s-c)}',
    ],
    topics: [
      {
        id: 'c9-math-cg-1',
        title: 'Compound Interest, Congruence, Rectilinear Figures & Mensuration',
        durationMinutes: 30,
        shortNotes: 'Equal chords of a circle are equidistant from the centre; perpendicular from centre bisects the chord.',
        content:
          'Covers triangles, parallelograms of equal area between parallel lines, area of plane figures, and surface area/volume of cuboid and cube.',
      },
    ],
  },
  {
    id: 'c9-math-trig-coord',
    classLevel: '9',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Trigonometrical Ratios, Standard Angles & Coordinate Geometry',
    description: 'Sine, cosine, tangent ratios, complementary angles, $0^\\circ, 30^\\circ, 45^\\circ, 60^\\circ, 90^\\circ$ values, distance formula & statistics.',
    summary:
      'Distance between $(x_1, y_1)$ and $(x_2, y_2)$ is $\\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}$. Standard values: $\\sin 30^\\circ = 1/2, \\tan 45^\\circ = 1, \\cos 30^\\circ = \\sqrt{3}/2$.',
    formulaSheet: [
      '\\sin^2\\theta + \\cos^2\\theta = 1',
      'd = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}',
    ],
    topics: [
      {
        id: 'c9-math-tc-1',
        title: 'Trigonometry Ratios, Complementary Angles & Distance Formula',
        durationMinutes: 25,
        shortNotes: '$\\sin(90^\\circ - \\theta) = \\cos\\theta$ and $\\tan(90^\\circ - \\theta) = \\cot\\theta$.',
        content:
          'Includes graphical solution of linear equations, ungrouped mean & median, and frequency polygons.',
      },
    ],
  },

  // ================= ENGLISH LANGUAGE (CLASS 9 ICSE) =================
  {
    id: 'c9-englang-core',
    classLevel: '9',
    subjectId: 'english',
    board: 'ICSE',
    title: 'ICSE Paper 1: Composition, Letter, Notice, Email & Functional Grammar',
    description: 'Descriptive/narrative essays, formal & informal letters, notice & email format, comprehension precis, prepositions & transformation of sentences.',
    summary:
      'ICSE English Language Paper 1 evaluates structured 300–350 word composition, formal/informal letters, Notice + Email writing (5+5 marks), unseen passage comprehension + 50-word precis, and functional grammar.',
    topics: [
      {
        id: 'c9-englang-1',
        title: 'Transformation of Sentences, Prepositions & Synthesis',
        durationMinutes: 25,
        shortNotes: 'Master "No sooner...than", "Hardly...when", "Too...to -> So...that", Degree of Comparison, and Active/Passive Voice.',
        content:
          'Always match tense consistency across conditional clauses, reported speech, and sentence joining without altering original meaning.',
      },
      {
        id: 'c9-englang-2',
        title: 'Notice, Email, Formal Letter & 50-Word Precis Writing',
        durationMinutes: 25,
        shortNotes: 'Precis summary must be written in third person, past/appropriate tense, inside a 50-word grid.',
        content:
          'Follow strict CISCE format: catchy heading + event/date/time/venue/target audience in Notice, formal salutation and sign-off in Emails and Letters.',
      },
    ],
  },

  // ================= ENGLISH LITERATURE (CLASS 9 ICSE) =================
  {
    id: 'c9-englit-caesar-treasure',
    classLevel: '9',
    subjectId: 'english',
    board: 'ICSE',
    title: 'Julius Caesar (Acts I–II) & Treasure Chest: Short Stories & Poems',
    description: 'Shakespeare’s Julius Caesar Acts I & II, Bonku Babu’s Friend, Oliver Asks for More, Model Millionaire, Night Mail, Skimbleshanks, I Remember.',
    summary:
      'CISCE Class 9 Literature examines dramatic irony, Cassius’s persuasion of Brutus in Act I, the conspiracy and Portia’s plea in Act II, alongside prescribed Treasure Chest stories and poems.',
    topics: [
      {
        id: 'c9-englit-1',
        title: 'Julius Caesar: Act I (Lupercalia, Cassius) & Act II (Orchard Conspiracy)',
        durationMinutes: 30,
        shortNotes: 'Brutus justifies assassination out of fear of Caesar’s potential tyranny ("It must be by his death").',
        content:
          'Analyze Act I Scenes 1–3 (Tribunes Marullus & Flavius, Soothsayer’s warning "Beware the Ides of March", Cassius contrasting Caesar’s physical weakness) and Act II Scenes 1–4 (Calpurnia’s ominous dream, Decius Brutus reinterpreting it).',
      },
      {
        id: 'c9-englit-2',
        title: 'Treasure Chest Prose & Poetry Analysis',
        durationMinutes: 25,
        shortNotes: 'Identify theme, tone, imagery, personification, and rhyme scheme in prescribed Treasure Chest selections.',
        content:
          'Covers Satyajit Ray’s Bonku Babu’s Friend, Charles Dickens’s Oliver Asks for More, Oscar Wilde’s The Model Millionaire, and W.H. Auden’s The Night Mail.',
      },
    ],
  },

  // ================= HINDI (CLASS 9 ICSE) =================
  {
    id: 'c9-hindi-core',
    classLevel: '9',
    subjectId: 'hindi',
    board: 'ICSE',
    title: 'ICSE हिंदी व्याकरण, साहित्य सागर एवं एकांकी संचय',
    description: 'व्याकरण (तत्सम-तद्भव, मुहावरे, वाच्य, अशुद्धि शोधन), गद्य-पद्य साहित्य सागर तथा एकांकी संचय के प्रमुख पाठ।',
    summary:
      'ICSE कक्षा 9 हिंदी में निबंध, औपचारिक/अनौपचारिक पत्र, अपठित गद्यांश, व्याकरण (विशेषण, भाववाचक संज्ञा, विलोम, पर्यायवाची, मुहावरे) तथा साहित्य सागर व एकांकी संचय का अध्ययन शामिल है।',
    topics: [
      {
        id: 'c9-hindi-1',
        title: 'हिंदी व्याकरण एवं रचनात्मक लेखन (निबंध व पत्र)',
        durationMinutes: 25,
        shortNotes: 'भाववाचक संज्ञा निर्माण, विशेषण रूपांतरण, वर्तनी शुद्धि एवं मुहावरों का सटीक वाक्य प्रयोग।',
        content:
          'ICSE पत्र लेखन में स्पष्ट प्रारूप (प्रेषक, दिनांक, विषय, संबोधन, मुख्य विषय-वस्तु व समापन) का पालन आवश्यक है।',
      },
      {
        id: 'c9-hindi-2',
        title: 'साहित्य सागर (कहानी व काव्य) तथा एकांकी संचय',
        durationMinutes: 25,
        shortNotes: 'प्रमुख पाठ: बात अठन्नी की, काकी, महायज्ञ का पुरस्कार, नेताजी का चश्मा, साखी, कुंडलिया।',
        content:
          'चरित्र-चित्रण, शीर्षक की सार्थकता तथा संदर्भ-प्रसंग-भावार्थ प्रश्नों का सटीक उत्तर लेखन।',
      },
    ],
  },

  // ================= COMPUTER SCIENCE (CLASS 9 ICSE) =================
  {
    id: 'c9-comp-oop-java',
    classLevel: '9',
    subjectId: 'computer_science',
    board: 'ICSE',
    title: 'Introduction to OOP, Elementary Java, Operators & Conditional Statements',
    description: 'Principles of OOP, JVM & bytecode, tokens, primitive types, Scanner input, Math class methods, if-else & switch.',
    summary:
      'Java OOP rests on 4 pillars: Abstraction, Encapsulation, Inheritance, and Polymorphism. Use `Math.sqrt`, `Math.pow`, `Math.abs` and branching (`if-else`, `switch-case`, ternary `?:`).',
    topics: [
      {
        id: 'c9-comp-1',
        title: 'OOP Concepts, Tokens, Data Types & Mathematical Library Methods',
        durationMinutes: 25,
        shortNotes: 'Precedence: Unary > Multiplicative (*, /, %) > Additive (+, -) > Relational > Logical > Assignment.',
        content:
          'Java source code compiles into platform-independent bytecode executed by JVM. Primitive types (`byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`) have fixed sizes.',
      },
      {
        id: 'c9-comp-2',
        title: 'Conditional Constructs (if-else, switch) & Iteration (for, while, do-while)',
        durationMinutes: 30,
        shortNotes: 'Notice `break` in `switch` prevents fall-through; `for` is entry-controlled while `do-while` executes at least once.',
        content:
          'Practice nested loops, number programs (prime, palindrome, Armstrong), and menu-driven switch programs using `java.util.Scanner`.',
      },
    ],
  },

  // ================= HISTORY & CIVICS (CLASS 9 ICSE) =================
  {
    id: 'c9-hist-ancient-medieval',
    classLevel: '9',
    subjectId: 'history_civics',
    board: 'ICSE',
    title: 'Harappan, Vedic, Mauryan, Gupta, Sangam, Chola & Mughal History',
    description: 'Indus Valley town planning, Jainism & Buddhism, Ashoka’s Dhamma, Golden Age of Guptas, Delhi Sultanate & Akbar’s administration.',
    summary:
      'Trace ancient Indian civilisations (Harappa & Mohenjo-daro), 6th-century BCE reform movements, Mauryan/Gupta governance, Medieval Sultanate/Mughal reforms, and the European Renaissance.',
    topics: [
      {
        id: 'c9-hist-1',
        title: 'Harappan Civilisation, Buddhism, Jainism & Mauryan Empire',
        durationMinutes: 25,
        shortNotes: 'Great Bath at Mohenjo-daro, Four Noble Truths & Eightfold Path, Kalinga War transforming Ashoka.',
        content:
          'Arthashastra by Kautilya and Indika by Megasthenes provide authentic administrative accounts of Chandragupta Maurya’s empire.',
      },
      {
        id: 'c9-hist-2',
        title: 'Our Constitution, Salient Features, Fundamental Rights & Elections',
        durationMinutes: 25,
        shortNotes: 'Constitution enacted 26 Nov 1949, enforced 26 Jan 1950; Fundamental Rights (Articles 14–32) are justiciable.',
        content:
          'Civics covers Preamble ideals, Single Citizenship, Fundamental Rights vs Directive Principles of State Policy, and Election Commission functions.',
      },
    ],
  },

  // ================= GEOGRAPHY (CLASS 9 ICSE) =================
  {
    id: 'c9-geo-earth-climate',
    classLevel: '9',
    subjectId: 'geography',
    board: 'ICSE',
    title: 'Earth as a Planet, Latitudes-Longitudes, Rocks, Earthquakes & Atmosphere',
    description: 'Rotation & revolution, GMT/IST time calculations, Earth’s interior, igneous/sedimentary/metamorphic rocks, pressure belts & winds.',
    summary:
      'Earth rotates 15° longitude every 1 hour (4 minutes per 1°). Standard Indian Meridian is $82^\\circ 30\'\\text{ E}$ (IST = GMT + 5 hr 30 min). Rocks cycle between igneous, sedimentary, and metamorphic forms.',
    formulaSheet: [
      '1^\\circ\\text{ longitude} = 4\\text{ minutes} \\quad (15^\\circ = 1\\text{ hour})',
    ],
    topics: [
      {
        id: 'c9-geo-1',
        title: 'Earth’s Grid (GMT/IST), Motions, Lithosphere & Volcanoes',
        durationMinutes: 25,
        shortNotes: 'Solstices (21 June, 22 Dec) and Equinoxes (21 March, 23 Sept); Crust-Mantle-Core layers (SIAL, SIMA, NIFE).',
        content:
          'Covers Prime Meridian, International Date Line, folds and block mountains, weathering agents, and ocean currents.',
      },
      {
        id: 'c9-geo-2',
        title: 'Atmosphere Layers, Insolation, Pressure Belts, Humidity & Natural Regions',
        durationMinutes: 25,
        shortNotes: 'Troposphere hosts weather phenomena; Stratosphere contains the protective Ozone layer.',
        content:
          'Covers planetary winds (Trade, Westerlies, Polar), relief/convectional/cyclonic rainfall, and World Natural Regions (Equatorial to Tundra).',
      },
    ],
  },
];
