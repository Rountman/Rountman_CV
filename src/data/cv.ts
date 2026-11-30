/**
 * Veškerý obsah webu (EN + CS) a kotvy 3D objektu. Texty doslovně z dosavadního CV
 * (Rountman_CV/src/data/cv.ts, stav commitu c176d9a); nepřepisovat (BRIEF.md §2).
 * Komponenty texty nemají, berou je odsud.
 */

export type Lang = 'en' | 'cs';
export const langs: Lang[] = ['en', 'cs'];
/** cesta stránky dané jazykové verze (bez BASE_PATH) – stejné adresy jako dosavadní web */
export const pathFor = (lang: Lang) => (lang === 'en' ? '/' : '/cs/');

// Společné údaje, které se nepřekládají
const shared = {
  name: 'Antonín Pecka',
  email: 'entonypecka@gmail.com',
  github: 'https://github.com/Rountman',
  linkedin: 'https://www.linkedin.com/in/antonin-pecka',
  /** v public/, jako v CV jen og:image (400×400) */
  avatar: 'RountmanAvatar.jpg',
  /** v public/, favicon CV (300×300); favicon.svg je totéž logo vložené do SVG */
  logo: 'RountmanLogo.jpg',
};

export type Job = {
  role: string;
  company: string;
  from: string;
  to: string;
  /** etapa ve Work: 0 = čip (MIKROKLIMA, AR), 1 = telefon (Blendlens, PMI), 2 = prohlížeč (PekneWeby, freelance),
      3 = koule (ROMP Solutions: vlastní firma; 3 role v jedné etapě se na mobilu 360×740 nevešly a objekt kryl text) */
  stage: 0 | 1 | 2 | 3;
  text: string;
};

export type Project = {
  name: string;
  text: string;
  stack: string[];
  /** veřejný web nebo repo; bez URL je název jen text */
  url?: string;
};

const en = {
  locale: 'en_US',
  person: {
    ...shared,
    role: 'Full-stack web developer',
    intro:
      'Full-stack web developer. I build web applications in React and TypeScript and connect them to backends and external services.',
    /** v public/ */
    cv: 'Antonin_Pecka_CV_EN.pdf',
  },
  // lead = první věta (--fg), rest = zbytek (--muted)
  about: {
    lead: 'Five years of hands-on development.',
    rest: 'I started with C#, .NET and WPF, moved to JavaScript with a Discord bot for MADMONQ that I still maintain today, and now I build full-stack web apps. I am into innovative development.',
  },
  career: [
    { role: 'AR applications', company: 'Personal projects', from: '2020', to: '2023', stage: 0, text: 'Unity and C#, Blender modelling. AR demos published on GitHub.' },
    { role: 'Software engineer', company: 'MIKROKLIMA s.r.o.', from: '2021', to: '2023', stage: 0, text: 'Embedded Wizard interfaces, WPF modernisation and Modbus/TCP tooling.' },
    { role: 'Freelance developer', company: 'Self-employed', from: '2022', to: 'now', stage: 2, text: 'Shopify theme work and Discord automation for MADMONQ.' },
    { role: 'IT operations & data analyst intern', company: 'Philip Morris International', from: 'Feb 2025', to: 'Oct 2025', stage: 1, text: 'Power BI and SQL reporting on SAP data, bills of materials and Excel exports. Coordinated a company-wide IT systems upgrade in production.' },
    { role: 'Android developer', company: 'Blendlens', from: 'Oct 2025', to: 'Mar 2026', stage: 1, text: 'The Blendscan app in Kotlin and Jetpack Compose with an Azure backend.' },
    { role: 'Full-stack web developer', company: 'PekneWeby s.r.o.', from: 'Mar 2026', to: 'Nov 2026', stage: 2, text: 'React and TypeScript applications connected to backends and external services, including the frontend of the Chalupuj accommodation portal. Working directly with clients, estimating and splitting work in a small team.' },
    // Tony 29. 11. 2026: v PekneWeby končí koncem listopadu, začíná zakládání firmy. Služby = web romp-solutions
    { role: 'Co-founder', company: 'ROMP Solutions s.r.o.', from: 'Dec 2026', to: 'now', stage: 3, text: 'Founding the company: custom websites and e-shops, Shoptet and Shopify add-ons, integrations and automation.' },
  ] as Job[],
  projects: [
    { name: 'Chalupuj', text: 'React frontend of the Chalupuj accommodation portal.', stack: ['React'], url: 'https://chalupuj.cz' },
    { name: 'MCDM', text: 'Educational platform for multi-criteria decision making.', stack: ['React', 'Python'], url: 'https://github.com/Rountman/mcdm-edu-platform' },
    { name: 'Blendscan', text: 'Android app for Blendlens.', stack: ['Kotlin', 'Jetpack Compose', 'Azure'] },
    { name: 'ARAdventure', text: 'AR mini-game built in Unity.', stack: ['Unity', 'C#'], url: 'https://github.com/Rountman/ARAdventure' },
    { name: 'UHK HelicopterAR', text: 'Shader and AR experiments with a helicopter model.', stack: ['Unity'], url: 'https://github.com/Rountman/UHK-HelicopterAR' },
  ] as Project[],
  skills: [
    { group: 'Languages', items: ['TypeScript', 'JavaScript', 'C#', 'Kotlin', 'Python'] },
    { group: 'Web', items: ['React', 'Tailwind CSS', 'Shopify', 'Node.js', '.NET'] },
    { group: 'Data', items: ['Power BI', 'Power Query', 'SQL', 'MSSQL', 'Excel', 'SAP data'] },
    { group: 'Mobile', items: ['Android Studio', 'Jetpack Compose'] },
    { group: 'Games & XR', items: ['Unity', 'Unreal Engine', 'AR', 'VR', 'Blender'] },
    { group: 'Desktop & embedded', items: ['WPF', 'Embedded Wizard', 'Modbus/TCP'] },
    { group: 'Workflow', items: ['Git', 'Azure', 'Enterprise Architect'] },
  ],
  studies: [
    { school: 'FIM UHK', what: 'Information Management, master’s', when: '2025 – now' },
    { school: 'FIM UHK', what: 'Information Management, bachelor’s. Thesis: a practical Unreal Engine project', when: '2022 – 2025' },
    { school: 'SPŠE a VOŠ Pardubice', what: 'Programming and hardware', when: '2018 – 2022' },
  ],
  ui: {
    navLabel: 'Main',
    nav: { work: 'Work', projects: 'Projects', contact: 'Contact' },
    switchTo: 'CZ', // odkaz na druhou jazykovou verzi
    switchLabel: 'Česká verze',
    about: 'About',
    scrollHint: 'Scroll',
    tools: 'Tools',
    toolsLead: 'What I have shipped with, grouped by where it runs.',
    studies: 'Studies',
    studiesLead: 'Still studying, part time.',
    contactLead: 'Open to collaborations. Write to me:',
    downloadCv: 'Download CV (PDF)',
    backToTop: 'Back to top',
  },
};

const cs: typeof en = {
  locale: 'cs_CZ',
  person: {
    ...shared,
    role: 'Full-stack webový vývojář',
    intro:
      'Full-stack webový vývojář. Stavím webové aplikace v Reactu a TypeScriptu a napojuji je na backendy a externí služby.',
    cv: 'Antonin_Pecka_CV.pdf',
  },
  about: {
    lead: 'Pět let praxe.',
    rest: 'Začínal jsem s C#, .NET a WPF, pak přešel na JavaScript s Discord botem pro MADMONQ, kterého udržuji dodnes, a dnes stavím full-stack webové aplikace. Baví mě inovativní vývoj.',
  },
  career: [
    { role: 'AR aplikace', company: 'Osobní projekty', from: '2020', to: '2023', stage: 0, text: 'Unity a C#, modelování v Blenderu. AR dema zveřejněná na GitHubu.' },
    { role: 'Softwarový inženýr', company: 'MIKROKLIMA s.r.o.', from: '2021', to: '2023', stage: 0, text: 'Rozhraní v Embedded Wizardu, modernizace WPF aplikací a nástroje pro Modbus/TCP.' },
    { role: 'Freelance vývojář', company: 'OSVČ', from: '2022', to: 'dosud', stage: 2, text: 'Úpravy Shopify šablony a automatizace Discordu pro MADMONQ.' },
    { role: 'Stážista v IT provozu a datové analýze', company: 'Philip Morris International', from: 'úno 2025', to: 'říj 2025', stage: 1, text: 'Reporting v Power BI a SQL nad daty ze SAPu, kusovníky a exporty do Excelu. Koordinace celofiremního upgradu IT systémů ve výrobě.' },
    { role: 'Android vývojář', company: 'Blendlens', from: 'říj 2025', to: 'bře 2026', stage: 1, text: 'Aplikace Blendscan v Kotlinu a Jetpack Compose s backendem na Azure.' },
    { role: 'Full-stack webový vývojář', company: 'PekneWeby s.r.o.', from: 'bře 2026', to: 'lis 2026', stage: 2, text: 'Aplikace v Reactu a TypeScriptu napojené na backendy a externí služby, mimo jiné frontend ubytovacího portálu Chalupuj. Přímá spolupráce s klienty, odhady a rozdělování práce v malém týmu.' },
    { role: 'Spoluzakladatel', company: 'ROMP Solutions s.r.o.', from: 'pro 2026', to: 'dosud', stage: 3, text: 'Zakládání firmy: weby a e-shopy na míru, doplňky pro Shoptet a Shopify, integrace a automatizace.' },
  ],
  projects: [
    { name: 'Chalupuj', text: 'React frontend ubytovacího portálu Chalupuj.', stack: ['React'], url: 'https://chalupuj.cz' },
    { name: 'MCDM', text: 'Výuková platforma pro vícekriteriální rozhodování.', stack: ['React', 'Python'], url: 'https://github.com/Rountman/mcdm-edu-platform' },
    { name: 'Blendscan', text: 'Android aplikace pro Blendlens.', stack: ['Kotlin', 'Jetpack Compose', 'Azure'] },
    { name: 'ARAdventure', text: 'AR minihra postavená v Unity.', stack: ['Unity', 'C#'], url: 'https://github.com/Rountman/ARAdventure' },
    { name: 'UHK HelicopterAR', text: 'Experimenty se shadery a AR na modelu helikoptéry.', stack: ['Unity'], url: 'https://github.com/Rountman/UHK-HelicopterAR' },
  ],
  skills: [
    { group: 'Jazyky', items: ['TypeScript', 'JavaScript', 'C#', 'Kotlin', 'Python'] },
    { group: 'Web', items: ['React', 'Tailwind CSS', 'Shopify', 'Node.js', '.NET'] },
    { group: 'Data', items: ['Power BI', 'Power Query', 'SQL', 'MSSQL', 'Excel', 'Data ze SAPu'] },
    { group: 'Mobil', items: ['Android Studio', 'Jetpack Compose'] },
    { group: 'Hry a XR', items: ['Unity', 'Unreal Engine', 'AR', 'VR', 'Blender'] },
    { group: 'Desktop a embedded', items: ['WPF', 'Embedded Wizard', 'Modbus/TCP'] },
    { group: 'Nástroje', items: ['Git', 'Azure', 'Enterprise Architect'] },
  ],
  studies: [
    { school: 'FIM UHK', what: 'Informační management, navazující magisterské', when: '2025 – dosud' },
    { school: 'FIM UHK', what: 'Informační management, bakalářské. Práce: praktický projekt v Unreal Engine', when: '2022 – 2025' },
    { school: 'SPŠE a VOŠ Pardubice', what: 'Programování a hardware', when: '2018 – 2022' },
  ],
  ui: {
    navLabel: 'Hlavní',
    nav: { work: 'Práce', projects: 'Projekty', contact: 'Kontakt' },
    switchTo: 'EN',
    switchLabel: 'English version',
    about: 'O mně',
    scrollHint: 'Scroll',
    tools: 'Nástroje',
    toolsLead: 'S čím jsem dodával software, seskupené podle toho, kde běží.',
    studies: 'Studium',
    studiesLead: 'Pořád studuji, při práci.',
    contactLead: 'Jsem otevřený spolupráci. Napište mi:',
    downloadCv: 'Stáhnout CV (PDF)',
    backToTop: 'Zpět nahoru',
  },
};

export const content: Record<Lang, typeof en> = { en, cs };

// ───── 3D objekt (data-core, EFFECTS.md#core) ─────
// Storyboard BRIEF.md §4 / plán §7: x, y = podíl poloviny okna (y + nahoru), s = scale, o = opacity.
// Tvary CV (superelipsoidy s poloosami a exponentem n) → superbox ze starteru: w, h, d = rozměry (koule = 2), max. 2;
// poměry a n z CV, větší rozměr srovnaný na ≤ 2 a velikost dorovnaná přes s (prohlížeč 2,9 × 1,84 → 2 × 1,27, s × 1,45).
type Pose = { x: number; y: number; s: number; o: number };
export type CoreAnchor = Partial<Pose> & {
  shape?: 'sphere' | 'superbox';
  w?: number; h?: number; d?: number; n?: number;
  material?: 'metal';
  m?: [number, number];
  mobile?: Partial<Pose>;
  at?: number;
  ease?: 'linear';
  /** podíl otáčení se scrollem (0 = stojí čelem); ploché tvary 0, jinak se natočí hranou (jako CV: ploché jen kývaly) */
  spin?: number;
};
/** předvolba materiálu stránky: kov s barevnými světly CV, MeshStandardMaterial (BRIEF §6) */
export const coreMaterial = 'metal' as const;

const chip = { shape: 'superbox', w: 1.9, h: 1.9, d: 0.28, n: 10, spin: 0 } as const; // CV 0,95 × 0,95 × 0,14, n 14 → 10 (na mobilu bez prstenců u hran)
const phone = { shape: 'superbox', w: 1.01, h: 2, d: 0.21, n: 9, spin: 0 } as const; // CV 0,58 × 1,15 × 0,12 (× 0,87), n 9
const browser = { shape: 'superbox', w: 2, h: 1.27, d: 0.14, n: 9, spin: 0 } as const; // CV 1,45 × 0,92 × 0,1 (× 0,69), n 9
// mobil ve Work: text dole, objekt menší nahoře (nad nadpisem; y 0.62 = na 360×740 nekryje nadpis)
const workMobile = { x: 0, y: 0.62, s: 0.5, o: 0.8 };

export const core = {
  /** hero: poster této kotvy je v 1. obrazovce; na mobilu menší než text hera (LCP = text) */
  hero: { x: 0, y: 0.12, s: 1.25, o: 1, shape: 'sphere', mobile: { x: 0, y: 0.55, s: 0.5, o: 0.6 } },
  about: { x: 0.55, y: 0, s: 0.75, o: 0.9, shape: 'sphere', mobile: { x: 0, y: 0.55, s: 0.45, o: 0.25 } },
  /** Work: markery etap na 0 / 115 / 230 / 345vh sticky sekce (445vh); čip dojede až se sticky (m [0,75, 1]);
      4. etapa (ROMP Solutions) = návrat ke kouli, „jádru“ webu */
  work: [
    { x: 0.5, y: 0, s: 0.95, o: 1, ...chip, m: [0.75, 1], mobile: workMobile },
    { x: 0.5, y: 0, s: 1.15, o: 1, ...phone, mobile: { ...workMobile, s: 0.58 } },
    { x: 0.5, y: 0, s: 1.38, o: 1, ...browser, mobile: { ...workMobile, s: 0.65 } },
    { x: 0.5, y: 0, s: 0.95, o: 1, shape: 'sphere', mobile: { ...workMobile, s: 0.45 } },
  ],
  projects: { x: -0.68, y: -0.38, s: 0.45, o: 0.8, shape: 'sphere', mobile: { x: 0, y: 0.55, s: 0.3, o: 0.2 } },
  /** Tools (sticky 120svh v sekci 220svh): nad mřížkou celé držení, pak odjede nahoru a zmizí
      (CV y 2,5 je mimo rozsah starteru −1,2…1,2 → zmizí přes opacity) */
  tools: [
    { x: 0.7, y: 0.5, s: 0.3, o: 0.25, shape: 'sphere', mobile: { x: 0, y: 0.55, s: 0.25, o: 0.15 } },
    { x: 0.7, y: 0.5, s: 0.3, o: 0.25, shape: 'sphere', at: 120, mobile: { x: 0, y: 0.55, s: 0.25, o: 0.15 } },
    { x: 0.7, y: 1.2, s: 0.3, o: 0, shape: 'sphere', at: 220, ease: 'linear', mobile: { x: 0, y: 1.2, s: 0.25, o: 0 } },
  ],
  contact: { x: 0, y: 0.05, s: 1.5, o: 0.22, shape: 'sphere', mobile: { x: 0, y: 0.05, s: 0.9, o: 0.22 } },
} satisfies Record<string, CoreAnchor | CoreAnchor[]>;
