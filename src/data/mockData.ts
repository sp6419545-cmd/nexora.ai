import {
  SubjectInfo,
  Chapter,
  Question,
  Quiz,
  Notice,
  StudyTask,
  NotificationItem,
} from '../types';
import { CURATED_QUESTION_BANK } from './questionBank';
import { ICSE_CLASS_9_CHAPTERS } from './icseClass9Syllabus';
import { ICSE_CLASS_10_CHAPTERS } from './icseClass10Syllabus';

export const SUBJECTS: SubjectInfo[] = [
  {
    id: 'physics',
    name: 'Physics',
    icon: 'Atom',
    color: 'from-blue-600 to-indigo-600',
    totalChapters: 18,
    description: 'Matter, Force & Pressure, Motion, Energy, Light, Sound, Electricity & Optics',
  },
  {
    id: 'chemistry',
    name: 'Chemistry',
    icon: 'FlaskConical',
    color: 'from-emerald-600 to-teal-600',
    totalChapters: 18,
    description: 'Atomic Structure, Language of Chemistry, Periodic Properties, Gas Laws & Compounds',
  },
  {
    id: 'biology',
    name: 'Biology',
    icon: 'Dna',
    color: 'from-amber-500 to-rose-600',
    totalChapters: 16,
    description: 'Cell & Tissues, Plant Physiology, Genetics & Human Organ Systems',
  },
  {
    id: 'mathematics',
    name: 'Mathematics',
    icon: 'SquareSigma',
    color: 'from-purple-600 to-pink-600',
    totalChapters: 24,
    description: 'Rational Numbers, Commercial Math, Algebra, Geometry, Mensuration & Trigonometry',
  },
  {
    id: 'english',
    name: 'English',
    icon: 'BookText',
    color: 'from-sky-600 to-indigo-600',
    totalChapters: 12,
    description: 'ICSE English Language (Grammar, Composition, Letters, Precis) & Literature (Julius Caesar, Prose, Poetry)',
  },
  {
    id: 'hindi',
    name: 'Hindi',
    icon: 'Languages',
    color: 'from-rose-600 to-pink-600',
    totalChapters: 6,
    description: 'Hindi Vyakaran, Sahitya Sagar, Ekanki Sanchay & Rachnatmak Lekhan',
  },
  {
    id: 'computer_science',
    name: 'Computer Science',
    icon: 'Terminal',
    color: 'from-slate-700 to-indigo-700',
    totalChapters: 10,
    description: 'OOP Fundamentals, Java (BlueJ), Loops, Methods, Arrays, Strings & Algorithms',
  },
  {
    id: 'history_civics',
    name: 'History & Civics',
    icon: 'Landmark',
    color: 'from-amber-600 to-orange-600',
    totalChapters: 8,
    description: 'Ancient/Modern Indian History, National Movement, Constitution & Union Government',
  },
  {
    id: 'geography',
    name: 'Geography',
    icon: 'Globe2',
    color: 'from-teal-600 to-emerald-700',
    totalChapters: 8,
    description: 'Topographic Maps, Earth Motions, Atmosphere, India Soils, Resources & Map Work',
  },
];

export const CHAPTERS_DATA: Chapter[] = [
  // ================= CLASS 8 ICSE: PHYSICS (All 8 Chapters) =================
  {
    id: 'c8-phy-matter',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Matter',
    description: 'Kinetic molecular theory of matter, states of matter, intermolecular forces, and changes of state.',
    summary: 'Matter consists of tiny particles in constant random motion. Solids have tight packing and strong cohesive forces; liquids flow with fixed volume; gases expand freely due to negligible intermolecular attraction.',
    formulaSheet: [
      '\\text{Total Thermal Energy} = \\text{Kinetic Energy} + \\text{Potential Energy}',
      '\\text{Latent Heat: } Q = m L',
    ],
    topics: [
      {
        id: 'c8-phy-matter-1',
        title: 'Kinetic Theory & Three States of Matter',
        durationMinutes: 20,
        shortNotes: 'Particles of matter have space between them, attract each other, and move continuously.',
        content: `According to the Kinetic Theory of Matter, all matter is composed of extremely small particles (atoms/molecules) in continuous motion.
- **Solids**: Very small intermolecular spaces, strongest intermolecular attraction, fixed shape and fixed volume.
- **Liquids**: Moderate spaces and attraction, fixed volume but take the shape of the container.
- **Gases**: Largest intermolecular spaces, negligible attraction, neither fixed shape nor fixed volume.`,
        keyDefinitions: [
          'Cohesion: Force of attraction between molecules of the same substance.',
          'Adhesion: Force of attraction between molecules of different substances.',
          'Sublimation: Direct change of a solid into vapour on heating (e.g., camphor, iodine).',
        ],
      },
      {
        id: 'c8-phy-matter-2',
        title: 'Change of State & Latent Heat',
        durationMinutes: 20,
        shortNotes: 'During melting or boiling, temperature stays constant while heat breaks intermolecular bonds.',
        content: `Heat absorbed during a change of state increases the potential energy of molecules without raising temperature. Melting point of pure ice at 1 atm is $0^\\circ\\text{C}$ and boiling point of pure water is $100^\\circ\\text{C}$.`,
      },
    ],
    solvedExamples: [
      {
        problem: 'Why does the temperature of boiling water remain constant at $100^\\circ\\text{C}$ even when heat is continuously supplied?',
        solution: 'The supplied heat (latent heat of vaporization) is completely utilized to overcome intermolecular forces and convert liquid water into steam rather than increasing average kinetic energy.',
        difficulty: 'Basic',
      },
    ],
    practiceQuestions: [
      {
        id: 'c8-phy-matter-q1',
        question: 'Which process directly converts solid camphor into vapour without becoming a liquid?',
        options: ['Sublimation', 'Condensation', 'Melting', 'Evaporation'],
        correctIndex: 0,
        explanation: 'Sublimation is the direct transition from solid to gas on heating.',
      },
    ],
  },
  {
    id: 'c8-phy-measurement',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Physical Quantities & Measurement',
    description: 'Density, relative density, Eureka can measurements, and floating/sinking principles.',
    summary: 'Density is mass per unit volume ($\\rho = m/V$, SI unit $\\text{kg/m}^3$). Relative density is the dimensionless ratio of a substance’s density to water at $4^\\circ\\text{C}$.',
    formulaSheet: [
      '\\rho = \\frac{M}{V} \\quad (1\\text{ g/cm}^3 = 1000\\text{ kg/m}^3)',
      '\\text{RD} = \\frac{\\text{Density of substance}}{\\text{Density of water at } 4^\\circ\\text{C}}',
    ],
    topics: [
      {
        id: 'c8-phy-meas-1',
        title: 'Density & Determination of Irregular Solids',
        durationMinutes: 25,
        shortNotes: 'Measure mass with a beam balance and volume by water displacement in a measuring cylinder or Eureka can.',
        content: `Density measures how tightly mass is packed in a given volume:
$$\\rho = \\frac{M}{V}$$
To convert $\\text{g/cm}^3$ into SI units ($\\text{kg/m}^3$), multiply by $1000$.`,
        keyFormulas: ['\\rho = \\frac{M}{V}'],
        keyDefinitions: [
          'Relative Density (RD): Ratio of the mass of a given volume of substance to the mass of an equal volume of water at 4°C.',
        ],
      },
    ],
    solvedExamples: [
      {
        problem: 'An iron cube of mass $390\\text{ g}$ has a volume of $50\\text{ cm}^3$. Find its density in $\\text{g/cm}^3$ and $\\text{kg/m}^3$.',
        solution: '$\\rho = \\frac{390}{50} = 7.8\\text{ g/cm}^3 = 7.8 \\times 1000 = 7800\\text{ kg/m}^3$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-phy-force',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Force & Pressure',
    description: 'Turning effect of force (moment/torque), thrust, liquid pressure, and atmospheric pressure.',
    summary: 'Moment of force $= F \\times d$ (SI unit $\\text{N}\\cdot\\text{m}$). Pressure $= \\text{Thrust} / \\text{Area}$ (SI unit Pascal, $1\\text{ Pa} = 1\\text{ N/m}^2$). Liquid pressure increases with depth and density.',
    formulaSheet: [
      '\\text{Moment of Force} = F \\times d',
      'P = \\frac{F}{A} \\quad (\\text{unit: Pa})',
    ],
    topics: [
      {
        id: 'c8-phy-force-1',
        title: 'Moment of Force & Pressure in Solids and Fluids',
        durationMinutes: 25,
        shortNotes: 'Smaller contact area produces larger pressure for the same applied thrust.',
        content: `A force can produce linear motion or turning motion (moment of force = Force $\\times$ perpendicular distance from pivot). Pressure is normal force per unit area: $P = F/A$.`,
        keyFormulas: ['P = \\frac{F}{A}', '\\tau = F \\times d'],
      },
    ],
    solvedExamples: [
      {
        problem: 'A force of $60\\text{ N}$ acts normally on an area of $0.5\\text{ m}^2$. Calculate the pressure.',
        solution: '$P = \\frac{60}{0.5} = 120\\text{ Pa}$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-phy-energy',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Energy',
    description: 'Work, power, kinetic and potential energy, and the law of conservation of energy.',
    summary: 'Work $= F \\times s$ (Joule). Kinetic energy $KE = \\frac{1}{2}mv^2$, Potential energy $PE = mgh$, and Power $P = W/t$ (Watt). Energy only transforms from one form to another.',
    formulaSheet: [
      'W = F \\times s',
      'KE = \\frac{1}{2}mv^2, \\quad PE = mgh',
      'P = \\frac{W}{t}',
    ],
    topics: [
      {
        id: 'c8-phy-energy-1',
        title: 'Work, Mechanical Energy & Power',
        durationMinutes: 25,
        shortNotes: 'Total mechanical energy ($KE + PE$) stays constant during free fall.',
        content: `Work is done when a force displaces an object along its direction ($W = F \\cdot s$). Power measures how fast work is done: $P = W/t$ in Watts ($1\\text{ W} = 1\\text{ J/s}$).`,
      },
    ],
    solvedExamples: [
      {
        problem: 'Calculate the kinetic energy of a $4\\text{ kg}$ ball moving at $5\\text{ m/s}$.',
        solution: '$KE = \\frac{1}{2} \\times 4 \\times 5^2 = 2 \\times 25 = 50\\text{ J}$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-phy-light',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Light Energy',
    description: 'Refraction of light, dispersion through a glass prism, and spherical mirrors.',
    summary: 'Refraction occurs because light changes speed across transparent media. A prism disperses white light into VIBGYOR. Concave mirrors converge parallel rays; convex mirrors diverge rays and always form diminished virtual images.',
    formulaSheet: ['f = \\frac{R}{2} \\quad (\\text{Focal length of spherical mirror})'],
    topics: [
      {
        id: 'c8-phy-light-1',
        title: 'Refraction, Dispersion & Spherical Mirrors',
        durationMinutes: 25,
        shortNotes: 'Air to glass bends towards normal; glass to air bends away from normal.',
        content: `When light enters an optically denser medium (like glass or water) from air, its speed decreases and it bends towards the normal. White light splits into 7 colours (VIBGYOR) in a prism because violet bends most and red bends least.`,
      },
    ],
    solvedExamples: [
      {
        problem: 'If the radius of curvature of a concave mirror is $24\\text{ cm}$, find its focal length.',
        solution: '$f = \\frac{R}{2} = \\frac{24}{2} = 12\\text{ cm}$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-phy-heat',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Heat Transfer',
    description: 'Conduction, convection, radiation, thermos flask, and thermal expansion of solids, liquids, and gases.',
    summary: 'Conduction occurs primarily in solids, convection in fluids (liquids & gases), and radiation through vacuum. A vacuum flask minimizes all three heat losses.',
    formulaSheet: ['\\Delta L \\propto L_0 \\cdot \\Delta T'],
    topics: [
      {
        id: 'c8-phy-heat-1',
        title: 'Conduction, Convection, Radiation & Thermal Expansion',
        durationMinutes: 20,
        shortNotes: 'Gaps are left between railway tracks to allow linear expansion in summer.',
        content: `Metals expand on heating because molecular vibrations increase. Bimetallic strips bend on heating due to unequal expansion rates and are used in electric thermostats.`,
      },
    ],
  },
  {
    id: 'c8-phy-sound',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Sound',
    description: 'Wave characteristics (amplitude, wavelength, frequency), loudness, pitch, quality, and echo.',
    summary: 'Sound is a mechanical longitudinal wave that requires a medium. Pitch depends on frequency (Hz), loudness depends on amplitude squared, and audible human range is $20\\text{ Hz}$ to $20,000\\text{ Hz}$.',
    formulaSheet: ['v = f \\lambda', 'f = \\frac{1}{T}'],
    topics: [
      {
        id: 'c8-phy-sound-1',
        title: 'Amplitude, Time Period, Frequency & Pitch',
        durationMinutes: 25,
        shortNotes: 'Higher frequency produces a shriller (higher pitch) sound; larger amplitude produces louder sound.',
        content: `Sound is produced by vibrating bodies. Number of complete vibrations per second is frequency ($f = 1/T$, unit Hertz). Speed of sound in air at room temperature is $\\approx 340\\text{ m/s}$.`,
        keyFormulas: ['v = f\\lambda', 'f = \\frac{1}{T}'],
      },
    ],
    solvedExamples: [
      {
        problem: 'A sound wave of frequency $680\\text{ Hz}$ travels at $340\\text{ m/s}$ in air. Find its wavelength.',
        solution: '$\\lambda = \\frac{v}{f} = \\frac{340}{680} = 0.5\\text{ m}$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-phy-electricity',
    classLevel: '8',
    subjectId: 'physics',
    board: 'ICSE',
    title: 'Electricity',
    description: 'Static electricity, electroscope, lightning conductor, household circuits, fuses, and earthing.',
    summary: 'Like charges repel and unlike charges attract. Domestic circuits connect appliances in parallel at $220\\text{ V}$ with a fuse/MCB in the live wire and safety earthing on metallic bodies.',
    formulaSheet: ['E(\\text{kWh}) = \\frac{P(\\text{W}) \\times t(\\text{h})}{1000}'],
    topics: [
      {
        id: 'c8-phy-elec-1',
        title: 'Static Electricity & Domestic Safety Circuits',
        durationMinutes: 25,
        shortNotes: 'Live wire (brown/red), Neutral wire (blue/black), Earth wire (green/yellow).',
        content: `A gold-leaf electroscope detects electric charge and determines its polarity. In homes, all switches and fuses are strictly connected in the live wire so appliances become safe when switched off.`,
      },
    ],
  },

  // ================= CLASS 8 ICSE: CHEMISTRY =================
  {
    id: 'c8-chem-language',
    classLevel: '8',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Language of Chemistry & Reactions',
    description: 'Symbols, valency, radicals, writing chemical formulae, and balancing chemical equations.',
    summary: 'Chemical equations obey the Law of Conservation of Mass, requiring equal atoms of each element on both reactant and product sides.',
    topics: [
      {
        id: 'c8-chem-lang-1',
        title: 'Valency, Criss-Cross Formulae & Balancing Equations',
        durationMinutes: 25,
        shortNotes: 'Write positive radical first, negative radical second, then criss-cross valencies.',
        content: `Every chemical formula represents one molecule or formula unit. Examples: Calcium carbonate ($\\text{CaCO}_3$), Aluminium sulphate ($\\text{Al}_2(\\text{SO}_4)_3$), Ammonium chloride ($\\text{NH}_4\\text{Cl}$).`,
      },
    ],
  },
  {
    id: 'c8-chem-matter-changes',
    classLevel: '8',
    subjectId: 'chemistry',
    board: 'ICSE',
    title: 'Matter, Atomic Structure & Chemical Changes',
    description: 'Subatomic particles, physical vs chemical changes, elements, compounds, mixtures, Hydrogen, Water & Carbon.',
    summary: 'Atoms contain protons ($+1$), neutrons ($0$), and electrons ($-1$). Hydrogen reacts with oxygen to form neutral water; carbon exhibits allotropy (diamond, graphite, fullerene).',
    topics: [
      {
        id: 'c8-chem-atom-1',
        title: 'Atomic Structure, Hydrogen, Water & Carbon Compounds',
        durationMinutes: 30,
        shortNotes: 'Atomic number $Z =$ number of protons; Mass number $A = p + n$.',
        content: `Pure water is a universal solvent with anomalous expansion between $0^\\circ\\text{C}$ and $4^\\circ\\text{C}$. Hydrogen is prepared in the lab from granulated zinc and dilute $\\text{H}_2\\text{SO}_4$.`,
      },
    ],
  },

  // ================= CLASS 8 ICSE: BIOLOGY =================
  {
    id: 'c8-bio-transport',
    classLevel: '8',
    subjectId: 'biology',
    board: 'ICSE',
    title: 'Transport in Plants & Ecosystems',
    description: 'Xylem, phloem, osmosis, transpiration, reproduction in plants/animals, and ecosystem food chains.',
    summary: 'Xylem conducts water & minerals upward via transpiration pull; phloem translocates food bidirectionally. Ecosystems link producers, consumers, and decomposers.',
    topics: [
      {
        id: 'c8-bio-tr-1',
        title: 'Xylem, Phloem, Osmosis & Transpiration',
        durationMinutes: 25,
        shortNotes: 'Root hairs absorb water by osmosis through a semi-permeable membrane.',
        content: `Transpiration is the loss of water vapour from aerial parts (stomata) of a plant, creating suction pull and cooling the plant.`,
      },
    ],
  },
  {
    id: 'c8-bio-human',
    classLevel: '8',
    subjectId: 'biology',
    board: 'ICSE',
    title: 'Human Systems: Endocrine, Circulatory & Nervous',
    description: 'Hormones & adolescence, heart structure, blood vessels, neurons, reflex arc, and first aid.',
    summary: 'The double-circulatory heart pumps oxygenated blood via the aorta. Endocrine glands secrete hormones directly into the bloodstream; the nervous system coordinates rapid reflex responses.',
    topics: [
      {
        id: 'c8-bio-hum-1',
        title: 'Heart, Hormones & Reflex Actions',
        durationMinutes: 25,
        shortNotes: 'Arteries carry blood away from heart; veins carry blood towards heart with valves.',
        content: `Major endocrine glands: Pituitary (master gland), Thyroid (thyroxine), Pancreas (insulin), Adrenal (adrenaline).`,
      },
    ],
  },

  // ================= CLASS 8 ICSE: MATHEMATICS (Comprehensive Modules) =================
  {
    id: 'c8-math-numbers',
    classLevel: '8',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Rational Numbers, Exponents, Squares & Cubes',
    description: 'Properties of rational numbers, laws of exponents, square roots, and cube roots.',
    summary: 'Master closure/distributive properties of $p/q$ ($q \\ne 0$), laws of indices ($a^m \\cdot a^n = a^{m+n}$, $a^0 = 1$), and prime factorisation for square & cube roots.',
    formulaSheet: [
      'a^m \\times a^n = a^{m+n}, \\quad \\frac{a^m}{a^n} = a^{m-n}, \\quad a^{-n} = \\frac{1}{a^n}',
      '\\sqrt{a \\times b} = \\sqrt{a}\\times\\sqrt{b}',
    ],
    topics: [
      {
        id: 'c8-math-num-1',
        title: 'Rational Numbers & Laws of Exponents',
        durationMinutes: 25,
        shortNotes: 'Every terminating or repeating decimal can be expressed as a rational number $p/q$.',
        content: `For any non-zero rational base $a$:
$$a^m \\cdot a^n = a^{m+n}, \\quad (a^m)^n = a^{mn}, \\quad a^0 = 1$$`,
      },
      {
        id: 'c8-math-num-2',
        title: 'Squares, Square Roots, Cubes & Cube Roots',
        durationMinutes: 25,
        shortNotes: 'Group prime factors in pairs for square roots and triplets for cube roots.',
        content: `Example: $\\sqrt{144} = 12$ and $\\sqrt[3]{216} = 6$. Pythagorean triplets follow $2m, m^2-1, m^2+1$.`,
      },
    ],
    solvedExamples: [
      {
        problem: 'Evaluate $\\left(\\frac{2}{3}\\right)^{-2} \\times \\left(\\frac{2}{3}\\right)^{4}$.',
        solution: 'Using $a^m \\cdot a^n = a^{m+n}$, we get $\\left(\\frac{2}{3}\\right)^{-2+4} = \\left(\\frac{2}{3}\\right)^2 = \\frac{4}{9}$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-math-commercial',
    classLevel: '8',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Linear Equations, Variation, Percentage, Profit & Loss & Compound Interest',
    description: 'Solving linear equations, direct/inverse variation, discounts, GST, and compound interest.',
    summary: 'Direct variation satisfies $x/y = k$; inverse variation satisfies $xy = k$. Compound interest formula: $A = P(1 + R/100)^n$ and $CI = A - P$.',
    formulaSheet: [
      '\\text{Profit}\\% = \\frac{\\text{SP} - \\text{CP}}{\\text{CP}} \\times 100',
      'A = P\\left(1 + \\frac{R}{100}\\right)^n, \\quad \\text{CI} = A - P',
    ],
    topics: [
      {
        id: 'c8-math-com-1',
        title: 'Linear Equations & Direct / Inverse Variation',
        durationMinutes: 25,
        shortNotes: 'More workers means fewer days (inverse variation: $x_1 y_1 = x_2 y_2$).',
        content: `In linear equations with one variable ($ax + b = c$), isolate the variable using inverse arithmetic operations on both sides.`,
      },
      {
        id: 'c8-math-com-2',
        title: 'Percentage, Profit & Loss, and Compound Interest',
        durationMinutes: 30,
        shortNotes: 'Discount is always calculated on Marked Price (MP); Profit/Loss on Cost Price (CP).',
        content: `For annual compounding over $n$ years at $R\\%$ per annum:
$$A = P\\left(1 + \\frac{R}{100}\\right)^n$$`,
      },
    ],
    solvedExamples: [
      {
        problem: 'Find the Compound Interest on $₹10,000$ for $2$ years at $10\\%$ p.a.',
        solution: '$A = 10000(1.1)^2 = ₹12,100$, so $\\text{CI} = 12100 - 10000 = ₹2,100$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-math-algebra',
    classLevel: '8',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Algebraic Expressions & Factorisation',
    description: 'Polynomial multiplication, standard algebraic identities, splitting the middle term, and factorisation.',
    summary: 'Use $(a\\pm b)^2 = a^2 \\pm 2ab + b^2$ and $a^2 - b^2 = (a-b)(a+b)$ to expand and factorise polynomials cleanly.',
    formulaSheet: [
      '(a+b)^2 = a^2 + 2ab + b^2',
      '(a-b)^2 = a^2 - 2ab + b^2',
      'a^2 - b^2 = (a-b)(a+b)',
    ],
    topics: [
      {
        id: 'c8-math-alg-1',
        title: 'Standard Identities & Factorisation Techniques',
        durationMinutes: 25,
        shortNotes: 'Check for common monomial factors first, then apply identities or middle-term splitting.',
        content: `To factorise $x^2 + bx + c$, find two numbers $p, q$ such that $p + q = b$ and $pq = c$.`,
      },
    ],
    solvedExamples: [
      {
        problem: 'Factorise $x^2 + 7x + 12$.',
        solution: 'Since $3 + 4 = 7$ and $3 \\times 4 = 12$, $x^2 + 7x + 12 = (x + 3)(x + 4)$.',
        difficulty: 'Basic',
      },
    ],
  },
  {
    id: 'c8-math-geometry',
    classLevel: '8',
    subjectId: 'mathematics',
    board: 'ICSE',
    title: 'Geometry, Mensuration & Data Handling',
    description: 'Quadrilaterals, polygon angle sums, area/volume of cubes, cuboids & cylinders, and probability/charts.',
    summary: 'Sum of interior angles of an $n$-sided polygon is $(n-2)\\times 180^\\circ$. Cylinder TSA $= 2\\pi r(r + h)$ and Volume $= \\pi r^2 h$.',
    formulaSheet: [
      '\\text{Sum of interior angles} = (n - 2)\\times 180^\\circ',
      '\\text{Volume of Cylinder} = \\pi r^2 h',
      '\\text{TSA of Cube} = 6a^2',
    ],
    topics: [
      {
        id: 'c8-math-geo-1',
        title: 'Polygons, Mensuration (2D/3D) & Data Handling',
        durationMinutes: 30,
        shortNotes: 'Sum of exterior angles of ANY convex polygon is always $360^\\circ$.',
        content: `Data handling covers frequency tables, histograms, pie charts (central angle $= \\frac{\\text{Value}}{\\text{Total}}\\times 360^\\circ$), and elementary probability.`,
      },
    ],
  },

  // ================= CLASS 8 ICSE: ENGLISH (LANGUAGE & LITERATURE) =================
  {
    id: 'c8-englang-core',
    classLevel: '8',
    subjectId: 'english',
    board: 'ICSE',
    title: 'Grammar & Sentence Transformation',
    description: 'Active/Passive voice, Direct/Indirect speech, clauses, prepositions, and formal letters/essays.',
    summary: 'Master ICSE English Language precision (tenses, modals, synthesis, transformation of sentences) alongside structured composition.',
    topics: [
      {
        id: 'c8-englang-1',
        title: 'Voice, Reported Speech, Prepositions & Synthesis',
        durationMinutes: 25,
        shortNotes: 'In Passive Voice, the object of the active sentence becomes the subject using "be + past participle".',
        content: `Key ICSE Grammar rules:\n- Active to Passive: Always preserve the original tense.\n- Reported Speech: Shift present tenses back to past when reporting verb is in past tense.\n- Prepositions & Phrasal Verbs: Precision usage in ICSE Paper 1.`,
      },
      {
        id: 'c8-englang-2',
        title: 'Composition, Formal Letters, Notice & Email Writing',
        durationMinutes: 25,
        shortNotes: 'Structure essays with Hook Introduction, 3 Focused Body Paragraphs, and Crisp Conclusion.',
        content: `Follow authentic ICSE letter layouts, formal notice headings, concise email greetings, and unseen comprehension skills.`,
      },
    ],
  },
  {
    id: 'c8-englit-core',
    classLevel: '8',
    subjectId: 'english',
    board: 'ICSE',
    title: 'Prose, Poetry & Literary Devices',
    description: 'Short-story comprehension, poetic imagery, figurative language, and character appreciation.',
    summary: 'Identify metaphor, simile, personification, alliteration, irony, and theme development across ICSE Class 8 prose and poetry.',
    topics: [
      {
        id: 'c8-englit-1',
        title: 'Literary Devices, Theme Analysis & Character Sketches',
        durationMinutes: 25,
        shortNotes: 'Support every character judgment with direct textual evidence and context.',
        content: `Covers narrative point of view, poetic rhyme schemes, tone, symbolism, and structured reference-to-context answers.`,
      },
    ],
  },

  // ================= CLASS 8 ICSE: COMPUTER SCIENCE =================
  {
    id: 'c8-comp-core',
    classLevel: '8',
    subjectId: 'computer_science',
    board: 'ICSE',
    title: 'Fundamentals, OS, Networks, Programming & Java Fundamentals',
    description: 'Operating systems, networking & protocols, algorithms/flowcharts, and BlueJ Java fundamentals.',
    summary: 'Understand OS resource management, LAN/WAN topologies, flowchart symbols, and writing Java programs in BlueJ using primitive data types (`int`, `double`, `char`, `boolean`), operators, and `if-else`.',
    topics: [
      {
        id: 'c8-comp-1',
        title: 'Fundamentals, Operating Systems & Computer Networks',
        durationMinutes: 20,
        shortNotes: 'OS acts as an interface between user and hardware; TCP/IP governs internet data packets.',
        content: `Covers CPU/Memory hierarchy, GUI vs CUI operating systems, network topologies (Star, Bus, Ring), HTTP/HTTPS, and cyber safety.`,
      },
      {
        id: 'c8-comp-2',
        title: 'Algorithms, Flowcharts & Java Fundamentals (BlueJ)',
        durationMinutes: 30,
        shortNotes: 'Java is platform-independent ("Write Once, Run Anywhere") via JVM bytecode.',
        content: `Every Java program executes inside a class with \`public static void main(String[] args)\`.\nPrimitive types: \`byte, short, int, long, float, double, char, boolean\`. Conditional branching uses \`if / else if / else\` and \`switch\`.`,
      },
    ],
    solvedExamples: [
      {
        problem: 'Write a Java statement to declare an integer variable `marks` initialized to 95 and print it.',
        solution: '`int marks = 95; System.out.println("Marks = " + marks);`',
        difficulty: 'Basic',
      },
    ],
  },

  // ================= CLASS 8 ICSE: HISTORY & CIVICS =================
  {
    id: 'c8-hist-core',
    classLevel: '8',
    subjectId: 'history_civics',
    board: 'ICSE',
    title: 'Modern Indian History, Union Legislature, Executive & Judiciary',
    description: 'Period of transition, Revolt of 1857, Indian National Movement, Parliament, President, PM & Supreme Court.',
    summary: 'Trace India’s transition from company rule to independence alongside the three pillars of Indian democracy: Legislature (Lok Sabha & Rajya Sabha), Executive, and independent Judiciary.',
    topics: [
      {
        id: 'c8-hist-1',
        title: 'Period of Transition, 1857 & Indian Nationalism',
        durationMinutes: 25,
        shortNotes: 'Industrial Revolution, British expansion policies, and socio-religious reform movements.',
        content: `Covers the First War of Independence (1857), formation of the Indian National Congress (1885), Moderates vs Assertive Nationalists, and Gandhian mass movements.`,
      },
      {
        id: 'c8-hist-2',
        title: 'The Union Legislature, Executive & Judiciary',
        durationMinutes: 25,
        shortNotes: 'Lok Sabha (Lower House, 5-year term) & Rajya Sabha (Permanent Upper House).',
        content: `Parliament makes laws, passes the Union Budget, and exercises control over the Council of Ministers headed by the Prime Minister.`,
      },
    ],
  },

  // ================= CLASS 8 ICSE: GEOGRAPHY =================
  {
    id: 'c8-geo-core',
    classLevel: '8',
    subjectId: 'geography',
    board: 'ICSE',
    title: 'Topographic Maps, Population, Disasters & Map Work',
    description: 'Contours and settlement patterns on topo sheets, population dynamics, urbanisation, disasters, and Asia/India maps.',
    summary: 'Interpret brown contour lines (steep vs gentle slopes, conical hills, plateaus), drainage patterns, migration push/pull factors, and India/Asia physical & climatic features.',
    topics: [
      {
        id: 'c8-geo-1',
        title: 'Representation of Geographical Features (Maps & Contours)',
        durationMinutes: 25,
        shortNotes: 'Closely spaced contours = steep slope; widely spaced contours = gentle slope.',
        content: `Conventional signs on Survey of India maps: Blue for water bodies, Green for forests, Red for settlements/roads, Brown for contour elevation lines.`,
      },
      {
        id: 'c8-geo-2',
        title: 'Population Dynamics, Urbanisation & Disaster Management',
        durationMinutes: 20,
        shortNotes: 'Birth rate, death rate, migration push/pull factors, and preparedness for floods/earthquakes.',
        content: `Covers Smart Cities, satellite towns, natural vs human-made disasters, and India’s monsoon & natural vegetation belts.`,
      },
    ],
  },

  // ================= CLASS 8 ICSE: HINDI =================
  {
    id: 'c8-hindi-core',
    classLevel: '8',
    subjectId: 'hindi',
    board: 'ICSE',
    title: 'Hindi Vyakaran, Sahitya & Rachnatmak Lekhan',
    description: 'संधि, समास, मुहावरे, वाक्य-संशोधन, गद्य-पद्य पाठ एवं औपचारिक/अनौपचारिक पत्र तथा निबंध लेखन।',
    summary: 'ICSE कक्षा 8 हिंदी पाठ्यक्रम के अंतर्गत व्याकरण की शुद्धता (समास, उपसर्ग-प्रत्यय, अलंकार), गद्य-पद्य भावार्थ तथा रचनात्मक लेखन का अभ्यास करें।',
    topics: [
      {
        id: 'c8-hindi-1',
        title: 'हिंदी व्याकरण: संधि, समास, मुहावरे एवं वाक्य शुद्धि',
        durationMinutes: 25,
        shortNotes: 'समास के मुख्य छह भेद: अव्ययीभाव, तत्पुरुष, कर्मधारय, द्विगु, द्वंद्व, बहुव्रीहि।',
        content: `सही वर्तनी, विलोम-पर्यायवाची, संधि-विच्छेद तथा लोकोक्तियों का वाक्यों में सटीक प्रयोग परीक्षा में पूरे अंक दिलाता है।`,
      },
    ],
  },

  // ================= OFFICIAL CLASS 9 & CLASS 10 ICSE SYLLABI (ALL 10 SUBJECTS) =================
  ...ICSE_CLASS_9_CHAPTERS,
  ...ICSE_CLASS_10_CHAPTERS,

  // ================= JEE PREPARATION (Strictly Separated from Classes 8-10) =================
  {
    id: 'jee-phy-01',
    classLevel: 'jee_prep',
    subjectId: 'physics',
    board: 'JEE',
    title: 'Electric Charges, Gauss’s Law & Rotational Dynamics',
    description: 'Vector Coulomb’s law, Gauss’s theorem, rolling without slipping, and moment of inertia.',
    summary: 'JEE-level applications of $\\oint \\vec{E}\\cdot d\\vec{A} = q_{\\text{enc}}/\\varepsilon_0$ and pure rolling acceleration $a = \\frac{g\\sin\\theta}{1 + I/(MR^2)}$.',
    formulaSheet: [
      '\\oint \\vec{E} \\cdot d\\vec{A} = \\frac{q_{\\text{enc}}}{\\varepsilon_0}',
      'a = \\frac{g\\sin\\theta}{1 + I_{\\text{cm}}/(MR^2)}',
    ],
    topics: [
      {
        id: 'jee-phy-t1',
        title: 'Gauss’s Law & Symmetry Arguments',
        durationMinutes: 35,
        shortNotes: 'Exploit spherical, cylindrical, and planar Gaussian surfaces.',
        content: `Flux through any closed surface depends solely on net enclosed charge: $\\Phi_E = q_{\\text{enc}}/\\varepsilon_0$.`,
      },
    ],
  },
  {
    id: 'jee-math-01',
    classLevel: 'jee_prep',
    subjectId: 'mathematics',
    board: 'JEE',
    title: 'Definite Integrals & Matrices / Determinants',
    description: 'King’s property, Leibniz differentiation under integral sign, and adjoint determinant identities.',
    summary: 'King’s property $\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx$ and $|\\text{adj}(A)| = |A|^{n-1}$.',
    formulaSheet: [
      '\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx',
      '|\\text{adj}(A)| = |A|^{n-1}',
    ],
    topics: [
      {
        id: 'jee-math-t1',
        title: 'King’s Property & Definite Integration Tricks',
        durationMinutes: 35,
        shortNotes: 'Add $I$ and reflected $I$ to cancel complicated denominators.',
        content: `Essential JEE Main and Advanced integration reduction rules and determinant properties.`,
      },
    ],
  },
];

export const JEE_QUESTIONS: Question[] = CURATED_QUESTION_BANK;

export const QUIZZES_DATA: Quiz[] = [
  {
    id: 'quiz-icse8-phy',
    title: 'Class 8 ICSE Physics Concept Check',
    description: 'Sound, Force & Pressure, Light Energy, Heat Transfer & Electricity.',
    subjectId: 'physics',
    classLevel: '8',
    category: 'subject',
    timeLimitMinutes: 15,
    totalMarks: 20,
    questions: CURATED_QUESTION_BANK.filter((q) => q.classLevel === '8' && q.subjectId === 'physics').slice(0, 5),
  },
  {
    id: 'quiz-icse8-math',
    title: 'Class 8 ICSE Mathematics Mastery Sprint',
    description: 'Linear Equations, Compound Interest, Factorisation, Variation & Mensuration.',
    subjectId: 'mathematics',
    classLevel: '8',
    category: 'subject',
    timeLimitMinutes: 15,
    totalMarks: 20,
    questions: CURATED_QUESTION_BANK.filter((q) => q.classLevel === '8' && q.subjectId === 'mathematics').slice(0, 5),
  },
  {
    id: 'quiz-icse9-phy',
    title: 'Class 9 ICSE Physics Diagnostic',
    description: 'Vernier Calipers, Laws of Motion, Fluids & Archimedes’ Principle.',
    subjectId: 'physics',
    classLevel: '9',
    category: 'subject',
    timeLimitMinutes: 15,
    totalMarks: 20,
    questions: CURATED_QUESTION_BANK.filter((q) => q.classLevel === '9' && q.subjectId === 'physics').slice(0, 5),
  },
  {
    id: 'quiz-icse9-math',
    title: 'Class 9 ICSE Mathematics Sprint',
    description: 'Expansions, Factorisation, Logarithms, Trigonometry & Coordinate Geometry.',
    subjectId: 'mathematics',
    classLevel: '9',
    category: 'subject',
    timeLimitMinutes: 15,
    totalMarks: 20,
    questions: CURATED_QUESTION_BANK.filter((q) => q.classLevel === '9' && q.subjectId === 'mathematics').slice(0, 5),
  },
  {
    id: 'quiz-icse10-phy',
    title: 'Class 10 ICSE Board Physics Check',
    description: 'Lenses, Machines, Household Circuits, Sound Echoes & Radioactivity.',
    subjectId: 'physics',
    classLevel: '10',
    category: 'subject',
    timeLimitMinutes: 15,
    totalMarks: 20,
    questions: CURATED_QUESTION_BANK.filter((q) => q.classLevel === '10' && q.subjectId === 'physics').slice(0, 5),
  },
  {
    id: 'quiz-icse10-math',
    title: 'Class 10 ICSE Board Mathematics Mock',
    description: 'Quadratic Equations, Remainder Theorem, Cyclic Quadrilaterals, Trig & Probability.',
    subjectId: 'mathematics',
    classLevel: '10',
    category: 'subject',
    timeLimitMinutes: 15,
    totalMarks: 20,
    questions: CURATED_QUESTION_BANK.filter((q) => q.classLevel === '10' && q.subjectId === 'mathematics').slice(0, 5),
  },
  {
    id: 'quiz-fnd-olympiad',
    title: 'JEE Foundation & Olympiad Sprint',
    description: 'Algebra, Number Theory, Mole Concept, and Kinematics foundation problems.',
    subjectId: 'mathematics',
    classLevel: 'jee_foundation',
    category: 'jee_foundation',
    timeLimitMinutes: 15,
    totalMarks: 16,
    questions: CURATED_QUESTION_BANK.filter((q) => q.examType === 'JEE Foundation').slice(0, 4),
  },
  {
    id: 'quiz-jee-main-phy',
    title: 'JEE Main Physics High-Yield Mock',
    description: 'Rotational Dynamics, Electrostatics, Optics, and Thermodynamics.',
    subjectId: 'physics',
    classLevel: 'jee_prep',
    category: 'jee_main',
    timeLimitMinutes: 20,
    totalMarks: 16,
    questions: CURATED_QUESTION_BANK.filter((q) => q.examType === 'JEE Main' && q.subjectId === 'physics').slice(0, 4),
  },
];

export const NOTICES_DATA: Notice[] = [
  {
    id: 'not-01',
    title: 'Class 8, 9 & 10 ICSE Complete 10-Subject Portals Live',
    content: 'All 10 CISCE ICSE subjects (Physics, Chemistry, Biology, Mathematics, English Language, English Literature, Hindi, Computer Science, History & Civics, Geography) are now live with dedicated Class 8, Class 9, and Class 10 portals.',
    priority: 'high',
    category: 'Academic',
    publishedAt: '2026-11-16',
    isPinned: true,
    isPublished: true,
  },
  {
    id: 'not-02',
    title: 'Dynamic 8-Question Quiz Lab & Leaderboard XP System Active',
    content: 'Earn Knowledge XP automatically by completing quizzes, daily study tasks, chapter practice, and maintaining daily learning streaks.',
    priority: 'normal',
    category: 'Announcement',
    publishedAt: '2026-11-13',
    isPinned: false,
    isPublished: true,
  },
  {
    id: 'not-03',
    title: 'Study Time Tracker & Daily Goal Analytics Available',
    content: 'Use the live Study Timer on your Dashboard to log real study sessions by subject and track daily and weekly completion progress.',
    priority: 'normal',
    category: 'General',
    publishedAt: '2026-11-12',
    isPinned: false,
    isPublished: true,
  },
];

export const INITIAL_STUDY_TASKS: StudyTask[] = [
  {
    id: 'task-1',
    title: 'Revise Class 8 ICSE Sound & Wave Speed formula ($v = f\\lambda$)',
    subjectId: 'physics',
    chapter: 'Sound',
    dueDate: 'Today, 8:00 PM',
    completed: false,
    status: 'in_progress',
    priority: 'high',
    notes: 'Practice 5 numerical problems on echo and wavelength',
  },
  {
    id: 'task-2',
    title: 'Solve 10 problems on Factorisation & Linear Equations',
    subjectId: 'mathematics',
    chapter: 'Factorisation',
    dueDate: 'Today, 9:30 PM',
    completed: false,
    status: 'not_started',
    priority: 'high',
  },
  {
    id: 'task-3',
    title: 'Review Language of Chemistry valency table & formulas',
    subjectId: 'chemistry',
    chapter: 'Language of Chemistry & Reactions',
    dueDate: 'Tomorrow, 5:00 PM',
    completed: false,
    status: 'not_started',
    priority: 'medium',
  },
  {
    id: 'task-4',
    title: 'Attempt NEXORA Dynamic 8-Question Quiz',
    subjectId: 'physics',
    chapter: 'Force & Pressure',
    dueDate: 'Today, 11:30 PM',
    completed: false,
    status: 'not_started',
    priority: 'medium',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Dynamic Quiz Lab & XP Ready',
    message: 'Start a fresh 8-question quiz for your exact class level and earn XP on the Leaderboard.',
    timestamp: '10 min ago',
    type: 'quiz',
    read: false,
  },
];

export interface PeriodicElement {
  number: number;
  symbol: string;
  name: string;
  mass: number;
  category: 'nonmetal' | 'noble_gas' | 'alkali_metal' | 'alkaline_earth' | 'metalloid' | 'halogen' | 'transition_metal' | 'post_transition';
  group: number;
  period: number;
  electronConfig: string;
  electronegativity?: number;
  summary: string;
}

export const PERIODIC_ELEMENTS: PeriodicElement[] = [
  { number: 1, symbol: 'H', name: 'Hydrogen', mass: 1.008, category: 'nonmetal', group: 1, period: 1, electronConfig: '1s¹', electronegativity: 2.2, summary: 'Most abundant chemical substance in the universe. Highly flammable diatomic gas.' },
  { number: 2, symbol: 'He', name: 'Helium', mass: 4.003, category: 'noble_gas', group: 18, period: 1, electronConfig: '1s²', summary: 'Colorless, odorless, inert monatomic gas.' },
  { number: 3, symbol: 'Li', name: 'Lithium', mass: 6.94, category: 'alkali_metal', group: 1, period: 2, electronConfig: '[He] 2s¹', electronegativity: 0.98, summary: 'Soft, silvery-white alkali metal used in batteries.' },
  { number: 4, symbol: 'Be', name: 'Beryllium', mass: 9.012, category: 'alkaline_earth', group: 2, period: 2, electronConfig: '[He] 2s²', electronegativity: 1.57, summary: 'Forms divalent bonds with high covalent character.' },
  { number: 5, symbol: 'B', name: 'Boron', mass: 10.81, category: 'metalloid', group: 13, period: 2, electronConfig: '[He] 2s² 2p¹', electronegativity: 2.04, summary: 'Low abundance metalloid forming covalent networks.' },
  { number: 6, symbol: 'C', name: 'Carbon', mass: 12.011, category: 'nonmetal', group: 14, period: 2, electronConfig: '[He] 2s² 2p²', electronegativity: 2.55, summary: 'Basis of all organic chemistry via catenation.' },
  { number: 7, symbol: 'N', name: 'Nitrogen', mass: 14.007, category: 'nonmetal', group: 15, period: 2, electronConfig: '[He] 2s² 2p³', electronegativity: 3.04, summary: 'Forms 78% of Earth’s atmosphere as N≡N.' },
  { number: 8, symbol: 'O', name: 'Oxygen', mass: 15.999, category: 'nonmetal', group: 16, period: 2, electronConfig: '[He] 2s² 2p⁴', electronegativity: 3.44, summary: 'Essential oxidizer supporting respiration and combustion.' },
  { number: 9, symbol: 'F', name: 'Fluorine', mass: 18.998, category: 'halogen', group: 17, period: 2, electronConfig: '[He] 2s² 2p⁵', electronegativity: 3.98, summary: 'The most electronegative element.' },
  { number: 10, symbol: 'Ne', name: 'Neon', mass: 20.18, category: 'noble_gas', group: 18, period: 2, electronConfig: '[He] 2s² 2p⁶', summary: 'Inert noble gas glowing reddish-orange in discharge tubes.' },
  { number: 11, symbol: 'Na', name: 'Sodium', mass: 22.99, category: 'alkali_metal', group: 1, period: 3, electronConfig: '[Ne] 3s¹', electronegativity: 0.93, summary: 'Soft alkali metal reacting vigorously with water.' },
  { number: 12, symbol: 'Mg', name: 'Magnesium', mass: 24.305, category: 'alkaline_earth', group: 2, period: 3, electronConfig: '[Ne] 3s²', electronegativity: 1.31, summary: 'Essential element in chlorophyll.' },
  { number: 13, symbol: 'Al', name: 'Aluminium', mass: 26.982, category: 'post_transition', group: 13, period: 3, electronConfig: '[Ne] 3s² 3p¹', electronegativity: 1.61, summary: 'Lightweight corrosion-resistant metal.' },
  { number: 14, symbol: 'Si', name: 'Silicon', mass: 28.085, category: 'metalloid', group: 14, period: 3, electronConfig: '[Ne] 3s² 3p²', electronegativity: 1.9, summary: 'Backbone of modern semiconductors.' },
  { number: 15, symbol: 'P', name: 'Phosphorus', mass: 30.974, category: 'nonmetal', group: 15, period: 3, electronConfig: '[Ne] 3s² 3p³', electronegativity: 2.19, summary: 'Essential in DNA and ATP.' },
  { number: 16, symbol: 'S', name: 'Sulfur', mass: 32.06, category: 'nonmetal', group: 16, period: 3, electronConfig: '[Ne] 3s² 3p⁴', electronegativity: 2.58, summary: 'Yellow solid forming S₈ rings.' },
  { number: 17, symbol: 'Cl', name: 'Chlorine', mass: 35.45, category: 'halogen', group: 17, period: 3, electronConfig: '[Ne] 3s² 3p⁵', electronegativity: 3.16, summary: 'Yellow-green halogen used as disinfectant.' },
  { number: 18, symbol: 'Ar', name: 'Argon', mass: 39.948, category: 'noble_gas', group: 18, period: 3, electronConfig: '[Ne] 3s² 3p⁶', summary: 'Inert shielding gas (~0.93% of atmosphere).' },
  { number: 19, symbol: 'K', name: 'Potassium', mass: 39.098, category: 'alkali_metal', group: 1, period: 4, electronConfig: '[Ar] 4s¹', electronegativity: 0.82, summary: 'Vital electrolyte for nerve conduction.' },
  { number: 20, symbol: 'Ca', name: 'Calcium', mass: 40.078, category: 'alkaline_earth', group: 2, period: 4, electronConfig: '[Ar] 4s²', electronegativity: 1.0, summary: 'Essential for bones, teeth, and muscles.' },
  { number: 26, symbol: 'Fe', name: 'Iron', mass: 55.845, category: 'transition_metal', group: 8, period: 4, electronConfig: '[Ar] 3d⁶ 4s²', electronegativity: 1.83, summary: 'Core of hemoglobin carrying oxygen.' },
  { number: 29, symbol: 'Cu', name: 'Copper', mass: 63.546, category: 'transition_metal', group: 11, period: 4, electronConfig: '[Ar] 3d¹⁰ 4s¹', electronegativity: 1.9, summary: 'High thermal and electrical conductivity.' },
  { number: 30, symbol: 'Zn', name: 'Zinc', mass: 65.38, category: 'transition_metal', group: 12, period: 4, electronConfig: '[Ar] 3d¹⁰ 4s²', electronegativity: 1.65, summary: 'Used in galvanization to prevent rusting.' },
  { number: 35, symbol: 'Br', name: 'Bromine', mass: 79.904, category: 'halogen', group: 17, period: 4, electronConfig: '[Ar] 3d¹⁰ 4s² 4p⁵', electronegativity: 2.96, summary: 'Red-brown liquid halogen at room temperature.' },
];
