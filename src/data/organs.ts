export type OrganId =
  | 'mouth'
  | 'throat'
  | 'lungs'
  | 'heart'
  | 'brain'
  | 'stomach'
  | 'liver'
  | 'kidneys'
  | 'intestines';

export type ToolId = 'laser' | 'serum' | 'repair';

export type AilmentVisual =
  | 'plaque'
  | 'bacteria'
  | 'virus'
  | 'ulcer'
  | 'mucus'
  | 'lipid'
  | 'stone'
  | 'amyloid'
  | 'inflammation';

export interface ToolDef {
  id: ToolId;
  key: string;
  name: string;
  shortName: string;
  color: string;
  hex: number;
  desc: string;
  targets: string;
}

export const TOOLS: Record<ToolId, ToolDef> = {
  laser: {
    id: 'laser',
    key: '1',
    name: 'Nano-Laser Ablator',
    shortName: 'Laser',
    color: '#22d3ee',
    hex: 0x22d3ee,
    desc: 'Precision optical micro-beam that shatters mineral deposits and clears waxy plaque.',
    targets: 'Plaque · Stones · Tangles · Tar'
  },
  serum: {
    id: 'serum',
    key: '2',
    name: 'Bio-Antibiotic Serum',
    shortName: 'Serum',
    color: '#34d399',
    hex: 0x34d399,
    desc: 'Targeted antimicrobial stream that neutralizes bacteria, viruses, and pathogens.',
    targets: 'Bacteria · Viruses · Infection'
  },
  repair: {
    id: 'repair',
    key: '3',
    name: 'Tissue Repair Pulse',
    shortName: 'Repair',
    color: '#f472b6',
    hex: 0xf472b6,
    desc: 'Regenerative stem-signal gel that soothes inflammation and rebuilds damaged walls.',
    targets: 'Ulcers · Inflammation · Tears'
  }
};

export const TOOL_LIST: ToolDef[] = [TOOLS.laser, TOOLS.serum, TOOLS.repair];

export interface AilmentSpec {
  id: string;
  organId: OrganId;
  name: string;
  medicalTerm: string;
  tool: ToolId;
  visual: AilmentVisual;
  /** Offset relative to organ center */
  offset: [number, number, number];
  scale: number;
  cause: string;
  cureFact: string;
  maxHp: number;
}

export interface OrganQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface OrganSpec {
  id: OrganId;
  name: string;
  system: string;
  shortDesc: string;
  overview: string;
  center: [number, number, number];
  /** Semi-axes for elliptical organic chamber containment */
  radii: [number, number, number];
  /** Ship spawn position when autopilot-warping to this organ */
  entryPoint: [number, number, number];
  /** Direction the ship looks upon arrival */
  lookAt: [number, number, number];
  /** Primary theme color for HUD & markers */
  accent: string;
  accentHex: number;
  /** Ambient / fog tint inside the organ */
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  tissueHex: number;
  lightHex: number;
  /** SVG body map coordinates in 0..160 x 0..240 space */
  mapPos: [number, number];
  facts: { label: string; value: string }[];
  parts: { name: string; role: string }[];
  conditions: string[];
  quiz: OrganQuiz;
  ailments: AilmentSpec[];
}

export interface TunnelSpec {
  id: string;
  from: OrganId;
  to: OrganId;
  labelTo: string;
  labelFrom: string;
  colorHex: number;
  radius: number;
  /** Smooth 3D control points from `from` organ interior to `to` organ interior */
  points: [number, number, number][];
}

export const ORGANS: OrganSpec[] = [
  {
    id: 'mouth',
    name: 'Oral Cavity',
    system: 'Digestive Entry',
    shortDesc: 'Teeth, tongue & salivary glands',
    overview:
      'The mouth is the gateway of both the digestive and respiratory systems. Teeth mechanically break down food while saliva (packed with amylase enzymes) begins digesting starches and protects enamel.',
    center: [0, 26, 18],
    radii: [15, 11, 16],
    entryPoint: [0, 26.2, 31],
    lookAt: [0, 25.5, 12],
    accent: '#fb7185',
    accentHex: 0xfb7185,
    bgHex: 0x3b1520,
    fogHex: 0x4b1d28,
    fogDensity: 0.014,
    tissueHex: 0xd96b78,
    lightHex: 0xffd1c7,
    mapPos: [80, 44],
    facts: [
      { label: 'Adult Teeth', value: '32 permanent' },
      { label: 'Daily Saliva', value: '0.5 – 1.5 L' },
      { label: 'Taste Buds', value: '~10,000' },
      { label: 'Hardest Tissue', value: 'Tooth Enamel' }
    ],
    parts: [
      { name: 'Enamel', role: 'Mineralized outer shell shielding teeth from acids.' },
      { name: 'Tongue', role: 'Muscular organ for tasting, swallowing, and speech.' },
      { name: 'Uvula', role: 'Soft tissue flap helping prevent food entering nasal passage.' },
      { name: 'Tonsils', role: 'Lymphoid tissue trapping incoming germs.' }
    ],
    conditions: ['Dental Plaque Biofilm', 'Enamel Caries (Cavities)', 'Gingivitis / Oral Bacteria'],
    quiz: {
      question: 'Which enzyme in saliva starts breaking down starch in the mouth?',
      options: ['Pepsin', 'Amylase', 'Lipase', 'Trypsin'],
      correctIndex: 1,
      explanation: 'Salivary amylase hydrolyzes complex starches into simpler sugars right as you chew!'
    },
    ailments: [
      {
        id: 'mouth-plaque-1',
        organId: 'mouth',
        name: 'Dental Plaque Biofilm',
        medicalTerm: 'Calcified Biofilm',
        tool: 'laser',
        visual: 'plaque',
        offset: [-7.5, -3.2, 2.5],
        scale: 1.5,
        cause: 'Sticky bacterial film hardening near molar enamel from trapped sugars.',
        cureFact: 'Clearing plaque prevents acids from eroding tooth enamel into cavities.',
        maxHp: 100
      },
      {
        id: 'mouth-bacteria-1',
        organId: 'mouth',
        name: 'Molar Bacterial Colony',
        medicalTerm: 'Streptococcus mutans',
        tool: 'serum',
        visual: 'bacteria',
        offset: [7.6, 2.9, -1.5],
        scale: 1.45,
        cause: 'Sugar-fermenting bacteria multiplying in warm crevices between teeth.',
        cureFact: 'Antibacterial serum stops acid production and protects surrounding gums.',
        maxHp: 100
      },
      {
        id: 'mouth-ulcer-1',
        organId: 'mouth',
        name: 'Oral Canker Lesion',
        medicalTerm: 'Aphthous Ulcer',
        tool: 'repair',
        visual: 'ulcer',
        offset: [1.5, -4.8, -5.5],
        scale: 1.35,
        cause: 'Minor mucosal tear or irritation on the inner mouth lining.',
        cureFact: 'Tissue repair gel accelerates epithelial regeneration and calms pain.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'throat',
    name: 'Pharynx & Esophagus',
    system: 'Upper Air & Food Junction',
    shortDesc: 'Swallowing hub linking trachea & stomach',
    overview:
      'The pharynx serves as the crossroads separating air (directed through the trachea to the lungs) from food (propelled down the muscular esophagus to the stomach via wave-like peristalsis).',
    center: [0, 14, -10],
    radii: [11, 14, 11],
    entryPoint: [0, 18.5, -4],
    lookAt: [0, 10, -14],
    accent: '#fb923c',
    accentHex: 0xfb923c,
    bgHex: 0x3b1b18,
    fogHex: 0x4b211c,
    fogDensity: 0.017,
    tissueHex: 0xc96b5c,
    lightHex: 0xffbfa3,
    mapPos: [80, 65],
    facts: [
      { label: 'Esophagus Length', value: '~25 cm' },
      { label: 'Swallow Speed', value: '4 – 8 sec' },
      { label: 'Key Motion', value: 'Peristalsis' },
      { label: 'Safety Flap', value: 'Epiglottis' }
    ],
    parts: [
      { name: 'Epiglottis', role: 'Cartilage flap that seals the windpipe while swallowing.' },
      { name: 'Pharynx', role: 'Muscular crossroads connecting mouth, nose, and throat.' },
      { name: 'Peristaltic Rings', role: 'Circular smooth muscles squeezing food downward.' },
      { name: 'Vocal Cords', role: 'Bands in the larynx that vibrate to produce speech.' }
    ],
    conditions: ['Viral Pharyngitis', 'Esophageal Inflammation', 'Throat Mucus Congestion'],
    quiz: {
      question: 'What wave-like muscular action pushes food down the esophagus to the stomach?',
      options: ['Diffusion', 'Peristalsis', 'Osmosis', 'Filtration'],
      correctIndex: 1,
      explanation: 'Peristalsis uses coordinated rhythmic contractions of smooth muscle rings to propel food.'
    },
    ailments: [
      {
        id: 'throat-virus-1',
        organId: 'throat',
        name: 'Viral Sore Cluster',
        medicalTerm: 'Viral Pharyngitis',
        tool: 'serum',
        visual: 'virus',
        offset: [-5.8, 3.5, 1.0],
        scale: 1.5,
        cause: 'Airborne viral particles latching onto moist pharyngeal tissue.',
        cureFact: 'Targeted serum blocks viral replication so immune cells clear the throat.',
        maxHp: 100
      },
      {
        id: 'throat-inflame-1',
        organId: 'throat',
        name: 'Reflux Irritation Patch',
        medicalTerm: 'Esophagitis',
        tool: 'repair',
        visual: 'inflammation',
        offset: [5.5, -3.0, -1.5],
        scale: 1.5,
        cause: 'Stomach acid splash irritating the delicate lower throat lining.',
        cureFact: 'Soothing repair gel restores the protective mucosal barrier.',
        maxHp: 100
      },
      {
        id: 'throat-mucus-1',
        organId: 'throat',
        name: 'Hardened Mucus Plug',
        medicalTerm: 'Thickened Secretion',
        tool: 'laser',
        visual: 'mucus',
        offset: [0.5, -7.2, 4.2],
        scale: 1.35,
        cause: 'Dehydrated mucus trapping dust and irritants at the airway junction.',
        cureFact: 'Breaking down dense mucus restores smooth breathing and swallowing.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'lungs',
    name: 'Lungs & Alveoli',
    system: 'Respiratory System',
    shortDesc: 'Oxygen exchange across millions of sacs',
    overview:
      'Air travels through cartilage-ringed bronchi into spongy lungs packed with ~300 million microscopic alveoli. Here, oxygen diffuses into red blood cells while carbon dioxide is exhaled out.',
    center: [34, 4, -14],
    radii: [19, 16, 15],
    entryPoint: [21, 5.5, -11],
    lookAt: [38, 3.5, -15],
    accent: '#38bdf8',
    accentHex: 0x38bdf8,
    bgHex: 0x182b3b,
    fogHex: 0x1e384b,
    fogDensity: 0.015,
    tissueHex: 0xb67a8a,
    lightHex: 0x99e9ff,
    mapPos: [106, 94],
    facts: [
      { label: 'Alveoli Count', value: '~300 million' },
      { label: 'Surface Area', value: '~70 m² (tennis court)' },
      { label: 'Daily Breaths', value: '~20,000' },
      { label: 'Gas Exchange', value: 'O₂ in · CO₂ out' }
    ],
    parts: [
      { name: 'Trachea & Bronchi', role: 'Cartilage-supported airways branching into both lungs.' },
      { name: 'Alveoli', role: 'Thin-walled air sacs where gas diffusion happens.' },
      { name: 'Capillaries', role: 'Micro-vessels wrapping alveoli to load oxygen.' },
      { name: 'Diaphragm', role: 'Dome muscle beneath lungs driving every inhale.' }
    ],
    conditions: ['Mucus Plugging', 'Particulate Tar Spores', 'Bronchial Inflammation'],
    quiz: {
      question: 'Which microscopic lung structures perform oxygen and CO₂ exchange?',
      options: ['Nephrons', 'Alveoli', 'Villi', 'Neurons'],
      correctIndex: 1,
      explanation: 'Alveoli have paper-thin walls surrounded by capillaries for rapid gas diffusion.'
    },
    ailments: [
      {
        id: 'lungs-mucus-1',
        organId: 'lungs',
        name: 'Blocked Alveolar Sac',
        medicalTerm: 'Mucus Congestion',
        tool: 'laser',
        visual: 'mucus',
        offset: [6.0, 5.2, -3.5],
        scale: 1.7,
        cause: 'Excess mucus and trapped particulates blocking oxygen diffusion.',
        cureFact: 'Clearing airway plugs dramatically increases blood oxygen saturation.',
        maxHp: 100
      },
      {
        id: 'lungs-virus-1',
        organId: 'lungs',
        name: 'Bronchial Viral Cluster',
        medicalTerm: 'Acute Bronchitis',
        tool: 'serum',
        visual: 'virus',
        offset: [-4.5, -5.0, 4.5],
        scale: 1.55,
        cause: 'Respiratory viruses triggering swelling along the branching airways.',
        cureFact: 'Neutralizing the virus relieves airway constriction and coughing.',
        maxHp: 100
      },
      {
        id: 'lungs-inflame-1',
        organId: 'lungs',
        name: 'Inflamed Air Sac Tissue',
        medicalTerm: 'Alveolitis',
        tool: 'repair',
        visual: 'inflammation',
        offset: [9.5, -3.2, 2.0],
        scale: 1.6,
        cause: 'Chronic irritation damaging the fragile single-cell alveolar membrane.',
        cureFact: 'Repair pulses restore elastic recoil needed for deep effortless breaths.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'heart',
    name: 'Heart',
    system: 'Cardiovascular System',
    shortDesc: '4-chamber muscular blood pump',
    overview:
      'Your heart is a tireless four-chambered pump beating roughly 100,000 times daily. One-way valves prevent backflow as deoxygenated blood flows to the lungs and oxygen-rich blood surges to the whole body.',
    center: [-30, 3, -12],
    radii: [17, 16, 16],
    entryPoint: [-18, 4.5, -9],
    lookAt: [-33, 2.5, -13],
    accent: '#ef4444',
    accentHex: 0xef4444,
    bgHex: 0x3b0c14,
    fogHex: 0x4d111a,
    fogDensity: 0.015,
    tissueHex: 0xa82538,
    lightHex: 0xff8095,
    mapPos: [68, 98],
    facts: [
      { label: 'Daily Beats', value: '~100,000' },
      { label: 'Blood Pumped', value: '~7,200 L / day' },
      { label: 'Chambers', value: '2 Atria · 2 Ventricles' },
      { label: 'Weight', value: '250 – 350 g' }
    ],
    parts: [
      { name: 'Myocardium', role: 'Thick specialized muscle wall that never fatigues.' },
      { name: 'Heart Valves', role: 'One-way flaps creating the classic "lub-dub" sound.' },
      { name: 'Aorta', role: 'Body’s largest artery distributing oxygenated blood.' },
      { name: 'Coronary Vessels', role: 'Feed oxygen directly to the heart muscle itself.' }
    ],
    conditions: ['Arterial Plaque', 'Micro Blood Clot', 'Myocardial Strain'],
    quiz: {
      question: 'What prevents blood from flowing backward between heart chambers?',
      options: ['Alveoli', 'One-way valves', 'Ligaments', 'Tendons'],
      correctIndex: 1,
      explanation: 'Four precision valves open and snap shut with every beat—creating the "lub-dub" sound!'
    },
    ailments: [
      {
        id: 'heart-plaque-1',
        organId: 'heart',
        name: 'Atherosclerotic Plaque',
        medicalTerm: 'Arterial Stenosis',
        tool: 'laser',
        visual: 'plaque',
        offset: [-6.5, 4.2, -3.5],
        scale: 1.75,
        cause: 'Waxy cholesterol and lipid buildup narrowing vital vessel walls.',
        cureFact: 'Ablating arterial plaque restores smooth laminar blood flow.',
        maxHp: 100
      },
      {
        id: 'heart-bacteria-1',
        organId: 'heart',
        name: 'Valve Micro-Infection',
        medicalTerm: 'Endocarditis',
        tool: 'serum',
        visual: 'bacteria',
        offset: [4.8, -3.8, -5.0],
        scale: 1.5,
        cause: 'Bloodborne bacteria colonizing delicate heart valve leaflets.',
        cureFact: 'Rapid serum therapy protects heart valves from scarring.',
        maxHp: 100
      },
      {
        id: 'heart-repair-1',
        organId: 'heart',
        name: 'Strained Muscle Wall',
        medicalTerm: 'Myocardial Micro-Tear',
        tool: 'repair',
        visual: 'inflammation',
        offset: [-3.5, -5.5, 5.2],
        scale: 1.65,
        cause: 'High blood pressure stressing cardiac muscle fibers.',
        cureFact: 'Regenerative pulsing stabilizes electrical conduction and pumping power.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'brain',
    name: 'Brain',
    system: 'Nervous System',
    shortDesc: '86 billion neurons & synaptic command',
    overview:
      'Protected inside the skull, the brain orchestrates thought, memory, movement, senses, and every involuntary heartbeat. Approximately 86 billion neurons communicate using lightning-fast electrical and chemical signals.',
    center: [-16, 46, -10],
    radii: [19, 14, 17],
    entryPoint: [-19, 36, -9],
    lookAt: [-15, 47, -11],
    accent: '#a78bfa',
    accentHex: 0xa78bfa,
    bgHex: 0x131130,
    fogHex: 0x1b1742,
    fogDensity: 0.013,
    tissueHex: 0x4f4678,
    lightHex: 0x9bd2ff,
    mapPos: [80, 20],
    facts: [
      { label: 'Neurons', value: '~86 billion' },
      { label: 'Energy Use', value: '20% of body energy' },
      { label: 'Signal Speed', value: 'Up to 120 m/s' },
      { label: 'Water Content', value: '~75%' }
    ],
    parts: [
      { name: 'Cerebral Cortex', role: 'Folded outer layer driving thought, speech, and perception.' },
      { name: 'Synapses', role: 'Microscopic gaps where neurotransmitters leap between neurons.' },
      { name: 'Cerebellum', role: 'Coordinates smooth balance, posture, and fine movement.' },
      { name: 'Brainstem', role: 'Regulates automatic breathing, heart rate, and sleep.' }
    ],
    conditions: ['Amyloid Protein Tangles', 'Neuro-Inflammation', 'Blood-Brain Infection'],
    quiz: {
      question: 'Roughly what percentage of the body’s total energy does the resting brain consume?',
      options: ['2%', '5%', '20%', '50%'],
      correctIndex: 2,
      explanation: 'Even though it is only ~2% of body weight, the brain burns about 20% of our daily energy!'
    },
    ailments: [
      {
        id: 'brain-amyloid-1',
        organId: 'brain',
        name: 'Amyloid Protein Tangle',
        medicalTerm: 'Synaptic Plaque',
        tool: 'laser',
        visual: 'amyloid',
        offset: [7.5, 4.5, -2.5],
        scale: 1.75,
        cause: 'Misfolded protein clumps disrupting electrical signals across synapses.',
        cureFact: 'Clearing tangles restores high-speed neural communication.',
        maxHp: 100
      },
      {
        id: 'brain-inflame-1',
        organId: 'brain',
        name: 'Cortex Inflammation',
        medicalTerm: 'Neuro-Inflammation',
        tool: 'repair',
        visual: 'inflammation',
        offset: [-7.0, 2.5, -4.5],
        scale: 1.65,
        cause: 'Overactive immune signaling swelling sensitive glial tissue.',
        cureFact: 'Repair therapy calms glial swelling and shields myelin insulation.',
        maxHp: 100
      },
      {
        id: 'brain-virus-1',
        organId: 'brain',
        name: 'Meningeal Pathogen',
        medicalTerm: 'Viral Encephalitis',
        tool: 'serum',
        visual: 'virus',
        offset: [1.2, -3.8, 7.2],
        scale: 1.5,
        cause: 'Pathogens slipping past the blood-brain barrier into neural fluid.',
        cureFact: 'Early neutralization prevents damage to surrounding neuron networks.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'stomach',
    name: 'Stomach',
    system: 'Digestive System',
    shortDesc: 'Acidic churning vat breaking down proteins',
    overview:
      'The J-shaped stomach churns food with powerful hydrochloric acid (pH ~1.5–2) and pepsin enzymes to dismantle proteins. Thick folded ridges (rugae) expand after meals while mucus shields the stomach wall.',
    center: [0, -18, -12],
    radii: [18, 14, 15],
    entryPoint: [0, -9, -10],
    lookAt: [0, -20, -13],
    accent: '#84cc16',
    accentHex: 0x84cc16,
    bgHex: 0x351a14,
    fogHex: 0x452218,
    fogDensity: 0.015,
    tissueHex: 0xc26551,
    lightHex: 0xcff089,
    mapPos: [92, 134],
    facts: [
      { label: 'Gastric pH', value: '1.5 – 2.0 (very acidic)' },
      { label: 'Full Capacity', value: '1 – 1.5 liters' },
      { label: 'Wall Lining', value: 'Rebuilds every 3–5 days' },
      { label: 'Key Enzyme', value: 'Pepsin (proteins)' }
    ],
    parts: [
      { name: 'Rugae Folds', role: 'Deep inner ridges allowing the stomach to stretch.' },
      { name: 'Gastric Acid Pool', role: 'Kills microbes and activates protein-digesting enzymes.' },
      { name: 'Mucus Barrier', role: 'Alkaline shield stopping acid from digesting the wall.' },
      { name: 'Pyloric Sphincter', role: 'Valve metering chyme into the small intestine.' }
    ],
    conditions: ['Peptic Ulcer', 'H. pylori Bacteria', 'Acid-Damaged Lining'],
    quiz: {
      question: 'What protects the stomach wall from being digested by its own strong acid?',
      options: ['Enamel', 'Thick alkaline mucus lining', 'Bone plates', 'Red blood cells'],
      correctIndex: 1,
      explanation: 'Specialized mucosal cells secrete a thick bicarbonate-rich mucus shield every day.'
    },
    ailments: [
      {
        id: 'stomach-bacteria-1',
        organId: 'stomach',
        name: 'H. pylori Colony',
        medicalTerm: 'Helicobacter pylori',
        tool: 'serum',
        visual: 'bacteria',
        offset: [-7.5, 1.5, -2.5],
        scale: 1.65,
        cause: 'Spiral bacteria uniquely adapted to burrow beneath stomach mucus.',
        cureFact: 'Eliminating H. pylori removes the root cause of most peptic ulcers.',
        maxHp: 100
      },
      {
        id: 'stomach-ulcer-1',
        organId: 'stomach',
        name: 'Bleeding Peptic Ulcer',
        medicalTerm: 'Gastric Ulcer',
        tool: 'repair',
        visual: 'ulcer',
        offset: [7.2, -1.8, -3.0],
        scale: 1.75,
        cause: 'Exposed rugae wall eroded by hydrochloric acid after mucus thinning.',
        cureFact: 'Tissue repair gel rapidly reseals the sore crater beneath fresh mucus.',
        maxHp: 100
      },
      {
        id: 'stomach-lipid-1',
        organId: 'stomach',
        name: 'Calcified Bezoar Mass',
        medicalTerm: 'Hardened Deposit',
        tool: 'laser',
        visual: 'stone',
        offset: [1.0, -6.2, 4.0],
        scale: 1.55,
        cause: 'Dense indigestible fiber mass obstructing smooth pyloric outflow.',
        cureFact: 'Nano-laser safely breaks dense concretions into harmless particles.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'liver',
    name: 'Liver & Gallbladder',
    system: 'Metabolic & Detox Hub',
    shortDesc: 'Chemical factory filtering blood & producing bile',
    overview:
      'The liver is the body’s largest internal organ, executing over 500 vital jobs—filtering toxins from blood, storing glycogen energy, manufacturing clotting proteins, and producing golden-green bile stored in the gallbladder.',
    center: [32, -24, -10],
    radii: [18, 13, 15],
    entryPoint: [19, -22, -10],
    lookAt: [36, -24, -11],
    accent: '#10b981',
    accentHex: 0x10b981,
    bgHex: 0x2a1414,
    fogHex: 0x361918,
    fogDensity: 0.015,
    tissueHex: 0x7c2d29,
    lightHex: 0x6ee7b7,
    mapPos: [62, 130],
    facts: [
      { label: 'Functions', value: '500+ metabolic tasks' },
      { label: 'Daily Bile', value: '0.8 – 1.0 L' },
      { label: 'Weight', value: '~1.5 kg (largest internal)' },
      { label: 'Superpower', value: 'Full regeneration!' }
    ],
    parts: [
      { name: 'Hepatic Lobules', role: 'Hexagonal filtering units packed with liver cells.' },
      { name: 'Gallbladder', role: 'Green pouch storing concentrated bile to digest fats.' },
      { name: 'Portal Vein', role: 'Brings nutrient-rich blood straight from intestines.' },
      { name: 'Bile Ducts', role: 'Emerald channels draining bile to the duodenum.' }
    ],
    conditions: ['Fatty Lipid Droplets', 'Gallbladder Stone', 'Toxin Crystal Buildup'],
    quiz: {
      question: 'Which organ produces bile to help break down dietary fats?',
      options: ['Kidneys', 'Heart', 'Liver', 'Lungs'],
      correctIndex: 2,
      explanation: 'The liver manufactures bile continuously, and the gallbladder stores it until meals arrive.'
    },
    ailments: [
      {
        id: 'liver-lipid-1',
        organId: 'liver',
        name: 'Fatty Lipid Accumulation',
        medicalTerm: 'Hepatic Steatosis',
        tool: 'laser',
        visual: 'lipid',
        offset: [5.5, 4.0, -3.5],
        scale: 1.8,
        cause: 'Excess fat droplets crowding functional hexagonal liver lobules.',
        cureFact: 'Clearing lipid deposits restores rapid metabolic processing.',
        maxHp: 100
      },
      {
        id: 'liver-stone-1',
        organId: 'liver',
        name: 'Cholesterol Gallstone',
        medicalTerm: 'Cholelithiasis',
        tool: 'laser',
        visual: 'stone',
        offset: [-3.5, -4.5, 5.0],
        scale: 1.6,
        cause: 'Concentrated bile crystallizing into sharp stones inside bile ducts.',
        cureFact: 'Ablating gallstones frees bile flow for effortless fat digestion.',
        maxHp: 100
      },
      {
        id: 'liver-virus-1',
        organId: 'liver',
        name: 'Hepatocyte Infection',
        medicalTerm: 'Viral Hepatitis',
        tool: 'serum',
        visual: 'virus',
        offset: [8.0, -2.5, 2.5],
        scale: 1.55,
        cause: 'Viral particles infecting blood-cleansing hepatocyte cells.',
        cureFact: 'Antiviral serum stops scarring and unlocks the liver’s natural regrowth.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'kidneys',
    name: 'Kidneys',
    system: 'Renal / Filtration System',
    shortDesc: 'Purifies blood & balances water & salts',
    overview:
      'Every drop of blood passes through the twin bean-shaped kidneys dozens of times daily. Around 1 million nephrons per kidney scrub out waste urea, regulate blood pressure, and balance crucial electrolytes.',
    center: [-30, -28, -22],
    radii: [16, 13, 14],
    entryPoint: [-18, -25, -18],
    lookAt: [-33, -29, -23],
    accent: '#f59e0b',
    accentHex: 0xf59e0b,
    bgHex: 0x2c1610,
    fogHex: 0x3b1f16,
    fogDensity: 0.016,
    tissueHex: 0x944838,
    lightHex: 0xfcd34d,
    mapPos: [98, 152],
    facts: [
      { label: 'Blood Filtered', value: '~180 L / day' },
      { label: 'Nephrons', value: '~1 million each' },
      { label: 'Shape', value: 'Twin bean chambers' },
      { label: 'Key Waste', value: 'Urea → Urine' }
    ],
    parts: [
      { name: 'Nephrons', role: 'Micro-filters separating waste from clean blood.' },
      { name: 'Renal Cortex', role: 'Outer zone housing millions of glomeruli filters.' },
      { name: 'Renal Pelvis', role: 'Funnel collecting filtrate toward the bladder.' },
      { name: 'Renal Artery', role: 'Delivers ~20% of heart’s total blood flow.' }
    ],
    conditions: ['Calcium Oxalate Stones', 'Urinary Tract Bacteria', 'Nephron Inflammation'],
    quiz: {
      question: 'What is the tiny functional filtering unit found roughly 1 million times inside each kidney?',
      options: ['Alveolus', 'Nephron', 'Villus', 'Axon'],
      correctIndex: 1,
      explanation: 'Each nephron filters plasma, reabsorbs needed water & salts, and discards toxins as urine.'
    },
    ailments: [
      {
        id: 'kidneys-stone-1',
        organId: 'kidneys',
        name: 'Calcium Oxalate Stone',
        medicalTerm: 'Nephrolithiasis',
        tool: 'laser',
        visual: 'stone',
        offset: [-5.5, 2.5, -2.0],
        scale: 1.85,
        cause: 'Dehydration causing dissolved minerals to crystallize inside tubules.',
        cureFact: 'Precision laser lithotripsy crumbles kidney stones into fine dust.',
        maxHp: 100
      },
      {
        id: 'kidneys-bacteria-1',
        organId: 'kidneys',
        name: 'Renal Bacterial Patch',
        medicalTerm: 'Pyelonephritis',
        tool: 'serum',
        visual: 'bacteria',
        offset: [4.8, -3.5, -4.0],
        scale: 1.5,
        cause: 'Ascending bacteria reaching the sterile renal filtration pelvis.',
        cureFact: 'Targeted serum clears infection before nephrons suffer scarring.',
        maxHp: 100
      },
      {
        id: 'kidneys-inflame-1',
        organId: 'kidneys',
        name: 'Swollen Nephron Loop',
        medicalTerm: 'Glomerulonephritis',
        tool: 'repair',
        visual: 'inflammation',
        offset: [-2.0, -4.8, 5.2],
        scale: 1.55,
        cause: 'Immune deposits inflaming delicate filtering capillary loops.',
        cureFact: 'Repair pulsing restores clear electrolyte filtration balance.',
        maxHp: 100
      }
    ]
  },
  {
    id: 'intestines',
    name: 'Intestines & Villi',
    system: 'Nutrient Absorption',
    shortDesc: 'Villi-carpeted labyrinth absorbing nutrients',
    overview:
      'Spanning over 7 meters, the small and large intestines harvest vital nutrients and water. Millions of swaying finger-like villi massively multiply surface area to absorb sugars, amino acids, and vitamins into blood.',
    center: [0, -50, -10],
    radii: [20, 13, 16],
    entryPoint: [0, -41, -11],
    lookAt: [0, -52, -11],
    accent: '#f472b6',
    accentHex: 0xf472b6,
    bgHex: 0x331d19,
    fogHex: 0x452620,
    fogDensity: 0.015,
    tissueHex: 0xc97b6d,
    lightHex: 0xfbcfe8,
    mapPos: [80, 178],
    facts: [
      { label: 'Total Length', value: '~7.5 meters coiled' },
      { label: 'Surface Area', value: '~30–40 m² via villi' },
      { label: 'Microbiome', value: '~38 trillion helpful microbes' },
      { label: 'Main Job', value: 'Absorb nutrients & water' }
    ],
    parts: [
      { name: 'Villi', role: 'Swaying finger-like projections boosting nutrient uptake.' },
      { name: 'Capillary Core', role: 'Carries absorbed sugars and amino acids into blood.' },
      { name: 'Gut Microbiome', role: 'Beneficial bacteria synthesizing Vitamin K and defending walls.' },
      { name: 'Large Colon', role: 'Reabsorbs water and forms final waste.' }
    ],
    conditions: ['Gut Dysbiosis', 'Flattened Inflamed Villi', 'Hardened Fecal Obstruction'],
    quiz: {
      question: 'Why is the inside of the small intestine covered in millions of tiny villi?',
      options: [
        'To grind food like teeth',
        'To massively increase surface area for absorption',
        'To pump blood',
        'To store oxygen'
      ],
      correctIndex: 1,
      explanation: 'Villi (and microvilli!) turn a narrow tube into a vast carpet for capturing every nutrient.'
    },
    ailments: [
      {
        id: 'intestines-bacteria-1',
        organId: 'intestines',
        name: 'Harmful Pathogen Bloom',
        medicalTerm: 'Gut Dysbiosis',
        tool: 'serum',
        visual: 'bacteria',
        offset: [-8.0, 1.8, -3.5],
        scale: 1.7,
        cause: 'Unfriendly microbes displacing helpful microbiome bacteria.',
        cureFact: 'Selective antimicrobial serum lets beneficial gut flora thrive again.',
        maxHp: 100
      },
      {
        id: 'intestines-inflame-1',
        organId: 'intestines',
        name: 'Damaged Villi Patch',
        medicalTerm: 'Enteritis Inflammation',
        tool: 'repair',
        visual: 'inflammation',
        offset: [7.5, -1.5, -2.5],
        scale: 1.75,
        cause: 'Swelling flattening finger-like villi and lowering nutrient intake.',
        cureFact: 'Tissue repair gel helps villi spring upright for maximum absorption.',
        maxHp: 100
      },
      {
        id: 'intestines-ulcer-1',
        organId: 'intestines',
        name: 'Duodenal Erosion',
        medicalTerm: 'Intestinal Ulcer',
        tool: 'repair',
        visual: 'ulcer',
        offset: [0.5, -4.5, 6.2],
        scale: 1.6,
        cause: 'Irritated mucosal patch along the lower digestive wall.',
        cureFact: 'Regenerative sealing protects capillaries from leaking.',
        maxHp: 100
      }
    ]
  }
];

export const ORGAN_MAP: Record<OrganId, OrganSpec> = Object.fromEntries(
  ORGANS.map((o) => [o.id, o])
) as Record<OrganId, OrganSpec>;

export const TUNNELS: TunnelSpec[] = [
  {
    id: 'mouth-throat',
    from: 'mouth',
    to: 'throat',
    labelTo: 'Pharynx & Throat',
    labelFrom: 'Oral Cavity',
    colorHex: 0xfb923c,
    radius: 6.2,
    points: [
      [0, 25, 10],
      [0, 22, 1],
      [0, 18, -6],
      [0, 15, -10]
    ]
  },
  {
    id: 'throat-lungs',
    from: 'throat',
    to: 'lungs',
    labelTo: 'Lungs (Airway)',
    labelFrom: 'Throat Junction',
    colorHex: 0x38bdf8,
    radius: 5.5,
    points: [
      [4, 12, -10],
      [12, 9.5, -11],
      [20, 7, -12.5],
      [28, 4.5, -14]
    ]
  },
  {
    id: 'throat-heart',
    from: 'throat',
    to: 'heart',
    labelTo: 'Heart (Artery)',
    labelFrom: 'Throat Junction',
    colorHex: 0xef4444,
    radius: 5.5,
    points: [
      [-4, 12, -10],
      [-11, 9, -10.5],
      [-18, 6.2, -11.5],
      [-25, 3.8, -12]
    ]
  },
  {
    id: 'heart-brain',
    from: 'heart',
    to: 'brain',
    labelTo: 'Brain (Carotid)',
    labelFrom: 'Heart',
    colorHex: 0xa78bfa,
    radius: 5.2,
    points: [
      [-26, 10, -10],
      [-24, 22, -9.5],
      [-21, 33, -9.5],
      [-17, 42, -10]
    ]
  },
  {
    id: 'throat-stomach',
    from: 'throat',
    to: 'stomach',
    labelTo: 'Stomach (Esophagus)',
    labelFrom: 'Throat',
    colorHex: 0x84cc16,
    radius: 5.8,
    points: [
      [0, 8, -10],
      [0, 0, -11],
      [0, -8, -11.5],
      [0, -15, -12]
    ]
  },
  {
    id: 'stomach-liver',
    from: 'stomach',
    to: 'liver',
    labelTo: 'Liver & Bile Duct',
    labelFrom: 'Stomach',
    colorHex: 0x10b981,
    radius: 5.2,
    points: [
      [8, -19, -11],
      [15, -20.5, -10.5],
      [22, -22, -10],
      [28, -23.5, -10]
    ]
  },
  {
    id: 'stomach-kidneys',
    from: 'stomach',
    to: 'kidneys',
    labelTo: 'Kidneys (Renal)',
    labelFrom: 'Stomach',
    colorHex: 0xf59e0b,
    radius: 5.2,
    points: [
      [-8, -20, -13],
      [-14, -22.5, -16],
      [-20, -25, -19],
      [-26, -27, -21]
    ]
  },
  {
    id: 'stomach-intestines',
    from: 'stomach',
    to: 'intestines',
    labelTo: 'Intestines & Villi',
    labelFrom: 'Stomach',
    colorHex: 0xf472b6,
    radius: 5.8,
    points: [
      [2, -24, -11],
      [6, -31, -9],
      [-4, -38, -10],
      [0, -46, -10]
    ]
  }
];
