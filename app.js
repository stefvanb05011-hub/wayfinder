/* Wayfinder — geography practice */
(() => {
  'use strict';

  // =====================================================================
  // Helpers
  // =====================================================================
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

  // Question generation uses rand(), which is seeded during the Daily Challenge so everyone gets the same questions.
  let rng = Math.random;
  const rand = () => rng();
  const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  function seeded(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const yesterdayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };

  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const matchesAny = (value, answers) => {
    const t = norm(value);
    if (!t) return false;
    return answers.map(norm).some(a => a === t || (a.length >= 5 && lev(a, t) <= (a.length >= 9 ? 2 : 1)));
  };

  const fmtPop = n => n == null ? '—' : n >= 1e9 ? (n / 1e9).toFixed(2) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' million' : n.toLocaleString('en-US');
  const fmtArea = a => a == null ? '—' : Math.round(a).toLocaleString('en-US') + ' km²';
  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
  const fmtDur = s => s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
  const flagUrl = c => `flags/${c.a2}.svg`;
  const toRad = d => d * Math.PI / 180;
  function haversine([lo1, la1], [lo2, la2]) {
    const dLa = toRad(la2 - la1), dLo = toRad(lo2 - lo1);
    const a = Math.sin(dLa / 2) ** 2 + Math.cos(toRad(la1)) * Math.cos(toRad(la2)) * Math.sin(dLo / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  const store = {
    get(k, d) { try { const v = localStorage.getItem('wayfinder:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('wayfinder:' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    keys() { try { return Object.keys(localStorage).filter(k => k.startsWith('wayfinder:')); } catch (e) { return []; } },
    clearAll() { try { this.keys().filter(k => k !== 'wayfinder:settings').forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignore */ } }
  };

  // =====================================================================
  // Automatic update backup — exactly one copy of your progress, kept apart
  // from the game data (so Reset or loading a file never touches it).
  // Before every update: a NEW copy is written first, and only once it's
  // safely stored is the OLD copy deleted.
  // =====================================================================
  const APP_VERSION = '3.7.0';
  const AutoBackup = {
    PREFIX: 'wfbackup:',
    list() {
      try { return Object.keys(localStorage).filter(k => k.startsWith(this.PREFIX)).sort(); } catch (e) { return []; }
    },
    latest() {
      const k = this.list().pop();
      if (!k) return null;
      try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; }
    },
    make(reason) {
      const data = {};
      store.keys().forEach(k => { data[k] = localStorage.getItem(k); });
      const saved = new Date().toISOString();
      const key = this.PREFIX + saved;
      const old = this.list();
      try {
        localStorage.setItem(key, JSON.stringify({ app: 'wayfinder', version: APP_VERSION, reason, saved, data }));
        if (!localStorage.getItem(key)) return false;   // not stored — keep the old copy
      } catch (e) { return false; }                     // storage full — keep the old copy
      old.filter(k => k !== key).forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });
      return true;
    },
    restore() {
      const b = this.latest();
      if (!b || !b.data) return false;
      store.keys().forEach(k => localStorage.removeItem(k));
      Object.entries(b.data).forEach(([k, v]) => { if (k.startsWith('wayfinder:')) localStorage.setItem(k, v); });
      return true;
    }
  };
  if (!AutoBackup.list().length) AutoBackup.make('first');   // the very first save

  const toastQueue = [];
  let toastBusy = false;
  let toastNow = '';
  function toast(msg) {
    if (msg === toastNow || toastQueue.includes(msg)) return;
    toastQueue.push(msg);
    if (!toastBusy) showNextToast();
  }
  function showNextToast() {
    const t = $('#toast'), msg = toastQueue.shift();
    if (!msg) { toastBusy = false; toastNow = ''; t.hidden = true; return; }
    toastBusy = true; toastNow = msg;
    t.textContent = msg; t.hidden = false;
    setTimeout(showNextToast, 2600);
  }

  // =====================================================================
  // Data
  // =====================================================================
  const REGION_NAMES = { AF: 'Africa', AS: 'Asia', EU: 'Europe', NA: 'North America', SA: 'South America', OC: 'Oceania' };
  const REGIONS = ['All', ...Object.values(REGION_NAMES)];
  const FACTS = window.GEO_FACTS || {};
  const CAPS = window.GEO_CAPITALS || {};
  const COUNTRIES = window.GEO_DATA.map(([n, c, r, a2, num, alt]) => {
    const f = FACTS[a2] || {};
    return {
      kind: 'country', n, c, r: REGION_NAMES[r], a2, num, alt: alt || [],
      names: f.names || [], borders: f.b || [], langs: f.l || [], cur: f.cur || [], curS: f.curS || [],
      pop: f.pop, area: f.a, ll: f.ll, land: f.land, cap: CAPS[a2],
      feats: [], els: [], markers: []
    };
  });
  const BY_A2 = new Map(COUNTRIES.map(c => [c.a2, c]));
  COUNTRIES.forEach(c => { c.nb = c.borders.map(a => BY_A2.get(a)).filter(Boolean); });
  const BY_NAME = new Map(COUNTRIES.map(c => [norm(c.n), c]));
  const STATES = (window.US_STATES || []).map(([n, c]) => ({ kind: 'state', n, c, a2: 'us', r: 'United States', alt: [] }));
  const FEATURES = (window.GEO_FEATURES || []).map(f => ({ ...f, kind: 'feature' }));
  const FLAG_COLOURS = window.FLAG_COLOURS || {};
  const FLAG_LAYOUTS = window.FLAG_LAYOUTS || [];
  const LANGS = (window.GEO_LANGS || []).map(l => ({ ...l, kind: 'lang', where: l.w.map(a => BY_A2.get(a)).filter(Boolean) }));
  const RTL = /[֐-ࣿ]/;
  const LANDMARKS = (window.GEO_LANDMARKS || []).map(([n, place, a2, lon, lat]) => ({ kind: 'landmark', n, place, a2, ll: [lon, lat], country: BY_A2.get(a2) })).filter(l => l.country);

  // World Tour: 6 regions × 5 stages, unlocked in order
  const TOUR_REGIONS = ['Europe', 'Africa', 'Asia', 'North America', 'South America', 'Oceania'];
  const TOUR_HUBS = { 'Europe': [10, 50], 'Africa': [20, 3], 'Asia': [95, 33], 'North America': [-100, 45], 'South America': [-60, -15], 'Oceania': [140, -25] };
  const TOUR_STAGES = [
    { name: 'Flags', types: ['flag'] },
    { name: 'Capitals', types: ['capital'] },
    { name: 'On the map', types: ['locate'] },
    { name: 'Shapes & cities', types: ['identify', 'capitalClick', 'country'] },
    { name: 'Final exam', types: ['typeCountry', 'typeCapital', 'locate', 'flagZoom'], hard: true }
  ];
  const TOUR_TOTAL = TOUR_REGIONS.length * TOUR_STAGES.length * 3;

  // =====================================================================
  // Unlockables — map styles, app colours, confetti, passport covers,
  // stamp designs and avatars. Each has a requirement (null = free).
  // =====================================================================
  const MAP_STYLES = [
    ['classic', 'Classic', null, '#cfe0e6', '#efe7d6'],
    ['vintage', 'Vintage parchment', { lv: 3 }, '#d8c49b', '#f1e3c4'],
    ['atlas', 'School atlas', { lv: 6 }, '#9fd0ea', '#cfe5ad'],
    ['night', 'Night satellite', { lv: 10 }, '#050f1e', '#1c2d42'],
    ['neon', 'Neon', { lv: 15 }, '#0b0420', '#1a0b3a'],
    ['gold', 'Gold edition', { lv: 20 }, '#151515', '#2c2617'],
    ['oldmasters', 'Old Masters', { tour: 0 }, '#4f6d7a', '#dccba4'],
    ['savanna', 'Savanna', { tour: 1 }, '#8fbcb0', '#e8bf6a'],
    ['ink', 'Ink & silk', { tour: 2 }, '#ece6d6', '#fbf8f0'],
    ['blueprint', 'Blueprint', { tour: 3 }, '#16457a', '#1f5c9e'],
    ['rainforest', 'Rainforest', { tour: 4 }, '#1d4f4b', '#3d8a4c'],
    ['reef', 'Coral reef', { tour: 5 }, '#2bb6c8', '#f3e0b4']
  ];
  // id, name, requirement, light accent, light ink, dark accent, dark ink
  const ACCENTS = [
    ['classic', 'Wayfinder orange', null, '#e4572e', '#b8401c', '#ff7a50', '#ff9a78'],
    ['ocean', 'Ocean blue', { lv: 2 }, '#1f7fb8', '#165f8a', '#4fb3e8', '#86cdf2'],
    ['forest', 'Forest green', { lv: 4 }, '#2f8a4e', '#1f6638', '#5cc985', '#8fdcab'],
    ['berry', 'Berry', { lv: 7 }, '#b8336a', '#8e2450', '#ff6fa5', '#ff9cc2'],
    ['twilight', 'Twilight violet', { lv: 9 }, '#6c4bd1', '#5136a8', '#a48cff', '#c2b3ff'],
    ['glacier', 'Glacier', { lv: 13 }, '#138a9e', '#0d6677', '#4fd3e0', '#8ae4ec'],
    ['royal', 'Royal gold', { lv: 18 }, '#b8860b', '#8a6408', '#e6b93a', '#f0d070']
  ];
  // id, name, requirement, preview: paper, card, accent, sea
  const THEMES = [
    ['classic', 'Wayfinder', null, '#f4efe4', '#fbf8f1', '#e4572e', '#cfe0e6'],
    ['vintage', 'Vintage atlas', { lv: 3 }, '#e9d8b2', '#f3e6c4', '#9c3d1f', '#c8c0a0'],
    ['ocean', 'Deep ocean', { lv: 5 }, '#e6f2f5', '#f6fbfc', '#0f8fa6', '#b9e0ea'],
    ['pastel', 'Pastel', { lv: 7 }, '#fdf4fa', '#fffafe', '#e86fa2', '#d4ecfa'],
    ['neon', 'Neon night', { lv: 10 }, '#0b0b16', '#15152b', '#ff2bd6', '#0a0a22']
  ];
  const CONFETTI_STYLES = [
    ['classic', 'Paper confetti', null],
    ['stars', 'Stars', { lv: 3 }],
    ['planes', 'Paper planes', { lv: 6 }],
    ['globes', 'Little globes', { ach: 15 }],
    ['flags', 'Flags', { stamps: 40 }]
  ];
  // id, name, requirement, cover colour 1, cover colour 2, gold
  const COVERS = [
    ['navy', 'Navy', null, '#12233a', '#1f3b5c', '#e8c886'],
    ['burgundy', 'Burgundy', { stamps: 25 }, '#3f0c18', '#741d31', '#ecc47c'],
    ['green', 'Forest green', { stamps: 60 }, '#0d2e20', '#1b5a3d', '#e2cd84'],
    ['leather', 'Explorer leather', { stamps: 100 }, '#3f2412', '#7a4a28', '#f3d9a4'],
    ['diplomat', 'Diplomatic', { tourAll: true }, '#070707', '#272727', '#e6bd55']
  ];
  const STAMP_STYLES = [
    ['classic', 'Classic ink', null],
    ['vintage', 'Faded vintage', { ach: 10 }],
    ['neon', 'Neon', { lv: 15 }],
    ['goldfoil', 'Gold foil', { stamps: 150 }]
  ];
  const AVATARS = [
    ['globe', 'Globe', null, '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 2.6 4 5.6 4 9s-1.2 6.4-4 9M12 3c-2.8 2.6-4 5.6-4 9s1.2 6.4 4 9"/>'],
    ['compass', 'Compass', { lv: 3 }, '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'],
    ['plane', 'Plane', { lv: 6 }, '<path d="M3 11.5l18-7-4.5 16-4.5-6.5z"/><path d="M12 14l9-9.5"/>'],
    ['mountain', 'Mountain', { lv: 10 }, '<path d="M2.5 19.5l7-12.5 4 6.5 2.5-3.5 5.5 9.5z"/><path d="M7.6 10.4l1.9 1.6 1.9-1.4"/>'],
    ['anchor', 'Anchor', { lv: 12 }, '<circle cx="12" cy="5" r="2"/><path d="M12 7v13M8 10h8M4.5 13.5c.5 3.8 3.6 6.5 7.5 6.5s7-2.7 7.5-6.5M4.5 13.5L3 15.5M19.5 13.5l1.5 2"/>'],
    ['trophy', 'Trophy', { ach: 25 }, '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>'],
    ['crown', 'Crown', { lv: 20 }, '<path d="M4 18l-1.5-10 5 4L12 5l4.5 7 5-4L20 18zM4 21h16"/>']
  ];

  // Every accepted way of writing each country (ambiguous alternatives are dropped)
  const NAME_INDEX = (() => {
    const m = new Map(BY_NAME), bad = new Set();
    COUNTRIES.forEach(c => c.names.forEach(name => {
      const k = norm(name);
      if (!k || BY_NAME.has(k)) return;
      if (m.has(k) && m.get(k) !== c) bad.add(k); else m.set(k, c);
    }));
    bad.forEach(k => m.delete(k));
    return m;
  })();

  const REGION_BOXES = {
    'Africa': [[-20, -36], [55, 38]],
    'Asia': [[25, -11], [150, 56]],
    'Europe': [[-25, 34], [45, 71]],
    'North America': [[-170, 5], [-50, 75]],
    'South America': [[-85, -56], [-33, 13]],
    'Oceania': [[110, -48], [180, 2]]
  };

  // Countries whose status is debated — the player chooses whether they count
  const OPTIONAL = [
    ['xk', 'Kosovo', 'Recognised by about half of UN members'],
    ['tw', 'Taiwan', 'Self-governing; claimed by China'],
    ['ps', 'Palestine', 'UN observer state'],
    ['va', 'Vatican City', 'UN observer state']
  ];

  // =====================================================================
  // Settings, sound, theme, confetti
  // =====================================================================
  const settings = Object.assign(
    { region: 'All', length: 10, difficulty: 'normal', timer: 0, lives: 0, sortModes: 'groups', compactModes: false, collapsed: [], volume: 'normal', muted: false, excluded: [], mapStyle: 'classic', skin: 'classic', seasons: 'auto', accent: 'classic', confetti: 'classic', cover: 'navy', stampStyle: 'classic', avatar: 'globe',
      outlineOpts: { reveal: true, hard: false, typed: false }, puzzleOpts: { region: 'Europe', size: 'all', borders: 1 }, conquestOpts: { map: 'Europe', bots: 'general', rounds: 20 }, hiloOpts: { stat: 'classic', lives: 1 }, theme: document.documentElement.dataset.theme || 'light' },
    store.get('settings', {})
  );
  const saveSettings = () => store.set('settings', settings);

  let ACTIVE = COUNTRIES;
  const isActive = c => c.kind !== 'country' || !settings.excluded.includes(c.a2);
  function refreshActive() { ACTIVE = COUNTRIES.filter(isActive); MapView.applyExcluded(); }

  const ICON = {
    soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    trophy: '<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/></svg>'
  };
  function applyTheme() {
    document.documentElement.dataset.theme = settings.theme;
    let sk = 'classic';
    try { sk = chosen('theme')[0]; } catch (e) { sk = settings.skin || 'classic'; }   // progress isn't loaded on the very first paint
    document.documentElement.dataset.skin = sk;
    $('#themeBtn').innerHTML = settings.theme === 'dark' ? ICON.sun : ICON.moon;
    $('#themeBtn').title = settings.theme === 'dark' ? 'Light mode' : 'Dark mode';
    const meta = $('meta[name="theme-color"]');
    applyAccent();
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || (settings.theme === 'dark' ? '#111a24' : '#f4efe4');
  }
  function applyAccent() {
    const root = document.documentElement.style;
    let a = ACCENTS[0];
    try { a = chosen('accent'); } catch (e) { /* progress not loaded yet during first paint */ }
    if (a[0] === 'classic') { ['--accent', '--accent-ink', '--glow-a'].forEach(v => root.removeProperty(v)); return; }
    const dark = settings.theme === 'dark';
    root.setProperty('--accent', dark ? a[5] : a[3]);
    root.setProperty('--accent-ink', dark ? a[6] : a[4]);
    root.setProperty('--glow-a', (dark ? a[5] : a[3]) + '14');
  }
  function applySound() {
    $('#soundBtn').innerHTML = settings.muted ? ICON.soundOff : ICON.soundOn;
    $('#soundBtn').title = settings.muted ? 'Sound off' : 'Sound on';
  }
  $('#themeBtn').onclick = () => { settings.theme = settings.theme === 'dark' ? 'light' : 'dark'; saveSettings(); applyTheme(); if ($('#settings').classList.contains('active')) renderSettings(); };
  $('#soundBtn').onclick = () => { settings.muted = !settings.muted; saveSettings(); applySound(); if (!settings.muted) Sound.play('good'); if ($('#settings').classList.contains('active')) renderSettings(); };
  $('#settingsBtn').innerHTML = ICON.gear;

  const Sound = {
    ctx: null, bus: null, noiseBuf: null,
    VOL: { quiet: 0.45, normal: 1, loud: 1.6 },
    SEQS: {
      good: [[660, 0, .09], [880, .08, .16]],
      soft: [[880, 0, .08]],
      bad: [[208, 0, .16], [156, .1, .26]],
      streak: [[523, 0, .1], [659, .08, .1], [784, .16, .1], [1047, .24, .26]],
      done: [[523, 0, .45], [659, .05, .45], [784, .1, .6]],
      tick: [[1200, 0, .03]],
      tap: [[1500, 0, .03]],
      unlock: [[784, 0, .12], [988, .07, .12], [1175, .14, .12], [1568, .21, .4]],
      levelup: [[523, 0, .11], [523, .12, .08], [659, .2, .12], [784, .32, .55], [1047, .32, .55], [1319, .44, .6]]
    },
    setup() {
      if (this.ctx) return this.ctx;
      const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      // shared bus: master volume -> gentle low-pass -> speakers, plus a soft short echo for warmth
      const master = ctx.createGain(), lp = ctx.createBiquadFilter(), delay = ctx.createDelay(), fb = ctx.createGain(), wet = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 5200;
      delay.delayTime.value = 0.085; fb.gain.value = 0.22; wet.gain.value = 0.16;
      master.connect(lp); lp.connect(ctx.destination);
      lp.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(ctx.destination);
      this.bus = master;
      const len = Math.floor(ctx.sampleRate * 0.25), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let k = 0; k < len; k++) d[k] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      return ctx;
    },
    noise(t, len, freq, peak) {
      const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 2.2, t + len); f.Q.value = 0.9;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(f).connect(g).connect(this.bus); src.start(t); src.stop(t + len + 0.02);
    },
    play(kind) {
      if (settings.muted) return;
      if (kind === 'tap' && settings.taps === false) return;
      try {
        const ctx = this.setup(), t = ctx.currentTime + 0.005;
        if (ctx.state === 'suspended') ctx.resume();
        this.bus.gain.value = this.VOL[settings.volume] || 1;
        if (kind === 'page') { this.noise(t, 0.16, 1400, 0.09); this.noise(t + 0.05, 0.12, 2600, 0.05); return; }
        const soft = kind === 'tick' || kind === 'tap';
        (this.SEQS[kind] || []).forEach(([f, d, len]) => {
          const g = ctx.createGain();
          const peak = kind === 'bad' ? 0.07 : kind === 'tap' ? 0.022 : kind === 'tick' ? 0.03 : 0.1;
          g.gain.setValueAtTime(0.0001, t + d);
          g.gain.exponentialRampToValueAtTime(peak, t + d + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
          g.connect(this.bus);
          // a main voice plus a quiet, slightly detuned partner for a fuller sound
          const voices = soft ? [['sine', 0, 1]] : kind === 'bad' ? [['triangle', 0, 1], ['square', -6, 0.18]] : [['triangle', 0, 1], ['sine', 5, 0.5], ['sine', 1200, 0.12]];
          voices.forEach(([type, cents, amp]) => {
            const o = ctx.createOscillator(), vg = ctx.createGain();
            o.type = type; o.frequency.value = f; o.detune.value = cents; vg.gain.value = amp;
            o.connect(vg).connect(g); o.start(t + d); o.stop(t + d + len + 0.03);
          });
        });
      } catch (e) { /* audio not available */ }
    }
  };
  // soft click for buttons (answers have their own sounds)
  document.addEventListener('click', e => {
    const b = e.target.closest('.chip, .btn, .mode-card, .icon-btn, .tab, [data-rd], [data-pbview], .fav-btn');
    if (!b || b.disabled || b.closest('#options') || b.id === 'soundBtn') return;
    Sound.play('tap');
  }, true);

  const Confetti = {
    parts: [], running: false, flagCache: null,
    flagImages() {
      if (!this.flagCache) {
        let pool = [];
        try { pool = COUNTRIES.filter(stamped); } catch (e) { /* ignore */ }
        if (pool.length < 8) pool = shuffle(COUNTRIES).slice(0, 16);
        this.flagCache = shuffle(pool).slice(0, 16).map(c => { const im = new Image(); im.src = flagUrl(c); return im; });
      }
      return this.flagCache;
    },
    draw(ctx, p) {
      ctx.fillStyle = p.c; ctx.strokeStyle = p.c;
      if (p.shape === 'stars') {
        const r = p.w * .9; ctx.beginPath();
        for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * .45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill();
      } else if (p.shape === 'planes') {
        const r = p.w * 1.2; ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r, -r * .7); ctx.lineTo(-r * .45, 0); ctx.lineTo(-r, r * .7); ctx.closePath();
        ctx.fillStyle = '#fbf8f1'; ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r * .45, 0); ctx.stroke();
      } else if (p.shape === 'globes') {
        const r = p.w * .8; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.globalAlpha = .25; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 0, r * .45, r, 0, 0, Math.PI * 2); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
      } else if (p.shape === 'flags' && p.img && p.img.complete && p.img.naturalWidth) {
        const w = p.w * 2.4, h = w * .75; ctx.drawImage(p.img, -w / 2, -h / 2, w, h);
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    },
    burst(n = 140) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const cv = $('#confetti'), dpr = window.devicePixelRatio || 1;
      cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
      this.ctx = cv.getContext('2d'); this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const colors = ['#e4572e', '#f2b134', '#2a9d6f', '#3b82c4', '#d64045', '#9b6bd6'];
      let style = 'classic';
      try { style = chosen('confetti')[0]; } catch (e) { /* not ready yet */ }
      if (this.preview) { style = this.preview; this.preview = null; }
      const imgs = style === 'flags' ? this.flagImages() : [];
      if (style !== 'classic') n = Math.round(n * .6);
      for (let i = 0; i < n; i++) {
        this.parts.push({
          x: innerWidth / 2 + (Math.random() - .5) * 240, y: innerHeight * .32,
          vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4,
          w: 6 + Math.random() * 6, h: 4 + Math.random() * 5,
          rot: Math.random() * 6, vr: (Math.random() - .5) * .4,
          c: colors[Math.floor(Math.random() * colors.length)],
          img: style === 'flags' ? imgs[i % imgs.length] : null, shape: style
        });
      }
      if (!this.running) { this.running = true; requestAnimationFrame(() => this.loop()); }
    },
    loop() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      this.parts = this.parts.filter(p => p.y < innerHeight + 30);
      for (const p of this.parts) {
        const floaty = p.shape === 'planes' || p.shape === 'flags';
        p.vy += floaty ? .22 : .38; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += floaty ? p.vr * .3 : p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        this.draw(ctx, p);
        ctx.restore();
      }
      if (this.parts.length) requestAnimationFrame(() => this.loop());
      else { this.running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    }
  };

  // =====================================================================
  // Progress tracking (mastery per country, used by Smart Practice + Progress page)
  // =====================================================================
  const LEVEL_NAMES = ['Not seen yet', 'Needs work', 'Learning', 'Mastered'];
  // Play history for the Stats page: per day and per mode (recorded from v2.4 on)
  const Stats = {
    data: Object.assign({ days: {}, modes: {}, since: null }, store.get('stats', {})),
    save() { store.set('stats', this.data); },
    day() { const k = dayKey(); return this.data.days[k] || (this.data.days[k] = { q: 0, ok: 0, g: 0, s: 0 }); },
    mode(m) { return this.data.modes[m] || (this.data.modes[m] = { g: 0, q: 0, ok: 0, s: 0 }); },
    answer(m, ok) {
      if (!m) return;
      if (!this.data.since) this.data.since = dayKey();
      const d = this.day(), md = this.mode(m);
      d.q++; md.q++; if (ok) { d.ok++; md.ok++; }
      this.save();
    },
    game(m, secs) {
      if (!m) return;
      if (!this.data.since) this.data.since = dayKey();
      const d = this.day(), md = this.mode(m), t = Math.max(0, Math.min(3600, Math.round(secs || 0)));
      d.g++; md.g++; d.s += t; md.s += t;
      this.save();
    }
  };

  const Progress = {
    data: store.get('progress', {}),
    totals: Object.assign({ answered: 0, correct: 0, games: 0 }, store.get('totals', {})),
    record(c, ok) {
      this.totals.answered++;
      if (ok) this.totals.correct++;
      if (c && c.kind === 'country') {
        const s = this.data[c.a2] || (this.data[c.a2] = { s: 0, c: 0, b: 0, t: 0 });
        s.s++;
        if (ok) { s.c++; s.b = Math.min(s.b + 1, 5); } else s.b = 0;
        s.t = Date.now();
        // First time mastered → passport stamp
        if (s.b >= 3 && !s.m) {
          s.m = Date.now();
          setTimeout(() => { toast(`New passport stamp: ${c.n}!`); Sound.play('soft'); }, 400);
        }
      }
      this.save();
    },
    level(c) {
      const s = this.data[c.a2];
      if (!s || !s.s) return 0;
      return s.b >= 3 ? 3 : s.b >= 1 ? 2 : 1;
    },
    weight(c) {
      const s = this.data[c.a2];
      if (!s) return 4;
      const days = (Date.now() - s.t) / 864e5;
      return [9, 3, 2, 1, .5, .3][s.b] * (1 + Math.min(days, 7) / 7);
    },
    save() { store.set('progress', this.data); store.set('totals', this.totals); },
    reset() {
      store.clearAll();
      this.data = {}; this.totals = { answered: 0, correct: 0, games: 0 }; this.save();
      XP.total = 0; Events.data = Events.fresh(); Achievements.got = {}; Tour.reset(); applyMapStyle();
      renderXpPill();
    }
  };
  function weightedSample(list, n, w) {
    return list.map(c => ({ c, k: Math.pow(rand(), 1 / Math.max(w(c), 0.01)) }))
      .sort((a, b) => b.k - a.k).slice(0, n).map(x => x.c);
  }

  // =====================================================================
  // XP, levels, events and achievements
  // =====================================================================
  const TITLES = [[1, 'Tourist'], [3, 'Backpacker'], [5, 'Explorer'], [8, 'Navigator'], [12, 'Voyager'], [16, 'Geographer'], [20, 'Cartographer'], [25, 'Atlas Master'], [30, 'World Wonder']];
  const XP = {
    total: store.get('xp', 0),
    info(xp = this.total) {
      let lvl = 1, need = 100, rest = xp;
      while (rest >= need) { rest -= need; lvl++; need = 100 + (lvl - 1) * 50; }
      return { lvl, into: rest, need };
    },
    title(l) { let t = TITLES[0][1]; for (const [min, name] of TITLES) if (l >= min) t = name; return t; },
    add(n) {
      if (!n) return;
      const before = this.info().lvl;
      this.total += n;
      store.set('xp', this.total);
      const after = this.info().lvl;
      renderXpPill();
      if (after > before) {
        toast(`Level up! You’re now level ${after} — ${this.title(after)}`);
        try { if (decorOf('pet') === 'parrot') setTimeout(() => toast('🦜 Squawk! Squawk! Your parrot is proud of you.'), 1400); } catch (e) { /* not ready yet */ }
        Sound.play('levelup'); Confetti.burst(80);
        Achievements.check();
        Unlocks.check();
      }
    }
  };
  function avatarHTML() {
    const a = settings.avatar || '';
    if (a.startsWith('flag:')) {
      const c = BY_A2.get(a.slice(5));
      try { if (c && stamped(c)) return `<img src="${flagUrl(c)}" alt="${esc(c.n)}">`; } catch (e) { /* not ready */ }
    }
    let av = AVATARS[0];
    try { av = chosen('avatar'); } catch (e) { /* not ready */ }
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${av[3]}</svg>`;
  }
  function renderXpPill() {
    const { lvl, into, need } = XP.info();
    $('#xpPill').innerHTML = `<em class="xp-ava">${avatarHTML()}</em><b>Lv ${lvl}</b><span>${XP.title(lvl)}</span><i class="xp-bar"><i style="width:${into / need * 100}%"></i></i>`;
    $('#xpPill').title = `${into}/${need} XP to level ${lvl + 1}`;
  }

  const Events = {
    fresh: () => ({ bestStreak: 0, perfect: 0, speedBest: 0, nameBest: 0, nameAll: false, chainPerfect: 0, mystery1: 0, hiloBest: 0, flagPerfect: 0, modes: [], langs: [], bullseye: 0 }),
    data: null,
    max(k, v) { if (v > (this.data[k] || 0)) { this.data[k] = v; this.save(); } },
    inc(k) { this.data[k] = (this.data[k] || 0) + 1; this.save(); },
    set(k, v) { this.data[k] = v; this.save(); },
    addMode(m) { if (!this.data.modes.includes(m)) { this.data.modes.push(m); this.save(); } },
    save() { store.set('events', this.data); }
  };
  Events.data = Object.assign(Events.fresh(), store.get('events', {}));

  const regionMastered = r => { const list = ACTIVE.filter(c => c.r === r); return list.length > 0 && list.every(c => Progress.level(c) === 3); };
  const ACHIEVEMENTS = [
    ['first', 'First steps', 'Answer your first question', x => x.t.answered >= 1],
    ['hundred', 'Century', 'Answer 100 questions', x => x.t.answered >= 100],
    ['thousand', 'Dedicated', 'Answer 1,000 questions', x => x.t.answered >= 1000],
    ['perfect', 'Flawless', 'Get a perfect round of 10 or more questions', x => x.e.perfect >= 1],
    ['streak10', 'On fire', 'Get 10 right in a row', x => x.e.bestStreak >= 10],
    ['streak25', 'Unstoppable', 'Get 25 right in a row', x => x.e.bestStreak >= 25],
    ['m10', 'Getting somewhere', 'Master 10 countries', x => x.mastered >= 10],
    ['m50', 'Globetrotter', 'Master 50 countries', x => x.mastered >= 50],
    ['m100', 'Halfway round', 'Master 100 countries', x => x.mastered >= 100],
    ['mall', 'Atlas', 'Master every country', x => x.mastered >= x.total],
    ['rEU', 'Europe expert', 'Master every country in Europe', () => regionMastered('Europe')],
    ['rAF', 'Africa expert', 'Master every country in Africa', () => regionMastered('Africa')],
    ['rAS', 'Asia expert', 'Master every country in Asia', () => regionMastered('Asia')],
    ['rNA', 'North America expert', 'Master every country in North America', () => regionMastered('North America')],
    ['rSA', 'South America expert', 'Master every country in South America', () => regionMastered('South America')],
    ['rOC', 'Oceania expert', 'Master every country in Oceania', () => regionMastered('Oceania')],
    ['d3', 'Habit forming', 'Reach a 3-day Daily Challenge streak', x => x.dsBest >= 3],
    ['d7', 'Week warrior', 'Reach a 7-day Daily Challenge streak', x => x.dsBest >= 7],
    ['d30', 'Monthly devotion', 'Reach a 30-day Daily Challenge streak', x => x.dsBest >= 30],
    ['speed20', 'Lightning', 'Get 20+ right in one Speed Run', x => x.e.speedBest >= 20],
    ['name100', 'Name dropper', 'Name 100+ countries in Name Them All (World)', x => x.e.nameBest >= 100],
    ['hotcold1', 'Lucky shot', 'Find the Hot & Cold country on your very first guess', x => (x.e.hotcold1 || 0) >= 1],
    ['puzzlePerfect', 'Master cartographer', 'Finish a full Map Puzzle with every piece right first time', x => !!x.e.puzzlePerfect],
    ['cnPerfect', 'Connected', 'Solve a Country Connections puzzle without a single mistake', x => (x.e.cnPerfect || 0) >= 1],
    ['alphabet', 'A to Z', 'Finish the Alphabet Challenge', x => !!x.e.alphabetDone],
    ['travel10', 'Globetrotter', 'Mark 10 countries you’ve visited in My Travels', x => (x.e.travelVisited || 0) >= 10],
    ['course1', 'Graduate', 'Finish your first course', x => (x.e.coursesDone || 0) >= 1],
    ['course6', 'Professor', 'Finish 6 courses', x => (x.e.coursesDone || 0) >= 6],
    ['millionaire', 'Geo Millionaire', 'Win the 1,000,000 in Geo Millionaire', x => !!x.e.millionaire],
    ['sketch80', 'Steady hand', 'Score 80% or more on a single Sketch It drawing', x => (x.e.sketchBest || 0) >= 80],
    ['thief1', 'Case closed', 'Catch the thief', x => (x.e.thiefCaught || 0) >= 1],
    ['thief5', 'Master detective', 'Catch 5 thieves', x => (x.e.thiefCaught || 0) >= 5],
    ['conquest1', 'Conqueror', 'Win a game of World Conquest', x => (x.e.conquestWins || 0) >= 1],
    ['conquestAll', 'Total domination', 'Own every country on the map in World Conquest', x => !!x.e.conquestAll],
    ['cards50', 'Collector', 'Collect 50 country cards', x => (x.e.cardCount || 0) >= 50],
    ['cardWins5', 'Card shark', 'Win 5 Country Cards battles', x => (x.e.cardWins || 0) >= 5],
    ['pilot5', 'Ace pilot', 'Land all 5 flights in Pilot', x => (x.e.pilotLegs || 0) >= 5],
    ['run1', 'Globetrotter', 'Clear all 12 stages of World Run', x => (x.e.runWins || 0) >= 1],
    ['runboss', 'Boss slayer', 'Beat a boss in World Run', x => (x.e.runBosses || 0) >= 1],
    ['tm3', 'Time traveller', 'Get 3 stars in an era of Time Machine', x => (x.e.tmFull || 0) >= 1],
    ['tmall', 'Historian', 'Get 3 stars in every era of Time Machine', x => (x.e.tmFull || 0) >= TM_ERAS.length - 1],
    ['vyall', 'Seven seas', 'Sail all 7 Explorer Voyages', x => (x.e.vyDone || 0) >= 7],
    ['vynav', 'Navigator', 'Score 80% or more on an Explorer Voyage', x => (x.e.vyBestPct || 0) >= 80],
    ['clock9', 'World clock', 'Get 9 or more right in Around the Clock', x => (x.e.clockBest || 0) >= 9],
    ['exp1', 'Going expert', 'Get an answer right on Expert difficulty', x => (x.e.expertRight || 0) >= 1],
    ['exp100', 'True expert', 'Get 100 answers right on Expert difficulty', x => (x.e.expertRight || 0) >= 100],
    ['exp90', 'Expert precision', 'Score 90% or more in a 10+ question game on Expert', x => (x.e.expertAcc || 0) >= 90],
    ['sudden', 'Nerves of steel', 'Finish a 10+ question game on Sudden death', x => (x.e.suddenWin || 0) >= 1],
    ['clim8', 'Weather expert', 'Get 8 or more right in Climate Detective', x => (x.e.climateBest || 0) >= 8],
    ['chef25', 'Head chef', 'Collect 25 dishes in your World Kitchen cookbook', x => (x.e.wkBook || 0) >= 25],
    ['chefall', 'Master chef', 'Collect every dish in your World Kitchen cookbook', x => (x.e.wkBook || 0) >= DISHES.length],
    ['fe20', 'Party traveller', 'Collect 20 festival stamps', x => (x.e.feStamps || 0) >= 20],
    ['feall', 'Festival legend', 'Collect every festival stamp', x => (x.e.feStamps || 0) >= FESTIVALS.length],
    ['rb800', 'Record breaker', 'Score 800 or more in Record Breakers', x => (x.e.rbBest || 0) >= 800],
    ['ns30', 'Symbol hunter', 'Collect 30 national symbols in your album', x => (x.e.nsAlbum || 0) >= 30],
    ['nsall', 'Keeper of symbols', 'Collect every national symbol', x => (x.e.nsAlbum || 0) >= SYMBOLS.length],
    ['rt10', 'Seasoned traveller', 'Collect 10 travel stickers in Ready to Travel', x => (x.e.rtStickers || 0) >= 10],
    ['cotd7', 'Daily explorer', 'Do Country of the Day 7 days in a row', x => (x.e.cotdStreak || 0) >= 7],
    ['cotd30', 'Globe-trotting calendar', 'Visit 30 different Countries of the Day', x => (x.e.cotdVisited || 0) >= 30],
    ['nameall', 'Know-it-all', 'Name every country in Name Them All (World)', x => !!x.e.nameAll],
    ['chain', 'Shortest route', 'Finish a Border Chain in the fewest possible steps', x => x.e.chainPerfect >= 1],
    ['mystery', 'Mind reader', 'Guess a Mystery Country from the very first clue', x => x.e.mystery1 >= 1],
    ['hilo10', 'Higher thinking', 'Reach 10 in a row in Higher or Lower', x => x.e.hiloBest >= 10],
    ['flag', 'Flag painter', 'Paint every flag right in a Flag Builder round of 5+', x => x.e.flagPerfect >= 1],
    ['modes10', 'Well-rounded', 'Play 10 different game modes', x => x.e.modes.length >= 10],
    ['lvl10', 'Seasoned traveller', 'Reach level 10', x => x.level >= 10],
    ['lang25', 'Polyglot', 'Recognise 25 different languages in Language Detective', x => (x.e.langs || []).length >= 25],
    ['langAll', 'Tower of Babel', 'Recognise every language in Language Detective', x => LANGS.length > 0 && new Set(x.e.langs || []).size >= new Set(LANGS.map(l => l.n)).size],
    ['bullseye', 'Bullseye', 'Click within 50 km of a landmark in Landmark Hunt', x => (x.e.bullseye || 0) >= 1],
    ['tour1', 'Bon voyage', 'Finish your first World Tour stage', () => Tour.stars() >= 1],
    ['tourAll', 'Around the world', 'Earn at least one star on every World Tour stage', () => Tour.allDone()],
    ['tour90', 'Five-star traveller', `Earn all ${TOUR_TOTAL} stars in the World Tour`, () => Tour.stars() >= TOUR_TOTAL]
  ];
  const Achievements = {
    got: store.get('achievements', {}),
    check() {
      const ctx = {
        t: Progress.totals, e: Events.data, total: ACTIVE.length,
        mastered: ACTIVE.filter(c => Progress.level(c) === 3).length,
        dsBest: store.get('dailyStreak', { best: 0 }).best || 0,
        level: XP.info().lvl
      };
      const fresh = ACHIEVEMENTS.filter(([id, , , fn]) => !this.got[id] && fn(ctx));
      if (!fresh.length) return;
      fresh.forEach(([id]) => { this.got[id] = Date.now(); });
      store.set('achievements', this.got);
      fresh.forEach(([, title]) => toast(`Achievement unlocked: ${title}`));
      Sound.play('unlock');
      XP.add(50 * fresh.length);
    }
  };

  // =====================================================================
  // Map
  // =====================================================================
  // Countries mastered before passports existed get their stamp dated to their last answer
  Object.values(Progress.data).forEach(s => { if (s.b >= 3 && !s.m) s.m = s.t || Date.now(); });

  // ---------- World Tour progress ----------
  const Tour = {
    data: store.get('tour', {}),
    key: (r, i) => `${TOUR_REGIONS[r]}-${i}`,
    starsOf(r, i) { return this.data[this.key(r, i)] || 0; },
    regionStars(r) { return TOUR_STAGES.reduce((a, _, i) => a + this.starsOf(r, i), 0); },
    regionDone(r) { return TOUR_STAGES.every((_, i) => this.starsOf(r, i) >= 1); },
    regionOpen(r) { return r === 0 || this.regionDone(r - 1); },
    stageOpen(r, i) { return this.regionOpen(r) && (i === 0 || this.starsOf(r, i - 1) >= 1); },
    stars() { return Object.values(this.data).reduce((a, b) => a + b, 0); },
    allDone() { return TOUR_REGIONS.every((_, r) => this.regionDone(r)); },
    current() {
      for (let r = 0; r < TOUR_REGIONS.length; r++) for (let i = 0; i < TOUR_STAGES.length; i++) if (this.stageOpen(r, i) && this.starsOf(r, i) === 0) return [r, i];
      return null;
    },
    save(r, i, stars) {
      const k = this.key(r, i), before = this.data[k] || 0;
      if (stars > before) { this.data[k] = stars; store.set('tour', this.data); }
      return before;
    },
    reset() { this.data = {}; }
  };

  const POINTS = { tv: [179.2, -8.52] }; // [lon, lat] for countries the map file has no shape for
  const COARSE = matchMedia('(pointer: coarse)').matches;
  const MARKER_R = COARSE ? 7 : 4;

  const MapView = {
    ready: false, promise: null, onClick: null, onPoint: null, onCapital: null, showNames: false, tipText: null, k: 1,
    W: 960, H: 500,

    load() {
      if (this.promise) return this.promise;
      this.promise = new Promise((resolve, reject) => {
        try {
          if (!window.d3 || !window.topojson || !window.WORLD_TOPO) throw new Error('Map files missing');
          this.build(window.WORLD_TOPO);
          this.ready = true;
          this.applyExcluded();
          $('#mapStatus').hidden = true;
          resolve();
        } catch (err) {
          console.error(err);
          $('#mapStatus').textContent = 'The map files are missing — keep the "lib" folder next to index.html.';
          reject(err);
        }
      });
      this.promise.catch(() => {});
      return this.promise;
    },

    build(topo) {
      const { W, H } = this, self = this;
      const svg = d3.select('#map').append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'xMidYMid meet');
      this.svg = svg;
      this.projection = d3.geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], { type: 'Sphere' });
      this.path = d3.geoPath(this.projection);
      // The flat map is always kept for zoom maths; the globe is an alternative way of drawing
      this.flatProj = this.projection; this.flatPath = this.path;
      this.globeProj = d3.geoOrthographic().fitExtent([[8, 8], [W - 8, H - 8]], { type: 'Sphere' }).clipAngle(90).precision(0.6).rotate([-10, -25]);
      this.globeBase = this.globeProj.scale();
      this.sphereEl = svg.append('path').attr('class', 'sphere').attr('d', this.path({ type: 'Sphere' }));
      this.g = svg.append('g');
      this.gratEl = this.g.append('path').attr('class', 'graticule').attr('d', this.path(d3.geoGraticule10()));

      const feats = topojson.feature(topo, topo.objects.countries).features;
      this.allFeats = feats;
      const byNum = new Map(COUNTRIES.filter(c => c.num).map(c => [c.num, c]));
      const aliases = window.GEO_MAP_ALIASES || {};
      feats.forEach(f => {
        const name = (f.properties && f.properties.name) || '';
        const c = byNum.get(String(f.id)) || BY_NAME.get(norm(aliases[name] || '')) || BY_NAME.get(norm(name));
        if (c) { f.country = c; c.feats.push(f); }
      });

      const hover = sel => sel
        .on('mousemove', (e, d) => this.tip(e, d.country || d))
        .on('mouseleave', () => this.tip(null));
      const click = c => { if (c && (isActive(c) || this.anyCountry) && this.onClick) this.onClick(c); };

      this.countryPaths = this.g.append('g').selectAll('path').data(feats).join('path')
        .attr('class', f => 'country' + (f.country ? '' : ' unknown'))
        .attr('d', this.path)
        .each(function (f) { if (f.country) f.country.els.push(this); })
        .on('click', (e, f) => click(f.country))
        .call(hover);

      // Tiny countries get a clickable circle so they can actually be found
      const tiny = feats.filter(f => f.country && this.path.area(f) < 14 && f.country.feats.length === 1);
      this.markers = this.g.append('g').selectAll('circle').data(tiny).join('circle')
        .attr('class', 'marker')
        .attr('cx', f => this.path.centroid(f)[0]).attr('cy', f => this.path.centroid(f)[1]).attr('r', MARKER_R)
        .each(f => { f.ll = d3.geoCentroid(f); })
        .each(function (f) { f.country.markers.push(this); })
        .on('click', (e, f) => click(f.country))
        .call(hover);

      // Countries missing from the map file entirely get a circle at their real coordinates
      const pointCountries = COUNTRIES.filter(c => !c.feats.length && POINTS[c.a2]);
      this.pointMarkers = this.g.append('g').selectAll('circle').data(pointCountries).join('circle')
        .attr('class', 'marker').attr('r', MARKER_R)
        .each(function (c) {
          const [x, y] = self.projection(POINTS[c.a2]);
          c.point = [x, y];
          d3.select(this).attr('cx', x).attr('cy', y);
          c.markers.push(this);
        })
        .on('click', (e, c) => click(c))
        .call(hover);

      // Overlay for physical features and click markers
      this.fx = this.g.append('g').attr('class', 'fx-layer');

      // Capital city dots (only shown in Click the Capital)
      this.capDots = this.g.append('g').attr('class', 'cap-layer').selectAll('circle')
        .data(COUNTRIES.filter(c => c.cap)).join('circle')
        .attr('class', 'cap-dot').attr('r', MARKER_R - 1)
        .each(function (c) {
          const [x, y] = self.projection(c.cap);
          c.capXY = [x, y];
          d3.select(this).attr('cx', x).attr('cy', y);
          c.capEl = this;
        })
        .on('click', (e, c) => { e.stopPropagation(); if (this.onCapital) this.onCapital(c); });

      // Clicks anywhere (used by Rivers, Mountains & Seas)
      svg.on('click.point', e => {
        if (!this.onPoint) return;
        const xy = d3.pointer(e, this.g.node());
        const ll = this.projection.invert(xy);
        if (ll && isFinite(ll[0])) this.onPoint(ll, xy);
      });

      this.zoom = d3.zoom()
        .scaleExtent([1, 60]).translateExtent([[0, 0], [W, H]]).clickDistance(6)
        .on('start', e => { self.lastT = e.transform; })
        .on('end', () => { if (self.globe && !self.anim) self.redraw(); })
        .on('zoom', e => {
          if (self.globe) return self.globeZoom(e);
          self.k = e.transform.k;
          self.g.attr('transform', e.transform);
          const r = MARKER_R / Math.sqrt(e.transform.k);
          self.markers.attr('r', r); self.pointMarkers.attr('r', r);
          self.capDots.attr('r', (MARKER_R - 1) / Math.sqrt(e.transform.k));
          self.fx.selectAll('circle').attr('r', 5 / Math.sqrt(e.transform.k));
        });
      svg.call(this.zoom).on('dblclick.zoom', null);

      $('#zoomIn').onclick = () => svg.transition().duration(300).call(this.zoom.scaleBy, 1.7);
      $('#zoomOut').onclick = () => svg.transition().duration(300).call(this.zoom.scaleBy, 1 / 1.7);
      $('#zoomReset').onclick = () => this.resetView(this.region || 'All');
      $('#globeBtn').onclick = () => { settings.globe = !this.globe; saveSettings(); this.setGlobe(settings.globe); renderGlobeSetting(); };
      this.fxItems = [];
      if (settings.globe) { this.makeLowRes(); this.setGlobe(true, true); }
    },

    // ---------- 3D globe ----------
    setGlobe(on, quiet) {
      if (on) this.makeLowRes();
      this.globe = !!on;
      this.projection = on ? this.globeProj : this.flatProj;
      this.path = on ? d3.geoPath(this.globeProj) : this.flatPath;
      $('#mapWrap').classList.toggle('globe', this.globe);
      $('#globeBtn').setAttribute('aria-label', on ? 'Switch to flat map' : 'Switch to 3D globe');
      $('#globeBtn').title = on ? 'Flat map' : '3D globe';
      this.zoom.translateExtent(on ? [[-Infinity, -Infinity], [Infinity, Infinity]] : [[0, 0], [this.W, this.H]]);
      this.svg.interrupt('globe');
      this.svg.call(this.zoom.transform, d3.zoomIdentity);   // the globe never moves the layer; it re-projects instead
      this.g.attr('transform', null);
      this.k = 1;
      if (on) this.globeProj.scale(this.globeBase);
      this.redraw(true);
      if (!quiet) this.resetView(this.region || 'All');
    },
    globeZoom(e) {
      const t = e.transform, last = this.lastT || t, se = e.sourceEvent;
      if (!this.anim && se && se.type !== 'wheel') {
        const f = 180 / Math.PI / (this.globeBase * t.k), r = this.globeProj.rotate();
        this.globeProj.rotate([r[0] + (t.x - last.x) * f, Math.max(-85, Math.min(85, r[1] - (t.y - last.y) * f)), 0]);
      }
      this.lastT = t;
      this.k = t.k;
      this.globeProj.scale(this.globeBase * t.k);
      this.scheduleRedraw();
    },
    scheduleRedraw() {
      if (this.rafPending) return;
      this.rafPending = true;
      requestAnimationFrame(() => { this.rafPending = false; this.redraw(false, true); });
    },
    // Lighter outlines for while the globe is moving (full detail returns when it stops)
    makeLowRes() {
      if (this.lowRes) return;
      const thin = (ring, tol) => {
        const out = [ring[0]];
        for (let i = 1; i < ring.length - 1; i++) {
          const a = out[out.length - 1], b = ring[i];
          if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) > tol) out.push(b);
        }
        out.push(ring[ring.length - 1]);
        return out.length >= 4 ? out : null;
      };
      const simplify = (f, tol) => {
        const g = f.geometry; if (!g) return f;
        const polys = (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates])
          .map(poly => {
            const t = poly.map(r => thin(r, tol)).filter(Boolean);
            // thinning can turn a shape inside out (it then covers the whole globe) — keep the full outline for those
            const ok = q => q.length && d3.geoArea({ type: 'Polygon', coordinates: q }) < 2 * Math.PI;
            return ok(t) ? t : poly;
          }).filter(p => p.length);
        return { type: 'Feature', geometry: polys.length ? { type: 'MultiPolygon', coordinates: polys } : g };
      };
      this.allFeats.forEach(f => { f.lo = simplify(f, 0.6); f.mid = simplify(f, 0.15); });
      this.lowRes = true;
    },
    // Re-project everything (only needed on the globe, or when switching views)
    redraw(all, fast) {
      if (!this.globe && !all) return;
      const p = this.path, proj = this.projection, globe = this.globe;
      const level = globe && fast ? (this.k < 3 ? 'lo' : this.k < 12 ? 'mid' : null) : null;
      this.sphereEl.attr('d', p({ type: 'Sphere' }));
      this.gratEl.attr('d', p(d3.geoGraticule10()));
      this.countryPaths.attr('d', f => p(level && f[level] ? f[level] : f) || null);
      const r = this.globeProj.rotate(), centre = [-r[0], -r[1]];
      const place = (sel, ll) => sel.each(function (d) {
        const pt = ll(d), xy = pt && proj(pt);
        const hide = !xy || (globe && d3.geoDistance(pt, centre) > Math.PI / 2 - 0.02);
        d3.select(this).attr('cx', xy ? xy[0] : 0).attr('cy', xy ? xy[1] : 0).classed('far-side', !!hide);
      });
      place(this.markers, f => f.ll);
      place(this.pointMarkers, c => POINTS[c.a2]);
      place(this.capDots, c => c.cap);
      const mr = globe ? MARKER_R : MARKER_R / Math.sqrt(this.k || 1);
      this.markers.attr('r', mr); this.pointMarkers.attr('r', mr);
      this.capDots.attr('r', globe ? MARKER_R - 1 : (MARKER_R - 1) / Math.sqrt(this.k || 1));
      this.fx.selectAll('*').remove();
      this.fxItems.forEach(it => this.renderFx(it));
    },
    // Turn a flat-map box into a spin + zoom of the globe
    globeTo(b, maxK, fill) {
      const [[x0, y0], [x1, y1]] = b, fp = this.flatProj;
      const centre = fp.invert([(x0 + x1) / 2, (y0 + y1) / 2]), c0 = fp.invert([x0, y0]), c1 = fp.invert([x1, y1]);
      if (!centre || !c0 || !c1) return;
      const span = Math.max(d3.geoDistance(c0, c1), d3.geoDistance([c0[0], c1[1]], [c1[0], c0[1]]), 0.004);
      const k = Math.max(1, Math.min(maxK, fill * this.H / (this.globeBase * span * 1.1)));
      const from = this.globeProj.rotate(), k0 = this.k || 1;
      const to = [-centre[0], -Math.max(-80, Math.min(80, centre[1])), 0];
      while (to[0] - from[0] > 180) to[0] -= 360;
      while (to[0] - from[0] < -180) to[0] += 360;
      const ir = d3.interpolate(from, to), ik = d3.interpolate(k0, k), self = this;
      this.anim = true;
      this.svg.interrupt('globe').transition('globe').duration(800).ease(d3.easeCubicInOut)
        .tween('globe', () => t => {
          self.k = ik(t);
          self.globeProj.rotate(ir(t)).scale(self.globeBase * self.k);
          self.svg.node().__zoom = d3.zoomIdentity.scale(self.k);   // keep wheel/pinch zoom in step
          self.redraw(false, t < 1);
        })
        .on('end interrupt', () => { self.anim = false; self.lastT = d3.zoomIdentity.scale(self.k); self.redraw(); });
    },

    moveTo(slot) { if ($('#mapWrap').parentElement !== slot) slot.appendChild($('#mapWrap')); },

    tip(e, c) {
      const tip = $('#mapTip');
      if (!e || !c || !c.n || !this.showNames) { tip.hidden = true; return; }
      const box = $('#mapWrap').getBoundingClientRect();
      tip.textContent = this.tipText ? this.tipText(c) : c.n;
      tip.style.left = (e.clientX - box.left) + 'px';
      tip.style.top = (e.clientY - box.top) + 'px';
      tip.hidden = false;
    },

    nodes: c => [...(c.els || []), ...(c.markers || [])],
    mark(c, cls) { this.nodes(c).forEach(el => el.classList.add(cls)); },
    unmark(c, cls) { this.nodes(c).forEach(el => el.classList.remove(cls)); },
    pulse(c) { this.nodes(c).forEach(el => { el.classList.remove('pulse'); void el.getBBox(); el.classList.add('pulse'); }); },
    clearMarks() {
      if (!this.g) return;
      this.g.selectAll('.target,.selected,.correct,.wrong,.pulse,.hint,.hc-1,.hc-2,.hc-3,.hc-4,.hc-5,.hc-6,.tv-v,.tv-w,.own-0,.own-1,.own-2,.own-3,.attackable,.cw-out,.cw-hit').classed('target selected correct wrong pulse hint hc-1 hc-2 hc-3 hc-4 hc-5 hc-6 tv-v tv-w own-0 own-1 own-2 own-3 attackable cw-out cw-hit', false);
      this.clearFx();
    },
    applyExcluded() {
      if (!this.ready) return;
      COUNTRIES.forEach(c => this.nodes(c).forEach(el => el.classList.toggle('excluded', !isActive(c))));
    },
    showMastery() {
      ACTIVE.forEach(c => {
        const lvl = Progress.level(c);
        this.nodes(c).forEach(el => { el.classList.remove('m1', 'm2', 'm3'); if (lvl) el.classList.add('m' + lvl); });
      });
    },
    clearMastery() { if (this.g) this.g.selectAll('.m1,.m2,.m3').classed('m1 m2 m3', false); },

    showCaps(pool) {
      const set = new Set(pool);
      this.svg.classed('show-caps', true);
      this.capDots.classed('off', c => !set.has(c));
    },
    hideCaps() { if (this.svg) this.svg.classed('show-caps', false); },

    clearFx() { if (this.fx) this.fx.selectAll('*').remove(); this.fxItems = []; },
    addFx(it) { this.fxItems.push(it); this.renderFx(it); },
    renderFx(it) {
      const r = this.globe ? 5 : 5 / Math.sqrt(this.k);
      if (it.t === 'pt') {
        if (this.globe) { const rr = this.globeProj.rotate(); if (d3.geoDistance(it.ll, [-rr[0], -rr[1]]) > Math.PI / 2) return; }
        const [x, y] = this.projection(it.ll);
        this.fx.append('circle').attr('class', it.cls).attr('cx', x).attr('cy', y).attr('r', r);
      } else if (it.t === 'line') this.fx.insert('path', ':first-child').attr('class', it.cls).attr('d', this.path({ type: 'LineString', coordinates: [it.a, it.b] }));
      else if (it.t === 'feat') this.drawFeatureNow(it.f, it.ok);
      else if (it.t === 'geo') this.fx.insert('path', ':first-child').attr('class', it.cls).attr('d', this.path(it.g));
    },
    drawClick(ll) { this.addFx({ t: 'pt', ll, cls: 'fx-click' }); },
    drawFeature(f, ok) { this.addFx({ t: 'feat', f, ok }); },
    drawFeatureNow(f, ok) {
      const cls = ok ? 'good' : 'bad';
      if (f.t === 'river' || f.t === 'range') {
        this.fx.insert('path', ':first-child').attr('class', `fx-line ${f.t} ${cls}`).attr('d', this.path({ type: 'LineString', coordinates: f.pts }));
      } else {
        f.pts.forEach(p => {
          this.fx.insert('path', ':first-child').attr('class', `fx-zone ${cls}`)
            .attr('d', this.path(d3.geoCircle().center(p).radius(Math.min(f.r, 700) / 111.2)()));
        });
      }
    },
    drawPoint(ll, cls = 'fx-target') { this.addFx({ t: 'pt', ll, cls }); },
    drawLine(a, b, cls = 'fx-link') { this.addFx({ t: 'line', a, b, cls }); },
    pointsBounds(lls, pad = 30) {
      const xy = lls.map(p => this.flatProj(p));
      return [[Math.min(...xy.map(p => p[0])) - pad, Math.min(...xy.map(p => p[1])) - pad], [Math.max(...xy.map(p => p[0])) + pad, Math.max(...xy.map(p => p[1])) + pad]];
    },
    featureBounds(f) {
      const xy = f.pts.map(p => this.flatProj(p));
      const pad = f.t === 'water' || f.t === 'desert' ? 60 : 25;
      return [[Math.min(...xy.map(p => p[0])) - pad, Math.min(...xy.map(p => p[1])) - pad], [Math.max(...xy.map(p => p[0])) + pad, Math.max(...xy.map(p => p[1])) + pad]];
    },

    // Bounds of a country's main landmass(es), ignoring far-off small territories
    boundsOf(c) {
      if (!c.feats.length && c.point) { const [x, y] = c.point; return [[x - 1, y - 1], [x + 1, y + 1]]; }
      const polys = [];
      c.feats.forEach(f => {
        const g = f.geometry; if (!g) return;
        (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]).forEach(coords => {
          const p = { type: 'Polygon', coordinates: coords };
          polys.push({ p, a: this.flatPath.area(p) });
        });
      });
      if (!polys.length) return null;
      const max = Math.max(...polys.map(x => x.a));
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      polys.filter(x => x.a >= max * 0.2).forEach(({ p }) => {
        const [[a, b], [cc, d]] = this.flatPath.bounds(p);
        x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, cc); y1 = Math.max(y1, d);
      });
      return [[x0, y0], [x1, y1]];
    },
    unionBounds(list) {
      const bs = list.map(c => this.boundsOf(c)).filter(Boolean);
      if (!bs.length) return null;
      return [[Math.min(...bs.map(b => b[0][0])), Math.min(...bs.map(b => b[0][1]))], [Math.max(...bs.map(b => b[1][0])), Math.max(...bs.map(b => b[1][1]))]];
    },
    zoomToBounds(b, maxK = 20, fill = 0.9) {
      if (!b || !this.svg) return;
      if (this.globe) return this.globeTo(b, maxK, fill);
      const [[x0, y0], [x1, y1]] = b;
      const w = Math.max(x1 - x0, 1), h = Math.max(y1 - y0, 1);
      const k = Math.max(1, Math.min(maxK, fill / Math.max(w / this.W, h / this.H)));
      const t = d3.zoomIdentity.translate(this.W / 2, this.H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
      this.svg.transition().duration(750).call(this.zoom.transform, t);
    },
    zoomTo(c, maxK = 8) { this.zoomToBounds(this.boundsOf(c), maxK, 0.45); },
    zoomToPoint([x, y], maxK = 6) { this.zoomToBounds([[x - 4, y - 4], [x + 4, y + 4]], maxK, 0.4); },
    resetView(region) {
      if (!this.svg) return;
      this.region = region;
      const box = REGION_BOXES[region];
      if (!box) {
        if (this.globe) return this.globeTo([this.flatProj([-25, 55]), this.flatProj([45, -10])], 1, 1);
        this.svg.transition().duration(750).call(this.zoom.transform, d3.zoomIdentity); return;
      }
      const [[lo0, la0], [lo1, la1]] = box, pts = [];
      for (let i = 0; i <= 8; i++) {
        const lo = lo0 + (lo1 - lo0) * i / 8, la = la0 + (la1 - la0) * i / 8;
        pts.push([lo, la0], [lo, la1], [lo0, la], [lo1, la]);
      }
      const xy = pts.map(p => this.flatProj(p)).filter(Boolean);
      const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
      this.zoomToBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], 20, 0.98);
    },
    // Put the map in a slot and wipe any colouring from a previous screen
    prepare(slot, { names = false, tipText = null, onClick = null, anyCountry = false } = {}) {
      this.moveTo(slot);
      this.anyCountry = anyCountry;
      this.clearMarks(); this.clearMastery(); this.hideCaps();
      this.showNames = names; this.tipText = tipText; this.onClick = onClick;
      this.onPoint = null; this.onCapital = null;
      this.tip(null);
    }
  };

  // =====================================================================
  // Question types and modes
  // =====================================================================
  const onMap = c => c.feats.length > 0 || !!c.point;
  const TYPES = {
    capital: { ok: c => !!c.c },
    country: { ok: c => !!c.c },
    flag: { ok: () => true },
    typeCapital: { ok: c => !!c.c, typed: true },
    typeCountry: { ok: () => true, typed: true },
    locate: { ok: onMap, map: true, noOptions: true },
    identify: { ok: onMap, map: true },
    neighbour: { ok: c => c.nb.length > 0, map: true },
    currency: { ok: c => c.cur.length > 0 },
    language: { ok: c => c.langs.length > 0 },
    state: { ok: () => true },
    capitalClick: { ok: c => !!c.cap, map: true, noOptions: true },
    outline: { ok: c => c.feats.length > 0 },
    feature: { ok: () => true, map: true, noOptions: true },
    hilo: { ok: c => !!(c.pop && c.area), custom: true, noRecord: true },
    mystery: { ok: () => true, typed: true, timer: false },
    chain: { ok: c => c.nb.length > 0, typed: true, map: true, timer: false, noRecord: true },
    flagBuild: { ok: () => true, custom: true, timer: false },
    card: { ok: () => true, custom: true, timer: false },
    langGuess: { ok: () => true, typed: true },
    landmark: { ok: () => true, map: true, noOptions: true, noRecord: true },
    oddOne: { ok: () => true, custom: true, noRecord: true },
    closer: { ok: c => !!c.cap, map: true, custom: true, noRecord: true },
    flagZoom: { ok: () => true },
    hotcold: { ok: c => !!(c.ll || c.feats.length), typed: true, map: true, timer: false },
    connections: { ok: () => true, custom: true, noRecord: true, timer: false },
    estimate: { ok: () => true, custom: true, noRecord: true, timer: false },
    wordle: { ok: c => { const n = wdLetters(c.n).length; return n >= 4 && n <= 11; }, custom: true, timer: false },
    rank: { ok: () => true, custom: true, noRecord: true, timer: false }
  };

  const MODES = {
    daily: { group: 'daily', title: 'Daily Challenge', tag: 'Daily', blurb: '10 mixed questions — the same for everyone today.' },
    capitals: { group: 'classic', type: 'capital', title: 'Capital Quiz', tag: 'Multiple choice', blurb: 'See a country, pick its capital from four options.' },
    countries: { group: 'classic', type: 'country', title: 'Capital → Country', tag: 'Multiple choice', blurb: 'Flip it around: see a capital, name the country it belongs to.' },
    flags: { group: 'classic', type: 'flag', title: 'Flag Rush', tag: 'Multiple choice', blurb: 'Recognise the flag, pick the right country.' },
    typing: { group: 'classic', type: 'typeCapital', title: 'Capital Typing', tag: 'Hard', blurb: 'No options. Type the capital from memory — small typos are forgiven.' },
    typeCountry: { group: 'classic', type: 'typeCountry', title: 'Type the Country', tag: 'Hard', blurb: 'See a flag, type the country. No options to lean on.' },
    locate: { group: 'map', type: 'locate', title: 'Find on Map', tag: 'Map', blurb: 'We name a country, you click it on the world map.' },
    identify: { group: 'map', type: 'identify', title: 'Name that Shape', tag: 'Map', blurb: 'A country lights up on the map. Which one is it?' },
    neighbours: { group: 'map', type: 'neighbour', title: 'Neighbours', tag: 'Map', blurb: 'Which of these shares a border with the highlighted country?' },
    capitalClick: { group: 'map', type: 'capitalClick', title: 'Click the Capital', tag: 'Map', blurb: 'Capital cities appear as dots. Click the right one for each country.' },
    pilot: { group: 'map', title: 'Pilot', tag: 'Fly', blurb: 'Fly a plane around a 3D globe and land in the right capitals before your fuel runs out. No multiple choice.' },
    sketch: { group: 'map', title: 'Sketch It', tag: 'Draw', blurb: 'Draw a country’s outline from memory — then see it laid over the real shape, with a score.' },
    puzzle: { group: 'map', title: 'Map Puzzle', tag: 'Jigsaw', blurb: 'A blank continent. Drag every country into its place — fewer misses, faster time.' },
    nameall: { group: 'map', title: 'Name Them All', tag: 'Sporcle-style', blurb: 'Type every country you can before time runs out. Each one fills in on the map.' },
    chain: { group: 'play', type: 'chain', title: 'Border Chain', tag: 'Puzzle', short: true, blurb: 'Get from one country to another by naming neighbours. Fewest steps wins. 5 routes.' },
    estimate: { group: 'play', type: 'estimate', title: 'Estimate It', tag: 'Guess the number', short: true, blurb: 'How many people? How big? How far? Slide to your best guess — the closer, the more points.' },
    wordle: { group: 'play', type: 'wordle', title: 'Country Wordle', tag: 'Letters', short: true, blurb: 'Guess the country letter by letter. Green is the right spot, yellow is in the name somewhere else.' },
    connections: { group: 'play', type: 'connections', title: 'Country Connections', tag: 'Groups', allRegions: true, blurb: '16 countries, 4 hidden groups of 4. Find what links them before you run out of mistakes.' },
    rank: { group: 'play', type: 'rank', title: 'Rank It', tag: 'Order', short: true, blurb: 'Put 5 countries in the right order — by people, size, north to south and more.' },
    alphabet: { group: 'challenge', title: 'Alphabet Challenge', tag: 'A to Z', allRegions: true, blurb: 'Name a country for every letter from A to Z, as fast as you can.' },
    hotcold: { group: 'play', type: 'hotcold', title: 'Hot & Cold', tag: 'Deduction', short: true, blurb: 'Find the secret country in 6 guesses. Each guess tells you how far away it is — and which way to go.' },
    mystery: { group: 'play', type: 'mystery', title: 'Mystery Country', tag: 'Clues', short: true, blurb: 'Clues appear one by one. Guess early for more points. 5 countries.' },
    hilo: { group: 'play', type: 'hilo', title: 'Higher or Lower', tag: 'Endless', endless: true, blurb: 'More people, bigger, further north, more neighbours? Keep the streak going — with 1 life or 3.' },
    flagBuild: { group: 'play', type: 'flagBuild', title: 'Flag Builder', tag: 'Paint', allRegions: true, blurb: 'The colours are gone. Paint them back onto the flag.' },
    worldrun: { group: 'play', title: 'World Run', tag: 'Roguelike', blurb: '12 stages, 3 hearts, one run. Earn coins, shop for items, survive random events and beat the bosses. Unlock perks for next time.' },
    trumps: { group: 'play', title: 'Country Cards', tag: 'Collect & battle', blurb: 'Collect a card for every country and battle the computer, Top Trumps style. Pick the stat you think wins.' },
    conquest: { group: 'play', title: 'World Conquest', tag: 'Strategy', blurb: 'You against three computer empires. Answer a question to take a neighbouring country — and defend what’s yours.' },
    thief: { group: 'play', title: 'Catch the Thief', tag: 'Detective', blurb: 'A thief is running across the world. Follow the clues, fly to the right country — and catch them before time runs out.' },
    millionaire: { group: 'challenge', title: 'Geo Millionaire', tag: 'Quiz show', allRegions: true, blurb: '15 questions, each one harder, up to 1 million points. Three lifelines — and you can walk away any time.' },
    custom: { group: 'challenge', title: 'Custom Quiz', tag: 'Your rules', allRegions: true, blurb: 'Build your own: pick question types, regions and countries — like only the flags you keep getting wrong.' },
    speed: { group: 'challenge', title: 'Speed Run', tag: '60 seconds', timed: 60, types: ['capital', 'country', 'flag', 'identify'], blurb: 'As many as you can in one minute. Mixed questions, quick reflexes.' },
    smart: { group: 'challenge', title: 'Smart Practice', tag: 'Adaptive', types: ['capital', 'country', 'flag', 'typeCapital', 'typeCountry', 'identify', 'locate', 'outline', 'capitalClick'], blurb: 'Mixes question types and brings back the countries you keep missing until they stick.' },
    currencies: { group: 'topics', type: 'currency', title: 'Currencies', tag: 'Multiple choice', blurb: 'Which money do they use? Euros, pesos, dinars and more.' },
    languages: { group: 'topics', type: 'language', title: 'Languages', tag: 'Multiple choice', blurb: 'Spot an official language of each country.' },
    states: { group: 'topics', type: 'state', title: 'US States', tag: '50 states', allRegions: true, blurb: 'State capitals, both ways round. Ignores the region filter.' },
    tour: { group: 'tour', title: 'World Tour', tag: 'Campaign', blurb: 'Travel the world region by region.' },
    flagZoom: { group: 'classic', type: 'flagZoom', title: 'Flag Zoom', tag: 'Zoom', blurb: 'A flag, zoomed way in. It slowly zooms out — guess early for more points.' },
    landmarks: { group: 'map', type: 'landmark', title: 'Landmark Hunt', tag: 'Map', blurb: 'Click where famous places are — the Eiffel Tower, Machu Picchu, Angkor Wat… Closer means more points.' },
    oddOne: { group: 'play', type: 'oddOne', title: 'Odd One Out', tag: 'Logic', blurb: 'Four countries — one doesn’t belong. Landlocked? Uses the euro? Spot the odd one.' },
    closer: { group: 'play', type: 'closer', title: 'Which Is Closer?', tag: 'Distances', blurb: 'Which capital is closer? Which is further north? Trickier than you think.' },
    passport: { group: 'study', title: 'Passport', tag: 'Stamps', blurb: 'Collect a stamp for every country you master. Fill the whole book.' },
    langDetective: { group: 'topics', type: 'langGuess', title: 'Language Detective', tag: 'Type it', blurb: 'A sentence in its own writing system — Japanese, Arabic, Amharic, Thai… Type which language it is.' },
    symbols: { group: 'topics', title: 'National Symbols', tag: 'Symbols', blurb: 'Bald eagles, kiwis, maple leaves and a Scottish unicorn — match national animals, plants and emblems to their countries.' },
    ready: { group: 'topics', title: 'Ready to Travel', tag: 'Travel', blurb: 'Pack your bag for three trips: which side of the road, which plug, the phone code, the web address and how to say hello.' },
    features: { group: 'learn', type: 'feature', title: 'Rivers, Mountains & Seas', tag: 'Map', allRegions: true, blurb: 'Find the Nile, the Alps, the Sahara, the Caspian Sea and more on the map.' },
    voyages: { group: 'learn', title: 'Explorer Voyages', tag: 'History', blurb: 'Follow Magellan, Marco Polo, Zheng He and other explorers stop by stop. Click where they went next and learn what happened.' },
    clock: { group: 'learn', title: 'Around the Clock', tag: 'Time zones', blurb: 'Time zones, day and night, the date line. What time is it in Tokyo right now — and where is the sun rising?' },
    climate: { group: 'learn', title: 'Climate Detective', tag: 'Weather', blurb: 'Read a city’s climate chart — temperature and rain month by month — and work out where in the world it is.' },
    kitchen: { group: 'learn', title: 'World Kitchen', tag: 'Food', blurb: 'Run a restaurant for the whole world: serve the right dishes before customers lose patience and fill your cookbook.' },
    festivals: { group: 'learn', title: 'Festivals of the World', tag: 'Culture', blurb: 'Travel through a year of celebrations — Holi, Songkran, King’s Day, Día de los Muertos — and collect festival stamps.' },
    records: { group: 'map', title: 'Record Breakers', tag: 'Extremes', blurb: 'The highest, deepest, driest and tallest places on Earth. Find each record on the map and learn what comes second.' },
    cotd: { group: 'learn', title: 'Country of the Day', tag: 'Daily', blurb: 'A new country every day: its facts, food, festivals and symbols — then a five-question memory quiz to keep your streak going.' },
    timemachine: { group: 'learn', title: 'Time Machine', tag: 'History', blurb: 'Travel back in time: countries that no longer exist, old names and borders that changed. Six eras, from old empires to capitals that moved.' },
    outline: { group: 'learn', type: 'outline', title: 'Country Outlines', tag: 'Hard', blurb: 'Just the shape, no map around it. It draws itself bit by bit — guess early for more points. Twist mode and typing too.' },
    courses: { group: 'learn', title: 'Courses', tag: 'Learn step by step', allRegions: true, blurb: 'Short learning paths like the Balkans or the Caribbean. Study 5 countries, then a quiz — and earn a badge for each course.' },
    cards: { group: 'learn', type: 'card', title: 'Study Cards', tag: 'Flashcards', blurb: 'Flip through flags and capitals. Mark what you knew — it feeds your progress.' },
    explore: { group: 'study', title: 'Explore', tag: 'Study', blurb: 'Click any country for its capital, flag, population, languages and neighbours.' },
    travels: { group: 'study', title: 'My Travels', tag: 'Real life', blurb: 'Tap the countries you’ve actually been to — and the ones on your wishlist. See how much of the world you’ve seen.' },
    room: { group: 'study', title: 'Explorer’s Room', tag: 'Your room', blurb: 'Your own room, filled with everything you’ve collected: framed flags, festival stamps, dishes, symbols, ships in bottles and more.' },
    stats: { group: 'study', title: 'Your Stats', tag: 'Stats', blurb: 'A calendar of the days you played, your accuracy over time and your best modes and regions.' },
    progress: { group: 'study', title: 'Your Progress', tag: 'Stats', blurb: 'Your world mastery map, accuracy per region and your hardest countries.' },
    profile: { group: 'study', title: 'Achievements', tag: 'Badges', blurb: 'Your level, XP and every badge you can unlock.' }
  };
  const GROUPS = [['classic', 'Quick quizzes'], ['map', 'On the map'], ['play', 'Games & adventures'], ['learn', 'Learn & discover'], ['challenge', 'Challenges'], ['topics', 'More topics'], ['study', 'You & your stats']];
  const NEW_MODES = ['room', 'cotd', 'ready', 'symbols', 'festivals', 'records'];   // shown with a “New” badge
  const ICONS = {
    daily: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 15l2 2 3.5-4"/>',
    capitals: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
    countries: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    flags: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
    typing: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>',
    typeCountry: '<path d="M4 18l4.5-12h1L14 18M5.8 14h6.4M17 9v9M15 9h4"/>',
    locate: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5"/>',
    identify: '<path d="M4 9l5-5 6 2 5 5-2 6-6 3-6-3z"/><path d="M10.5 10a1.8 1.8 0 1 1 2.4 1.7c-.6.2-.9.6-.9 1.2M12 15.2h.01"/>',
    neighbours: '<path d="M3 6l6-2v14l-6 2zM9 4l6 3v14l-6-3zM15 7l6-2v14l-6 2z"/>',
    capitalClick: '<path d="M12 21s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10z"/><path d="M12 8l.9 1.9 2 .2-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.2z"/>',
    pilot: '<path d="M21 15.5l-8-5V5a1.5 1.5 0 0 0-3 0v5.5l-8 5V18l8-2.5V19l-2.5 2h7L12 19v-3.5l8 2.5z"/>',
    sketch: '<path d="M4 20c3-1 4-4 7-4s3 3 6 2 3-5 3-8"/><path d="M15 4l5 5-9 9H6v-5z"/>',
    puzzle: '<path d="M5 4h5a2 2 0 1 1 4 0h5v5a2 2 0 1 0 0 4v6h-6a2 2 0 1 0-4 0H5v-6a2 2 0 1 1 0-4z"/>',
    hotcold: '<path d="M12 3v10.5"/><circle cx="12" cy="17" r="3.5"/><path d="M9 13.6V5a3 3 0 0 1 6 0v8.6M17 6h3M17 10h3"/>',
    worldrun: '<path d="M4 21V4"/><path d="M4 4h12l-2 4 2 4H4"/><circle cx="18" cy="19" r="2"/><path d="M8 19h8"/>',
    trumps: '<rect x="3" y="5" width="11" height="15" rx="2" transform="rotate(-8 8.5 12.5)"/><rect x="10" y="4" width="11" height="15" rx="2"/><path d="M13.5 9h4M13.5 12h4"/>',
    conquest: '<path d="M5 21V4M5 4h11l-2 3.5L16 11H5"/><path d="M14 21l3-6 3 6"/>',
    thief: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L21 21"/><path d="M7.5 9.5a2.5 2.5 0 0 1 2.5-2"/>',
    millionaire: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/><path d="M12 8v5"/>',
    custom: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/><path d="M4 12h12M20 12h0"/>',
    travels: '<path d="M3 11.5l18-7-4.5 16-4.5-6.5z"/><path d="M12 14l9-9.5"/>',
    courses: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M7 9v5c0 1.7 2.2 3 5 3s5-1.3 5-3V9M21 7v6"/>',
    room: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    estimate: '<path d="M3 12h18"/><circle cx="14" cy="12" r="3"/><path d="M5 8v8M19 8v8"/>',
    wordle: '<rect x="3" y="8" width="5" height="8" rx="1"/><rect x="9.5" y="8" width="5" height="8" rx="1"/><rect x="16" y="8" width="5" height="8" rx="1"/>',
    connections: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M10 6.5h4M6.5 10v4"/>',
    rank: '<path d="M4 6h10M4 12h7M4 18h4M18 4v16M15 17l3 3 3-3"/>',
    alphabet: '<path d="M3 19l4.5-12 4.5 12M4.7 15h5.6M15 7h4a2.5 2.5 0 0 1 0 5h-4zM15 12h4.5a2.5 2.5 0 0 1 0 5H15z"/>',
    nameall: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M3.5 6l1 1 1.8-2M3.5 12l1 1 1.8-2M3.5 18l1 1 1.8-2"/>',
    chain: '<circle cx="5" cy="17" r="2.5"/><circle cx="19" cy="7" r="2.5"/><circle cx="12" cy="12" r="2"/><path d="M7 15.5l3.4-2.4M13.7 10.8l3.3-2.3"/>',
    mystery: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M9 9a2 2 0 1 1 2.8 1.8c-.5.2-.8.6-.8 1.2M11 14.5h.01"/>',
    hilo: '<path d="M7 20V5M3.5 8.5L7 5l3.5 3.5M17 4v15M13.5 15.5L17 19l3.5-3.5"/>',
    flagBuild: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/><path d="M15 15l4 4M14 20l1-4 4-1"/>',
    speed: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5l3-3M10 3h4M12 3v3"/>',
    smart: '<path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/>',
    currencies: '<circle cx="12" cy="12" r="8.5"/><path d="M15 8.5c-.7-.9-1.8-1.3-3-1.3-1.7 0-3 1-3 2.3 0 3 6 1.6 6 4.6 0 1.3-1.3 2.4-3 2.4-1.3 0-2.5-.5-3.2-1.4M12 5.5v13"/>',
    languages: '<path d="M4 5h16v10H10l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
    states: '<path d="M3 7l4-2 4 2 4-2 3 1 3-1v11l-3 1-3-1-4 2-4-2-4 2z"/><path d="M12 9.5l.8 1.7 1.9.3-1.4 1.3.3 1.9-1.6-.9-1.6.9.3-1.9-1.4-1.3 1.9-.3z"/>',
    langDetective: '<path d="M3 5h9M7.5 3v2M5 5c.5 3 2.5 5.5 5.5 7M10 5c-.6 3.5-3 6.5-6.5 8"/><path d="M12 21l4.5-10L21 21M13.6 17.5h5.8"/>',
    symbols: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
    ready: '<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4h6v3M9 11v5M15 11v5"/>',
    tour: '<path d="M2 16c3-6 6-9 10-9s6 4 10 2"/><circle cx="2.5" cy="16" r="1.5"/><path d="M19 4l3 2-3 2M22 6h-6"/><circle cx="12" cy="7" r="1.5"/>',
    flagZoom: '<circle cx="10" cy="10" r="6.5"/><path d="M20.5 20.5l-5.8-5.8M7.5 7.5v5M7.5 7.5h5l-1 1.5 1 1.5h-5"/>',
    landmarks: '<path d="M12 2l1.2 4h-2.4zM10.5 6h3l1.5 9h-6zM8 15h8l1.5 6h-11zM10 11h4"/>',
    oddOne: '<circle cx="6" cy="7" r="3"/><circle cx="18" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><rect x="15" y="14" width="6" height="6" rx="1"/>',
    closer: '<circle cx="12" cy="12" r="2"/><circle cx="4" cy="6" r="1.8"/><circle cx="20" cy="18" r="1.8"/><path d="M5.5 7.2l5 3.5M13.6 13.3l5 3.5" stroke-dasharray="2 2"/>',
    passport: '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><circle cx="12" cy="10" r="3.5"/><path d="M8.5 10h7M12 6.5c1.3 1 1.3 6 0 7M12 6.5c-1.3 1-1.3 6 0 7M8.5 17h7"/>',
    features: '<path d="M2 19l6-10 4 6 3-4 7 8z"/><path d="M3 22c3-1.5 5 1.5 9 0s6 1.5 9 0"/>',
    voyages: '<path d="M3 18h18l-2 3H5z"/><path d="M12 3v13"/><path d="M12 4l6 9h-6"/><path d="M11 6l-5 7h5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><path d="M3 12h2M19 12h2"/>',
    climate: '<path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/><path d="M9 21l1-2M13 21l1-2"/>',
    kitchen: '<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M9 8c0-1.5 1-2 1-3.5M13 8c0-1.5 1-2 1-3.5"/>',
    festivals: '<path d="M4 21l5-14 8 8z"/><path d="M14 3v2M19 5l-1.5 1.5M21 10h-2M16 8l1-1"/>',
    records: '<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
    cotd: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M10 14l1.5 1.5L15 12"/>',
    timemachine: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2"/><path d="M4 4l3 3M20 4l-3 3"/>',
    outline: '<path d="M6 4l5 2 4-1 4 4-1 5 2 4-5 2-4-2-5 2-2-5 2-4z" stroke-dasharray="2.5 2"/>',
    cards: '<rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/>',
    explore: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    profile: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/>'
  };
  const FEATURE_ASK = {
    river: 'Click on the river', range: 'Click on the mountain range', peak: 'Click where this mountain is',
    water: 'Click on this sea or ocean', lake: 'Click on the lake', desert: 'Click on the desert', passage: 'Click where this is'
  };
  const FEATURE_KIND = { river: 'River', range: 'Mountain range', peak: 'Mountain', water: 'Sea / ocean', lake: 'Lake', desert: 'Desert', passage: 'Strait, canal or cape' };

  // =====================================================================
  // State & elements
  // =====================================================================
  let game = null;
  let advanceTimer = null, clockTimer = null, qTimer = null, zoomTimer = null;
  const els = {
    hud: $('#hud'), hudQ: $('#hudQ'), hudQLabel: $('#hudQLabel'), hudScore: $('#hudScore'), hudStreak: $('#hudStreak'), hudStreakWrap: $('#hudStreakWrap'),
    quiz: $('#quiz'), progress: $('#progressBar'),
    quizPanel: $('#quizPanel'), explorePanel: $('#explorePanel'), namePanel: $('#namePanel'),
    eyebrow: $('#qEyebrow'), text: $('#qText'), flagFrame: $('#flagFrame'), flag: $('#qFlag'), custom: $('#custom'),
    qTimerBar: $('#qTimer'),
    options: $('#options'), typeForm: $('#typeForm'), typeInput: $('#typeInput'), hintText: $('#hintText'),
    hintBtn: $('#hintBtn'), skipBtn: $('#skipBtn'),
    feedback: $('#feedback'), next: $('#nextBtn'),
    search: $('#searchInput'), infoCard: $('#infoCard'), hudLives: $('#hudLives'), hudLivesWrap: $('#hudLivesWrap')
  };

  function stopQTimer() { clearInterval(qTimer); qTimer = null; els.qTimerBar.hidden = true; }
  function stopTimers() { clearTimeout(advanceTimer); clearInterval(clockTimer); clearInterval(zoomTimer); advanceTimer = clockTimer = zoomTimer = null; stopQTimer(); }
  // remember where you were on the home screen, so “Home” brings you back there
  const homeSpot = { y: 0, mode: null };
  function showScreen(id, { hud = false } = {}) {
    const wasHome = $('#home').classList.contains('active');
    if (wasHome && id !== 'home') homeSpot.y = window.scrollY;
    const prev = $('.screen.active'), back = id === 'home' && prev && prev.id !== 'home';
    $$('.screen').forEach(s => { s.classList.toggle('active', s.id === id); s.classList.remove('enter-fwd', 'enter-back'); });
    if (prev && prev.id !== id) { const n = $('#' + id); if (n) n.classList.add(back ? 'enter-back' : 'enter-fwd'); }
    els.hud.hidden = !hud;
    document.body.classList.toggle('in-game', hud);
    $('#topBack').hidden = id === 'home';
    if (id === 'home') requestAnimationFrame(() => { HomeGlobe.size && HomeGlobe.ready && HomeGlobe.size(); HomeGlobe.kick(); });
    Seasons.kick();
    window.scrollTo({ top: 0 });
  }
  function setPanel(which) {
    els.quizPanel.hidden = which !== 'quiz';
    els.explorePanel.hidden = which !== 'explore';
    els.namePanel.hidden = which !== 'name';
  }
  const regionPool = () => ACTIVE.filter(c => settings.region === 'All' || c.r === settings.region);
  const regionLabel = r => r === 'All' ? 'World' : r;
  const bestKey = mode => `best:${mode}:${MODES[mode] && (MODES[mode].allRegions || mode === 'daily') ? 'All' : settings.region}`;
  function findCountry(v, pool = ACTIVE) {
    const t = norm(v);
    if (!t) return null;
    const exact = NAME_INDEX.get(t);
    if (exact) return exact;
    if (t.length < 5) return null;
    const close = pool.filter(c => [c.n, ...c.names].some(n => lev(norm(n), t) <= 1));
    return close.length === 1 ? close[0] : null;
  }

  // =====================================================================
  // Home
  // =====================================================================
  function dailyStreak() {
    const ds = store.get('dailyStreak', { last: null, count: 0, best: 0 });
    const alive = ds.last === dayKey() || ds.last === yesterdayKey();
    return { ...ds, count: alive ? ds.count : 0 };
  }

  function bestText(id) {
    if (id === 'explore') return 'No score — just learn';
    if (id === 'progress') return `<b>${ACTIVE.filter(c => Progress.level(c) === 3).length}</b> of ${ACTIVE.length} countries mastered`;
    if (id === 'profile') return `<b>${Object.keys(Achievements.got).length}</b> of ${ACHIEVEMENTS.length} unlocked · level ${XP.info().lvl}`;
    if (id === 'cards') return 'No score — mark what you know';
    if (id === 'passport') return `<b>${ACTIVE.filter(c => Progress.data[c.a2] && Progress.data[c.a2].m).length}</b> of ${ACTIVE.length} stamps collected`;
    if (id === 'voyages') { const b = store.get('vy:best', {}), n = Object.keys(b).length; return n ? `<b>${n}</b> of ${VOYAGES.length} voyages sailed` : `${VOYAGES.length} voyages to sail`; }
    if (id === 'clock') { const b = store.get('best:clock', 0); return b ? `Best: <b>${b}</b>/10` : 'Not played yet'; }
    if (id === 'climate') { const b = store.get('best:climate', 0); return b ? `Best: <b>${b}</b>/10` : `${CLIMATES.length} cities to crack`; }
    if (id === 'kitchen') { const n = store.get('wk:book', []).length; return n ? `<b>${n}</b> of ${DISHES.length} dishes in your cookbook` : `${DISHES.length} dishes to discover`; }
    if (id === 'festivals') { const n = store.get('fe:stamps', []).length; return n ? `<b>${n}</b> of ${FESTIVALS.length} festival stamps` : `${FESTIVALS.length} festivals to discover`; }
    if (id === 'records') { const b = store.get('best:records', 0); return b ? `Best: <b>${b}</b> points` : `${RECORDS.length} world records`; }
    if (id === 'ready') { const n = store.get('rt:stickers', []).length; return n ? `<b>${n}</b> travel ${n === 1 ? 'sticker' : 'stickers'} collected` : 'Not packed yet'; }
    if (id === 'symbols') { const n = store.get('ns:album', []).length; return n ? `<b>${n}</b> of ${SYMBOLS.length} symbols in your album` : `${SYMBOLS.length} symbols to collect`; }
    if (id === 'room') { const n = ACTIVE.filter(c => Progress.level(c) === 3).length; return n ? `<b>${n}</b> framed ${n === 1 ? 'flag' : 'flags'} on the wall` : 'An empty room, waiting to be filled'; }
    if (id === 'cotd') { const s = cotdStreak(); return `Today: <b>${esc(cotdFor(dayKey()).n)}</b>${s ? ` · 🔥 ${s} day streak` : ''}`; }
    if (id === 'timemachine') { const b = store.get('tm:best', {}), eras = TM_ERAS.filter(e => e.id !== 'mixed'), st = eras.reduce((n, e) => n + tmStars(b[e.id] || 0), 0); return st ? `<b>${st}</b> of ${eras.length * 3} stars` : `${eras.length} eras to explore`; }
    if (id === 'courses') { const d = COURSES.filter(courseDone).length; return d ? `<b>${d}</b> of ${COURSES.length} courses finished` : `${COURSES.length} courses to explore`; }
    if (id === 'travels') { const n = Travels.count('v'); return n ? `<b>${n}</b> ${n === 1 ? 'country' : 'countries'} visited` : 'Start your travel map'; }
    if (id === 'alphabet') { const b = store.get('best:alphabet', null); return b ? `Best: <b>${fmtDur(b.secs)}</b>${b.hints ? ` · ${b.hints} hints` : ''}` : 'Not played yet'; }
    if (id === 'stats') { const d = statDays().size; return d ? `Played on <b>${d}</b> ${d === 1 ? 'day' : 'days'}` : 'Play a game to start'; }
    if (id === 'custom') { const n = store.get('customQuizzes', []).length; return n ? `<b>${n}</b> saved ${n === 1 ? 'quiz' : 'quizzes'}` : 'Make your first one'; }
    if (id === 'worldrun') { const b = store.get('best:worldrun', 0); return b ? `Best: stage <b>${Math.min(b, 12)}</b> of 12${b > 12 ? ' · cleared!' : ''}` : 'Not run yet'; }
    if (id === 'trumps') { const n = tcOwned().length; return n ? `<b>${n}</b> of ${tcAll().length} cards collected` : 'Get your starter pack'; }
    if (id === 'conquest') { const w = Events.data.conquestWins || 0; return w ? `<b>${w}</b> ${w === 1 ? 'victory' : 'victories'}` : 'No victories yet'; }
    if (id === 'thief') { const n = Events.data.thiefCaught || 0; return n ? `<b>${n}</b> ${n === 1 ? 'thief' : 'thieves'} caught` : 'No cases solved yet'; }
    if (id === 'pilot') { const b = store.get('best:pilot', null); return b ? `Best: <b>${b.score}</b> points · ${b.legs}/5 landings` : 'Not flown yet'; }
    if (id === 'sketch') { const b = store.get('best:sketch', null); return b ? `Best: <b>${b.avg}%</b> average` : 'Not played yet'; }
    if (id === 'puzzle') {
      const o = settings.puzzleOpts, pb = store.get(`best:puzzle:${o.region}:${o.size}`, null);
      return pb ? `Best in ${o.region}${o.size === 15 ? ' (15)' : ''}: <b>${fmtDur(pb.secs)}</b> · ${pb.acc}% first try` : `Not played in ${o.region} yet`;
    }
    const b = store.get(bestKey(id), null) || (id === 'hilo' ? store.get(bestKey(id) + ':lives', null) : null);
    if (!b) return 'Not played yet';
    const where = MODES[id].allRegions || settings.region === 'All' ? '' : ` in ${settings.region}`;
    if (id === 'nameall') return `Best${where}: <b>${b.score}/${b.total}</b> named`;
    if (id === 'speed') return `Best${where}: <b>${b.score} pts</b> · ${b.correct} correct`;
    if (id === 'hilo') { const l = store.get(bestKey(id) + ':lives', null); return `Best${where}: <b>${b.correct} in a row</b>${l ? ` · 3 lives: <b>${l.correct}</b>` : ''}`; }
    return `Best${where}: <b>${b.score} pts</b> · ${b.acc}%`;
  }

  const chipRow = (items, current, attr) =>
    items.map(([v, label]) => `<button class="chip ${String(v) === String(current) ? 'on' : ''}" data-${attr}="${v}">${label}</button>`).join('');
  const CHIP_SETS = {
    region: () => [REGIONS.map(r => [r, r]), settings.region],
    length: () => [[[10, '10'], [20, '20'], ['all', 'All']], settings.length],
    difficulty: () => [[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['expert', 'Expert']], settings.difficulty],
    lives: () => [[[0, 'Off'], [3, '3 lives'], [1, 'Sudden death']], settings.lives || 0],
    timer: () => [[[0, 'Off'], [20, '20s'], [10, '10s'], [5, '5s']], settings.timer]
  };
  const chips = name => { const [items, cur] = CHIP_SETS[name](); return chipRow(items, cur, name); };

  function handleChip(chip) {
    const d = chip.dataset;
    if (d.region) settings.region = d.region;
    else if (d.length) settings.length = d.length === 'all' ? 'all' : Number(d.length);
    else if (d.difficulty) settings.difficulty = d.difficulty;
    else if (d.timer != null) settings.timer = Number(d.timer);
    else if (d.lives != null) settings.lives = Number(d.lives);
    else if (d.themeSet) { settings.theme = d.themeSet; applyTheme(); }
    else if (d.soundSet) { settings.muted = d.soundSet === 'off'; applySound(); }
    else if (d.volumeSet) { settings.volume = d.volumeSet; setTimeout(() => Sound.play('good'), 0); }
    else if (d.tapsSet) { settings.taps = d.tapsSet === 'on'; }
    else return false;
    saveSettings();
    return true;
  }

  function renderHome() {
    $('#regionChips').innerHTML = chips('region');
    $('#lengthChips').innerHTML = chips('length');
    $('#difficultyChips').innerHTML = chips('difficulty');
    $('#timerChips').innerHTML = chips('timer');
    $('#livesChips').innerHTML = chips('lives');
    $('#diffNote').textContent = DIFF_NOTE[settings.difficulty] || '';

    const count = regionPool().length;
    $('#lede').textContent = settings.region === 'All'
      ? `Capitals, flags, borders, rivers and more for all ${count} countries. Pick a mode and go.`
      : `${count} countries in ${settings.region}. Pick a mode and go — or switch region below.`;

    const today = store.get('daily:' + dayKey(), null);
    const ds = dailyStreak();
    const dateTxt = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    $('#dailyCard').innerHTML = `<button class="daily-card" data-mode="daily">
      <span class="mode-icon"><svg viewBox="0 0 24 24">${ICONS.daily}</svg></span>
      <span>
        <span class="daily-title">Daily Challenge</span>
        <span class="daily-sub">${esc(dateTxt)} · 10 mixed questions, the same every time today</span><br>
        ${today ? `<span class="daily-done">Done today: ${today.correct}/10 · ${today.score} pts — replay for fun</span>` : ''}
      </span>
      <span class="daily-side"><b>${ds.count}</b><small>day streak${ds.best > 1 ? ` · best ${ds.best}` : ''}</small></span>
    </button>`;

    const cur = Tour.current();
    $('#dailyCard').insertAdjacentHTML('beforeend', `<button class="arc-link" id="arcOpen" type="button"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.daily}</svg>Past challenges — play any day you missed</button>`);
    $('#dailyCard').insertAdjacentHTML('beforeend', `<button class="daily-card tour-card" data-mode="tour">
      <span class="mode-icon"><svg viewBox="0 0 24 24">${ICONS.tour}</svg></span>
      <span>
        <span class="daily-title">World Tour</span>
        <span class="daily-sub">${cur ? `Next stop: ${TOUR_REGIONS[cur[0]]} · stage ${cur[1] + 1} “${TOUR_STAGES[cur[1]].name}”` : 'Every stage cleared — go back for 3 stars everywhere!'}</span>
      </span>
      <span class="daily-side"><b>${Tour.stars()}</b><small>of ${TOUR_TOTAL} stars</small></span>
    </button>`);
    { const cc = cotdFor(dayKey()), done = store.get('cotd:log', {})[dayKey()], st = cotdStreak();
      $('#dailyCard').insertAdjacentHTML('beforeend', `<button class="daily-card tour-card cotd-card" data-mode="cotd">
      <span class="mode-icon cotd-flag"><img src="${flagUrl(cc)}" alt=""></span>
      <span>
        <span class="daily-title">Country of the Day: ${esc(cc.n)}</span>
        <span class="daily-sub">${done ? `Done today: ${done.right}/${done.of} — come back tomorrow for a new country` : 'Discover today’s country, then take the five-question quiz'}</span>
      </span>
      <span class="daily-side"><b>${st}</b><small>day streak</small></span>
    </button>`); }

    renderForYou();
    renderWorld();
    if (!Seasons.inited) { Seasons.inited = true; Seasons.apply(); }
    // the quiz settings, folded into one line
    const lenTxt = settings.length === 'all' ? 'all questions' : `${settings.length} questions`;
    $('#qsSum').textContent = `${settings.region === 'All' ? 'All regions' : settings.region} · ${lenTxt} · ${settings.difficulty[0].toUpperCase() + settings.difficulty.slice(1)} · ${settings.timer ? `${settings.timer}s timer` : 'no timer'}${settings.lives === 1 ? ' · sudden death' : settings.lives ? ` · ${settings.lives} lives` : ''}`;
    renderModeCards();
  }
  const homeView = { filter: 'all', q: '' };
  const recentModes = () => store.get('recentModes', []);
  const noteRecent = id => { if (!MODES[id]) return; store.set('recentModes', [id, ...recentModes().filter(x => x !== id)].slice(0, 8)); };
  const favModes = () => new Set(store.get('favModes', []));
  const triedModes = () => new Set([...(Events.data.modes || []), ...Object.keys(Stats.data.modes || {})]);
  function renderModeCards() {
    const favs = favModes(), tried = triedModes(), q = norm(homeView.q.trim());
    const all = Object.entries(MODES).filter(([, m]) => GROUPS.some(([g]) => g === m.group));
    const untried = all.filter(([id, m]) => m.group !== 'study' && !tried.has(id));
    $('#modeSearch').placeholder = `Search ${all.length} modes…`;
    $('#modeFilters').innerHTML = [['all', 'All'], ['fav', `★ Favourites${favs.size ? ` (${favs.size})` : ''}`], ['new', `Not tried yet (${untried.length})`], ...GROUPS]
      .map(([k, l]) => `<button class="chip ${homeView.filter === k ? 'on' : ''}" data-hf="${k}" role="tab" aria-selected="${homeView.filter === k}">${l}</button>`).join('');
    const match = ([id, m]) => {
      if (q && !norm(`${m.title} ${m.tag} ${m.blurb}`).includes(q)) return false;
      if (homeView.filter === 'fav') return favs.has(id);
      if (homeView.filter === 'new') return m.group !== 'study' && !tried.has(id);
      if (homeView.filter !== 'all') return m.group === homeView.filter;
      return true;
    };
    const card = ([id, m]) => `
      <button class="mode-card v3 ${favs.has(id) ? 'is-fav' : ''}" data-mode="${id}">
        <span class="mode-icon"><svg viewBox="0 0 24 24">${ICONS[id]}</svg></span>
        <span class="mode-main"><span class="mode-title">${m.title}${NEW_MODES.includes(id) ? '<span class="mode-new">New</span>' : ''}</span>
          <span class="mode-blurb">${m.blurb}</span><span class="mode-best">${bestText(id)}</span></span>
        <span class="mode-tag">${m.tag}</span>
        <span class="fav-btn" role="button" tabindex="0" data-fav="${id}" aria-label="${favs.has(id) ? 'Remove from favourites' : 'Add to favourites'}" title="${favs.has(id) ? 'Remove from favourites' : 'Add to favourites'}">${favs.has(id) ? '★' : '☆'}</span>
      </button>`;
    const sort = settings.sortModes || 'groups', plain = homeView.filter === 'all' && !q;
    const recent = recentModes().filter(id => MODES[id] && GROUPS.some(([g]) => g === MODES[id].group)).slice(0, 4);
    let sections;
    if (sort === 'groups') {
      sections = (plain && recent.length ? [['__recent', '↻ Jump back in', recent.map(id => [id, MODES[id]])]] : [])
        .concat(plain && favs.size ? [['__fav', '★ Your favourites', all.filter(([id]) => favs.has(id))]] : [])
        .concat(GROUPS.map(([g, label]) => [g, label, all.filter(e => e[1].group === g && match(e))]));
    } else {
      const list = all.filter(match), plays = id => (Stats.data.modes[id] || {}).g || 0;
      if (sort === 'az') list.sort((a, b) => a[1].title.localeCompare(b[1].title));
      else list.sort((a, b) => plays(b[0]) - plays(a[0]) || a[1].title.localeCompare(b[1].title));
      sections = [['__sorted', sort === 'az' ? 'All modes, A–Z' : 'Most played first', list]];
    }
    const folded = new Set(q ? [] : settings.collapsed || []);
    $('#modeGroups').classList.toggle('compact', !!settings.compactModes);
    const html = sections.filter(x => x[2].length).map(([g, label, list]) => `
      <div class="group ${folded.has(g) ? 'folded' : ''}" data-group="${g}">
        <h3 class="group-title"><button type="button" class="gt-btn" data-fold="${g}" aria-expanded="${!folded.has(g)}">${label} <small>${list.length}</small><span class="gt-arrow" aria-hidden="true">▾</span></button></h3>
        <div class="modes">${folded.has(g) ? '' : list.map(card).join('')}</div>
      </div>`).join('');
    $('#modeSort').innerHTML = `<span>Sort</span>${chipRow([['groups', 'By type'], ['az', 'A–Z'], ['played', 'Most played']], sort, 'msort')}<button type="button" class="chip mf-view ${settings.compactModes ? 'on' : ''}" id="modeCompact" aria-pressed="${!!settings.compactModes}" title="Compact list">☰ Compact</button>`;
    $('#modeGroups').innerHTML = html;
    $('#modeEmpty').hidden = !!html;
    $('#modeEmpty').innerHTML = homeView.filter === 'fav' && !q ? 'No favourites yet — tap the ☆ on any mode to pin it here.' : homeView.filter === 'new' && !q ? 'You’ve tried every mode. Impressive! 🎉' : 'No modes match your search. <button class="link" id="mfClear" type="button">Show all modes</button>';
    const clr = $('#mfClear'); if (clr) clr.onclick = () => { homeView.q = ''; homeView.filter = 'all'; $('#modeSearch').value = ''; renderModeCards(); };
  }


  // =====================================================================
  // Seasons — snow, blossom, sunshine or falling leaves
  // =====================================================================
  const SEASON_NAMES = { winter: 'winter', spring: 'spring', summer: 'summer', autumn: 'autumn' };
  const Seasons = {
    parts: [], raf: 0, last: 0,
    real() { const m = new Date().getMonth(); return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'; },
    now() { return settings.seasons === 'off' ? null : settings.seasons === 'auto' || !settings.seasons ? this.real() : settings.seasons; },
    apply() {
      const s = this.now();
      document.documentElement.dataset.season = s || 'none';
      if (window.HomeGlobe && HomeGlobe.ready) HomeGlobe.draw();
      if ($('#room') && $('#room').classList.contains('active')) showRoom();
      this.parts = []; this.started = false; this.kick();
    },
    canvas() {
      if (this.cv) return this.cv;
      this.cv = document.createElement('canvas'); this.cv.id = 'seasonFx'; this.cv.setAttribute('aria-hidden', 'true');
      document.body.appendChild(this.cv);
      const fit = () => { const d = Math.min(2, devicePixelRatio || 1); this.dpr = d; this.cv.width = innerWidth * d; this.cv.height = innerHeight * d; };
      fit(); addEventListener('resize', fit);
      document.addEventListener('visibilitychange', () => this.kick());
      return this.cv;
    },
    active() {
      const id = ($('.screen.active') || {}).id;
      return this.now() && !document.hidden && (id === 'home' || id === 'room') && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    },
    kick() {
      const cv = this.canvas(), on = this.active();
      cv.hidden = !on;
      if (on && !this.raf) { this.last = 0; this.raf = requestAnimationFrame(t => this.loop(t)); }
    },
    spawn(fresh) {
      const s = this.now(), W = this.cv.width, H = this.cv.height, d = this.dpr, r = Math.random;
      const p = { x: r() * W, y: fresh ? r() * H : -20 * d, a: r() * Math.PI * 2, va: (r() - .5) * .04, sway: r() * Math.PI * 2 };
      if (s === 'winter') Object.assign(p, { size: (1.2 + r() * 2.6) * d, vy: (.35 + r() * .6) * d, vx: (r() - .5) * .3 * d });
      if (s === 'spring') Object.assign(p, { size: (3 + r() * 3) * d, vy: (.4 + r() * .5) * d, vx: (.2 + r() * .5) * d, hue: r() < .5 ? '#f6b6cf' : '#fbd3e2' });
      if (s === 'autumn') Object.assign(p, { size: (5 + r() * 4) * d, vy: (.5 + r() * .7) * d, vx: (r() - .3) * .6 * d, hue: ['#d9822b', '#c8552b', '#e3a33a', '#a8461f'][Math.floor(r() * 4)] });
      if (s === 'summer') Object.assign(p, { y: fresh ? r() * H : H + 10 * d, size: (1.5 + r() * 2) * d, vy: -(.15 + r() * .3) * d, vx: (r() - .5) * .2 * d, life: 0 });
      return p;
    },
    loop(t) {
      this.raf = 0;
      if (!this.active()) { this.cv.hidden = true; return; }
      this.raf = requestAnimationFrame(tt => this.loop(tt));
      if (this.last && t - this.last < 33) return;   // ~30 fps is plenty for falling snow
      this.last = t;
      const s = this.now(), ctx = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height;
      const want = Math.round(Math.min(46, W * H / (this.dpr * this.dpr) / 26000)) * (s === 'summer' ? 0.6 : 1);
      while (this.parts.length < want) this.parts.push(this.spawn(this.parts.length < want * .8 && !this.started));
      this.started = true;
      ctx.clearRect(0, 0, W, H);
      const dark = document.documentElement.dataset.theme === 'dark';
      this.parts.forEach((p, i) => {
        p.sway += .02; p.a += p.va;
        p.x += p.vx + Math.sin(p.sway) * .35 * this.dpr; p.y += p.vy;
        if (p.y > H + 30 * this.dpr || p.y < -40 * this.dpr || p.x < -40 * this.dpr || p.x > W + 40 * this.dpr) { this.parts[i] = this.spawn(false); return; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        if (s === 'winter') { ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fillStyle = dark ? 'rgba(255,255,255,.75)' : '#fff'; ctx.shadowColor = dark ? 'rgba(120,150,190,.55)' : 'rgba(70,100,140,.75)'; ctx.shadowBlur = 4 * this.dpr; ctx.fill(); }
        else if (s === 'spring') { ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * .6, 0, 0, Math.PI * 2); ctx.fillStyle = p.hue; ctx.globalAlpha = .85; ctx.fill(); }
        else if (s === 'autumn') { ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.quadraticCurveTo(p.size, 0, 0, p.size); ctx.quadraticCurveTo(-p.size, 0, 0, -p.size); ctx.fillStyle = p.hue; ctx.globalAlpha = .85; ctx.fill(); ctx.strokeStyle = 'rgba(90,40,10,.35)'; ctx.lineWidth = this.dpr * .8; ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(0, p.size); ctx.stroke(); }
        else { p.life += .02; ctx.globalAlpha = .35 + Math.sin(p.life * 3) * .3; ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fillStyle = dark ? '#ffe27a' : '#f2b134'; ctx.shadowColor = '#ffd34d'; ctx.shadowBlur = 8 * this.dpr; ctx.fill(); }
        ctx.restore();
      });
    }
  };
  // =====================================================================
  // The living globe on the home screen
  // =====================================================================
  const HomeGlobe = window.HomeGlobe = {
    rot: [-10, -22], spin: 0.006, last: 0, raf: 0, visible: true, drag: null, colours: null, levels: new Map(),
    init() {
      if (this.ready || !window.WORLD_TOPO) return;
      this.cv = $('#homeGlobe'); if (!this.cv) return;
      this.ready = true;
      // a much lighter coastline than the big map uses — plenty for a globe this size
      const thinR = (r, tol) => { const out = [r[0]]; for (let i = 1; i < r.length - 1; i++) { const a = out[out.length - 1], b = r[i]; if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) > tol) out.push(b); } out.push(r[r.length - 1]); return out.length >= 4 ? out : null; };
      const land = topojson.merge(WORLD_TOPO, WORLD_TOPO.objects.countries.geometries);
      land.coordinates = land.coordinates.map(p => {
        const t = p.map(r => thinR(r, 0.7)).filter(Boolean), ok = t.length && d3.geoArea({ type: 'Polygon', coordinates: t }) < 2 * Math.PI, use = ok ? t : p;
        return d3.geoArea({ type: 'Polygon', coordinates: use }) < 4e-6 ? null : use;   // drop the tiniest islands
      }).filter(Boolean);
      const borders = topojson.mesh(WORLD_TOPO, WORLD_TOPO.objects.countries, (a, b) => a !== b);
      borders.coordinates = borders.coordinates.map(l => thinR(l, 0.7) || l);
      this.geo = { land, borders, grat: d3.geoGraticule10() };
      this.reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      // start over the player’s chosen region
      const start = { Africa: [-20, -5], Asia: [-90, -30], Europe: [-15, -45], 'North America': [95, -40], 'South America': [60, 15], Oceania: [-140, 20] }[settings.region];
      if (start) this.rot = start;
      new ResizeObserver(() => this.size()).observe(this.cv);
      if ('IntersectionObserver' in window) new IntersectionObserver(es => { this.visible = es[0].isIntersecting; this.kick(); }).observe(this.cv);
      document.addEventListener('visibilitychange', () => this.kick());
      new MutationObserver(() => { this.colours = null; this.draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });
      this.cv.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, y: e.clientY, r: [...this.rot], moved: 0 }; this.cv.setPointerCapture(e.pointerId); });
      this.cv.addEventListener('pointermove', e => {
        if (!this.drag) return;
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y, k = 120 / this.R;
        this.drag.moved = Math.max(this.drag.moved, Math.abs(dx) + Math.abs(dy));
        this.rot = [this.drag.r[0] + dx * k * 0.5, Math.max(-70, Math.min(70, this.drag.r[1] - dy * k * 0.5))];
        this.draw();
      });
      const up = e => { if (!this.drag) return; if (this.drag.moved < 5) this.pick(e); this.drag = null; this.last = 0; this.kick(); };
      this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', () => { this.drag = null; this.kick(); });
      this.size();
      this.refresh();
      // country shapes come with the map; colour them in once it’s ready
      MapView.load().then(() => this.refresh()).catch(() => {});
    },
    size() {
      const r = this.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) return;
      this.dpr = dpr; this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
      this.R = r.width / 2 - 4; this.draw();
    },
    refresh() {
      if (!this.ready) return this.init();
      this.levels = new Map(ACTIVE.map(c => [c, Progress.level(c)]).filter(x => x[1] > 0));
      // simplified shapes of the countries you’ve played, made once and kept
      for (const c of this.levels.keys()) if (!c.globeGeo && c.feats.length) c.globeGeo = c.feats.map(f => this.thin(f)).filter(Boolean);
      this.draw(); this.kick();
    },
    thin(f) {
      const tol = 0.5, ring = r => { const out = [r[0]]; for (let i = 1; i < r.length - 1; i++) { const a = out[out.length - 1], b = r[i]; if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) > tol) out.push(b); } out.push(r[r.length - 1]); return out.length >= 4 ? out : null; };
      const g = f.geometry; if (!g) return null;
      const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(p => { const t = p.map(ring).filter(Boolean); const ok = q => q.length && d3.geoArea({ type: 'Polygon', coordinates: q }) < 2 * Math.PI; return ok(t) ? t : p; });
      return { type: 'MultiPolygon', coordinates: polys };
    },
    kick() {
      const on = this.ready && this.visible && !document.hidden && !this.reduced && !this.drag && $('#home').classList.contains('active');
      if (on && !this.raf) this.raf = requestAnimationFrame(t => this.loop(t));
    },
    loop(t) {
      this.raf = 0;
      if (!(this.visible && !document.hidden && !this.drag && $('#home').classList.contains('active'))) return;
      if (!this.last || t - this.last > 40) {   // about 25 frames a second is plenty for a slow spin
        const dt = this.last ? Math.min(100, t - this.last) : 16;
        this.last = t; this.rot[0] += this.spin * dt; this.draw();
      }
      this.raf = requestAnimationFrame(tt => this.loop(tt));
    },
    col() {
      if (this.colours) return this.colours;
      const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
      const dark = document.documentElement.dataset.theme === 'dark';
      return (this.colours = { sea: v('--sea') || '#cfe0e6', land: v('--land') || '#efe7d6', border: v('--border') || '#a99d84', accent: v('--accent') || '#e4572e', learn: dark ? 'rgba(255,122,80,.45)' : 'rgba(228,87,46,.38)', night: dark ? 'rgba(0,4,12,.45)' : 'rgba(18,30,60,.22)', glow: dark ? 'rgba(120,180,255,.22)' : 'rgba(110,160,210,.30)', dark });
    },
    proj() { return d3.geoOrthographic().rotate([this.rot[0], this.rot[1]]).translate([this.cv.width / 2, this.cv.height / 2]).scale(this.R * this.dpr).clipAngle(90).precision(1.5); },
    draw() {
      if (!this.ready || !this.R || !this.geo) return;
      const ctx = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height, col = this.col(), p = this.proj(), path = d3.geoPath(p, ctx), R = this.R * this.dpr;
      ctx.clearRect(0, 0, W, H);
      // soft atmosphere
      const g = ctx.createRadialGradient(W / 2, H / 2, R * 0.92, W / 2, H / 2, R * 1.08);
      g.addColorStop(0, col.glow); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(W / 2, H / 2, R * 1.08, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = col.sea; ctx.fill();
      ctx.beginPath(); path(this.geo.grat); ctx.strokeStyle = col.dark ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; ctx.lineWidth = this.dpr * 0.6; ctx.stroke();
      ctx.beginPath(); path(this.geo.land); ctx.fillStyle = col.land; ctx.fill();
      for (const [c, lv] of this.levels) { if (!c.globeGeo) continue; ctx.beginPath(); c.globeGeo.forEach(gg => path(gg)); ctx.fillStyle = lv === 3 ? col.accent : col.learn; ctx.fill(); }
      ctx.beginPath(); path(this.geo.borders); ctx.strokeStyle = col.border; ctx.globalAlpha = .55; ctx.lineWidth = this.dpr * 0.5; ctx.stroke(); ctx.globalAlpha = 1;
      // a snowy north in winter
      if (Seasons.now() === 'winter') { ctx.beginPath(); path(d3.geoCircle().center([0, 90]).radius(28).precision(4)()); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill(); }
      // the real day and night, right now
      const sun = sunNow(), anti = [sun.lon + 180, -sun.lat];
      ctx.beginPath(); path(d3.geoCircle().center(anti).radius(90).precision(3)()); ctx.fillStyle = col.night; ctx.fill();
      // a little shading on the edge to make it round
      const sh = ctx.createRadialGradient(W / 2 - R * .35, H / 2 - R * .35, R * .2, W / 2, H / 2, R);
      sh.addColorStop(0, 'rgba(255,255,255,.10)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = sh; ctx.fill();
      ctx.strokeStyle = col.dark ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.12)'; ctx.lineWidth = this.dpr; ctx.stroke();
      if (this.mark) { const xy = p(this.mark.ll); if (xy && d3.geoDistance(this.mark.ll, [-this.rot[0], -this.rot[1]]) < Math.PI / 2) { ctx.beginPath(); ctx.arc(xy[0], xy[1], 4 * this.dpr, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2 * this.dpr; ctx.strokeStyle = col.accent; ctx.stroke(); } }
    },
    pick(e) {
      const r = this.cv.getBoundingClientRect(), p = this.proj(), pt = [(e.clientX - r.left) * this.dpr, (e.clientY - r.top) * this.dpr];
      const ll = p.invert(pt), tip = $('#globeTip');
      if (!ll || Math.hypot(pt[0] - this.cv.width / 2, pt[1] - this.cv.height / 2) > this.R * this.dpr) { tip.hidden = true; this.mark = null; return; }
      const c = COUNTRIES.find(x => x.feats.some(f => d3.geoContains(f, ll)));
      if (!c) { tip.hidden = true; this.mark = null; this.draw(); return; }
      const lv = Progress.level(c);
      tip.innerHTML = `<img src="${flagUrl(c)}" alt="">${esc(c.n)} <small>${lv === 3 ? 'mastered ✓' : lv ? 'learning' : 'not played yet'}</small>`;
      tip.hidden = false; this.mark = { ll: c.ll || ll };
      clearTimeout(this.tipT); this.tipT = setTimeout(() => { tip.hidden = true; this.mark = null; this.draw(); }, 2600);
      this.draw();
    }
  };
  function homeShowAll() { homeView.q = ''; homeView.filter = 'all'; const i = $('#modeSearch'); if (i) i.value = ''; renderModeCards(); }
  // ---------- “Your world”: every collection in one place ----------
  function worldTiles() {
    const tried = triedModes(), playable = Object.entries(MODES).filter(([, m]) => GROUPS.some(([g]) => g === m.group) && m.group !== 'study');
    const book = store.get('wk:book', []).length, fest = store.get('fe:stamps', []).length, vyb = store.get('vy:best', {}), tmb = store.get('tm:best', {});
    const tmEras = TM_ERAS.filter(e => e.id !== 'mixed');
    let cards = 0, cardsAll = 0; try { cards = tcOwned().length; cardsAll = tcAll().length; } catch (e) { /* not ready */ }
    return [
      ['countries', '🌍', 'Countries mastered', ACTIVE.filter(c => Progress.level(c) === 3).length, ACTIVE.length, 'mode:progress'],
      ['stamps', '🛂', 'Passport stamps', stampCount(), COUNTRIES.length, 'mode:passport'],
      ['tour', '🧭', 'World Tour stars', Tour.stars(), TOUR_TOTAL, 'mode:tour'],
      ['ach', '🏆', 'Achievements', Object.keys(Achievements.got).length, ACHIEVEMENTS.length, 'profile:ach'],
      ['modes', '🎮', 'Modes tried', playable.filter(([id]) => tried.has(id)).length, playable.length, 'filter:new'],
      ['book', '🍲', 'Cookbook dishes', book, DISHES.length, 'mode:kitchen'],
      ['fest', '🎉', 'Festival stamps', fest, FESTIVALS.length, 'mode:festivals'],
      ['voy', '⛵', 'Voyages sailed', VOYAGES.filter(v => vyb[v.id] != null).length, VOYAGES.length, 'mode:voyages'],
      ['tm', '⏳', 'Time Machine stars', tmEras.reduce((n, e) => n + tmStars(tmb[e.id] || 0), 0), tmEras.length * 3, 'mode:timemachine'],
      ['cards', '🃏', 'Country cards', cards, cardsAll || 1, 'mode:trumps'],
      ['sym', '🦅', 'National symbols', store.get('ns:album', []).length, SYMBOLS.length, 'mode:symbols'],
      ['rt', '🧳', 'Travel stickers', store.get('rt:stickers', []).length, rtPool().length, 'mode:ready'],
      ['cotd', '📅', 'Countries of the Day', new Set(Object.values(store.get('cotd:log', {})).map(x => x.a2)).size, COUNTRIES.length, 'mode:cotd']
    ];
  }
  function renderWorld() {
    const tiles = worldTiles(), pct = Math.round(tiles.reduce((n, t) => n + Math.min(1, t[3] / t[4]), 0) / tiles.length * 100);
    $('#worldRing').innerHTML = `<b>${pct}%</b> world explorer`;
    HomeGlobe.refresh();
    $('#worldSub').textContent = `${pct}% of everything collected`;
    $('#worldTiles').innerHTML = tiles.map(([k, ic, label, n, of, go]) => { const f = Math.min(1, n / of);
      return `<button class="wp-tile ${f >= 1 ? 'full' : ''}" data-go="${go}" type="button"><span class="wp-ic">${ic}</span><span class="wp-txt"><b>${n}<small> / ${of}</small></b><small>${label}</small></span><span class="wp-bar"><i style="width:${(f * 100).toFixed(1)}%"></i></span></button>`; }).join('');
  }
  $('#worldTiles').addEventListener('click', e => {
    const t = e.target.closest('[data-go]'); if (!t) return;
    const go = t.dataset.go;
    if (go === 'filter:new') { homeView.q = ''; homeView.filter = 'new'; $('#modeSearch').value = ''; renderModeCards(); $('#modeFinder').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (go.startsWith('mode:')) { const id = go.slice(5); if (SETUP[id]) openSetup(id); else startGame(id); return; }
    goTo(go);
  });
  $('#worldRing').onclick = () => $('#worldPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#modeSearch').addEventListener('input', e => { homeView.q = e.target.value; renderModeCards(); });
  $('#modeSearch').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); e.target.value = ''; homeView.q = ''; renderModeCards(); e.target.blur(); }
    if (e.key === 'Enter') { const first = $('#modeGroups [data-mode]'); if (first) first.click(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || !$('#home').classList.contains('active')) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    e.preventDefault(); $('#modeSearch').focus();
  });
  $('#modeGroups').addEventListener('keydown', e => { const f = e.target.closest('[data-fav]'); if (f && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); f.click(); } });
  $('#modeSort').addEventListener('click', e => {
    const b = e.target.closest('[data-msort], #modeCompact'); if (!b) return;
    if (b.id === 'modeCompact') settings.compactModes = !settings.compactModes; else settings.sortModes = b.dataset.msort;
    saveSettings(); renderModeCards();
  });
  $('#modeFilters').addEventListener('click', e => { const b = e.target.closest('[data-hf]'); if (!b) return; homeView.filter = b.dataset.hf; renderModeCards(); });

  $('#home').addEventListener('click', e => {
    const fav = e.target.closest('[data-fav]');
    if (fav) {
      e.preventDefault(); e.stopPropagation();
      const f = favModes(), id = fav.dataset.fav;
      if (f.has(id)) f.delete(id); else f.add(id);
      store.set('favModes', [...f]); Sound.play('soft'); renderModeCards();
      return;
    }
    const fold = e.target.closest('[data-fold]');
    if (fold) {
      const g = fold.dataset.fold, c = new Set(settings.collapsed || []);
      if (c.has(g)) c.delete(g); else c.add(g);
      settings.collapsed = [...c]; saveSettings(); renderModeCards(); return;
    }
    if (e.target.closest('[data-hf], #worldTiles, #worldRing, .mf-search, #mfClear, #modeSort')) return;
    const chip = e.target.closest('.chip');
    if (chip) { if (handleChip(chip)) renderHome(); return; }
    const card = e.target.closest('[data-mode]');
    if (card) { if (SETUP[card.dataset.mode]) openSetup(card.dataset.mode); else startGame(card.dataset.mode); }
  });

  // ---------- quick setup for modes with options ----------
  const SETUP = {
    conquest: () => {
      const o = settings.conquestOpts;
      return [
        ['Map', 'Where the war is fought', 'map', [['Europe', 'Europe'], ['Africa', 'Africa'], ['Asia', 'Asia'], ['Americas', 'Americas'], ['World', 'Whole world']], o.map],
        ['Opponents', 'How clever and aggressive the computer empires are', 'bots', [['rookie', 'Rookies'], ['general', 'Generals'], ['emperor', 'Emperors']], o.bots],
        ['Length', 'Number of rounds before the final count', 'rounds', [[12, 'Quick · 12'], [20, 'Normal · 20'], [30, 'Long · 30']], o.rounds]
      ];
    },
    puzzle: () => {
      const o = settings.puzzleOpts;
      return [
        ['Region', 'Which continent to rebuild', 'region', TOUR_REGIONS.map(r => [r, r]), o.region],
        ['Pieces', 'Every country, or a quick round of 15 (the rest are already placed)', 'size', [['all', 'All countries'], [15, '15 pieces']], o.size],
        ['Borders', 'Show country borders on the blank map, or only the coastline', 'borders', [[1, 'Show'], [0, 'Hide']], o.borders]
      ];
    },
    outline: () => {
      const o = settings.outlineOpts;
      return [
        ['Reveal', 'The shape draws itself — guess early for more points', 'reveal', [[1, 'On'], [0, 'Off']], o.reveal ? 1 : 0],
        ['Twist', 'Shapes can be turned or mirrored', 'hard', [[0, 'Off'], [1, 'On']], o.hard ? 1 : 0],
        ['Answer', 'Pick from options, or type the name', 'typed', [[0, 'Options'], [1, 'Type it']], o.typed ? 1 : 0]
      ];
    },
    hilo: () => {
      const o = settings.hiloOpts;
      return [
        ['Compare', 'What the two countries are compared on', 'stat', HILO_CHOICES, o.stat],
        ['Lives', 'How many mistakes before the game ends', 'lives', [[1, '1 life'], [3, '3 lives']], o.lives]
      ];
    }
  };
  let setupMode = null;
  function openSetup(mode) {
    setupMode = mode;
    $('#setupTag').textContent = MODES[mode].tag;
    $('#setupTitle').textContent = MODES[mode].title;
    renderSetup();
    $('#setupSheet').hidden = false;
    setTimeout(() => $('#setupStart').focus(), 30);
  }
  function renderSetup() {
    $('#setupBody').innerHTML = SETUP[setupMode]().map(([label, help, key, items, cur]) => `
      <div class="setup-row"><div><b>${label}</b><small>${help}</small></div>
        <div class="chips">${items.map(([v, l]) => `<button class="chip ${String(v) === String(cur) ? 'on' : ''}" data-opt="${key}" data-val="${v}">${l}</button>`).join('')}</div></div>`).join('');
  }
  const closeSetup = () => { $('#setupSheet').hidden = true; setupMode = null; };
  $('#setupSheet').addEventListener('click', e => {
    const chip = e.target.closest('[data-opt]');
    if (chip) {
      const { opt, val } = chip.dataset;
      if (setupMode === 'outline') settings.outlineOpts[opt] = val === '1';
      else if (setupMode === 'conquest') settings.conquestOpts[opt] = opt === 'rounds' ? Number(val) : val;
      else if (setupMode === 'puzzle') settings.puzzleOpts[opt] = opt === 'region' ? val : opt === 'size' ? (val === 'all' ? 'all' : 15) : Number(val);
      else settings.hiloOpts[opt] = opt === 'lives' ? Number(val) : val;
      saveSettings(); renderSetup(); return;
    }
    if (e.target === e.currentTarget || e.target.closest('#setupCancel')) closeSetup();
  });
  $('#setupStart').onclick = () => { const m = setupMode; closeSetup(); startGame(m); };

  function goHome(opts) {
    const restore = !(opts && opts.restore === false);
    stopTimers();
    rng = Math.random;
    game = null;
    MapView.prepare($('#quizMapSlot'));
    renderHome();
    showScreen('home');
    if (restore) requestAnimationFrame(() => {
      // back to the mode you came from (highlighted for a moment), or else to where you had scrolled
      const card = homeSpot.mode && ($(`#modeGroups [data-mode="${homeSpot.mode}"]`) || $(`#dailyCard [data-mode="${homeSpot.mode}"]`));
      if (card) {
        card.scrollIntoView({ block: 'center' });
        card.classList.remove('back-flash'); void card.offsetWidth; card.classList.add('back-flash');
        setTimeout(() => card.classList.remove('back-flash'), 1800);
      } else if (homeSpot.y) window.scrollTo({ top: homeSpot.y });
    });
  }
  // note which mode was opened from the home screen
  $('#home').addEventListener('click', e => {
    const t = e.target.closest('[data-mode], [data-go^="mode:"]');
    if (t && !e.target.closest('[data-fav]')) { homeSpot.mode = t.dataset.mode || t.dataset.go.slice(5); noteRecent(homeSpot.mode); }
  }, true);
  $('#topBack').onclick = () => goHome();
  $('#brandBtn').onclick = () => goHome();
  $('#quitBtn').onclick = () => goHome();
  $('#homeBtn').onclick = () => goHome();
  $('#xpPill').onclick = () => startGame('profile');
  $('#settingsBtn').onclick = () => showSettings();

  // =====================================================================
  // Building questions
  // =====================================================================
  const lenFor = available => settings.length === 'all' ? available : Math.min(settings.length, available);
  const shortLen = available => Math.min(settings.length === 'all' ? 10 : Math.min(settings.length, 5), available);

  function bfs(start) {
    const dist = new Map([[start, 0]]), prev = new Map(), queue = [start];
    while (queue.length) {
      const c = queue.shift();
      for (const n of c.nb) {
        if (!isActive(n) || dist.has(n)) continue;
        dist.set(n, dist.get(c) + 1); prev.set(n, c); queue.push(n);
      }
    }
    return { dist, prev };
  }
  function shortestPath(a, b) {
    const { dist, prev } = bfs(a);
    if (!dist.has(b)) return null;
    const path = [b];
    while (path[0] !== a) path.unshift(prev.get(path[0]));
    return path;
  }
  function makeChain(start) {
    const { dist } = bfs(start);
    const inRegion = c => settings.region === 'All' || c.r === settings.region;
    let ends = [...dist.keys()].filter(c => dist.get(c) >= 3 && dist.get(c) <= 5);
    if (ends.some(inRegion)) ends = ends.filter(inRegion);
    if (!ends.length) ends = [...dist.keys()].filter(c => dist.get(c) >= 2);
    if (!ends.length) return null;
    const end = pick(ends);
    return { c: start, type: 'chain', end, path: shortestPath(start, end) };
  }

  const latTxt = v => `${Math.abs(v).toFixed(1)}°${v >= 0 ? "N" : "S"}`;
  const HILO_STATS = {
    pop: { name: 'People', ok: c => !!c.pop, v: c => c.pop, show: c => `~${fmtPop(c.pop)}`, unit: () => 'people', ask: 'More or fewer people?', more: n => `${n} has more`, less: n => `${n} has fewer` },
    area: { name: 'Size', ok: c => !!c.area, v: c => c.area, show: c => fmtArea(c.area), unit: () => 'in area', ask: 'Bigger or smaller?', more: n => `${n} is bigger`, less: n => `${n} is smaller` },
    north: { name: 'Further north', ok: c => !!c.cap, v: c => c.cap[1], show: c => latTxt(c.cap[1]), unit: c => `capital: ${c.c}`, ask: 'Is its capital further north or further south?', more: n => `${n} is further north`, less: n => `${n} is further south` },
    nb: { name: 'Neighbours', ok: c => !!c.nb, v: c => c.nb.length, show: c => String(c.nb.length), unit: c => c.nb.length === 1 ? 'neighbour' : 'neighbours', ask: 'More or fewer neighbouring countries?', more: n => `${n} has more`, less: n => `${n} has fewer` },
    langs: { name: 'Languages', ok: c => c.langs.length > 0, v: c => c.langs.length, show: c => String(c.langs.length), unit: c => c.langs.length === 1 ? 'official language' : 'official languages', ask: 'More or fewer official languages?', more: n => `${n} has more`, less: n => `${n} has fewer` },
    dens: { name: 'Crowded', ok: c => !!(c.pop && c.area), v: c => c.pop / c.area, show: c => `~${Math.round(c.pop / c.area).toLocaleString('en-US')}`, unit: () => 'people per km²', ask: 'More or less crowded?', more: n => `${n} is more crowded`, less: n => `${n} is less crowded` }
  };
  const HILO_CHOICES = [['classic', 'People & size'], ['pop', 'People'], ['area', 'Size'], ['north', 'Further north'], ['nb', 'Neighbours'], ['langs', 'Languages'], ['dens', 'Crowded'], ['mixed', 'Mixed']];
  function hiloMetrics() {
    const st = (game && game.hiloStat) || 'classic';
    if (st === 'mixed') return Object.keys(HILO_STATS);
    if (st === 'classic') return ['pop', 'area'];
    return [st];
  }
  function nextHilo(prev) {
    for (const metric of shuffle(hiloMetrics())) {
      const M = HILO_STATS[metric], pool = regionPool().filter(M.ok);
      if (pool.length < 2) continue;
      const a = prev && M.ok(prev) ? prev : pick(pool);
      for (let guard = 0; guard < 80; guard++) {
        const b = pick(pool);
        if (b !== a && M.v(b) !== M.v(a)) return { type: 'hilo', a, c: b, metric };
      }
    }
    // fallback: classic population question from anywhere
    const pool = ACTIVE.filter(c => c.pop), a = pick(pool);
    let b; do { b = pick(pool); } while (b === a || b.pop === a.pop);
    return { type: 'hilo', a, c: b, metric: 'pop' };
  }

  let dailyFor = null;   // set while building an archive day's challenge
  function buildQuestions(mode) {
    const m = MODES[mode];
    if (mode === 'daily') {
      rng = seeded('wayfinder-' + (dailyFor || dayKey()));
      const plan = ['capital', 'flag', 'locate', 'country', 'identify', 'currency', 'typeCapital', 'neighbour', 'flag', 'capital'];
      const used = new Set();
      return plan.map(type => {
        const c = pick(ACTIVE.filter(x => TYPES[type].ok(x) && !used.has(x)));
        used.add(c);
        return { c, type };
      });
    }
    if (m.type === 'state') {
      const pool = shuffle(STATES);
      return pool.slice(0, lenFor(pool.length)).map(c => ({ c, type: 'state', rev: rand() < 0.5 }));
    }
    if (m.type === 'feature') {
      const pool = shuffle(FEATURES);
      return pool.slice(0, lenFor(pool.length)).map(c => ({ c, type: 'feature' }));
    }
    if (m.type === 'flagBuild') {
      const pool = shuffle(FLAG_LAYOUTS.map(([a2, type, colors]) => ({ c: BY_A2.get(a2), layout: { type, colors } })).filter(x => x.c && isActive(x.c)));
      return pool.slice(0, lenFor(pool.length)).map(x => ({ ...x, type: 'flagBuild' }));
    }
    if (m.type === 'hilo') return [nextHilo()];
    if (m.type === 'landmark') {
      const pool = shuffle(LANDMARKS.filter(l => isActive(l.country) && (settings.region === 'All' || l.country.r === settings.region)));
      return pool.slice(0, lenFor(pool.length)).map(c => ({ c, type: 'landmark' }));
    }
    if (m.type === 'oddOne' || m.type === 'closer') {
      const make = m.type === 'oddOne' ? makeOddOne : makeCloser;
      const n = settings.length === 'all' ? 30 : settings.length, out = [], seen = new Set();
      for (let guard = 0; out.length < n && guard < 600; guard++) {
        const q = make();
        if (q && !seen.has(q.key) && !out.some(o => o.c === q.c)) { seen.add(q.key); out.push(q); }
      }
      return out;
    }
    if (m.type === 'langGuess') {
      const pool = shuffle(LANGS.filter(l => l.where.some(c => isActive(c) && (settings.region === 'All' || c.r === settings.region))));
      return pool.slice(0, lenFor(pool.length)).map(c => ({ c, type: 'langGuess' }));
    }
    if (mode === 'smart') {
      const base = regionPool();
      return weightedSample(base, lenFor(base.length), c => Progress.weight(c))
        .map(c => ({ c, type: pick(m.types.filter(t => TYPES[t].ok(c))) }));
    }
    if (mode === 'millionaire') return mlBuild();
    if (m.type === 'estimate') return esBuild();
    if (m.type === 'connections') return [makeConnections()].filter(Boolean);
    if (m.type === 'rank') {
      const out = [];
      for (let i = 0; i < 40 && out.length < 5; i++) { const q = makeRank(); if (q && !out.some(o => o.key === q.key)) out.push(q); }
      return out;
    }
    if (m.type === 'chain') {
      const starts = shuffle(regionPool().filter(c => c.nb.some(isActive)));
      const out = [];
      for (const s of starts) {
        if (out.length >= shortLen(starts.length)) break;
        const q = makeChain(s);
        if (q && !out.some(o => o.c === q.c || o.end === q.end)) out.push(q);
      }
      return out;
    }
    const pool = shuffle(regionPool().filter(c => TYPES[m.type].ok(c)));
    const n = m.short ? shortLen(pool.length) : lenFor(pool.length);
    if (m.type === 'card') return weightedSample(pool, n, c => Progress.weight(c)).map(c => ({ c, type: 'card' }));
    return pool.slice(0, n).map(c => ({ c, type: m.type }));
  }

  // ---------- Odd One Out ----------
  const listAnd = arr => arr.length > 1 ? `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}` : arr.join('');
  const ODD_PROPS = [
    { id: 'land', test: c => c.land, yes: 'are landlocked', no: 'has a coastline' },
    { id: 'island', test: c => !c.land && c.nb.length === 0, yes: 'are island nations with no land borders', no: 'has land borders' },
    { id: 'euro', test: c => c.cur.includes('Euro'), yes: 'use the euro', no: 'doesn’t use the euro' },
    ...['Spanish', 'French', 'English', 'Arabic', 'Portuguese', 'German', 'Russian'].map(L => ({
      id: 'lang' + L, test: c => c.langs.includes(L), yes: `have ${L} as an official language`, no: `doesn’t have ${L} as an official language`
    })),
    { id: 'big', test: c => c.pop > 1e8, yes: 'have more than 100 million people', no: 'has fewer than 100 million people', needs: c => !!c.pop },
    { id: 'south', test: c => c.cap[1] < 0, yes: 'have their capital in the Southern Hemisphere', no: 'has its capital in the Northern Hemisphere', needs: c => !!c.cap },
    { id: 'region', region: true },
    { id: 'border', border: true }
  ];
  function makeOddOne() {
    const base = regionPool();
    const P = pick(ODD_PROPS.filter(p => !(p.region && settings.region !== 'All')));
    let test, yes, no, hub = null, pool = base;
    if (P.region) {
      const r = pick(REGIONS.slice(1));
      test = c => c.r === r; yes = `are in ${r}`; pool = ACTIVE;
    } else if (P.border) {
      hub = pick(base.filter(c => c.nb.filter(isActive).length >= 4));
      if (!hub) return null;
      test = c => hub.nb.includes(c); yes = `border ${hub.n}`; no = `doesn’t border ${hub.n}`;
      pool = ACTIVE.filter(c => c !== hub && (c.r === hub.r || hub.nb.includes(c)));
    } else { test = P.test; yes = P.yes; no = P.no; }
    if (P.needs) pool = pool.filter(P.needs);
    const T = pool.filter(test), F = pool.filter(c => !test(c));
    if (T.length < 3 || !F.length) return null;
    const three = shuffle(T).slice(0, 3);
    let Fp = F;
    if (P.border) { const near = F.filter(c => c.nb.some(x => hub.nb.includes(x))); if (near.length) Fp = near; }
    else if (settings.difficulty !== 'easy' && !P.region) { const regs = new Set(three.map(c => c.r)); const same = F.filter(c => regs.has(c.r)); if (same.length) Fp = same; }
    const odd = pick(Fp);
    return {
      type: 'oddOne', c: odd, group: shuffle([...three, odd]), key: P.id + odd.a2,
      explain: `${listAnd(three.map(c => c.n))} ${yes} — ${odd.n} ${P.region ? `is in ${odd.r}` : no}.`
    };
  }

  // ---------- Which Is Closer? ----------
  const fmtLat = c => `${Math.abs(c.cap[1]).toFixed(1)}°${c.cap[1] >= 0 ? 'N' : 'S'}`;
  function makeCloser() {
    const base = regionPool().filter(c => c.cap);
    if (rand() < 0.55) {
      const ref = pick(base);
      if (!ref) return null;
      const cands = shuffle((settings.region === 'All' ? ACTIVE : base).filter(c => c.cap && c !== ref))
        .map(c => ({ c, d: haversine(ref.cap, c.cap) })).filter(x => x.d < 7000);
      for (let i = 0; i < cands.length - 1; i++) {
        for (let j = i + 1; j < Math.min(cands.length, i + 8); j++) {
          const A = cands[i], B = cands[j], ratio = Math.min(A.d, B.d) / Math.max(A.d, B.d);
          if (ratio > 0.4 && ratio < 0.85) {
            const near = A.d < B.d ? A : B;
            return { type: 'closer', kind: 'dist', ref, a: A.c, b: B.c, c: near.c, da: A.d, db: B.d, key: 'd' + ref.a2 + [A.c.a2, B.c.a2].sort().join('') };
          }
        }
      }
      return null;
    }
    const a = pick(base);
    if (!a) return null;
    const b = pick((settings.region === 'All' ? ACTIVE : base).filter(c => c.cap && c !== a && Math.abs(c.cap[1] - a.cap[1]) >= 1.5 && Math.abs(c.cap[1] - a.cap[1]) <= 12));
    if (!b) return null;
    return { type: 'closer', kind: 'north', a, b, c: a.cap[1] > b.cap[1] ? a : b, key: 'n' + [a.a2, b.a2].sort().join('') };
  }

  function nextTimedQuestion() {
    const recent = new Set(game.questions.slice(-25).map(q => q.c));
    const type = pick(MODES[game.mode].types);
    let cands = regionPool().filter(c => TYPES[type].ok(c) && !recent.has(c));
    if (!cands.length) cands = regionPool().filter(c => TYPES[type].ok(c));
    return { c: pick(cands), type };
  }

  const EXPERT_TYPED = { capital: 'capital', country: 'country', flag: 'country', identify: 'country', outline: 'country' };
  const EXPERT_NOHINT = ['capital', 'country', 'flag', 'identify', 'outline', 'neighbour', 'currency', 'language', 'locate', 'capitalClick', 'flagZoom', 'typeCapital', 'typeCountry', 'state'];
  const DIFF_NOTE = {
    easy: 'Wrong answers come from far away — good for learning.',
    normal: 'A fair mix of near and far answers.',
    hard: 'Wrong answers are neighbouring countries.',
    expert: 'Type the answer yourself, 6 choices where typing doesn’t fit, no hints — and 1.5× points and XP.'
  };
  // Order wrong-answer candidates by difficulty: easy = far away, hard = close neighbours
  function orderByDifficulty(target, cands, diff) {
    const same = cands.filter(x => x.r === target.r), other = cands.filter(x => x.r !== target.r);
    if (diff === 'easy') return [...shuffle(other), ...shuffle(same)];
    if (diff === 'hard' || diff === 'expert') {
      const near = new Set();
      (target.nb || []).forEach(n => { near.add(n); n.nb.forEach(x => near.add(x)); });
      const close = cands.filter(x => near.has(x));
      return [...shuffle(close), ...shuffle(same.filter(x => !near.has(x))), ...shuffle(other)];
    }
    const s = shuffle(same), o = shuffle(other), out = [];
    while (s.length || o.length) { if (s.length) out.push(s.shift()); if (s.length) out.push(s.shift()); if (o.length) out.push(o.shift()); }
    return out;
  }

  function makeOptions(q) {
    const { c, type } = q;
    let correct, cands, label, exclude = [];
    switch (type) {
      case 'capital': correct = c.c; cands = ACTIVE.filter(x => x !== c && x.c); label = x => x.c; break;
      case 'country': case 'flag': case 'identify': case 'outline': case 'flagZoom':
        correct = c.n; cands = ACTIVE.filter(x => x !== c); label = x => x.n; break;
      case 'neighbour':
        q.answer = q.answer || pick(c.nb.filter(isActive));
        correct = q.answer.n; cands = ACTIVE.filter(x => x !== c && !c.nb.includes(x)); label = x => x.n; break;
      case 'currency':
        correct = c.cur[0]; exclude = c.cur.map(norm);
        cands = ACTIVE.filter(x => x !== c && x.cur.length); label = x => x.cur.find(k => !exclude.includes(norm(k))); break;
      case 'language':
        q.answer = q.answer || pick(c.langs);
        correct = q.answer; exclude = c.langs.map(norm);
        cands = ACTIVE.filter(x => x !== c && x.langs.length); label = x => x.langs.find(k => !exclude.includes(norm(k))); break;
      case 'state':
        correct = q.rev ? c.n : c.c; cands = STATES.filter(x => x !== c); label = x => q.rev ? x.n : x.c; break;
    }
    const ordered = c.kind === 'state' ? shuffle(cands) : orderByDifficulty(c, cands, game.difficulty);
    const seen = new Set([norm(correct), ...exclude]), wrong = [];
    for (const x of ordered) {
      if (wrong.length >= (game.difficulty === 'expert' && c.kind !== 'state' ? 5 : 3)) break;
      const l = label(x);
      if (!l || seen.has(norm(l))) continue;
      seen.add(norm(l)); wrong.push(l);
    }
    return { correct, options: shuffle([correct, ...wrong]) };
  }

  // =====================================================================
  // Game flow
  // =====================================================================
  async function startGame(mode, preset) {
    stopTimers();
    rng = Math.random;
    if (mode === 'explore') return startExplore();
    if (mode === 'progress') return showProgress();
    if (mode === 'stats') return showStats();
    if (mode === 'travels') return showTravels();
    if (mode === 'courses') return showCourses();
    if (mode === 'timemachine') return showTimeHome();
    if (mode === 'cotd') return showCotd();
    if (mode === 'room') return showRoom();
    if (mode === 'symbols') return showSymbols();
    if (mode === 'ready') return showReady();
    if (mode === 'festivals') return showFestivals();
    if (mode === 'records') return startRecords();
    if (mode === 'climate') return startClimate();
    if (mode === 'kitchen') return showKitchen();
    if (mode === 'voyages') return showVoyagesHome();
    if (mode === 'clock') return startClock();
    if (mode === 'alphabet') return startAlphabet();
    if (mode === 'profile') return showProfile();
    if (mode === 'nameall') return startNameAll();
    if (mode === 'puzzle') return startPuzzle();
    if (mode === 'sketch') return startSketch();
    if (mode === 'pilot') return startPilot();
    if (mode === 'thief') return startThief();
    if (mode === 'conquest') return startConquest();
    if (mode === 'trumps') return showCards();
    if (mode === 'worldrun') return showRunHome();
    if (mode === 'custom' && !preset) return showCustom();
    if (mode === 'passport') return showPassport();
    if (mode === 'tour' && !preset) return showTour();
    try { await MapView.load(); } catch (e) { /* map-free modes still work */ }

    const m = MODES[mode];
    const tour = preset && preset.tour ? preset.tour : null;
    const timed = !preset && m.timed ? m.timed : 0;
    const questions = preset ? preset.questions : timed ? [] : buildQuestions(mode);
    game = {
      mode, questions, i: 0, score: 0, streak: 0, bestStreak: 0, correct: 0, answered: false, mistakes: [],
      start: Date.now(), practice: !!preset && !tour, tour, timed, endless: !preset && !!m.endless,
      custom: preset && preset.custom ? preset.custom : null,
      archive: preset && preset.archive ? preset.archive : null,
      course: preset && preset.course ? preset.course : null,
      difficulty: preset && preset.difficulty ? preset.difficulty : mode === 'daily' ? 'normal' : tour ? (TOUR_STAGES[tour.i].hard ? 'hard' : 'normal') : settings.difficulty,
      daily: mode === 'daily' && !preset && !store.get('daily:' + dayKey())
    };
    if (settings.lives && !preset && !timed && !game.endless && !m.endless && mode !== 'millionaire' && mode !== 'daily') { game.lives = game.maxLives = settings.lives; game.livesMode = true; }
    if (mode === 'hilo') {
      game.hiloStat = settings.hiloOpts.stat;
      if (settings.hiloOpts.lives === 3) game.lives = game.maxLives = 3;
      if (!preset) game.questions = buildQuestions(mode);   // rebuilt now that the chosen stat is known
    }
    if (timed) {
      game.endAt = Date.now() + timed * 1000;
      game.questions.push(nextTimedQuestion());
      clockTimer = setInterval(tickClock, 200);
    }
    if (!game.questions.length) { toast('No questions available for this selection.'); game = null; return; }

    Progress.totals.games++; Progress.save();
    MapView.prepare($('#quizMapSlot'));
    MapView.resetView(tour ? TOUR_REGIONS[tour.r] : m.allRegions || mode === 'daily' ? 'All' : settings.region);
    setPanel('quiz');
    els.quiz.dataset.bar = timed || game.endless ? 'off' : 'on';
    showScreen('quiz', { hud: true });
    renderQuestion();
  }

  function tickClock() {
    if (!game || !game.timed) return;
    const left = (game.endAt - Date.now()) / 1000;
    els.hudQ.textContent = fmtTime(Math.ceil(left));
    els.hudQ.parentElement.classList.toggle('urgent', left <= 10);
    if (left <= 0) finish();
  }

  const current = () => game.questions[game.i];

  // score counts up instead of jumping
  function countTo(el, to) {
    const from = Number(el.dataset.v != null ? el.dataset.v : el.textContent) || 0;
    el.dataset.v = to;
    cancelAnimationFrame(el._raf);
    if (to <= from || REDUCED_MOTION()) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 450;
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (to - from) * e); if (k < 1) el._raf = requestAnimationFrame(step); };
    el._raf = requestAnimationFrame(step);
  }
  const REDUCED_MOTION = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function flyPoints(pts) {
    const wrap = els.hudScore.parentElement; if (!wrap || REDUCED_MOTION()) return;
    const f = document.createElement('span'); f.className = 'fly-pts'; f.textContent = '+' + pts;
    wrap.appendChild(f); setTimeout(() => f.remove(), 1000);
  }
  function updateHud() {
    if (game.timed) {
      els.hudQLabel.textContent = 'time left';
      tickClock();
    } else if (game.endless) {
      els.hudQLabel.textContent = 'round';
      els.hudQ.parentElement.classList.remove('urgent');
      els.hudQ.textContent = `#${game.i + 1}`;
    } else {
      els.hudQLabel.textContent = 'question';
      els.hudQ.parentElement.classList.remove('urgent');
      els.hudQ.textContent = `${Math.min(game.i + 1, game.questions.length)}/${game.questions.length}`;
      els.progress.style.width = `${(game.i + (game.answered ? 1 : 0)) / game.questions.length * 100}%`;
    }
    countTo(els.hudScore, game.score);
    els.hudLivesWrap.hidden = !game.livesMode;
    if (game.livesMode) els.hudLives.innerHTML = '♥'.repeat(Math.max(0, game.lives)) + `<i>${'♥'.repeat(Math.max(0, game.maxLives - game.lives))}</i>`;
    els.hudStreak.textContent = game.streak;
    els.hudStreakWrap.classList.toggle('hot', game.streak >= 3);
  }

  function renderQuestion() {
    const q = current(), c = q.c, T = TYPES[q.type];
    if (q.mlDiff) game.difficulty = q.mlDiff;
    game.answered = false; game.hints = 0;
    delete q.basePts;
    clearInterval(zoomTimer);
    stopQTimer();
    updateHud();
    els.quiz.dataset.map = String(!!T.map);
    els.feedback.innerHTML = ''; els.feedback.className = 'feedback';
    els.next.hidden = true;
    els.options.innerHTML = '';
    els.custom.innerHTML = ''; els.custom.hidden = true;
    els.typeForm.hidden = true;
    els.typeInput.removeAttribute('list');
    els.skipBtn.classList.remove('primary');
    els.custom.onclick = null;
    els.typeForm.classList.remove('buttons-only', 'answered');
    els.hintText.classList.remove('plain');
    els.flagFrame.hidden = true;
    els.text.textContent = '';
    els.hintBtn.textContent = 'Hint'; els.skipBtn.textContent = 'I don’t know';
    els.hintBtn.hidden = false;
    MapView.clearMarks();
    MapView.hideCaps();
    MapView.onClick = null; MapView.onPoint = null; MapView.onCapital = null;

    const showFlag = () => { els.flagFrame.hidden = false; els.flag.src = flagUrl(c); };
    const ask = (eyebrow, text) => { els.eyebrow.textContent = eyebrow; els.text.textContent = text || ''; };
    const custom = html => { els.custom.innerHTML = html; els.custom.hidden = false; };
    const typed = placeholder => {
      els.typeForm.hidden = false;
      els.typeInput.value = ''; els.typeInput.className = ''; els.typeInput.disabled = false;
      els.typeInput.placeholder = placeholder;
      els.hintText.textContent = '';
      if (!COARSE) setTimeout(() => els.typeInput.focus(), 50);
    };

    switch (q.type) {
      case 'capital': ask('What is the capital of', c.n + '?'); break;
      case 'country': ask('Which country has this capital?', c.c); break;
      case 'flag': ask('Whose flag is this?'); showFlag(); break;
      case 'typeCapital': ask('Type the capital of', c.n); typed('Type the capital…'); break;
      case 'typeCountry': ask('Type the country this flag belongs to'); showFlag(); typed('Type the country…'); break;
      case 'locate':
        ask('Find on the map', c.n);
        MapView.resetView(MapView.region || 'All');
        MapView.onClick = answerMap;
        break;
      case 'identify': ask('Which country is highlighted?'); MapView.mark(c, 'target'); MapView.zoomTo(c, 6); break;
      case 'neighbour': ask('Which country shares a border with', c.n + '?'); MapView.mark(c, 'target'); MapView.zoomTo(c, 4); break;
      case 'currency': ask('Which currency is used in', c.n + '?'); break;
      case 'language': ask('Which is an official language of', c.n + '?'); break;
      case 'state': q.rev ? ask('Which US state has the capital', c.c + '?') : ask('What is the capital of the US state', c.n + '?'); break;
      case 'capitalClick':
        ask('Click the capital city of', c.n);
        MapView.resetView(MapView.region || 'All');
        MapView.showCaps(game.tour ? ACTIVE.filter(x => x.r === TOUR_REGIONS[game.tour.r]) : game.mode === 'capitalClick' ? regionPool() : ACTIVE);
        MapView.onCapital = answerCapital;
        break;
      case 'outline': {
        const o = game.mode === 'outline' && !game.practice ? settings.outlineOpts : {};
        q.typed = !!o.typed; q.reveal = !!o.reveal;
        if (o.hard && q.angle == null) { q.angle = 25 + Math.floor(Math.random() * 310); q.flip = Math.random() < 0.5; }
        ask(o.hard ? 'Which country is this? It may be turned or mirrored' : 'Which country has this shape?');
        custom(`<div class="outline-row"><div class="outline-frame ${q.reveal ? 'revealing' : ''}">${outlineSvg(c, q)}</div></div>
          ${q.reveal ? `<div class="zoom-bar"><span id="outlinePts">Worth ${OUTLINE_MAX} points</span><span class="muted" id="outlineTip">Guess early for more</span></div>` : ''}`);
        if (q.reveal) startOutlineReveal(q);
        if (q.typed) typed('Type the country…');
        break;
      }
      case 'feature':
        ask(FEATURE_ASK[c.t] || 'Find', c.n);
        MapView.resetView('All');
        MapView.onPoint = answerFeature;
        break;
      case 'hilo': renderHilo(q); break;
      case 'connections': renderConnections(q); break;
      case 'wordle': renderWordle(q); break;
      case 'estimate': renderEstimate(q); break;
      case 'rank': renderRank(q); break;
      case 'hotcold': renderHotCold(q); typed('Type a country — or click one on the map'); els.typeInput.setAttribute('list', 'hcList'); els.hintBtn.textContent = 'Hint'; els.skipBtn.textContent = 'Give up'; MapView.onClick = cc => hotColdGuess(q, cc, cc.n); break;
      case 'mystery': renderMystery(q); typed('Guess the country…'); els.hintBtn.textContent = 'Next clue'; els.skipBtn.textContent = 'Give up'; break;
      case 'chain':
        renderChainStart(q);
        typed(`Type a country that borders ${c.n}…`);
        els.hintBtn.textContent = 'Show a step'; els.skipBtn.textContent = 'Give up';
        break;
      case 'flagBuild': renderFlagBuild(q); break;
      case 'card': renderCard(q); break;
      case 'landmark':
        ask('Click on the map: where is', c.n + '?');
        MapView.resetView(MapView.region || 'All');
        MapView.onPoint = answerLandmark;
        break;
      case 'oddOne':
        ask('Which one is the odd one out?');
        renderOptions(q, { correct: c.n, options: q.group.map(x => x.n) });
        break;
      case 'closer': {
        const lab = x => `${x.c} (${x.n})`;
        if (q.kind === 'dist') { ask('Which capital is closer to', `${q.ref.c}?`); MapView.drawPoint(q.ref.cap, 'fx-target'); }
        else ask('Which capital is further north?');
        els.custom.hidden = false;
        els.custom.innerHTML = q.kind === 'dist' ? `<p class="clue-meta">${esc(q.ref.c)} is the capital of ${esc(q.ref.n)}. Distances are measured in a straight line.</p>` : '<p class="clue-meta">Compare where the two capital cities lie.</p>';
        renderOptions(q, { correct: lab(c), options: shuffle([lab(q.a), lab(q.b)]) });
        break;
      }
      case 'flagZoom':
        ask('Whose flag is this?');
        q.step = 0;
        q.origin = q.origin || [18 + Math.random() * 64, 18 + Math.random() * 64];
        custom(`<div class="zoom-frame"><img id="zoomImg" src="${flagUrl(c)}" alt="Zoomed-in flag" style="transform-origin:${q.origin[0]}% ${q.origin[1]}%;transform:scale(${ZOOM_STEPS[0]})"></div>
          <div class="zoom-bar"><span id="zoomPts">Worth ${ZOOM_PTS[0]} points</span><button type="button" class="btn small" id="zoomOutBtn">Zoom out</button></div>`);
        $('#zoomOutBtn').onclick = () => zoomStep(q);
        zoomTimer = setInterval(() => zoomStep(q), 3500);
        break;
      case 'langGuess':
        ask('Which language is this?');
        custom(`<p class="lang-text" dir="${RTL.test(c.t) ? 'rtl' : 'ltr'}" lang="${esc(c.tag || '')}">${esc(c.t)}</p>
          ${c.tag && 'speechSynthesis' in window ? '<div class="lang-tools"><button type="button" class="btn" id="listenBtn">🔊 Listen</button></div>' : ''}`);
        typed('Type the language…');
        q.hintLines = [];
        { const lb = $('#listenBtn'); if (lb) lb.onclick = () => speakLang(c); }
        break;
    }
    if (game.difficulty === 'expert') {
      // Expert: type the answer where you can, no hints on standard questions
      if (EXPERT_TYPED[q.type] && !q.typed) { q.typed = true; q.xType = EXPERT_TYPED[q.type]; typed(q.xType === 'capital' ? 'Type the capital…' : 'Type the country…'); }
      if (EXPERT_NOHINT.includes(q.type)) els.hintBtn.hidden = true;
    }
    if (!T.typed && !q.typed && !T.noOptions && !T.custom) renderOptions(q);
    mlRender();
    startQTimer(q);
  }

  // ---------- per-question timer ----------
  function startQTimer(q) {
    if (!settings.timer || game.timed || TYPES[q.type].timer === false) return;
    const total = settings.timer * 1000;
    game.qEnd = Date.now() + total;
    els.qTimerBar.hidden = false;
    const fill = els.qTimerBar.firstElementChild;
    const tick = () => {
      const left = game.qEnd - Date.now();
      fill.style.width = `${Math.max(0, left / total * 100)}%`;
      els.qTimerBar.classList.toggle('urgent', left < 3000);
      if (left <= 0) { stopQTimer(); timeUp(); }
    };
    tick();
    qTimer = setInterval(tick, 80);
  }
  function expectedFor(q) {
    if (q.correctLabel) return q.correctLabel;
    if (q.type === 'typeCapital' || q.type === 'capitalClick') return q.c.c;
    return q.c.n;
  }
  function timeUp() {
    if (!game || game.answered) return;
    const q = current();
    $$('.option', els.options).forEach(b => { b.disabled = true; b.classList.add(b.dataset.right ? 'correct' : 'faded'); });
    els.typeInput.disabled = true;
    if (q.type === 'locate' || q.type === 'identify') { MapView.unmark(q.c, 'target'); MapView.mark(q.c, 'correct'); MapView.zoomTo(q.c, 6); }
    if (q.type === 'capitalClick') { q.c.capEl.classList.add('correct'); MapView.zoomToPoint(q.c.capXY); }
    if (q.type === 'feature') { MapView.drawFeature(q.c, true); MapView.zoomToBounds(MapView.featureBounds(q.c), 6, 0.7); }
    if (q.type === 'hilo') revealHilo(q);
    if (q.type === 'landmark') { MapView.drawPoint(q.c.ll, 'fx-target'); MapView.zoomToBounds(MapView.pointsBounds([q.c.ll], 40), 6, 0.6); }
    if (q.type === 'closer') drawCloser(q);
    if (q.type === 'flagZoom') zoomStep(q, true);
    resolve(false, '', expectedFor(q), 'Time’s up!');
  }

  // ---------- multiple choice ----------
  function renderOptions(q, preset) {
    const { correct, options } = preset || makeOptions(q);
    q.correctLabel = correct;
    options.forEach((label, i) => {
      const b = document.createElement('button');
      b.className = 'option';
      b.innerHTML = `<kbd>${i + 1}</kbd><span>${esc(label)}</span>`;
      b.dataset.right = label === correct ? '1' : '';
      b.onclick = () => answerChoice(label, b);
      els.options.append(b);
    });
  }

  function answerChoice(label, btn) {
    if (!game || game.answered) return;
    const q = current();
    const ok = label === q.correctLabel;
    $$('.option', els.options).forEach(b => {
      b.disabled = true;
      if (b.dataset.right) b.classList.add('correct');
      else if (b !== btn) b.classList.add('faded');
    });
    if (!ok) btn.classList.add('wrong');
    if (q.type === 'identify') { MapView.unmark(q.c, 'target'); MapView.mark(q.c, ok ? 'correct' : 'wrong'); }
    let extra = '';
    if (q.type === 'neighbour') {
      q.c.nb.forEach(n => MapView.mark(n, 'hint'));
      MapView.mark(q.answer, 'correct');
      const picked = BY_NAME.get(norm(label));
      if (!ok && picked) MapView.mark(picked, 'wrong');
      extra = `${q.c.n} borders: ${q.c.nb.map(n => n.n).join(', ')}.`;
    }
    if (q.type === 'language' && q.c.langs.length > 1) extra = `Official languages: ${q.c.langs.join(', ')}.`;
    if (q.type === 'currency' && q.c.cur.length > 1) extra = `Currencies used: ${q.c.cur.join(', ')}.`;
    if (q.type === 'hilo') { revealHilo(q); extra = hiloExtra(q); if (!ok && game.lives > 0) extra += ` ${game.lives} ${game.lives === 1 ? 'life' : 'lives'} left.`; }
    if (q.type === 'oddOne') extra = q.explain;
    if (q.type === 'closer') { drawCloser(q); extra = closerExplain(q); }
    if (q.type === 'flagZoom') { if (ok) q.basePts = ZOOM_PTS[q.step]; zoomStep(q, true); }
    if (q.type === 'card') { resolve(ok, '', q.c.n); return; }
    resolve(ok, label, q.correctLabel, extra);
  }

  // ---------- map answers ----------
  function answerMap(c) {
    if (!game || game.answered) return;
    const q = current(), ok = c === q.c;
    if (ok) MapView.mark(q.c, 'correct');
    else { MapView.mark(c, 'wrong'); MapView.mark(q.c, 'correct'); MapView.pulse(q.c); MapView.zoomTo(q.c, 6); }
    resolve(ok, c.n, q.c.n, ok ? '' : `You clicked ${c.n}. ${q.c.n} is shown in green.`);
  }

  function answerCapital(p) {
    if (!game || game.answered) return;
    const q = current(), ok = p === q.c;
    q.c.capEl.classList.add('correct');
    if (!ok) { p.capEl.classList.add('wrong'); MapView.zoomToPoint(q.c.capXY); }
    resolve(ok, p.c, q.c.c, ok ? '' : `You clicked ${p.c}, the capital of ${p.n}. ${q.c.c} is shown in green.`);
  }

  function featureDistance(f, ll) {
    let pts = f.pts;
    if ((f.t === 'river' || f.t === 'range') && pts.length > 1) {
      const dense = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]];
        const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4));
        for (let s = 0; s < steps; s++) dense.push([a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps]);
      }
      dense.push(pts[pts.length - 1]);
      pts = dense;
    }
    return Math.min(...pts.map(p => haversine(p, ll)));
  }
  function answerFeature(ll) {
    if (!game || game.answered) return;
    const q = current(), f = q.c;
    const dist = featureDistance(f, ll), km = Math.round(dist / 10) * 10;
    const ok = dist <= f.r;
    MapView.drawFeature(f, ok);
    MapView.drawClick(ll);
    if (f.t !== 'water' || !ok) MapView.zoomToBounds(MapView.featureBounds(f), 6, 0.7);
    resolve(ok, ok ? '' : `${km.toLocaleString('en-US')} km away`, f.n,
      ok ? (dist < 60 ? 'Right on it!' : `About ${km.toLocaleString('en-US')} km off — close enough.`) : `You were about ${km.toLocaleString('en-US')} km away. It’s shown on the map.`);
  }

  // ---------- country outlines ----------
  const OUTLINE_MAX = 100, OUTLINE_MIN = 40, OUTLINE_MS = 9000;
  function outlineGeo(c) {
    const polys = [];
    c.feats.forEach(f => {
      const g = f.geometry; if (!g) return;
      (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]).forEach(co => polys.push({ co, a: d3.geoArea({ type: 'Polygon', coordinates: co }) }));
    });
    const max = Math.max(...polys.map(p => p.a));
    return { type: 'MultiPolygon', coordinates: polys.filter(p => p.a >= max * 0.12).map(p => p.co) };
  }
  function outlineSvg(c, q = {}) {
    const geo = outlineGeo(c);
    const [lon, lat] = d3.geoCentroid(geo);
    const proj = d3.geoAzimuthalEqualArea().rotate([-lon, -lat]);
    if (q.angle != null) proj.angle(q.angle).reflectX(!!q.flip);
    proj.fitExtent([[14, 14], [286, 206]], geo);
    return `<svg viewBox="0 0 300 220" class="outline-svg" role="img" aria-label="Country outline"><path pathLength="1" d="${d3.geoPath(proj)(geo)}"/></svg>`;
  }
  function outlinePtsNow(q) {
    const t = Math.min(1, (Date.now() - q.revealStart) / OUTLINE_MS);
    return Math.round((OUTLINE_MAX - (OUTLINE_MAX - OUTLINE_MIN) * t) / 5) * 5;
  }
  function startOutlineReveal(q) {
    q.revealStart = Date.now();
    const frame = $('.outline-frame', els.custom);
    frame.style.setProperty('--reveal', OUTLINE_MS + 'ms');
    clearInterval(zoomTimer);
    zoomTimer = setInterval(() => {
      const el = $('#outlinePts');
      if (!el || game.answered) return clearInterval(zoomTimer);
      el.textContent = `Worth ${outlinePtsNow(q)} points`;
      if (Date.now() - q.revealStart >= OUTLINE_MS) clearInterval(zoomTimer);
    }, 250);
  }
  // After answering: show the whole shape and where it sits on the globe
  function finishOutline(q, ok) {
    clearInterval(zoomTimer);
    const frame = $('.outline-frame', els.custom);
    if (frame) frame.classList.add('done');
    if (q.reveal) {
      const pts = outlinePtsNow(q);
      if (ok) q.basePts = Math.max(20, pts - (game.hints || 0) * 20);
      const el = $('#outlinePts'); if (el) el.textContent = ok ? `Guessed at ${pts} points` : 'Here’s the whole shape';
      const tip = $('#outlineTip'); if (tip) tip.hidden = true;
    }
    const row = $('.outline-row', els.custom);
    if (row && !$('.mini-globe', row)) row.insertAdjacentHTML('beforeend', miniGlobe(q.c));
  }
  let MINI_LAND = null;
  function miniGlobe(c) {
    if (!c.feats.length || !window.topojson || !window.WORLD_TOPO) return '';
    if (!MINI_LAND) MINI_LAND = topojson.merge(WORLD_TOPO, WORLD_TOPO.objects.countries.geometries);
    const geo = { type: 'FeatureCollection', features: c.feats };
    const [lon, lat] = d3.geoCentroid(geo);
    const proj = d3.geoOrthographic().rotate([-lon, -Math.max(-60, Math.min(60, lat))]).fitExtent([[4, 4], [156, 156]], { type: 'Sphere' });
    const path = d3.geoPath(proj), xy = proj([lon, lat]);
    return `<figure class="mini-globe"><svg viewBox="0 0 160 160" role="img" aria-label="Where ${esc(c.n)} is">
        <path class="mg-sea" d="${path({ type: 'Sphere' })}"/><path class="mg-land" d="${path(MINI_LAND)}"/><path class="mg-hit" d="${path(geo)}"/>
        ${xy ? `<circle class="mg-ring" cx="${xy[0].toFixed(1)}" cy="${xy[1].toFixed(1)}" r="9"/>` : ''}</svg>
      <figcaption>${esc(c.n)} · ${esc(c.r)}</figcaption></figure>`;
  }


  // ---------- higher or lower ----------
  const hiloHearts = () => game.lives == null ? '' : `<p class="hilo-lives" aria-label="${game.lives} lives left">${'<i>♥</i>'.repeat(game.lives)}${'<i class="lost">♥</i>'.repeat(Math.max(0, game.maxLives - game.lives))}</p>`;
  function renderHilo(q) {
    const { a, c, metric } = q, M = HILO_STATS[metric];
    els.eyebrow.textContent = M.ask;
    els.text.textContent = '';
    els.custom.hidden = false;
    els.custom.innerHTML = `${hiloHearts()}<div class="hilo">
      <div class="hilo-card"><img src="${flagUrl(a)}" alt=""><b>${esc(a.n)}</b><span class="hilo-val">${M.show(a)}</span><small>${esc(M.unit(a))}</small></div>
      <div class="hilo-vs">vs</div>
      <div class="hilo-card mystery-card"><img src="${flagUrl(c)}" alt=""><b>${esc(c.n)}</b><span class="hilo-val" id="hiloB">?</span><small id="hiloUnit">${metric === 'north' ? 'capital: ?' : esc(M.unit(c))}</small></div>
    </div>`;
    const labels = [M.more(c.n), M.less(c.n)];
    renderOptions(q, { correct: M.v(c) > M.v(a) ? labels[0] : labels[1], options: labels });
  }
  function revealHilo(q) {
    const M = HILO_STATS[q.metric], el = $('#hiloB'), u = $('#hiloUnit');
    if (el) el.textContent = M.show(q.c);
    if (u) u.textContent = M.unit(q.c);
    const h = $('.hilo-lives'); if (h) h.outerHTML = hiloHearts();
  }
  function hiloExtra(q) {
    const { a, c, metric } = q, M = HILO_STATS[metric];
    const big = M.v(c) >= M.v(a) ? c : a, small = big === c ? a : c;
    const ratio = () => {
      const r = M.v(big) / M.v(small);
      return [r, r >= 1.95 ? `about ${r.toFixed(r >= 10 ? 0 : 1)} times` : `about ${Math.max(1, Math.round((r - 1) * 100))}%`];
    };
    if (metric === 'pop') { const [r, amt] = ratio(); return `${big.n} has ${amt} ${r >= 1.95 ? 'as many people as' : 'more people than'} ${small.n}.`; }
    if (metric === 'area') { const [r, amt] = ratio(); return `${big.n} is ${amt} ${r >= 1.95 ? 'the size of' : 'bigger than'} ${small.n}.`; }
    if (metric === 'dens') { const [r, amt] = ratio(); return `${big.n} is ${amt} ${r >= 1.95 ? 'as crowded as' : 'more crowded than'} ${small.n}.`; }
    if (metric === 'north') {
      const km = Math.round(Math.abs(c.cap[1] - a.cap[1]) * 111 / 10) * 10;
      return `${big.c} (${big.n}) lies about ${km.toLocaleString('en-US')} km further north than ${small.c} (${small.n}).`;
    }
    if (metric === 'nb') {
      const list = x => x.nb.length ? `${x.nb.length}: ${x.nb.slice(0, 8).map(n => n.n).join(', ')}${x.nb.length > 8 ? '…' : ''}` : 'none — no land borders';
      return `${c.n} neighbours ${list(c)}. ${a.n}: ${a.nb.length}.`;
    }
    return `${c.n}: ${c.langs.join(', ')}. ${a.n}: ${a.langs.join(', ')}.`;
  }


  // ---------- mystery country ----------
  function mysteryClues(c) {
    const cl = [`It’s in ${c.r}.`];
    cl.push(c.land ? 'It’s landlocked — no coastline at all.' : c.nb.length ? 'It has a coastline.' : 'It’s an island nation with no land borders.');
    if (c.pop) cl.push(c.pop < 1e6 ? 'Fewer than 1 million people live there.' : c.pop < 1e7 ? 'Between 1 and 10 million people live there.' : c.pop < 5e7 ? 'Between 10 and 50 million people live there.' : c.pop < 1e8 ? 'Between 50 and 100 million people live there.' : 'More than 100 million people live there.');
    cl.push(c.nb.length ? `It borders ${c.nb.length} ${c.nb.length === 1 ? 'country' : 'countries'}.` : `Its area is about ${fmtArea(Number(c.area.toPrecision(2)))}.`);
    cl.push(`Its capital starts with “${c.c[0]}” and has ${c.c.replace(/[^\p{L}]/gu, '').length} letters.`);
    if (c.langs.length) cl.push(`An official language is ${c.langs[0]}.`);
    if (c.cur.length) cl.push(`People pay with the ${c.cur[0]}.`);
    if (c.nb.length) cl.push(`One of its neighbours is ${pick(c.nb).n}.`);
    cl.push('FLAG');
    return cl;
  }
  function renderMystery(q) {
    q.clues = mysteryClues(q.c); q.shown = 1; q.guesses = [];
    els.eyebrow.textContent = 'Mystery country';
    els.text.textContent = 'Which country is it?';
    els.custom.hidden = false;
    drawClues(q);
  }
  const mysteryPoints = q => Math.max(100, 800 - 100 * (q.shown - 1));
  function drawClues(q) {
    els.custom.innerHTML = `<ol class="clues">${q.clues.slice(0, q.shown).map(t => t === 'FLAG'
      ? `<li class="clue-flag"><span>Its flag:</span><img src="${flagUrl(q.c)}" alt="Flag clue"></li>`
      : `<li>${esc(t)}</li>`).join('')}</ol>
      <p class="clue-meta">Clue ${q.shown} of ${q.clues.length}${game.answered ? '' : ` · worth ${mysteryPoints(q)} points`}${q.guesses.length ? ` · not ${q.guesses.map(esc).join(', not ')}` : ''}</p>`;
  }
  function mysteryNextClue(q) {
    if (q.shown >= q.clues.length) return false;
    q.shown++; drawClues(q);
    return true;
  }
  function mysteryGuess(q, v) {
    const guessed = findCountry(v);
    const ok = guessed === q.c || matchesAny(v, [q.c.n, ...q.c.names]);
    if (ok) {
      const used = q.shown;
      q.basePts = mysteryPoints(q);
      if (used === 1) Events.inc('mystery1');
      els.typeInput.classList.add('correct'); els.typeInput.disabled = true;
      resolve(true, v, q.c.n, `Guessed with ${used === 1 ? 'just one clue' : `${used} clues`}.`);
      q.shown = q.clues.length; drawClues(q);
      return;
    }
    q.guesses.push(guessed ? guessed.n : v);
    els.typeInput.value = '';
    shakeInput();
    if (!mysteryNextClue(q)) {
      els.typeInput.disabled = true;
      resolve(false, v, q.c.n);
    } else els.hintText.textContent = `Not ${guessed ? guessed.n : v} — here’s another clue.`;
  }

  function buttonsOnly() {
    els.typeForm.hidden = false;
    els.typeForm.classList.add('buttons-only');
    els.typeInput.disabled = true;
    els.hintText.textContent = '';
    els.hintText.classList.add('plain');
  }
  // ---------- Geo Millionaire ----------
  const ML_LADDER = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000];
  const ML_SAFE = [4, 9];   // after question 5 and 10 you keep that amount
  const mlSafe = i => { let v = 0; ML_SAFE.forEach(k => { if (i > k) v = ML_LADDER[k]; }); return v; };
  const ML_TIERS = [
    { from: 0, to: 55, types: ['capital', 'flag', 'country'], diff: 'easy' },
    { from: 35, to: 120, types: ['capital', 'flag', 'country', 'currency', 'language', 'neighbour'], diff: 'normal' },
    { from: 90, to: 999, types: ['capital', 'flag', 'currency', 'language', 'neighbour', 'outline', 'flagZoom'], diff: 'hard' }
  ];
  function mlQuestion(tier, used) {
    const famous = ACTIVE.filter(c => c.pop).sort((a, b) => b.pop - a.pop), T = ML_TIERS[tier];
    const pool = famous.slice(T.from, T.to).filter(c => !used.has(c));
    for (let t = 0; t < 60; t++) {
      const c = pick(pool), type = pick(T.types);
      if (!c || !TYPES[type].ok(c)) continue;
      if (type === 'neighbour' && !c.nb.some(isActive)) continue;
      used.add(c);
      return { c, type, mlDiff: T.diff, tier };
    }
    const c = pick(pool); used.add(c);
    return { c, type: 'capital', mlDiff: T.diff, tier };
  }
  function mlBuild() {
    const used = new Set(), qs = [];
    for (let i = 0; i < 15; i++) qs.push(mlQuestion(i < 5 ? 0 : i < 10 ? 1 : 2, used));
    mlUsed = used;
    return qs;
  }
  let mlUsed = new Set();
  function mlRender() {
    const bar = $('#mlBar');
    if (!game || game.mode !== 'millionaire') { bar.hidden = true; return; }
    game.ml = game.ml || { fifty: false, atlas: false, swap: false };
    const i = game.i, L = game.ml;
    bar.hidden = false;
    bar.innerHTML = `<div class="ml-ladder">${ML_LADDER.map((v, k) => `<span class="ml-step ${k < i || (k === i && game.answered && !game.mistakes.some(m => m.q === current())) ? 'won' : ''} ${k === i ? 'now' : ''} ${ML_SAFE.includes(k) ? 'safe' : ''}" title="Question ${k + 1}: ${v.toLocaleString('en-US')}">${k + 1}</span>`).join('')}</div>
      <div class="ml-info"><span>Question <b>${i + 1}</b> of 15 for <b>${ML_LADDER[i].toLocaleString('en-US')}</b></span><span class="muted">${i > 4 ? `Safe: ${mlSafe(i).toLocaleString('en-US')}` : 'Safe at question 5'}</span></div>
      <div class="ml-tools">
        <button class="ml-life" data-ml="fifty" ${L.fifty || game.answered ? 'disabled' : ''} title="Remove two wrong answers">50:50</button>
        <button class="ml-life" data-ml="atlas" ${L.atlas || game.answered ? 'disabled' : ''} title="Get a hint">Ask the Atlas</button>
        <button class="ml-life" data-ml="swap" ${L.swap || game.answered ? 'disabled' : ''} title="Get a different question">Swap</button>
        ${!game.answered && i > 0 ? `<button class="btn small ghost ml-walk" data-ml="walk">Walk away with ${ML_LADDER[i - 1].toLocaleString('en-US')}</button>` : ''}
      </div>`;
  }
  function mlAfter(ok) {
    mlRender();
    if (ok && game.i === 14) { els.next.textContent = 'See results →'; }
    if (ok) {
      const nextUp = ML_LADDER[game.i + 1];
      if (nextUp) els.feedback.insertAdjacentHTML('beforeend', `<span class="fact">You have <b>${game.score.toLocaleString('en-US')}</b>. Next question is for ${nextUp.toLocaleString('en-US')}${ML_SAFE.includes(game.i) ? ' — and that amount is now safe!' : '.'}</span>`);
    }
    clearTimeout(advanceTimer);   // no auto-advance: take a breath between rungs
  }
  $('#mlBar').addEventListener('click', e => {
    const b = e.target.closest('[data-ml]'); if (!b || !game || game.answered) return;
    const q = current(), act = b.dataset.ml;
    if (act === 'walk') {
      if (!confirm(`Walk away with ${ML_LADDER[game.i - 1].toLocaleString('en-US')} points?`)) return;
      game.score = ML_LADDER[game.i - 1]; game.walked = true; return finish();
    }
    game.ml[act] = true;
    if (act === 'fifty') {
      shuffle($$('.option', els.options).filter(o => !o.dataset.right)).slice(0, 2).forEach(o => { o.disabled = true; o.classList.add('gone'); });
    } else if (act === 'atlas') {
      const ans = q.correctLabel || q.c.n;
      els.feedback.className = 'feedback';
      els.feedback.innerHTML = `<span class="fact">🗺️ The Atlas says: the answer starts with <b>“${esc(ans[0])}”</b>${['capital', 'country', 'flag', 'outline', 'flagZoom'].includes(q.type) ? ` and it’s in <b>${esc(q.c.r)}</b>` : ''}.</span>`;
    } else if (act === 'swap') {
      game.questions[game.i] = mlQuestion(q.tier, mlUsed);
      renderQuestion();
    }
    mlRender();
  });

  // ---------- Estimate It ----------
  const ES_METRICS = {
    pop: { min: 1e4, max: 1.5e9, log: true, ok: c => !!c.pop, ask: c => `How many people live in ${c.n}?`, val: q => q.c.pop, fmt: v => fmtPop(v) + ' people' },
    area: { min: 0.4, max: 1.8e7, log: true, ok: c => !!c.area, ask: c => `How big is ${c.n}?`, val: q => q.c.area, fmt: v => fmtArea(v) },
    dist: { min: 30, max: 20000, log: true, ok: c => !!c.cap, ask: (c, q) => `How far is ${c.c} (${c.n}) from ${q.b.c} (${q.b.n})?`, val: q => haversine(q.c.cap, q.b.cap), fmt: v => `${Math.round(v).toLocaleString('en-US')} km`, note: 'in a straight line, capital to capital' },
    nb: { min: 0, max: 14, log: false, ok: c => !!c.nb, ask: c => `How many countries border ${c.n}?`, val: q => q.c.nb.length, fmt: v => `${Math.round(v)} ${Math.round(v) === 1 ? 'neighbour' : 'neighbours'}` }
  };
  const esTo = (M, x) => M.log ? Math.exp(Math.log(M.min) + (Math.log(M.max) - Math.log(M.min)) * x) : M.min + (M.max - M.min) * x;
  const esFrom = (M, v) => M.log ? (Math.log(Math.max(v, M.min)) - Math.log(M.min)) / (Math.log(M.max) - Math.log(M.min)) : (v - M.min) / (M.max - M.min);
  function esBuild() {
    const metrics = shuffle(['pop', 'area', 'dist', 'nb', pick(['pop', 'area', 'dist'])]), used = new Set();
    return metrics.map(metric => {
      const M = ES_METRICS[metric], pool = regionPool().filter(c => M.ok(c) && !used.has(c));
      const c = pick(pool.length ? pool : ACTIVE.filter(M.ok)); used.add(c);
      const q = { type: 'estimate', c, metric };
      if (metric === 'dist') { const far = ACTIVE.filter(x => x !== c && x.cap); q.b = pick(far); }
      if (metric === 'nb' && pick([0, 1, 1])) { const busy = regionPool().filter(x => x.nb.length >= 2 && !used.has(x)); if (busy.length) { q.c = pick(busy); used.add(q.c); } }
      return q;
    });
  }
  function renderEstimate(q) {
    const M = ES_METRICS[q.metric], start = q.metric === 'nb' ? 0.2 : 0.5;
    els.eyebrow.textContent = 'Estimate it';
    els.text.textContent = M.ask(q.c, q);
    els.custom.hidden = false;
    els.custom.innerHTML = `<div class="es">
      <div class="es-flags"><img src="${flagUrl(q.c)}" alt="">${q.b ? `<span>→</span><img src="${flagUrl(q.b)}" alt="">` : ''}${M.note ? `<small class="muted">${M.note}</small>` : ''}</div>
      <output class="es-val" id="esVal"></output>
      <div class="es-track"><input type="range" id="esRange" min="0" max="1000" step="1" value="${Math.round(start * 1000)}" aria-label="Your estimate"><i class="es-actual" id="esActual" hidden></i></div>
      <div class="es-scale"><span>${esc(q.metric === 'area' ? '< 1 km²' : M.fmt(M.min))}</span><span>${esc(M.fmt(M.max))}</span></div>
      <div class="es-fine"><button class="btn small ghost" data-es="-1" aria-label="A bit less">−</button><button class="btn primary" id="esLock">Lock it in</button><button class="btn small ghost" data-es="1" aria-label="A bit more">+</button></div>
    </div>`;
    const range = $('#esRange'), show = () => { $('#esVal').textContent = M.fmt(esGuess(q)); };
    range.oninput = show; show();
    range.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); esLock(q); } };
    $$('[data-es]', els.custom).forEach(b => b.onclick = () => {
      const step = q.metric === 'nb' ? 1000 / 14 : 6;
      range.value = Math.max(0, Math.min(1000, +range.value + step * +b.dataset.es)); show();
    });
    $('#esLock').onclick = () => esLock(q);
    if (!COARSE) range.focus();
  }
  function esGuess(q) {
    const M = ES_METRICS[q.metric], v = esTo(M, +$('#esRange').value / 1000);
    if (q.metric === 'nb') return Math.round(v);
    const mag = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1))) - 1);   // two significant digits
    return v < 1 ? Math.round(v * 10) / 10 : Math.round(v / mag) * mag;
  }
  function esLock(q) {
    if (!game || game.answered || current() !== q) return;
    const M = ES_METRICS[q.metric], guess = esGuess(q), actual = M.val(q);
    let pts, ok, off;
    if (q.metric === 'nb') { const d = Math.abs(guess - actual); pts = [100, 60, 30][d] || 0; ok = d === 0; off = d === 0 ? 'spot on' : `off by ${d}`; }
    else {
      const err = Math.abs(Math.log(Math.max(guess, 0.01) / actual));
      pts = Math.round(100 * Math.exp(-2.2 * err)); ok = err <= Math.log(1.25);
      const pct = Math.round((Math.max(guess, actual) / Math.min(guess, actual) - 1) * 100);
      const ratio = Math.max(guess, actual) / Math.max(Math.min(guess, actual), 0.01);
      const how = ratio >= 2 ? `about ${ratio >= 10 ? Math.round(ratio).toLocaleString('en-US') : ratio.toFixed(1)}×` : `${pct}%`;
      off = pct <= 2 ? 'spot on' : `${how} too ${guess > actual ? 'high' : 'low'}`;
    }
    $('#esRange').disabled = true; $('#esLock').disabled = true;
    $$('[data-es]', els.custom).forEach(b => { b.disabled = true; });
    const mark = $('#esActual'); mark.hidden = false; mark.style.left = `${Math.max(0, Math.min(1, esFrom(M, actual))) * 100}%`;
    $('#esVal').innerHTML = `${esc(M.fmt(guess))} <small>· actual <b>${esc(M.fmt(actual))}</b></small>`;
    if (ok) q.basePts = Math.max(10, pts);
    else { q.partialPts = pts; q.wrongHtml = `<span class="verdict">${pts >= 40 ? 'Close-ish!' : 'Way off.'}</span>`; }
    resolve(ok, M.fmt(guess), M.fmt(actual), `You were ${off}. The answer is ${M.fmt(actual)}.`);
  }

  // ---------- Country Wordle ----------
  const WD_TRIES = 6;
  const wdLetters = n => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
  const WD_KEYS = ['QWERTYUIOP', 'ASDFGHJKL', '>ZXCVBNM<'];
  function renderWordle(q) {
    const target = wdLetters(q.c.n);
    if (!q.rows) {
      q.rows = []; q.cur = ''; q.hintsUsed = 0; q.len = target.length; q.target = target;
      q.valid = new Map();
      COUNTRIES.forEach(c => [c.n, ...c.names].forEach(n => { const w = wdLetters(n); if (w.length === q.len && !q.valid.has(w)) q.valid.set(w, c); }));
      // the name's shape: letters, with gaps where spaces or hyphens are
      let i = 0; q.shape = [...q.c.n.normalize('NFD').replace(/[̀-ͯ]/g, '')].map(ch => /[a-z]/i.test(ch) ? i++ : -1).filter((v, k, a) => v >= 0 || (k > 0 && a[k - 1] >= 0));
    }
    els.eyebrow.textContent = `Guess the country — ${q.len} letters${q.shape.includes(-1) ? `, ${q.shape.filter(v => v < 0).length + 1} words` : ''}`;
    els.text.textContent = '';
    els.custom.hidden = false;
    els.hintBtn.textContent = 'Hint';
    els.skipBtn.textContent = 'Give up';
    buttonsOnly();
    drawWordle(q);
  }
  function wdScore(guess, target) {
    const res = Array(guess.length).fill('no'), left = {};
    [...target].forEach((ch, i) => { if (guess[i] === ch) res[i] = 'hit'; else left[ch] = (left[ch] || 0) + 1; });
    [...guess].forEach((ch, i) => { if (res[i] !== 'hit' && left[ch]) { res[i] = 'near'; left[ch]--; } });
    return res;
  }
  function drawWordle(q, shakeRow) {
    const rank = { hit: 3, near: 2, no: 1 }, keyState = {};
    q.rows.forEach(r => [...r.guess].forEach((ch, i) => { if (!keyState[ch] || rank[r.res[i]] > rank[keyState[ch]]) keyState[ch] = r.res[i]; }));
    const row = (letters, res, cls = '') => `<div class="wd-row ${cls}">${q.shape.map(k => k < 0 ? '<span class="wd-gap"></span>'
      : `<span class="wd-cell ${res ? 'wd-' + res[k] : letters[k] ? 'filled' : ''}" ${res ? `style="--d:${k * 70}ms"` : ''}>${letters[k] || ''}</span>`).join('')}</div>`;
    const rows = [];
    for (let i = 0; i < WD_TRIES; i++) {
      if (i < q.rows.length) rows.push(row(q.rows[i].guess, q.rows[i].res, i === q.animRow ? 'done reveal' : 'done'));
      else if (i === q.rows.length && !game.answered) rows.push(row(q.cur, null, shakeRow ? 'shake current' : 'current'));
      else rows.push(row('', null));
    }
    const kb = WD_KEYS.map(line => `<div class="wd-krow">${[...line].map(k => k === '>' ? '<button class="wd-key wide" data-k="Enter">Enter</button>'
      : k === '<' ? '<button class="wd-key wide" data-k="Backspace" aria-label="Delete">⌫</button>'
        : `<button class="wd-key ${keyState[k] ? 'wd-' + keyState[k] : ''}" data-k="${k}">${k}</button>`).join('')}</div>`).join('');
    els.custom.innerHTML = `<div class="wd" style="--len:${q.shape.length}">${q.flagShown ? `<img class="wd-flag" src="${flagUrl(q.c)}" alt="The flag of the secret country">` : ''}
      <div class="wd-board">${rows.join('')}</div>${game.answered ? '' : `<div class="wd-kb">${kb}</div>`}</div>`;
    q.animRow = -1;   // only the newest guess flips over
    els.custom.onclick = e => { const b = e.target.closest('[data-k]'); if (b) wdKey(q, b.dataset.k); };
  }
  function wdKey(q, k) {
    if (!game || game.answered || current() !== q) return;
    if (k === 'Backspace') { q.cur = q.cur.slice(0, -1); return drawWordle(q); }
    if (k === 'Enter') return wdSubmit(q);
    if (/^[a-z]$/i.test(k) && q.cur.length < q.len) { q.cur += k.toUpperCase(); drawWordle(q); }
  }
  function wdSubmit(q) {
    if (q.cur.length < q.len) { els.hintText.textContent = `Not enough letters — the name has ${q.len}.`; return drawWordle(q, true); }
    const c = q.valid.get(q.cur);
    if (!c) { els.hintText.textContent = `That’s not a country with ${q.len} letters.`; return drawWordle(q, true); }
    if (q.rows.some(r => r.guess === q.cur)) { els.hintText.textContent = 'You already tried that one.'; return drawWordle(q, true); }
    q.rows.push({ guess: q.cur, res: wdScore(q.cur, q.target), c });
    q.animRow = q.rows.length - 1;
    q.cur = '';
    const won = q.rows[q.rows.length - 1].guess === q.target;
    els.hintText.innerHTML = won ? '' : `${esc(c.n)} — ${WD_TRIES - q.rows.length} ${WD_TRIES - q.rows.length === 1 ? 'try' : 'tries'} left.${q.hintLines ? '<br>' + q.hintLines.join('<br>') : ''}`;
    drawWordle(q);
    if (won) return wdEnd(q, true);
    if (q.rows.length >= WD_TRIES) return wdEnd(q, false);
  }
  function wdHint(q) {
    const steps = [
      () => `It’s in <b>${esc(q.c.r)}</b>.`,
      () => { q.flagShown = true; return 'Here’s its flag.'; },
      () => `It starts with <b>${q.target[0]}</b>.`
    ];
    q.hintLines = q.hintLines || [];
    if (q.hintLines.length >= steps.length) { toast('No more hints for this one.'); return; }
    q.hintLines.push(steps[q.hintLines.length]());
    q.hintsUsed = q.hintLines.length; game.hints = q.hintsUsed;
    els.hintText.innerHTML = q.hintLines.join('<br>');
    drawWordle(q);
  }
  function wdEnd(q, ok) {
    const n = q.rows.length;
    if (ok) q.basePts = Math.max(10, [100, 90, 80, 65, 50, 35][n - 1] - q.hintsUsed * 15);
    els.typeForm.classList.add('answered');
    q.flagShown = true;
    q.cur = '';
    setTimeout(() => { if (current() === q) drawWordle(q); }, 0);
    resolve(ok, n ? q.rows[n - 1].c.n : '', q.c.n, ok ? `Got it in ${n === 1 ? 'one — wow!' : `${n} tries.`}` : '');
  }

  // ---------- Country Connections ----------
  const CN_COLOURS = ['yellow', 'green', 'blue', 'purple'];
  function cnCategories() {
    const pool = ACTIVE, cats = [
      { key: 'land', fam: 'geo', label: 'Landlocked', test: c => c.land, d: 1 },
      { key: 'island', fam: 'geo', label: 'Island nations with no land borders', test: c => !c.land && c.nb.length === 0, d: 2 },
      { key: 'euro', fam: 'cur', label: 'Use the euro', test: c => c.cur.includes('Euro'), d: 1 },
      { key: 'cfa', fam: 'cur', label: 'Use a CFA franc', test: c => c.cur.some(x => /CFA franc/.test(x)), d: 3 },
      { key: 'usd', fam: 'cur', label: 'Use the US dollar', test: c => c.cur.includes('United States dollar'), d: 3 },
      { key: 'xcd', fam: 'cur', label: 'Use the Eastern Caribbean dollar', test: c => c.cur.includes('Eastern Caribbean dollar'), d: 4 },
      ...['Spanish', 'French', 'Arabic', 'Portuguese', 'German', 'Russian', 'English'].map(L => ({ key: 'l' + L, fam: 'lang', label: `${L} is an official language`, test: c => c.langs.includes(L), d: L === 'English' || L === 'Russian' ? 3 : 2 })),
      { key: 'big', fam: 'size', label: 'More than 100 million people', test: c => c.pop > 1e8, d: 2 },
      { key: 'tiny', fam: 'size', label: 'Smaller than 1,000 km²', test: c => c.area && c.area < 1000, d: 3 },
      { key: 'south', fam: 'geo2', label: 'Capital in the Southern Hemisphere', test: c => c.cap && c.cap[1] < 0, d: 3 },
      { key: 'stan', fam: 'name', label: 'Name ends in “-stan”', test: c => /stan$/i.test(c.n), d: 1 },
      { key: 'capname', fam: 'name', label: 'Capital is named after the country', test: c => c.c && norm(c.c).length > 3 && (norm(c.c).includes(norm(c.n)) || norm(c.n).includes(norm(c.c))), d: 4 }
    ];
    const letters = {};
    pool.forEach(c => { const l = norm(c.n)[0]; letters[l] = (letters[l] || 0) + 1; });
    Object.entries(letters).filter(([, n]) => n >= 6).forEach(([l]) => cats.push({ key: 's' + l, fam: 'name', label: `Name starts with “${l.toUpperCase()}”`, test: c => norm(c.n)[0] === l, d: 4 }));
    pool.filter(h => h.nb.filter(isActive).length >= 5).forEach(h => cats.push({ key: 'b' + h.a2, fam: 'border', label: `Border ${h.n}`, test: c => h.nb.includes(c), d: 2 }));
    return cats.filter(k => pool.filter(k.test).length >= 4);
  }
  function makeConnections() {
    const cats = cnCategories();
    for (let attempt = 0; attempt < 400; attempt++) {
      const chosen = [], fams = new Set();
      for (const k of shuffle(cats)) {
        if (chosen.length === 4) break;
        if (fams.has(k.fam)) continue;
        chosen.push(k); fams.add(k.fam);
      }
      if (chosen.length < 4) continue;
      // every country may fit only its own group, so there is exactly one solution
      const groups = chosen.map(k => shuffle(ACTIVE.filter(c => k.test(c) && chosen.every(o => o === k || !o.test(c)))).slice(0, 4));
      if (!groups.every(g => g.length === 4)) continue;
      const sets = chosen.map((k, i) => ({ k, members: groups[i] })).sort((a, b) => a.k.d - b.k.d);
      sets.forEach((g, i) => { g.colour = CN_COLOURS[i]; });
      return { type: 'connections', c: sets[0].members[0], sets, tiles: shuffle(groups.flat()), solved: [], mistakes: 0, sel: [], guesses: [], hintsUsed: 0 };
    }
    return null;
  }
  function renderConnections(q) {
    els.eyebrow.textContent = 'Find the four groups of four';
    els.text.textContent = '';
    els.custom.hidden = false;
    els.hintBtn.textContent = 'Hint';
    els.skipBtn.textContent = 'Give up';
    buttonsOnly();
    drawConnections(q);
  }
  function drawConnections(q, shakeIt) {
    const solved = q.solved.map(g => `<div class="cn-row cn-${g.colour}"><b>${esc(g.k.label)}</b><span>${g.members.map(c => esc(c.n)).join(' · ')}</span></div>`).join('');
    const left = q.tiles.filter(c => !q.solved.some(g => g.members.includes(c)));
    const done = q.solved.length === 4 || q.mistakes >= 4;
    els.custom.innerHTML = `<div class="cn">${solved}
      <div class="cn-grid ${shakeIt ? 'shake' : ''}">${left.map(c => `<button class="cn-tile ${q.sel.includes(c) ? 'on' : ''}" data-a2="${c.a2}" ${done ? 'disabled' : ''}><img src="${flagUrl(c)}" alt=""><span>${esc(c.n)}</span></button>`).join('')}</div>
      ${done ? '' : `<div class="cn-bar"><span class="cn-lives">Mistakes left ${'<i></i>'.repeat(4 - q.mistakes)}${'<i class="lost"></i>'.repeat(q.mistakes)}</span>
        <div class="cn-btns"><button class="btn small ghost" data-cn="shuffle">Shuffle</button><button class="btn small ghost" data-cn="clear" ${q.sel.length ? '' : 'disabled'}>Deselect</button>
        <button class="btn small primary" data-cn="submit" ${q.sel.length === 4 ? '' : 'disabled'}>Submit</button></div></div>`}</div>`;
    els.custom.onclick = e => {
      if (game.answered) return;
      const t = e.target.closest('.cn-tile'), b = e.target.closest('[data-cn]');
      if (t) {
        const c = BY_A2.get(t.dataset.a2);
        q.sel = q.sel.includes(c) ? q.sel.filter(x => x !== c) : q.sel.length < 4 ? [...q.sel, c] : q.sel;
        t.classList.toggle('on', q.sel.includes(c));   // update in place so the flags don't reload
        const sub = $('[data-cn="submit"]', els.custom), clr = $('[data-cn="clear"]', els.custom);
        if (sub) sub.disabled = q.sel.length !== 4;
        if (clr) clr.disabled = !q.sel.length;
        return;
      }
      if (!b) return;
      if (b.dataset.cn === 'shuffle') { q.tiles = shuffle(q.tiles); drawConnections(q); }
      if (b.dataset.cn === 'clear') { q.sel = []; drawConnections(q); }
      if (b.dataset.cn === 'submit') cnSubmit(q);
    };
  }
  function cnSubmit(q) {
    if (q.sel.length !== 4) return;
    const key = q.sel.map(c => c.a2).sort().join();
    if (q.guesses.includes(key)) { els.hintText.textContent = 'You already tried that combination.'; return; }
    q.guesses.push(key);
    const hit = q.sets.find(g => !q.solved.includes(g) && q.sel.every(c => g.members.includes(c)));
    if (hit) {
      q.solved.push(hit); q.sel = [];
      Sound.play('good');
      els.hintText.textContent = q.solved.length < 4 ? `✓ ${hit.k.label}` : '';
      if (q.solved.length === 4) { drawConnections(q); return cnEnd(q, false); }
      drawConnections(q); return;
    }
    q.mistakes++;
    const oneAway = q.sets.some(g => !q.solved.includes(g) && q.sel.filter(c => g.members.includes(c)).length === 3);
    els.hintText.textContent = oneAway ? 'One away!' : 'Not a group.';
    Sound.play('bad');
    if (q.mistakes >= 4) { drawConnections(q); return cnEnd(q, true); }
    drawConnections(q, true);
  }
  function cnHint(q) {
    const g = q.sets.find(x => !q.solved.includes(x) && !x.hinted);
    if (!g) { toast('No more hints.'); return; }
    g.hinted = true; q.hintsUsed++;
    els.hintText.innerHTML = `One group is: <b>${esc(g.k.label)}</b>`;
  }
  function cnEnd(q, failed) {
    const found = q.solved.length;
    q.sets.filter(g => !q.solved.includes(g)).forEach(g => q.solved.push(g));   // reveal the rest
    q.sel = [];
    drawConnections(q);
    const ok = !failed && found === 4;
    q.basePts = Math.max(20, 100 - q.mistakes * 10 - q.hintsUsed * 15);
    q.partialPts = ok ? 0 : found * 15;
    q.wrongHtml = `<span class="verdict">${found ? `You found ${found} of 4 groups.` : 'No groups this time.'}</span>The answers are shown above.`;
    if (ok && q.mistakes === 0) Events.inc('cnPerfect');
    els.typeForm.classList.add('answered');
    resolve(ok, '', 'all four groups', ok ? `Solved with ${q.mistakes} ${q.mistakes === 1 ? 'mistake' : 'mistakes'}.` : '');
  }

  // ---------- Rank It ----------
  const RANK_METRICS = {
    pop: { top: 'Most people', bottom: 'Fewest people', ok: c => !!c.pop, v: c => c.pop, show: c => `~${fmtPop(c.pop)}`, gap: (a, b) => a / b >= 1.15 },
    area: { top: 'Biggest', bottom: 'Smallest', ok: c => !!c.area, v: c => c.area, show: c => fmtArea(c.area), gap: (a, b) => a / b >= 1.15 },
    north: { top: 'Furthest north', bottom: 'Furthest south', ok: c => !!c.cap, v: c => c.cap[1], show: c => `${c.c}: ${latTxt(c.cap[1])}`, gap: (a, b) => a - b >= 1.5, note: 'by capital city' },
    east: { top: 'Furthest east', bottom: 'Furthest west', ok: c => !!c.cap, v: c => c.cap[0], show: c => `${c.c}: ${Math.abs(c.cap[0]).toFixed(1)}°${c.cap[0] >= 0 ? 'E' : 'W'}`, gap: (a, b) => a - b >= 2, note: 'by capital city' },
    dens: { top: 'Most crowded', bottom: 'Least crowded', ok: c => !!(c.pop && c.area), v: c => c.pop / c.area, show: c => `~${Math.round(c.pop / c.area).toLocaleString('en-US')} per km²`, gap: (a, b) => a / b >= 1.2 }
  };
  function makeRank() {
    const metric = pick(Object.keys(RANK_METRICS)), M = RANK_METRICS[metric];
    let pool = regionPool().filter(M.ok);
    if (metric === 'east' && settings.region === 'All') pool = pool.filter(c => c.r === pick(TOUR_REGIONS)) ;
    if (pool.length < 5) pool = ACTIVE.filter(M.ok);
    for (let t = 0; t < 200; t++) {
      const five = shuffle(pool).slice(0, 5).sort((a, b) => M.v(b) - M.v(a));
      if (five.length < 5) return null;
      if (five.every((c, i) => i === 0 || M.gap(M.v(five[i - 1]), M.v(c)))) {
        let order = shuffle(five);
        if (order.every((c, i) => c === five[i])) order = order.reverse();
        return { type: 'rank', c: five[0], metric, answer: five, order, key: metric + five.map(c => c.a2).join('') };
      }
    }
    return null;
  }
  function renderRank(q) {
    const M = RANK_METRICS[q.metric];
    els.eyebrow.textContent = `Put them in order${M.note ? ` (${M.note})` : ''}`;
    els.text.textContent = '';
    els.custom.hidden = false;
    els.hintBtn.textContent = 'Hint';
    els.skipBtn.textContent = 'Check order';
    els.skipBtn.classList.add('primary');
    buttonsOnly();
    drawRank(q);
  }
  function drawRank(q) {
    const M = RANK_METRICS[q.metric], checked = !!q.checked;
    els.custom.innerHTML = `<div class="rk"><p class="rk-end">▲ ${M.top}</p><ol class="rk-list">${q.order.map((c, i) => {
      const right = checked && q.answer[i] === c;
      return `<li class="rk-item ${checked ? (right ? 'right' : 'wrong') : ''} ${q.locked && q.locked.includes(c) ? 'locked' : ''}" data-a2="${c.a2}">
        <span class="rk-grip" aria-hidden="true">⋮⋮</span><span class="rk-n">${i + 1}</span><img src="${flagUrl(c)}" alt=""><b>${esc(c.n)}</b>
        ${checked ? `<span class="rk-val">${esc(M.show(c))}${right ? '' : ` <em>→ ${q.answer.indexOf(c) + 1}</em>`}</span>`
          : `<span class="rk-move"><button class="rk-btn" data-mv="-1" aria-label="Move ${esc(c.n)} up" ${i === 0 ? 'disabled' : ''}>▲</button><button class="rk-btn" data-mv="1" aria-label="Move ${esc(c.n)} down" ${i === 4 ? 'disabled' : ''}>▼</button></span>`}</li>`;
    }).join('')}</ol><p class="rk-end">▼ ${M.bottom}</p></div>`;
    if (checked) return;
    const list = $('.rk-list', els.custom);
    list.onclick = e => {
      const b = e.target.closest('[data-mv]'); if (!b) return;
      const c = BY_A2.get(b.closest('.rk-item').dataset.a2), i = q.order.indexOf(c), j = i + Number(b.dataset.mv);
      if (j < 0 || j > 4) return;
      [q.order[i], q.order[j]] = [q.order[j], q.order[i]]; drawRank(q);
    };
    // drag to reorder
    list.onpointerdown = e => {
      const item = e.target.closest('.rk-item');
      if (!item || e.target.closest('button')) return;
      e.preventDefault();
      item.setPointerCapture(e.pointerId);
      const items = $$('.rk-item', list), rects = items.map(el => el.getBoundingClientRect()), h = rects[1].top - rects[0].top;
      const from = items.indexOf(item), y0 = e.clientY;
      let to = from;
      item.classList.add('dragging');
      const move = ev => {
        const dy = ev.clientY - y0;
        item.style.transform = `translateY(${dy}px)`;
        to = Math.max(0, Math.min(4, from + Math.round(dy / h)));
        items.forEach((el, k) => { if (el === item) return; const shift = from < to && k > from && k <= to ? -h : from > to && k < from && k >= to ? h : 0; el.style.transform = shift ? `translateY(${shift}px)` : ''; });
      };
      const up = () => {
        item.removeEventListener('pointermove', move); item.removeEventListener('pointerup', up); item.removeEventListener('pointercancel', up);
        const [c] = q.order.splice(from, 1); q.order.splice(to, 0, c); drawRank(q);
      };
      item.addEventListener('pointermove', move); item.addEventListener('pointerup', up); item.addEventListener('pointercancel', up);
    };
  }
  function rankHint(q) {
    q.locked = q.locked || [];
    const wrong = q.answer.find((c, i) => q.order[i] !== c && !q.locked.includes(c));
    if (!wrong) { toast('Everything is already in place — check it!'); return; }
    const i = q.answer.indexOf(wrong), j = q.order.indexOf(wrong);
    [q.order[i], q.order[j]] = [q.order[j], q.order[i]];
    q.locked.push(wrong); game.hints = q.locked.length;
    els.hintText.innerHTML = `<b>${esc(wrong.n)}</b> is number ${i + 1}.`;
    drawRank(q);
  }
  function rankCheck(q) {
    if (q.checked) return;
    q.checked = true;
    els.skipBtn.classList.remove('primary');
    const right = q.answer.filter((c, i) => q.order[i] === c).length, ok = right === 5;
    drawRank(q);
    q.basePts = Math.max(20, 100 - (q.locked ? q.locked.length : 0) * 20);
    q.partialPts = ok ? 0 : right * 12;
    els.typeForm.classList.add('answered');
    q.wrongHtml = `<span class="verdict">${right} of 5 in the right place.</span>The right spot is shown next to each one.`;
    resolve(ok, '', 'the right order', ok ? 'Perfect order!' : '');
  }

  // ---------- hot & cold ----------
  const HC_TRIES = 6;
  const hcPoint = c => c.ll ? [c.ll[1], c.ll[0]] : d3.geoCentroid({ type: 'FeatureCollection', features: c.feats });
  const HC_HEAT = [[300, 'Burning hot', 6], [1000, 'Hot', 5], [2000, 'Warm', 4], [4000, 'Mild', 3], [7500, 'Cool', 2], [Infinity, 'Freezing', 1]];
  const hcHeat = km => HC_HEAT.find(h => km <= h[0]);
  function hcBearing([lo1, la1], [lo2, la2]) {
    const y = Math.sin(toRad(lo2 - lo1)) * Math.cos(toRad(la2));
    const x = Math.cos(toRad(la1)) * Math.sin(toRad(la2)) - Math.sin(toRad(la1)) * Math.cos(toRad(la2)) * Math.cos(toRad(lo2 - lo1));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  const HC_DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  function renderHotCold(q) {
    q.guesses = q.guesses || []; q.hintLines = q.hintLines || [];
    els.eyebrow.textContent = `Find the secret country${settings.region === 'All' ? '' : ` in ${settings.region}`}`;
    els.text.textContent = '';
    els.hintText.classList.add('plain');
    if (!$('#hcList')) document.body.insertAdjacentHTML('beforeend', `<datalist id="hcList">${COUNTRIES.map(c => `<option value="${esc(c.n)}">`).join('')}</datalist>`);
    drawHotCold(q);
  }
  function drawHotCold(q) {
    const rows = q.guesses.map(g => {
      const h = hcHeat(g.km);
      const arrow = g.km === 0 ? '<span class="hc-arrow done">✓</span>'
        : `<span class="hc-arrow" style="--b:${g.bearing.toFixed(0)}deg" title="Go ${HC_DIRS[Math.round(g.bearing / 45) % 8]}"><svg viewBox="0 0 24 24"><path d="M12 3l6 9h-4v9h-4v-9H6z"/></svg></span>`;
      return `<li class="hc-row heat-${g.km === 0 ? 'win' : h[2]}"><img src="${flagUrl(g.c)}" alt=""><b>${esc(g.c.n)}</b>
        <span class="hc-km">${g.km === 0 ? 'Found!' : `${g.km.toLocaleString('en-US')} km`}</span>${arrow}<span class="hc-heat">${g.km === 0 ? '🎯' : h[1]}</span></li>`;
    });
    for (let i = q.guesses.length; i < HC_TRIES; i++) rows.push(`<li class="hc-row empty"><span>${i + 1}</span></li>`);
    els.custom.hidden = false;
    els.custom.innerHTML = `<ol class="hc-list">${rows.join('')}</ol>`;
    els.hintText.innerHTML = q.hintLines.join('<br>');
  }
  function hotColdGuess(q, guessed, raw) {
    if (!game || game.answered || current() !== q) return;
    if (!guessed) { els.hintText.textContent = `“${raw}” isn’t a country I know — try another.`; shakeInput(); return; }
    els.typeInput.value = '';
    els.typeInput.classList.remove('wrong');
    if (q.guesses.some(g => g.c === guessed)) { els.hintText.textContent = `You already tried ${guessed.n}.`; shakeInput(); return; }
    const a = hcPoint(guessed), b = hcPoint(q.c);
    const km = guessed === q.c ? 0 : Math.max(10, Math.round(haversine(a, b) / 10) * 10);
    q.guesses.push({ c: guessed, km, bearing: hcBearing(a, b) });
    if (guessed !== q.c) MapView.mark(guessed, 'hc-' + hcHeat(km)[2]);
    drawHotCold(q);
    if (guessed === q.c) return hotColdEnd(q, true);
    if (q.guesses.length >= HC_TRIES) { els.typeInput.disabled = true; return hotColdEnd(q, false); }
    const best = Math.min(...q.guesses.map(g => g.km));
    els.hintText.innerHTML = `${q.guesses.length === 1 ? '' : km <= best && q.guesses.length > 1 ? '<b>Warmer!</b> ' : '<b>Colder.</b> '}Head <b>${HC_DIRS[Math.round(q.guesses[q.guesses.length - 1].bearing / 45) % 8]}</b>. ${HC_TRIES - q.guesses.length} ${HC_TRIES - q.guesses.length === 1 ? 'guess' : 'guesses'} left.${q.hintLines.length ? '<br>' + q.hintLines.join('<br>') : ''}`;
    if (!COARSE) els.typeInput.focus();
  }
  function hotColdHint(q) {
    const c = q.c, steps = [
      `It’s in <b>${esc(c.r)}</b>.`,
      `It starts with <b>“${esc(c.n[0])}”</b>.`,
      c.c ? `Its capital is <b>${esc(c.c)}</b>.` : `It has ${c.nb.length} neighbours.`
    ];
    if (q.hintLines.length >= steps.length) { toast('No more hints for this one.'); return; }
    q.hintLines.push(steps[q.hintLines.length]);
    game.hints = q.hintLines.length;
    els.hintText.innerHTML = q.hintLines.join('<br>');
    if (!COARSE) els.typeInput.focus();
  }
  function hotColdEnd(q, ok) {
    const n = q.guesses.length;
    if (ok) q.basePts = Math.max(10, [100, 90, 80, 65, 50, 35][n - 1] - q.hintLines.length * 15);
    els.typeInput.disabled = true;
    els.typeInput.classList.add(ok ? 'correct' : 'wrong');
    MapView.mark(q.c, ok ? 'correct' : 'target');
    const shown = [...q.guesses.map(g => g.c), q.c].filter(onMap);
    if (shown.length) MapView.zoomToBounds(MapView.unionBounds(shown), 5, 0.8);
    if (ok && n === 1) Events.inc('hotcold1');
    resolve(ok, q.guesses.length ? q.guesses[q.guesses.length - 1].c.n : '', q.c.n,
      ok ? `Found in ${n === 1 ? 'one guess — amazing!' : `${n} guesses.`}` : `It was ${q.c.n}${q.c.c ? `, capital ${q.c.c}` : ''}.`);
  }

  // ---------- border chain ----------
  function renderChainStart(q) {
    q.chain = [q.c]; q.wrong = 0;
    els.eyebrow.textContent = 'Border chain';
    els.text.textContent = '';
    els.custom.hidden = false;
    drawChain(q);
    MapView.mark(q.c, 'target');
    MapView.mark(q.end, 'selected');
    MapView.zoomToBounds(MapView.unionBounds(q.path), 6, 0.8);
    MapView.onClick = c => chainTry(c);
  }
  function drawChain(q) {
    const opt = q.path.length - 1;
    els.custom.innerHTML = `<div class="chain">
      <div class="chain-goal"><span class="chip-c start">${esc(q.c.n)}</span><span class="chain-arrow">to</span><span class="chip-c end">${esc(q.end.n)}</span></div>
      <p class="clue-meta">Shortest route: ${opt} step${opt === 1 ? '' : 's'}. Type or click neighbouring countries.</p>
      <div class="chain-steps">${q.chain.map((c, i) => `<span class="chip-c ${i === 0 ? 'start' : c === q.end ? 'end' : ''}">${esc(c.n)}</span>`).join('<span class="chain-arrow">→</span>')}</div>
    </div>`;
  }
  function chainTry(c) {
    if (!game || game.answered) return;
    const q = current(), cur = q.chain[q.chain.length - 1];
    const msg = t => { els.hintText.textContent = t; };
    if (!c) { msg('That isn’t a country we know.'); shakeInput(); return; }
    if (q.chain.includes(c)) { msg(`${c.n} is already in your route.`); shakeInput(); return; }
    if (!cur.nb.includes(c) || !isActive(c)) { q.wrong++; msg(`${c.n} doesn’t border ${cur.n}.`); shakeInput(); return; }
    q.chain.push(c);
    els.typeInput.value = ''; msg('');
    MapView.mark(c, c === q.end ? 'correct' : 'hint');
    drawChain(q);
    if (c === q.end) {
      const used = q.chain.length - 1, opt = q.path.length - 1;
      const perfect = used === opt && !game.hints;
      q.basePts = Math.max(30, Math.round(100 * opt / used) - game.hints * 20 - q.wrong * 5);
      if (perfect) Events.inc('chainPerfect');
      const best = q.path.map(x => x.n).join(' → ');
      els.typeInput.disabled = true;
      resolve(true, '', best, used === opt ? 'Shortest possible route!' : `Your route took ${used} steps — the shortest is ${opt}: ${best}.`);
    } else {
      els.typeInput.placeholder = `Type a country that borders ${c.n}…`;
    }
  }
  function chainHint(q) {
    const cur = q.chain[q.chain.length - 1];
    const p = shortestPath(cur, q.end);
    if (!p || p.length < 2) return;
    game.hints++;
    els.hintText.textContent = `Try going through ${p[1].n}.`;
  }
  function chainGiveUp(q) {
    q.path.forEach(c => { if (!q.chain.includes(c)) MapView.mark(c, 'selected'); });
    els.typeInput.disabled = true;
    resolve(false, '', q.path.map(x => x.n).join(' → '), 'The shortest route is shown on the map.');
  }

  // ---------- flag builder ----------
  function flagParts(type) {
    const R = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
    switch (type) {
      case 'v3': return [R(0, 0, 100, 200), R(100, 0, 100, 200), R(200, 0, 100, 200)];
      case 'h3': return [R(0, 0, 300, 66.67), R(0, 66.67, 300, 66.67), R(0, 133.33, 300, 66.67)];
      case 'h2': return [R(0, 0, 300, 100), R(0, 100, 300, 100)];
      case 'nordic': return [R(0, 0, 300, 200), R(84, 0, 34, 200) + R(0, 83, 300, 34)];
      case 'nordic2': return [R(0, 0, 300, 200), R(78, 0, 48, 200) + R(0, 76, 300, 48), R(90, 0, 24, 200) + R(0, 88, 300, 24)];
      case 'disc': return [R(0, 0, 300, 200), '<circle cx="150" cy="100" r="58"/>'];
    }
    return [];
  }
  const colourName = n => n === 'lightblue' ? 'light blue' : n;
  function renderFlagBuild(q) {
    q.paint = q.layout.colors.map(() => null);
    q.brush = 'red';
    els.eyebrow.textContent = 'Flag builder';
    els.text.textContent = `Paint the flag of ${q.c.n}`;
    els.custom.hidden = false;
    drawFlagBuild(q);
  }
  function drawFlagBuild(q) {
    const parts = flagParts(q.layout.type);
    els.custom.innerHTML = `<div class="fb">
      <svg class="fb-flag" viewBox="0 0 300 200" role="img" aria-label="Flag to paint">
        <defs><pattern id="fbBlank" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="var(--paper-2)"/><rect width="4" height="10" fill="var(--line)"/></pattern></defs>
        ${parts.map((p, i) => `<g class="fb-part" data-part="${i}" fill="${q.paint[i] ? FLAG_COLOURS[q.paint[i]] : 'url(#fbBlank)'}">${p}</g>`).join('')}
        <rect class="fb-border" x="0.5" y="0.5" width="299" height="199"/>
      </svg>
      ${game.answered ? `<div class="fb-real"><span>The real flag:</span><img src="${flagUrl(q.c)}" alt="Flag of ${esc(q.c.n)}"></div>` : `
      <div class="fb-palette">${Object.entries(FLAG_COLOURS).map(([name, hex]) =>
        `<button class="fb-swatch ${q.brush === name ? 'on' : ''}" data-colour="${name}" title="${colourName(name)}" style="--sw:${hex}"><i></i><span>${colourName(name)}</span></button>`).join('')}</div>
      <p class="clue-meta">Pick a colour, then tap a part of the flag to paint it.</p>
      <button class="btn primary fb-check" id="fbCheck">Check my flag</button>`}
    </div>`;
  }
  els.custom.addEventListener('click', e => {
    if (!game || !game.questions) return;
    const q = current();
    if (!q || q.type !== 'flagBuild' || game.answered) return;
    const sw = e.target.closest('.fb-swatch');
    if (sw) { q.brush = sw.dataset.colour; drawFlagBuild(q); return; }
    const part = e.target.closest('.fb-part');
    if (part) { q.paint[Number(part.dataset.part)] = q.brush; drawFlagBuild(q); Sound.play('tick'); return; }
    if (e.target.closest('#fbCheck')) {
      if (q.paint.some(p => !p)) { toast('Paint every part of the flag first.'); return; }
      const right = q.paint.filter((p, i) => p === q.layout.colors[i]).length;
      const ok = right === q.paint.length;
      resolve(ok, q.paint.map(colourName).join(' / '), q.layout.colors.map(colourName).join(' / '), ok ? '' : `${right} of ${q.paint.length} parts were right.`);
      drawFlagBuild(q);
    }
  });

  // ---------- study cards ----------
  function renderCard(q) {
    q.flipped = false;
    els.eyebrow.textContent = 'Study card';
    els.text.textContent = '';
    els.custom.hidden = false;
    drawCard(q);
  }
  function drawCard(q) {
    const c = q.c;
    els.custom.innerHTML = `<div class="card ${q.flipped ? 'flipped' : ''}">
      <img src="${flagUrl(c)}" alt="Flag">
      ${q.flipped ? `<h3>${esc(c.n)}</h3><p>Capital: <b>${esc(c.c)}</b> · ${esc(c.r)}</p>${factChips(c)}` : '<p class="clue-meta">Do you know this country and its capital?</p>'}
    </div>
    ${q.flipped ? '' : '<button class="btn primary card-flip" id="flipBtn">Flip card <kbd>Space</kbd></button>'}`;
    els.options.innerHTML = '';
    if (q.flipped && !game.answered) renderOptions(q, { correct: 'I knew it ✓', options: ['I knew it ✓', 'Not yet ✗'] });
    const fb = $('#flipBtn');
    if (fb) fb.onclick = () => flipCard();
  }
  function flipCard() {
    if (!game || game.answered) return;
    const q = current();
    if (q.type !== 'card' || q.flipped) return;
    q.flipped = true;
    drawCard(q);
  }

  // ---------- typing ----------
  function shakeInput() { const i = els.typeInput; i.classList.remove('wrong'); void i.offsetWidth; i.classList.add('wrong'); }
  els.typeForm.addEventListener('submit', e => {
    e.preventDefault();
    if (!game) return;
    if (game.answered) { next(); return; }
    const q = current(), v = els.typeInput.value.trim();
    if (!v) return;
    if (q.type === 'mystery') return mysteryGuess(q, v);
    if (q.type === 'hotcold') return hotColdGuess(q, findCountry(v, COUNTRIES), v);
    if (q.type === 'langGuess') {
      const guess = v.replace(/\s+(language|taal)$/i, '');
      const ok = matchesAny(guess, [q.c.n, ...q.c.alt]);
      els.typeInput.classList.add(ok ? 'correct' : 'wrong');
      els.typeInput.disabled = true;
      if (ok) { Events.data.langs = Events.data.langs || []; if (!Events.data.langs.includes(q.c.n)) { Events.data.langs.push(q.c.n); Events.save(); } }
      const exact = norm(guess) === norm(q.c.n);
      return resolve(ok, v, q.c.n, ok && !exact ? `Usually called ${q.c.n}.` : '');
    }
    if (q.type === 'chain') {
      const cur = q.chain[q.chain.length - 1];
      return chainTry(findCountry(v, cur.nb.filter(isActive)) || findCountry(v));
    }
    const capQ = q.type === 'typeCapital' || q.xType === 'capital';
    const answers = capQ ? [q.c.c, ...q.c.alt] : [q.c.n, ...q.c.names];
    const ok = matchesAny(v, answers);
    const expected = capQ ? q.c.c : q.c.n;
    els.typeInput.classList.add(ok ? 'correct' : 'wrong');
    els.typeInput.disabled = true;
    resolve(ok, v, expected, ok && norm(v) !== norm(expected) ? `Usually written: ${expected}` : '');
  });
  els.hintBtn.onclick = () => {
    if (!game || game.answered || els.hintBtn.hidden) return;
    const q = current();
    if (q.type === 'mystery') { if (!mysteryNextClue(q)) toast('That was the last clue!'); if (!COARSE) els.typeInput.focus(); return; }
    if (q.type === 'chain') return chainHint(q);
    if (q.type === 'hotcold') return hotColdHint(q);
    if (q.type === 'connections') return cnHint(q);
    if (q.type === 'wordle') return wdHint(q);
    if (q.type === 'rank') return rankHint(q);
    if (q.type === 'langGuess') {
      const c = q.c;
      const local = c.where.filter(x => isActive(x) && (settings.region === 'All' || x.r === settings.region));
      const steps = [
        `Written in the <b>${esc(c.s)}</b>.`,
        `Spoken in <b>${esc((local[0] || c.where[0]).n)}</b>${c.where.length > 1 ? ` and ${c.where.length - 1} other ${c.where.length === 2 ? 'country' : 'countries'}` : ''}.`,
        `Starts with <b>“${esc(c.n[0])}”</b> and has ${c.n.replace(/[^\p{L}]/gu, '').length} letters.`
      ];
      if (q.hintLines.length >= steps.length) { toast('No more hints for this one.'); return; }
      q.hintLines.push(steps[q.hintLines.length]);
      game.hints = q.hintLines.length;
      els.hintText.innerHTML = q.hintLines.join('<br>');
      if (!COARSE) els.typeInput.focus();
      return;
    }
    const word = q.type === 'typeCapital' ? q.c.c : q.c.n;
    game.hints = Math.min(game.hints + 1, word.length);
    let shown = 0;
    els.hintText.textContent = [...word].map(ch => /[\s,.'-]/.test(ch) ? ch : (++shown <= game.hints ? ch : '_')).join('');
    if (!COARSE) els.typeInput.focus();
  };
  els.skipBtn.onclick = () => {
    if (!game || game.answered) return;
    const q = current();
    if (q.type === 'chain') return chainGiveUp(q);
    if (q.type === 'hotcold') { els.typeInput.disabled = true; hotColdEnd(q, false); return; }
    if (q.type === 'connections') return cnEnd(q, true);
    if (q.type === 'wordle') return wdEnd(q, false);
    if (q.type === 'rank') return rankCheck(q);
    els.typeInput.disabled = true;
    if (q.type === 'mystery') { resolve(false, '', q.c.n); q.shown = q.clues.length; drawClues(q); return; }
    resolve(false, '', q.type === 'typeCapital' ? q.c.c : q.c.n);
  };

  // ---------- landmark hunt ----------
  function answerLandmark(ll) {
    if (!game || game.answered) return;
    const q = current(), L = q.c;
    const d = haversine(ll, L.ll), km = (Math.round(d / 10) * 10).toLocaleString('en-US');
    const ok = d <= 400;
    q.basePts = ok ? (d <= 50 ? 100 : Math.round(100 - (d - 50) / 350 * 60)) : 0;
    if (d <= 50) Events.inc('bullseye');
    MapView.drawLine(ll, L.ll, 'fx-link ' + (ok ? 'good' : 'bad'));
    MapView.drawClick(ll);
    MapView.drawPoint(L.ll, 'fx-target');
    MapView.zoomToBounds(MapView.pointsBounds([ll, L.ll], 40), 8, 0.7);
    const verdict = ok ? (d <= 50 ? 'Bullseye!' : `About ${km} km off — close enough.`) : `You were about ${km} km away.`;
    resolve(ok, ok ? '' : `${km} km away`, L.n, `${verdict} It’s in ${L.place}, ${L.country.n}.`);
  }

  // ---------- which is closer ----------
  function drawCloser(q) {
    if (q.drawn) return;
    q.drawn = true;
    if (q.kind === 'dist') {
      [q.a, q.b].forEach(x => { MapView.drawLine(q.ref.cap, x.cap, 'fx-link ' + (x === q.c ? 'good' : 'bad')); MapView.drawPoint(x.cap, 'fx-click'); });
      MapView.drawPoint(q.ref.cap, 'fx-target');
      MapView.zoomToBounds(MapView.pointsBounds([q.ref.cap, q.a.cap, q.b.cap], 40), 8, 0.8);
    } else {
      [q.a, q.b].forEach(x => {
        MapView.drawLine([x.cap[0] - 25, x.cap[1]], [x.cap[0] + 25, x.cap[1]], 'fx-link lat ' + (x === q.c ? 'good' : 'bad'));
        MapView.drawPoint(x.cap, x === q.c ? 'fx-target' : 'fx-click');
      });
      MapView.zoomToBounds(MapView.pointsBounds([q.a.cap, q.b.cap], 60), 6, 0.8);
    }
  }
  function closerExplain(q) {
    const km = d => (Math.round(d / 10) * 10).toLocaleString('en-US');
    return q.kind === 'dist'
      ? `${q.a.c} is ${km(q.da)} km from ${q.ref.c}; ${q.b.c} is ${km(q.db)} km.`
      : `${q.a.c} lies at ${fmtLat(q.a)}, ${q.b.c} at ${fmtLat(q.b)}.`;
  }

  // ---------- flag zoom ----------
  const ZOOM_STEPS = [7, 4, 2.2, 1], ZOOM_PTS = [100, 75, 50, 30];
  function zoomStep(q, toEnd = false) {
    if (!game || current() !== q) return;
    q.step = toEnd ? 3 : Math.min(3, q.step + 1);
    const img = $('#zoomImg'); if (img) img.style.transform = `scale(${ZOOM_STEPS[q.step]})`;
    const pts = $('#zoomPts'); if (pts) pts.textContent = toEnd ? '' : `Worth ${ZOOM_PTS[q.step]} points`;
    if (q.step === 3 || toEnd) { clearInterval(zoomTimer); const b = $('#zoomOutBtn'); if (b) b.hidden = true; }
  }

  // ---------- language detective ----------
  function langFacts(c) {
    const shown = c.where.slice(0, 10);
    return `<span class="fact">Written in the ${esc(c.s)}. Every text says: “All human beings are born free and equal in dignity and rights…”</span>
      <div class="lang-where">${shown.map(x => `<span><img src="${flagUrl(x)}" alt="">${esc(x.n)}</span>`).join('')}${c.where.length > shown.length ? `<span>+${c.where.length - shown.length} more</span>` : ''}</div>`;
  }
  function speakLang(c) {
    try {
      const voices = speechSynthesis.getVoices();
      const base = c.tag.split('-')[0].toLowerCase();
      const voice = voices.find(v => v.lang.toLowerCase() === c.tag.toLowerCase()) || voices.find(v => v.lang.toLowerCase().split(/[-_]/)[0] === base);
      if (voices.length && !voice) { toast('Your device has no voice for this language.'); return; }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(c.t);
      u.lang = c.tag; if (voice) u.voice = voice; u.rate = 0.95;
      speechSynthesis.speak(u);
    } catch (e) { toast('Listening isn’t available on this device.'); }
  }

  // ---------- resolving an answer ----------
  function factChips(c) {
    if (!c || c.kind !== 'country') return '';
    const bits = [`<span>Capital <b>${esc(c.c)}</b></span>`];
    if (c.pop) bits.push(`<span>Pop. <b>~${fmtPop(c.pop)}</b></span>`);
    if (c.langs.length) bits.push(`<span>Speaks <b>${esc(c.langs.slice(0, 2).join(', '))}${c.langs.length > 2 ? ' +' + (c.langs.length - 2) : ''}</b></span>`);
    if (c.curS.length) bits.push(`<span>Pays in <b>${esc(c.curS[0])}</b></span>`);
    return `<div class="facts">${bits.join('')}</div>`;
  }

  const PRAISE = ['Correct!', 'Nice!', 'Spot on!', 'Yes!', 'Nailed it.', 'Exactly.'];
  function resolve(ok, given, expected, extra = '') {
    const q = current();
    if (q.type === 'outline') finishOutline(q, ok);
    Stats.answer(game.tour ? 'tour' : game.mode, ok);
    game.answered = true;
    stopQTimer();
    if (!TYPES[q.type].noRecord) Progress.record(q.c, ok);
    else { Progress.totals.answered++; if (ok) Progress.totals.correct++; Progress.save(); }
    const timedOut = extra === 'Time’s up!';
    if (timedOut) extra = '';
    let html;
    if (ok) {
      game.streak++; game.correct++;
      const base = q.basePts != null ? q.basePts : game.hints ? Math.max(20, 100 - game.hints * 25) : 100;
      let pts = game.mode === 'millionaire' ? ML_LADDER[game.i] - game.score : base + Math.min(game.streak - 1, 10) * 10;
      const expert = game.difficulty === 'expert' && game.mode !== 'millionaire';
      if (expert) { pts = Math.round(pts * 1.5); Events.inc('expertRight'); }
      game.score += pts;
      const praise = game.streak >= 5 ? `${game.streak} in a row!` : PRAISE[Math.floor(Math.random() * PRAISE.length)];
      html = `<span class="verdict">${praise} <span class="pts">+${pts}</span></span>`;
      flyPoints(pts);
      if (game.streak >= 5 && game.streak % 5 === 0) { const w = els.hudStreakWrap; w.classList.remove('blaze'); void w.offsetWidth; w.classList.add('blaze'); }
      els.feedback.className = 'feedback good';
      if (game.streak % 5 === 0) { Sound.play('streak'); Confetti.burst(60); } else Sound.play('good');
      XP.add(Math.round((10 + Math.min(game.streak, 10)) * (expert ? 1.5 : 1)));
    } else {
      game.streak = 0;
      if (game.lives != null) game.lives--;
      game.mistakes.push({ q, given, expected });
      html = q.wrongHtml || `<span class="verdict">${timedOut ? 'Time’s up!' : 'Not quite.'}</span>The answer is <b>${esc(expected)}</b>.`;
      if (game.mode === 'millionaire') { game.score = mlSafe(game.i); extra = `Game over — you leave with ${game.score.toLocaleString('en-US')} points.`; }
      if (q.partialPts > 0) { game.score += q.partialPts; html = html.replace('</span>', ` <span class="pts">+${q.partialPts}</span></span>`); }
      if (game.livesMode) html += `<span class="fact lives-left">${game.lives > 0 ? `${'♥'.repeat(game.lives)} ${game.lives === 1 ? '1 life' : game.lives + ' lives'} left` : 'Out of lives — game over!'}</span>`;
      els.feedback.className = 'feedback bad';
      Sound.play('bad');
      XP.add(2);
    }
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    Events.max('bestStreak', game.streak);
    if (q.type === 'card') html = ok ? '<span class="verdict">Marked as known.</span>' : '<span class="verdict">Marked to review — it’ll come back.</span>';
    if (extra) html += `<span class="fact">${esc(extra)}</span>`;
    if (q.c.kind === 'state') html += `<span class="fact">${esc(q.c.n)} · capital ${esc(q.c.c)}</span>`;
    if (q.c.kind === 'feature') html += `<span class="fact">${FEATURE_KIND[q.c.t]}</span>`;
    if (q.c.kind === 'lang') html += langFacts(q.c);
    if (!['card', 'hilo', 'connections', 'rank', 'estimate'].includes(q.type)) html += factChips(q.c);
    els.feedback.innerHTML = html;
    els.next.hidden = false;
    const last = (!game.timed && !game.endless && game.i + 1 >= game.questions.length) || (game.endless && !ok && !(game.lives > 0)) || (game.mode === 'millionaire' && !ok) || (game.livesMode && !ok && game.lives <= 0);
    if (game.mode === 'millionaire') mlAfter(ok);
    els.next.textContent = last ? 'See results →' : 'Next →';
    updateHud();
    let delay = game.timed ? (ok ? 450 : 1400) : (ok ? 1500 : 0);
    if (q.type === 'card') delay = 350;
    if (q.type === 'flagBuild' || q.type === 'chain' || q.type === 'mystery') delay = ok ? 2600 : 0;
    if (delay) advanceTimer = setTimeout(next, delay);
  }

  function next() {
    clearTimeout(advanceTimer);
    if (!game || !game.answered) return;
    const lastMistake = game.mistakes[game.mistakes.length - 1];
    const wasRight = !lastMistake || lastMistake.q !== current();
    game.i++;
    if (game.timed) {
      if (Date.now() >= game.endAt) return finish();
      if (game.i >= game.questions.length) game.questions.push(nextTimedQuestion());
    }
    if (game.mode === 'millionaire' && !wasRight) return finish();
    if (game.livesMode && !wasRight && game.lives <= 0) return finish();
    if (game.endless) {
      if (!wasRight && !(game.lives > 0)) return finish();
      game.questions.push(nextHilo(game.questions[game.i - 1].c));
    }
    if (game.i >= game.questions.length) finish();
    else renderQuestion();
  }
  els.next.onclick = next;

  // =====================================================================
  // Results
  // =====================================================================
  function finish() {
    if (!game || game.finished) return;
    stopTimers();
    rng = Math.random;
    const g = game;
    g.finished = true;
    const answered = g.correct + g.mistakes.length;
    const outOfLives = g.livesMode && g.lives <= 0;
    const n = g.timed || g.endless || outOfLives ? answered : g.questions.length;
    const acc = n ? Math.round(g.correct / n * 100) : 0;
    const secs = Math.round((Date.now() - g.start) / 1000);
    Stats.game(g.tour ? 'tour' : g.mode, secs);
    const badges = [];

    let isBest = false;
    if (!g.practice && !g.tour) {
      const key = bestKey(g.mode) + (g.lives != null ? ':lives' : ''), best = store.get(key, null);
      const better = g.endless ? (!best || g.correct > best.correct) : (!best || g.score > best.score);
      if (g.score > 0 && better) {
        store.set(key, { score: g.score, acc, correct: g.correct });
        isBest = !!best;
      }
      Events.addMode(g.mode);
      if (!g.timed && !g.endless && n >= 10 && acc === 100) Events.inc('perfect');
      if (g.mode === 'speed') Events.max('speedBest', g.correct);
      if (g.mode === 'hilo') Events.max('hiloBest', g.bestStreak);
      if (g.mode === 'flagBuild' && n >= 5 && acc === 100) Events.inc('flagPerfect');
      if (g.livesMode && g.maxLives === 1 && !outOfLives && n >= 10) Events.inc('suddenWin');
      if (g.difficulty === 'expert' && !g.timed && !g.endless && n >= 10) Events.max('expertAcc', acc);
    }
    if (outOfLives) badges.push(`<span class="r-badge alt">${g.maxLives === 1 ? 'Sudden death' : 'Out of lives'} — you made it through ${answered} of ${g.questions.length} questions</span>`);
    else if (g.livesMode) badges.push(`<span class="r-badge">${g.maxLives === 1 ? 'Survived sudden death!' : `Finished with ${'♥'.repeat(g.lives)} to spare`}</span>`);
    if (g.difficulty === 'expert' && !g.practice) badges.push('<span class="r-badge alt">Expert · 1.5× points</span>');
    if (isBest) badges.push('<span class="r-badge">New personal best</span>');

    // World Tour stage: stars + unlocks
    let tourStars = 0, nextStage = null;
    if (g.tour) {
      const { r, i } = g.tour;
      tourStars = acc === 100 ? 3 : acc >= 80 ? 2 : acc >= 60 ? 1 : 0;
      const before = Tour.save(r, i, tourStars);
      Events.addMode('tour');
      badges.push(`<span class="r-badge stars">${'★'.repeat(tourStars)}<i>${'★'.repeat(3 - tourStars)}</i></span>`);
      if (!tourStars) badges.push('<span class="r-badge alt">Get 60% or more to earn a star and unlock the next stage</span>');
      else if (!before) {
        if (i + 1 < TOUR_STAGES.length) badges.push(`<span class="r-badge alt">Unlocked: stage ${i + 2} — ${TOUR_STAGES[i + 1].name}</span>`);
        else if (r + 1 < TOUR_REGIONS.length) badges.push(`<span class="r-badge">New region unlocked: ${TOUR_REGIONS[r + 1]}!</span>`);
        else badges.push('<span class="r-badge">You’ve toured the whole world!</span>');
      } else if (tourStars > before) badges.push('<span class="r-badge alt">New best for this stage</span>');
      if (tourStars) nextStage = i + 1 < TOUR_STAGES.length ? [r, i + 1] : r + 1 < TOUR_REGIONS.length ? [r + 1, 0] : null;
    }

    if (g.daily) {
      const today = dayKey();
      store.set('daily:' + today, { score: g.score, correct: g.correct });
      const ds = store.get('dailyStreak', { last: null, count: 0, best: 0 });
      if (ds.last !== today) {
        ds.count = ds.last === yesterdayKey() ? ds.count + 1 : 1;
        ds.last = today;
        ds.best = Math.max(ds.best || 0, ds.count);
        store.set('dailyStreak', ds);
      }
      badges.push(`<span class="r-badge">${ds.count}-day streak</span>`);
      badges.push('<span class="r-badge alt">New challenge tomorrow</span>');
    } else if (g.archive) {
      const key = 'dailyArc:' + g.archive, prev = store.get(key, null);
      if (!prev || g.score > prev.score) { store.set(key, { score: g.score, correct: g.correct }); if (prev) badges.push('<span class="r-badge">New best for this day</span>'); }
      badges.push('<span class="r-badge alt">From the archive — your streak isn’t affected</span>');
    } else if (g.mode === 'daily') {
      badges.push('<span class="r-badge alt">Replay — today’s score is already saved</span>');
    }

    const title = g.tour ? ['Not quite there yet.', 'Stage cleared!', 'Great travelling!', 'Perfect stop!'][tourStars] : g.endless ? (g.correct >= 20 ? 'Incredible run.' : g.correct >= 10 ? 'Great instincts.' : g.correct >= 5 ? 'Nice streak.' : 'Better luck next time.')
      : g.timed ? (g.correct >= 25 ? 'Lightning fast.' : g.correct >= 15 ? 'Quick thinking.' : g.correct >= 8 ? 'Good pace.' : 'Warm-up done.')
        : acc === 100 ? 'Flawless.' : acc >= 80 ? 'Excellent work.' : acc >= 60 ? 'Solid run.' : acc >= 40 ? 'Getting there.' : 'Keep practising.';
    const courseRes = g.course ? courseFinish(g, acc) : null;
    if (courseRes) badges.push(...courseRes.badges);
    $('#rMode').textContent = g.course ? courseRes.label : g.archive ? `Daily Challenge · ${shortDay(g.archive)} · from the archive` : g.custom ? `Custom Quiz · ${g.custom.name || customSummary(g.custom)}` : g.tour
      ? `World Tour · ${TOUR_REGIONS[g.tour.r]} · Stage ${g.tour.i + 1}: ${TOUR_STAGES[g.tour.i].name}`
      : `${MODES[g.mode].title}${MODES[g.mode].allRegions || g.mode === 'daily' || g.mode === 'tour' ? '' : ' · ' + regionLabel(settings.region)}${g.practice ? ' · practice' : ''}`;
    $('#rTitle').textContent = g.mode === 'millionaire' ? (g.score >= 1e6 ? 'Geo Millionaire!' : g.walked ? `You walked away with ${g.score.toLocaleString('en-US')}.` : g.score ? `You won ${g.score.toLocaleString('en-US')} points.` : 'Out on the first rung — try again!') : title;
    if (g.mode === 'millionaire' && g.score >= 1e6) { Events.set('millionaire', true); Confetti.burst(200); }
    $('#rBadges').innerHTML = badges.join('');
    const stats = g.mode === 'millionaire'
      ? [[g.score.toLocaleString('en-US'), 'points won'], [`${g.correct}/15`, 'questions climbed'], [Object.values(g.ml || {}).filter(Boolean).length, 'lifelines used'], [fmtDur(secs), 'time']]
      : g.endless
      ? [[g.correct, 'in a row'], [g.score, 'points'], [fmtDur(secs), 'time'], [XP.info().lvl, 'your level']]
      : [[g.score, 'points'], [`${g.correct}/${n}`, `correct · ${acc}%`], [g.bestStreak, 'best streak'], [fmtDur(secs), 'time']];
    $('#rStats').innerHTML = stats.map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    renderMistakes(g.mistakes.map(m => ({ c: m.q.c, expected: m.expected, given: m.given })));

    setResultButtons(g.tour
      ? { again: ['Retry stage', () => startTourStage(g.tour.r, g.tour.i)], home: ['World Tour map', showTour], next: nextStage && Tour.stageOpen(...nextStage) ? () => startTourStage(...nextStage) : null }
      : g.course ? courseRes.buttons
      : g.archive ? { again: ['Play again', () => runArchive(g.archive)], home: ['Past challenges', () => showArchive(g.archive)] }
      : g.custom ? { again: ['Play again', () => runCustom(g.custom)], home: ['Edit quiz', () => showCustom(g.custom)] }
        : { again: ['Play again', () => startGame(g.mode)] });
    $('#mistakesBtn').hidden = !g.mistakes.length || g.endless;
    $('#mistakesBtn').onclick = () => startGame(g.mode, {
      questions: g.mistakes.map(({ q }) => ({ ...q, correctLabel: undefined, drawn: false, answered: undefined }))
    });

    MapView.onClick = null; MapView.onPoint = null; MapView.onCapital = null;
    showScreen('results');
    if (n >= 5 && acc === 100) { Confetti.burst(); Sound.play('done'); }
    else if (isBest) { Confetti.burst(90); Sound.play('done'); }
    else Sound.play('soft');
    XP.add(20);
    Achievements.check();
    Unlocks.check();
  }

  function setResultButtons({ again, home = ['Change mode', goHome], next = null }) {
    $('#againBtn').textContent = again[0]; $('#againBtn').onclick = again[1];
    $('#homeBtn').textContent = home[0]; $('#homeBtn').onclick = home[1];
    $('#nextStageBtn').hidden = !next;
    $('#nextStageBtn').textContent = Array.isArray(next) ? next[0] : 'Next stage →';
    $('#nextStageBtn').onclick = Array.isArray(next) ? next[1] : next;
    $('#againBtn').classList.toggle('primary', !next);
  }

  function renderMistakes(list, emptyText = 'No mistakes — nothing to review.') {
    $('#mistakesTitle').textContent = list.length ? `Review · ${list.length} to learn` : 'Review';
    $('#rMistakes').innerHTML = list.length
      ? list.map(m => {
        const c = m.c;
        if (c.kind === 'lang') {
          return `<li><span class="mk-icon"><svg viewBox="0 0 24 24">${ICONS.langDetective}</svg></span><div><b>${esc(c.n)}</b><span>${esc(c.s)}${m.given ? ` · <span class="you">you said ${esc(m.given)}</span>` : ''} · spoken in ${esc(c.where.slice(0, 3).map(x => x.n).join(', '))}${c.where.length > 3 ? '…' : ''}</span></div></li>`;
        }
        if (c.kind === 'landmark') {
          return `<li><img src="${flagUrl(c.country)}" alt="" loading="lazy"><div><b>${esc(c.n)}</b><span>${esc(c.place)}, ${esc(c.country.n)}${m.given ? ` · <span class="you">you were ${esc(m.given)}</span>` : ''}</span></div></li>`;
        }
        if (c.kind === 'feature') {
          return `<li><span class="mk-icon"><svg viewBox="0 0 24 24">${ICONS.features}</svg></span><div><b>${esc(c.n)}</b><span>${FEATURE_KIND[c.t]}${m.given ? ` · <span class="you">you were ${esc(m.given)}</span>` : ''}</span></div></li>`;
        }
        const ans = m.expected && m.expected !== c.n ? `Answer: ${esc(m.expected)}` : '';
        const you = m.given ? `<span class="you">you said ${esc(m.given)}</span>` : '';
        return `<li><img src="${flagUrl(c)}" alt="" loading="lazy"><div><b>${esc(c.n)}</b><span>${[ans, you, `capital ${esc(c.c)}`].filter(Boolean).join(' · ')}</span></div></li>`;
      }).join('')
      : `<li class="perfect">${emptyText}</li>`;
  }

  // =====================================================================
  // Courses — learn a region step by step
  // =====================================================================
  const COURSES = [
    { id: 'balkans', name: 'The Balkans', blurb: 'Untangle south-east Europe.', a2: ['si', 'hr', 'ba', 'rs', 'me', 'xk', 'mk', 'al', 'bg', 'gr'] },
    { id: 'caribbean', name: 'Caribbean islands', blurb: 'From Cuba to Trinidad.', a2: ['cu', 'jm', 'ht', 'do', 'bs', 'ag', 'kn', 'dm', 'lc', 'vc', 'bb', 'gd', 'tt'] },
    { id: 'central-america', name: 'Central America', blurb: 'The bridge between two continents.', a2: ['mx', 'gt', 'bz', 'sv', 'hn', 'ni', 'cr', 'pa'] },
    { id: 'south-america', name: 'South America', blurb: 'All twelve, coast to coast.', a2: ['co', 've', 'gy', 'sr', 'ec', 'pe', 'br', 'bo', 'py', 'cl', 'ar', 'uy'] },
    { id: 'central-asia', name: 'Central Asia & the Caucasus', blurb: 'The “-stans” and their neighbours.', a2: ['kz', 'uz', 'tm', 'kg', 'tj', 'af', 'mn', 'ge', 'am', 'az'] },
    { id: 'middle-east', name: 'The Middle East', blurb: 'Gulf states, Levant and more.', a2: ['tr', 'sy', 'lb', 'il', 'ps', 'jo', 'iq', 'ir', 'kw', 'sa', 'bh', 'qa', 'ae', 'om', 'ye'] },
    { id: 'southeast-asia', name: 'Southeast Asia', blurb: 'Mainland and islands.', a2: ['mm', 'th', 'la', 'kh', 'vn', 'my', 'sg', 'bn', 'id', 'tl', 'ph'] },
    { id: 'west-africa', name: 'West Africa', blurb: 'Sixteen countries on the bulge of Africa.', a2: ['mr', 'sn', 'gm', 'gw', 'gn', 'sl', 'lr', 'ci', 'ml', 'bf', 'gh', 'tg', 'bj', 'ne', 'ng', 'cv'] },
    { id: 'east-africa', name: 'East Africa & the Horn', blurb: 'Great lakes, the Horn and the islands.', a2: ['er', 'dj', 'et', 'so', 'ss', 'ug', 'ke', 'rw', 'bi', 'tz', 'km', 'sc', 'mg', 'mu', 'mw'] },
    { id: 'southern-africa', name: 'Southern Africa', blurb: 'From Angola to the Cape.', a2: ['ao', 'zm', 'zw', 'mz', 'na', 'bw', 'za', 'ls', 'sz'] },
    { id: 'pacific', name: 'Pacific islands', blurb: 'Tiny nations, huge ocean.', a2: ['pg', 'sb', 'vu', 'fj', 'nr', 'ki', 'tv', 'ws', 'to', 'pw', 'fm', 'mh'] },
    { id: 'microstates', name: 'Europe’s tiny states', blurb: 'Small on the map, easy to miss.', a2: ['ad', 'mc', 'li', 'sm', 'va', 'mt', 'lu', 'cy'] }
  ].map(co => {
    const list = co.a2.map(a => BY_A2.get(a)).filter(Boolean);
    const n = Math.ceil(list.length / 5), size = Math.ceil(list.length / n), lessons = [];
    for (let i = 0; i < list.length; i += size) lessons.push(list.slice(i, i + size));
    return { ...co, list, lessons };
  });
  const courseState = id => (store.get('courses', {})[id]) || { lessons: {}, test: 0 };
  const setCourseState = (id, st) => { const all = store.get('courses', {}); all[id] = st; store.set('courses', all); };
  const lessonPassed = (co, i) => (courseState(co.id).lessons[i] || 0) > 0;
  const courseDone = co => courseState(co.id).test > 0;
  const lessonOpen = (co, i) => i === 0 || lessonPassed(co, i - 1);
  let openCourse = null;
  const starsTxt = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  function showCourses() {
    stopTimers(); game = null; openCourse = null;
    $('#coList').hidden = false; $('#coDetail').hidden = true;
    $('#coTitle').textContent = 'Courses';
    $('#coList').innerHTML = COURSES.map(co => {
      const st = courseState(co.id), passed = co.lessons.filter((_, i) => lessonPassed(co, i)).length, total = co.lessons.length + 1;
      const pct = Math.round((passed + (st.test ? 1 : 0)) / total * 100);
      return `<button class="co-card ${st.test ? 'done' : ''}" data-co="${co.id}">
        <div class="co-flags">${co.list.slice(0, 5).map(c => `<img src="${flagUrl(c)}" alt="">`).join('')}</div>
        <b>${esc(co.name)}</b><small>${esc(co.blurb)} · ${co.list.length} countries · ${co.lessons.length} lessons</small>
        <span class="co-bar"><i style="width:${pct}%"></i></span>
        <span class="co-state">${st.test ? `🎓 Finished · test ${starsTxt(st.test)}` : passed ? `${passed} of ${co.lessons.length} lessons done` : 'Not started'}</span></button>`;
    }).join('');
    showScreen('courses');
  }
  function showCourse(id) {
    const co = COURSES.find(x => x.id === id); if (!co) return showCourses();
    stopTimers(); game = null; openCourse = co;
    const st = courseState(co.id), allPassed = co.lessons.every((_, i) => lessonPassed(co, i));
    $('#coList').hidden = true; $('#coDetail').hidden = false;
    $('#coTitle').textContent = co.name;
    $('#coDetail').innerHTML = `<p class="muted co-intro">${esc(co.blurb)} Each lesson: study the cards, then pass the quiz (70% or more) to unlock the next one.</p>
      ${co.lessons.map((ls, i) => {
        const open = lessonOpen(co, i), stars = st.lessons[i] || 0;
        return `<div class="co-lesson ${open ? '' : 'locked'} ${stars ? 'passed' : ''}">
          <div class="co-l-head"><span class="co-num">${stars ? '✓' : i + 1}</span><div><b>Lesson ${i + 1}</b><small>${ls.map(c => esc(c.n)).join(' · ')}</small></div>
            <span class="co-stars">${stars ? starsTxt(stars) : ''}</span></div>
          <div class="co-l-flags">${ls.map(c => `<img src="${flagUrl(c)}" alt="${esc(c.n)}" title="${esc(c.n)}" loading="lazy">`).join('')}</div>
          <div class="co-l-btns">${open ? `<button class="btn small" data-study="${i}">1 · Study cards</button><button class="btn small ${stars ? '' : 'primary'}" data-quiz="${i}">2 · Quiz${stars ? ' again' : ''}</button>`
            : `<span class="muted">Pass lesson ${i} to unlock</span>`}</div></div>`;
      }).join('')}
      <div class="co-lesson co-test ${allPassed ? '' : 'locked'} ${st.test ? 'passed' : ''}">
        <div class="co-l-head"><span class="co-num">🎓</span><div><b>Final test</b><small>Every country in the course, mixed up. Score 80% to earn the badge.</small></div>
          <span class="co-stars">${st.test ? starsTxt(st.test) : ''}</span></div>
        <div class="co-l-btns">${allPassed ? `<button class="btn small primary" data-test="1">${st.test ? 'Take the test again' : 'Take the final test'}</button>` : '<span class="muted">Finish every lesson first</span>'}</div>
      </div>`;
    showScreen('courses');
  }
  function lessonQuestions(list, perCountry) {
    const types = ['locate', 'capital', 'flag', 'country', 'typeCapital', 'identify'];
    const qs = [];
    list.forEach(c => {
      const ok = shuffle(types.filter(t => TYPES[t].ok(c) && (!TYPES[t].map || onMap(c))));
      ok.slice(0, perCountry).forEach(t => qs.push({ c, type: t }));
    });
    return shuffle(qs);
  }
  function startCourseStep(co, step, i) {
    const list = step === 'test' ? co.list : co.lessons[i];
    const questions = step === 'study' ? list.map(c => ({ c, type: 'card' })) : lessonQuestions(list, step === 'test' ? 1 : 2);
    startGame(step === 'study' ? 'cards' : 'custom', { questions, course: { id: co.id, step, i } });
  }
  function courseFinish(g, acc) {
    const co = COURSES.find(x => x.id === g.course.id), { step, i } = g.course, st = courseState(co.id), badges = [];
    const stars = acc >= 100 ? 3 : acc >= 85 ? 2 : acc >= (step === 'test' ? 80 : 70) ? 1 : 0;
    const label = `${co.name} · ${step === 'test' ? 'Final test' : `Lesson ${i + 1} · ${step === 'study' ? 'study' : 'quiz'}`}`;
    if (step === 'quiz') {
      if (stars > (st.lessons[i] || 0)) { st.lessons[i] = stars; setCourseState(co.id, st); }
      badges.push(stars ? `<span class="r-badge">Lesson passed ${starsTxt(stars)}</span>` : '<span class="r-badge alt">70% needed to pass — study and try again</span>');
    }
    if (step === 'test') {
      const first = !st.test && stars;
      if (stars > (st.test || 0)) { st.test = stars; setCourseState(co.id, st); }
      if (first) { Events.set('coursesDone', COURSES.filter(courseDone).length); badges.push(`<span class="r-badge">🎓 Course complete!</span>`); setTimeout(() => { Confetti.burst(); }, 200); }
      else badges.push(stars ? `<span class="r-badge">Test passed ${starsTxt(stars)}</span>` : '<span class="r-badge alt">80% needed to pass</span>');
    }
    const back = ['Course page', () => showCourse(co.id)];
    let next = null;
    if (step === 'study') next = ['Take the quiz →', () => startCourseStep(co, 'quiz', i)];
    else if (step === 'quiz' && stars && i + 1 < co.lessons.length) next = ['Next lesson →', () => startCourseStep(co, 'study', i + 1)];
    else if (step === 'quiz' && stars && co.lessons.every((_, k) => lessonPassed(co, k)) && !st.test) next = ['Final test →', () => startCourseStep(co, 'test')];
    return { label, badges, buttons: { again: [step === 'study' ? 'Study again' : 'Try again', () => startCourseStep(co, step, i)], home: back, next } };
  }
  $('#courses').addEventListener('click', e => {
    const card = e.target.closest('[data-co]');
    if (card) return showCourse(card.dataset.co);
    if (!openCourse) return;
    const st = e.target.closest('[data-study]'), qz = e.target.closest('[data-quiz]'), ts = e.target.closest('[data-test]');
    if (st) startCourseStep(openCourse, 'study', +st.dataset.study);
    if (qz) startCourseStep(openCourse, 'quiz', +qz.dataset.quiz);
    if (ts) startCourseStep(openCourse, 'test');
  });
  $('#coBack').onclick = () => openCourse ? showCourses() : goHome();

  // =====================================================================
  // "For you" — a few suggestions based on how you play
  // =====================================================================
  const FY_NEW = ['millionaire', 'sketch', 'estimate', 'wordle', 'courses', 'connections', 'rank', 'alphabet', 'puzzle', 'hotcold', 'custom', 'langDetective', 'landmarks', 'oddOne', 'flagZoom', 'closer', 'chain', 'mystery'];
  function forYouCards() {
    const out = [], today = dayKey();
    const tried = new Set([...(Events.data.modes || []), ...Object.keys(Stats.data.modes)]);
    // 1. a course you started
    const co = COURSES.find(x => !courseDone(x) && x.lessons.some((_, i) => lessonPassed(x, i)));
    if (co) {
      const i = co.lessons.findIndex((_, k) => !lessonPassed(co, k));
      out.push({ id: 'course-' + co.id, icon: ICONS.courses, p: 90, title: `Continue ${co.name}`, sub: i >= 0 ? `Lesson ${i + 1} of ${co.lessons.length} is waiting` : 'Only the final test is left!', go: () => showCourse(co.id) });
    }
    // 2. countries you keep missing
    const weak = ACTIVE.filter(c => { const p = Progress.data[c.a2]; return p && p.s >= 2 && p.c / p.s < 0.6; });
    if (weak.length >= 4) out.push({ id: 'weak', icon: ICONS.smart, p: 80 + Math.min(weak.length, 15), title: `You keep missing ${weak.length} countries`, sub: `Like ${weak.slice(0, 3).map(c => c.n).join(', ')} — Smart Practice goes after them`, go: () => startGame('smart') });
    // 3. weakest region
    const regs = TOUR_REGIONS.map(r => { let s2 = 0, c2 = 0; ACTIVE.filter(c => c.r === r).forEach(c => { const p = Progress.data[c.a2]; if (p) { s2 += p.s || 0; c2 += p.c || 0; } }); return { r, s: s2, acc: s2 ? Math.round(c2 / s2 * 100) : 0 }; })
      .filter(x => x.s >= 20 && x.acc < 80).sort((a, b) => a.acc - b.acc);
    if (regs.length) out.push({ id: 'region-' + regs[0].r, icon: ICONS.puzzle, p: 70, title: `Your trickiest region: ${regs[0].r}`, sub: `${regs[0].acc}% right so far — rebuild it in Map Puzzle`, go: () => { settings.puzzleOpts.region = regs[0].r; saveSettings(); openSetup('puzzle'); } });
    // 4. the World Tour
    const stop = Tour.current();
    if (stop && Tour.stars()) out.push({ id: 'tour', icon: ICONS.tour || ICONS.daily, p: 75, title: 'Your next World Tour stop', sub: `${TOUR_REGIONS[stop[0]]} · stage ${stop[1] + 1}: ${TOUR_STAGES[stop[1]].name}`, go: () => startTourStage(stop[0], stop[1]) });
    // 5. missed daily challenges
    let missed = 0;
    for (let dt = new Date(ARC_FIRST + 'T12:00:00'); dayKey(dt) < today; dt.setDate(dt.getDate() + 1)) if (!dailyResult(dayKey(dt)).best) missed++;
    if (missed && Progress.totals.games) out.push({ id: 'archive', icon: ICONS.daily, p: 58 + Math.min(missed, 10), title: `You missed ${missed} daily ${missed === 1 ? 'challenge' : 'challenges'}`, sub: 'Play them from the archive — no streak pressure', go: () => showArchive() });
    // 6. close to an unlock
    const lvl = XP.info().lvl, stamps = stampCount();
    const near = [];
    UNLOCK_KINDS.forEach(([kind, label, list]) => list.forEach(it => {
      const r = it[2]; if (!r || REQ.ok(r)) return;
      if (r.stamps && r.stamps - stamps <= 6) near.push({ gap: r.stamps - stamps, text: `${r.stamps - stamps} more ${r.stamps - stamps === 1 ? 'stamp' : 'stamps'} unlocks the ${it[1]} ${label.toLowerCase()}`, go: () => startGame('smart') });
      if (r.lv && r.lv === lvl + 1) near.push({ gap: 3, text: `Reach level ${r.lv} to unlock the ${it[1]} ${label.toLowerCase()}`, go: () => startGame('profile') });
    }));
    near.sort((a, b) => a.gap - b.gap);
    if (near.length) out.push({ id: 'unlock', icon: ICONS.passport || ICONS.profile, p: 55, title: 'Almost there', sub: near[0].text, go: near[0].go });
    // 7. something you haven't tried
    FY_NEW.filter(m => MODES[m] && !tried.has(m)).slice(0, 2).forEach((m, k) => out.push({ id: 'new-' + m, icon: ICONS[m], p: 50 - k * 6, title: `New to you: ${MODES[m].title}`, sub: MODES[m].blurb, go: () => SETUP[m] ? openSetup(m) : startGame(m) }));
    // a little daily variety among similar priorities
    const seed = seeded('fy-' + today);
    out.forEach(x => { x.score = x.p + seed() * 12; });
    const hidden = store.get('fyHide', {});
    return out.filter(x => !(hidden.day === today && (hidden.ids || []).includes(x.id))).sort((a, b) => b.score - a.score).slice(0, 3);
  }
  let fyCards = [];
  function renderForYou() {
    const box = $('#forYou');
    try { fyCards = forYouCards(); } catch (e) { fyCards = []; }
    box.hidden = !fyCards.length;
    if (!fyCards.length) return;
    box.innerHTML = `<h3 class="group-title">For you</h3><div class="fy-row">${fyCards.map(x => `
      <div class="fy-card"><span class="fy-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${x.icon || ICONS.explore}</svg></span>
        <div class="fy-text"><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></div>
        <button class="btn small fy-go" data-fy="${esc(x.id)}">Go</button>
        <button class="fy-x" data-fy-x="${esc(x.id)}" aria-label="Hide this for today" title="Hide for today">✕</button></div>`).join('')}</div>`;
  }
  $('#forYou').addEventListener('click', e => {
    const go = e.target.closest('[data-fy]'), x = e.target.closest('[data-fy-x]');
    if (go) { const c = fyCards.find(f => f.id === go.dataset.fy); if (c) c.go(); return; }
    if (x) {
      const today = dayKey(), h = store.get('fyHide', {}), ids = h.day === today ? h.ids || [] : [];
      store.set('fyHide', { day: today, ids: [...ids, x.dataset.fyX] });
      renderForYou();
    }
  });

  // =====================================================================
  // Daily Challenge archive — every past day can be played again
  // =====================================================================
  const ARC_FIRST = '2026-11-20';   // the first Wayfinder daily
  let arcMonth = null;
  function dailyResult(day) {
    const live = store.get('daily:' + day, null), arc = store.get('dailyArc:' + day, null);
    return { live, arc, best: [live, arc].filter(Boolean).sort((a, b) => b.score - a.score)[0] || null };
  }
  function runArchive(day) {
    if (day === dayKey()) return startGame('daily');
    dailyFor = day;
    const questions = buildQuestions('daily');
    dailyFor = null; rng = Math.random;
    startGame('daily', { questions, archive: day });
  }
  function showArchive(focusDay) {
    stopTimers(); game = null;
    const d = focusDay ? new Date(focusDay + 'T12:00:00') : new Date();
    arcMonth = new Date(d.getFullYear(), d.getMonth(), 1, 12);
    renderArchive();
    showScreen('archive');
  }
  function renderArchive() {
    const today = dayKey(), y = arcMonth.getFullYear(), m = arcMonth.getMonth();
    const first = new Date(y, m, 1, 12), days = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
    $('#arcMonth').textContent = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const firstAllowed = new Date(ARC_FIRST + 'T12:00:00');
    $('#arcPrev').disabled = new Date(y, m, 0, 12) < firstAllowed;
    $('#arcNext').disabled = new Date(y, m + 1, 1, 12) > new Date();
    const cells = Array.from({ length: lead }, () => '<span class="arc-day empty"></span>');
    for (let i = 1; i <= days; i++) {
      const k = dayKey(new Date(y, m, i, 12)), future = k > today, early = k < ARC_FIRST;
      const r = dailyResult(k), isToday = k === today;
      const cls = future || early ? 'off' : r.best ? (r.best.correct === 10 ? 'perfect' : 'done') : 'missed';
      cells.push(`<button class="arc-day ${cls} ${isToday ? 'today' : ''}" data-day="${k}" ${future || early ? 'disabled' : ''}
        title="${esc(shortDay(k))}${r.best ? ` — best ${r.best.correct}/10, ${r.best.score} pts` : future || early ? '' : ' — not played yet'}">
        <b>${i}</b><small>${r.best ? `${r.best.correct}/10` : isToday ? 'today' : future || early ? '' : '—'}</small></button>`);
    }
    $('#arcGrid').innerHTML = cells.join('');
    // summary over every day since the first daily
    let total = 0, played = 0, perfect = 0;
    for (let dt = new Date(ARC_FIRST + 'T12:00:00'); dayKey(dt) <= today; dt.setDate(dt.getDate() + 1)) {
      total++; const r = dailyResult(dayKey(dt)).best;
      if (r) { played++; if (r.correct === 10) perfect++; }
    }
    $('#arcSummary').innerHTML = `You’ve played <b>${played}</b> of ${total} daily challenges${perfect ? ` · <b>${perfect}</b> perfect` : ''}. Tap any day to play it — only today’s counts for your streak.`;
  }
  $('#arcGrid').addEventListener('click', e => { const b = e.target.closest('[data-day]:not([disabled])'); if (b) runArchive(b.dataset.day); });
  $('#arcPrev').onclick = () => { arcMonth = new Date(arcMonth.getFullYear(), arcMonth.getMonth() - 1, 1, 12); renderArchive(); };
  $('#arcNext').onclick = () => { arcMonth = new Date(arcMonth.getFullYear(), arcMonth.getMonth() + 1, 1, 12); renderArchive(); };
  $('#arcBack').onclick = goHome;
  document.addEventListener('click', e => { if (e.target.closest('#arcOpen')) showArchive(); });

  // =====================================================================
  // Alphabet Challenge — a country for every letter
  // =====================================================================
  const AB_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const abLetter = c => norm(c.n)[0];
  let ab = null;
  function startAlphabet() {
    stopTimers();
    game = null;
    const byLetter = {};
    ACTIVE.forEach(c => { (byLetter[abLetter(c)] = byLetter[abLetter(c)] || []).push(c); });
    const open = AB_LETTERS.filter(l => byLetter[l]);
    ab = { byLetter, open, found: {}, hints: 0, penalty: 0, start: Date.now(), over: false, hinted: {} };
    $('#abTotal').textContent = open.length;
    $('#abInput').value = ''; $('#abInput').disabled = false;
    abMsg('Type any country — it fills the letter it starts with. Stuck? Tap a letter for a hint (+10 seconds).');
    $('#abGiveUp').hidden = false; $('#abResults').hidden = true;
    renderAlphabet();
    showScreen('alphabet');
    Progress.totals.games++; Progress.save();
    clockTimer = setInterval(abTick, 500); abTick();
    if (!COARSE) setTimeout(() => $('#abInput').focus(), 60);
  }
  const abSecs = () => Math.floor((Date.now() - ab.start) / 1000) + ab.penalty;
  function abTick() { if (ab && !ab.over) $('#abTime').textContent = fmtTime(abSecs()); }
  function abMsg(t, cls = '') { const m = $('#abMsg'); m.textContent = t; m.className = 'name-msg ' + cls; }
  function renderAlphabet() {
    $('#abCount').textContent = Object.keys(ab.found).length;
    $('#abGrid').innerHTML = AB_LETTERS.map(l => {
      if (!ab.byLetter[l]) return `<div class="ab-cell none" title="No country starts with ${l.toUpperCase()}"><b>${l.toUpperCase()}</b><span>—</span></div>`;
      const c = ab.found[l], missed = ab.over && !c;
      const show = c || (missed ? ab.byLetter[l][0] : null);
      return `<button class="ab-cell ${c ? 'done' : ''} ${missed ? 'missed' : ''} ${ab.hinted[l] && !c ? 'hinted' : ''}" data-l="${l}" ${ab.over || c ? 'disabled' : ''}>
        <b>${l.toUpperCase()}</b>${show ? `<img src="${flagUrl(show)}" alt=""><span>${esc(show.n)}</span>` : `<span>${ab.hinted[l] ? esc(ab.hinted[l]) : '?'}</span>`}</button>`;
    }).join('');
  }
  function abTry(c) {
    const input = $('#abInput');
    input.value = '';
    if (!isActive(c)) { abMsg(`${c.n} isn’t in your country list.`, 'bad'); return; }
    const l = abLetter(c);
    if (ab.found[l] === c) { abMsg(`Already got ${c.n}.`, 'bad'); return; }
    if (ab.found[l]) { abMsg(`${l.toUpperCase()} is already done with ${ab.found[l].n}.`, 'bad'); input.classList.remove('wrong'); void input.offsetWidth; input.classList.add('wrong'); return; }
    ab.found[l] = c;
    Stats.answer('alphabet', true);
    Progress.record(c, true);
    Sound.play('soft');
    abMsg(`✓ ${c.n} for ${l.toUpperCase()}`, 'good');
    renderAlphabet();
    if (Object.keys(ab.found).length === ab.open.length) abEnd(true);
  }
  $('#abInput').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !ab || ab.over) return;
    const v = e.target.value; if (!norm(v)) return;
    const c = findCountry(v, COUNTRIES);
    if (c) return abTry(c);
    abMsg(`“${v}” isn’t a country we know.`, 'bad');
    e.target.classList.remove('wrong'); void e.target.offsetWidth; e.target.classList.add('wrong');
  });
  $('#abInput').addEventListener('input', e => {
    if (!ab || ab.over) return;
    e.target.classList.remove('wrong');
    const t = norm(e.target.value), c = NAME_INDEX.get(t);
    if (!c || ab.found[abLetter(c)]) return;
    for (const [k, other] of NAME_INDEX) {   // wait for Enter if a longer name could still follow (niger → nigeria)
      if (k.length > t.length && k.startsWith(t) && (other !== c || t.length <= 3) && !ab.found[abLetter(other)] && isActive(other)) { abMsg(`Press Enter for ${c.n}, or keep typing.`); return; }
    }
    abTry(c);
  });
  $('#abGrid').addEventListener('click', e => {
    const b = e.target.closest('.ab-cell[data-l]');
    if (!b || !ab || ab.over || ab.found[b.dataset.l]) return;
    const l = b.dataset.l, opts = ab.byLetter[l];
    const target = opts.slice().sort((x, y) => x.n.length - y.n.length)[0];
    const shown = ab.hinted[l] ? ab.hinted[l].replace(/…$/, '').length + 1 : 2;
    if (shown > target.n.length - 1) { abMsg(`Last hint for ${l.toUpperCase()}: ${target.n.slice(0, -1)}…`); return; }
    ab.hinted[l] = target.n.slice(0, shown) + '…';
    ab.hints++; ab.penalty += 10;
    abMsg(`${l.toUpperCase()}: ${opts.length} ${opts.length === 1 ? 'country starts' : 'countries start'} with it. Try “${ab.hinted[l]}” (+10s)`);
    renderAlphabet(); abTick();
    if (!COARSE) $('#abInput').focus();
  });
  $('#abGiveUp').onclick = () => abEnd(false);
  $('#abQuit').onclick = goHome;
  function abEnd(won) {
    if (!ab || ab.over) return;
    ab.over = true;
    stopTimers();
    $('#abInput').disabled = true;
    const secs = abSecs(), got = Object.keys(ab.found).length;
    renderAlphabet();
    Stats.game('alphabet', secs);
    Events.addMode('alphabet');
    let isBest = false;
    if (won) {
      Events.set('alphabetDone', true);
      const best = store.get('best:alphabet', null);
      isBest = !best || secs < best.secs;
      if (isBest) store.set('best:alphabet', { secs, hints: ab.hints });
      Confetti.burst(); Sound.play('done');
      abMsg(`Done in ${fmtDur(secs)}${ab.hints ? ` (including ${ab.hints * 10}s of hints)` : ''}!${isBest ? ' New best time!' : ''}`, 'good');
    } else abMsg(`You got ${got} of ${ab.open.length}. The red ones show a country you could have used.`, 'bad');
    $('#abGiveUp').hidden = true;
    $('#abResults').hidden = false;
    $('#abResults').onclick = () => {
      $('#rMode').textContent = 'Alphabet Challenge';
      $('#rTitle').textContent = won ? (ab.hints ? 'A to Z — done!' : 'A to Z, no hints!') : 'Nice try!';
      $('#rBadges').innerHTML = isBest ? '<span class="r-badge">New best time</span>' : '';
      $('#rStats').innerHTML = [[`${got}/${ab.open.length}`, 'letters'], [fmtDur(secs), 'time'], [ab.hints, ab.hints === 1 ? 'hint' : 'hints'], [ab.penalty ? `+${ab.penalty}s` : '0s', 'hint time']]
        .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
      const missed = ab.open.filter(l => !ab.found[l]).map(l => ({ c: ab.byLetter[l][0] }));
      renderMistakes(missed, 'Every letter filled!');
      setResultButtons({ again: ['Play again', startAlphabet] });
      $('#mistakesBtn').hidden = true;
      showScreen('results');
    };
    XP.add(10 + got * 2);
    Achievements.check(); Unlocks.check();
  }

  // =====================================================================
  // My Travels — the countries you've really been to
  // =====================================================================
  const Travels = {
    data: store.get('travels', {}),
    save() { store.set('travels', this.data); Events.max('travelVisited', this.count('v')); },
    count(s) { return Object.values(this.data).filter(x => x.s === s).length; },
    get(c) { return this.data[c.a2] ? this.data[c.a2].s : null; }
  };
  let tvBrush = 'v';
  async function showTravels() {
    stopTimers(); game = null;
    showScreen('travels');
    if (!$('#tvList')) document.body.insertAdjacentHTML('beforeend', `<datalist id="tvList">${COUNTRIES.map(c => `<option value="${esc(c.n)}">`).join('')}</datalist>`);
    renderTravels();
    try { await MapView.load(); } catch (e) { return; }
    MapView.prepare($('#tvMapSlot'), { names: true, onClick: tvTap, anyCountry: true });
    COUNTRIES.forEach(c => { const st = Travels.get(c); if (st) MapView.mark(c, 'tv-' + st); });
    MapView.resetView('All');
  }
  function tvTap(c) {
    const cur = Travels.get(c);
    MapView.unmark(c, 'tv-v'); MapView.unmark(c, 'tv-w');
    let msg;
    if (tvBrush === 'clear' || cur === tvBrush) { delete Travels.data[c.a2]; msg = `Removed ${c.n}.`; }
    else {
      Travels.data[c.a2] = { s: tvBrush, d: cur === 'v' && tvBrush === 'v' ? Travels.data[c.a2].d : dayKey() };
      MapView.mark(c, 'tv-' + tvBrush);
      msg = tvBrush === 'v' ? `✓ ${c.n} — been there!` : `★ ${c.n} added to your wishlist.`;
      if (tvBrush === 'v') Sound.play('soft');
    }
    Travels.save();
    $('#tvMsg').textContent = msg;
    renderTravels();
    Achievements.check();
  }
  function renderTravels() {
    const v = COUNTRIES.filter(c => Travels.get(c) === 'v'), w = COUNTRIES.filter(c => Travels.get(c) === 'w');
    $('#tvCount').textContent = v.length;
    $('#tvPct').textContent = `${Math.round(v.length / COUNTRIES.length * 1000) / 10}%`;
    $('#tvWishCount').textContent = w.length;
    $$('#tvBrush [data-brush]').forEach(b => b.classList.toggle('on', b.dataset.brush === tvBrush));
    $('#tvRegions').innerHTML = TOUR_REGIONS.map(r => {
      const all = COUNTRIES.filter(c => c.r === r), got = all.filter(c => Travels.get(c) === 'v').length;
      return { name: r, v: got, total: all.length, tip: `${r}: ${got} of ${all.length}` };
    }).map(r => `<div class="st-bar"><span class="st-bar-name">${esc(r.name)}</span><span class="st-bar-track"><i style="width:${Math.max(r.v ? 3 : 0, r.v / r.total * 100)}%"></i></span><span class="st-bar-val">${r.v} / ${r.total}</span></div>`).join('');
    const stamp = c => {
      let h = 7; for (const ch of c.a2 + c.n) h = (h * 31 + ch.charCodeAt(0)) % 100003;
      const colors = ['#c0392b', '#1f6fb2', '#2a8a57', '#7d3c98', '#b9770e', '#1b4f72', '#a93226', '#117a65'];
      const date = new Date(Travels.data[c.a2].d + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase();
      return `<div class="stamp ${['round', 'rect', 'oval'][h % 3]}" style="--sc:${colors[h % colors.length]};--rot:${(h % 21) - 10}deg" title="${esc(c.n)} — added ${date}">
        <small class="st-top">VISITED</small><b>${c.a2.toUpperCase()}</b><span>${esc(c.n)}</span><small>${date}</small></div>`;
    };
    v.sort((a, b) => Travels.data[b.a2].d.localeCompare(Travels.data[a.a2].d) || a.n.localeCompare(b.n));
    $('#tvStamps').innerHTML = v.length ? v.map(stamp).join('') : '<p class="muted">Tap a country you’ve been to and its stamp lands here.</p>';
    $('#tvWishList').innerHTML = w.length ? w.sort((a, b) => a.n.localeCompare(b.n)).map(c => `<span class="tv-chip"><img src="${flagUrl(c)}" alt="">${esc(c.n)}</span>`).join('')
      : '<p class="muted">Switch to ★ Wishlist and tap the places you’d love to go.</p>';
  }
  $('#tvBrush').addEventListener('click', e => { const b = e.target.closest('[data-brush]'); if (!b) return; tvBrush = b.dataset.brush; renderTravels(); $('#tvMsg').textContent = tvBrush === 'clear' ? 'Tap a country to clear it.' : tvBrush === 'v' ? 'Tap the countries you’ve been to.' : 'Tap the countries you’d love to visit.'; });
  $('#tvSearch').addEventListener('change', e => {
    const c = findCountry(e.target.value, COUNTRIES);
    if (!c) { if (e.target.value) $('#tvMsg').textContent = `Couldn’t find “${e.target.value}”.`; return; }
    e.target.value = '';
    tvTap(c);
    if (onMap(c)) { MapView.zoomToBounds(MapView.unionBounds([c]), 6, 0.5); MapView.pulse(c); }
  });
  $('#tvBack').onclick = goHome;

  // =====================================================================
  // Stats page
  // =====================================================================
  // Every day you played: from the stats log, plus Daily Challenge days from before it existed
  function statDays() {
    const days = new Set(Object.keys(Stats.data.days).filter(k => Stats.data.days[k].q || Stats.data.days[k].g));
    try { Object.keys(localStorage).forEach(k => { const m = k.match(/^wayfinder:daily:(\d{4}-\d\d-\d\d)$/); if (m) days.add(m[1]); }); } catch (e) { /* ignore */ }
    return days;
  }
  const fmtHours = s => s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.round(s % 3600 / 60)}m` : s >= 60 ? `${Math.round(s / 60)}m` : `${s}s`;
  const shortDay = k => new Date(k + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  function showStats() {
    stopTimers();
    game = null;
    const D = Stats.data, days = statDays(), T = Progress.totals;
    const acc = T.answered ? Math.round(T.correct / T.answered * 100) : 0;
    const secs = Object.values(D.days).reduce((a, d) => a + d.s, 0);
    const best = Object.entries(D.days).sort((a, b) => b[1].q - a[1].q)[0];
    const ds = dailyStreak();
    $('#stSince').textContent = D.since ? `Detailed stats since ${fmtDay(D.since)}. Totals include everything you’ve ever played.` : 'Detailed stats start with your next game. Totals include everything you’ve ever played.';
    $('#stTiles').innerHTML = [
      [T.answered.toLocaleString('en-US'), 'questions answered'], [`${acc}%`, 'right overall'], [days.size, days.size === 1 ? 'day played' : 'days played'],
      [T.games.toLocaleString('en-US'), 'games'], [fmtHours(secs), 'time played'], [ds.best || ds.count || 0, 'best daily streak']
    ].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#stBest').innerHTML = best && best[1].q ? `Your biggest day: <b>${shortDay(best[0])}</b> with ${best[1].q} questions.` : '';
    renderStCalendar(days);
    renderStModes();
    renderStRegions();
    showScreen('stats');
    renderStTrend();   // after the screen is visible, so it can size itself to the real width
  }

  // --- calendar heatmap (one hue, light → dark) ---
  function renderStCalendar(days) {
    const WEEKS = 20, today = new Date(); today.setHours(12, 0, 0, 0);
    const start = new Date(today); start.setDate(start.getDate() - ((today.getDay() + 6) % 7) - (WEEKS - 1) * 7);   // a Monday
    const cells = [], months = [];
    let lastMonth = -1;
    for (let w = 0; w < WEEKS; w++) {
      for (let d = 0; d < 7; d++) {
        const dt = new Date(start); dt.setDate(start.getDate() + w * 7 + d);
        if (dt > today) continue;
        const k = dayKey(dt), rec = Stats.data.days[k], q = rec ? rec.q : 0;
        const lvl = q >= 60 ? 4 : q >= 25 ? 3 : q >= 10 ? 2 : q > 0 || days.has(k) ? 1 : 0;
        const tip = `${shortDay(k)}: ${q ? `${q} questions · ${Math.round(rec.ok / q * 100)}% right` : days.has(k) ? 'played' : 'no games'}`;
        cells.push(`<rect class="cal-c l${lvl}" x="${w * 15}" y="${18 + d * 15}" width="12" height="12" rx="3" data-tip="${esc(tip)}"><title>${esc(tip)}</title></rect>`);
        if (d === 0 && dt.getMonth() !== lastMonth) { lastMonth = dt.getMonth(); months.push(`<text x="${w * 15}" y="10">${dt.toLocaleDateString('en-GB', { month: 'short' })}</text>`); }
      }
    }
    $('#stCal').innerHTML = `<svg viewBox="-26 0 ${WEEKS * 15 + 26} ${18 + 7 * 15}" width="${(WEEKS * 15 + 26) * 1.6}" role="img" aria-label="Calendar of the days you played over the last ${WEEKS} weeks">
      <g class="cal-days"><text x="-6" y="${18 + 9}">Mon</text><text x="-6" y="${18 + 2 * 15 + 9}">Wed</text><text x="-6" y="${18 + 4 * 15 + 9}">Fri</text></g>
      <g class="cal-months">${months.join('')}</g>${cells.join('')}</svg>`;
    const recent = Object.keys(Stats.data.days).sort().reverse().slice(0, 14);
    $('#stCalTable').innerHTML = recent.length ? `<table class="st-table"><thead><tr><th>Day</th><th>Questions</th><th>Right</th><th>Games</th><th>Time</th></tr></thead><tbody>${recent.map(k => {
      const r = Stats.data.days[k]; return `<tr><td>${shortDay(k)}</td><td>${r.q}</td><td>${r.q ? Math.round(r.ok / r.q * 100) + '%' : '—'}</td><td>${r.g}</td><td>${fmtHours(r.s)}</td></tr>`;
    }).join('')}</tbody></table>` : '<p class="muted">Nothing recorded yet.</p>';
  }

  // --- accuracy over time: line, last 30 days with play ---
  function renderStTrend() {
    const pts = Object.keys(Stats.data.days).sort().filter(k => Stats.data.days[k].q >= 3).slice(-30)
      .map(k => ({ k, v: Math.round(Stats.data.days[k].ok / Stats.data.days[k].q * 100), q: Stats.data.days[k].q }));
    const box = $('#stTrend');
    if (pts.length < 2) { box.innerHTML = `<p class="muted st-empty">Play on ${pts.length ? 'one more day' : 'a couple of different days'} to see how your accuracy changes over time.</p>`; return; }
    const W = Math.max(280, Math.round(box.getBoundingClientRect().width)), H = 200, L = 38, R = 12, Tp = 12, B = 26;
    const x = i => L + (W - L - R) * (pts.length === 1 ? .5 : i / (pts.length - 1)), y = v => Tp + (H - Tp - B) * (1 - v / 100);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    const avg = Math.round(pts.reduce((a, p) => a + p.v, 0) / pts.length);
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Accuracy per day, average ${avg}%">
      ${[0, 50, 100].map(v => `<line class="st-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="st-axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}
      <text class="st-axis" x="${L}" y="${H - 6}">${shortDay(pts[0].k)}</text><text class="st-axis" x="${W - R}" y="${H - 6}" text-anchor="end">${shortDay(pts[pts.length - 1].k)}</text>
      <path class="st-line" d="${line}"/>
      ${pts.map((p, i) => `<circle class="st-dot" cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4"/>`).join('')}
      <line class="st-cross" id="stCross" y1="${Tp}" y2="${H - B}" hidden/><circle class="st-dot hover" id="stHot" r="6" hidden/>
      <rect class="st-hit" x="${L}" y="0" width="${W - L - R}" height="${H}"/></svg>`;
    $('#stAvg').textContent = `Average ${avg}% over ${pts.length} days`;
    const svg = $('svg', box), hit = $('.st-hit', svg);
    const move = e => {
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const sx = pt.matrixTransform(svg.getScreenCTM().inverse()).x;
      let i = Math.round((sx - L) / (W - L - R) * (pts.length - 1)); i = Math.max(0, Math.min(pts.length - 1, i));
      const p = pts[i], cx = x(i), cy = y(p.v);
      $('#stCross').setAttribute('x1', cx); $('#stCross').setAttribute('x2', cx); $('#stCross').removeAttribute('hidden');
      $('#stHot').setAttribute('cx', cx); $('#stHot').setAttribute('cy', cy); $('#stHot').removeAttribute('hidden');
      stTip(e, `<b>${shortDay(p.k)}</b><br>${p.v}% right · ${p.q} questions`);
    };
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { $('#stCross').setAttribute('hidden', ''); $('#stHot').setAttribute('hidden', ''); stTip(null); });
  }

  // --- modes & regions: single-series bars ---
  function stBars(rows, max, fmtVal) {
    return rows.map(r => `<div class="st-bar" data-tip="${esc(r.tip)}"><span class="st-bar-name">${r.icon ? `<svg viewBox="0 0 24 24">${r.icon}</svg>` : ''}${esc(r.name)}</span>
      <span class="st-bar-track"><i style="width:${Math.max(2, r.v / max * 100)}%"></i></span><span class="st-bar-val">${fmtVal(r)}</span></div>`).join('');
  }
  function renderStModes() {
    const rows = Object.entries(Stats.data.modes).filter(([m, d]) => MODES[m] && (d.g || d.q)).map(([m, d]) => ({
      name: MODES[m].title, icon: ICONS[m], v: d.g || 0, acc: d.q ? Math.round(d.ok / d.q * 100) : null, d,
      tip: `${MODES[m].title}: ${d.g} ${d.g === 1 ? 'game' : 'games'}${d.q ? ` · ${d.q} answers · ${Math.round(d.ok / d.q * 100)}% right` : ''}${d.s ? ` · ${fmtHours(d.s)}` : ''}`
    })).sort((a, b) => b.v - a.v || b.d.q - a.d.q);
    $('#stModes').innerHTML = rows.length ? stBars(rows.slice(0, 10), Math.max(1, ...rows.map(r => r.v)), r => `${r.v} ${r.v === 1 ? 'game' : 'games'}${r.acc != null ? ` · ${r.acc}%` : ''}`)
      + (rows.length > 10 ? `<p class="muted st-more">+ ${rows.length - 10} more modes</p>` : '')
      : '<p class="muted st-empty">Finish a game and your modes show up here.</p>';
  }
  function renderStRegions() {
    const rows = TOUR_REGIONS.map(r => {
      let seen = 0, ok = 0;
      ACTIVE.filter(c => c.r === r).forEach(c => { const p = Progress.data[c.a2]; if (p) { seen += p.s || 0; ok += p.c || 0; } });
      return { name: r, v: seen ? Math.round(ok / seen * 100) : 0, seen, tip: seen ? `${r}: ${Math.round(ok / seen * 100)}% right over ${seen} answers` : `${r}: not played yet` };
    }).sort((a, b) => (b.seen ? 1 : 0) - (a.seen ? 1 : 0) || b.v - a.v);
    $('#stRegions').innerHTML = rows.some(r => r.seen) ? stBars(rows, 100, r => r.seen ? `${r.v}%` : '—') : '<p class="muted st-empty">Answer a few country questions and your regions show up here.</p>';
  }

  // --- shared tooltip (hover on desktop, tap on phones) ---
  function stTip(e, html) {
    const t = $('#stTipBox');
    if (!e) { t.hidden = true; return; }
    t.innerHTML = html; t.hidden = false;
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.max(8, Math.min(innerWidth - w - 8, e.clientX - w / 2)) + 'px';
    t.style.top = Math.max(8, e.clientY - h - 14) + 'px';
  }
  $('#stats').addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el) stTip(e, esc(el.dataset.tip)); });
  $('#stats').addEventListener('pointermove', e => { const el = e.target.closest('[data-tip]'); if (el) stTip(e, esc(el.dataset.tip)); });
  $('#stats').addEventListener('pointerout', e => { if (e.target.closest('[data-tip]')) stTip(null); });
  $('#stBack').onclick = goHome;

  // =====================================================================
  // Custom Quiz — build your own
  // =====================================================================
  const CQ_TYPES = [['capital', 'Capitals'], ['country', 'Capital → country'], ['flag', 'Flags'], ['typeCapital', 'Type the capital'], ['typeCountry', 'Type the country'],
    ['locate', 'Find on map'], ['identify', 'Name the shape on the map'], ['neighbour', 'Neighbours'], ['capitalClick', 'Click the capital'], ['outline', 'Country outlines'],
    ['flagZoom', 'Flag zoom'], ['currency', 'Currencies'], ['language', 'Languages']];
  const CQ_FILTERS = [
    ['all', 'All countries', () => true],
    ['unmastered', 'Not mastered yet', c => Progress.level(c) < 3],
    ['weak', 'My weak spots', c => { const p = Progress.data[c.a2]; return !!(p && p.s && (p.c / p.s < 0.7 || p.b === 0)); }],
    ['new', 'Never practised', c => { const p = Progress.data[c.a2]; return !p || !p.s; }],
    ['stamped', 'Countries in my passport', c => stamped(c)]
  ];
  const CQ_DEFAULT = { name: '', types: ['capital', 'flag', 'locate'], regions: [], filter: 'all', length: 20, difficulty: 'normal' };
  let cq = null;
  const cqPool = conf => {
    const f = (CQ_FILTERS.find(x => x[0] === conf.filter) || CQ_FILTERS[0])[2];
    return ACTIVE.filter(c => (!conf.regions.length || conf.regions.includes(c.r)) && f(c) && conf.types.some(t => TYPES[t].ok(c)));
  };
  function customSummary(conf) {
    const types = conf.types.map(t => (CQ_TYPES.find(x => x[0] === t) || [, t])[1]);
    const where = conf.regions.length ? conf.regions.join(' & ') : 'World';
    return `${types.length > 2 ? `${types.length} question types` : types.join(' & ')} · ${where}`;
  }
  function showCustom(conf) {
    stopTimers();
    game = null;
    cq = JSON.parse(JSON.stringify(conf || settings.customLast || CQ_DEFAULT));
    renderCustom();
    showScreen('customQuiz');
  }
  function renderCustom() {
    const chip = (group, val, label, on, extra = '') => `<button class="chip ${on ? 'on' : ''}" data-cq="${group}" data-val="${val}">${label}${extra}</button>`;
    $('#cqTypes').innerHTML = CQ_TYPES.map(([t, l]) => chip('types', t, l, cq.types.includes(t))).join('');
    $('#cqRegions').innerHTML = chip('regions', '', 'Whole world', !cq.regions.length) + TOUR_REGIONS.map(r => chip('regions', r, r, cq.regions.includes(r))).join('');
    const base = ACTIVE.filter(c => !cq.regions.length || cq.regions.includes(c.r));
    $('#cqFilter').innerHTML = CQ_FILTERS.map(([id, l, f]) => chip('filter', id, l, cq.filter === id, ` <small>${base.filter(f).length}</small>`)).join('');
    $('#cqLength').innerHTML = [10, 20, 30, 'all'].map(n => chip('length', n, n === 'all' ? 'All of them' : `${n} questions`, String(cq.length) === String(n))).join('');
    $('#cqDiff').innerHTML = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['expert', 'Expert']].map(([d, l]) => chip('difficulty', d, l, cq.difficulty === d)).join('');
    const pool = cq.types.length ? cqPool(cq) : [];
    const n = cq.length === 'all' ? pool.length : Math.min(cq.length, pool.length);
    $('#cqSummary').innerHTML = !cq.types.length ? 'Pick at least one question type.'
      : pool.length ? `<b>${pool.length}</b> ${pool.length === 1 ? 'country matches' : 'countries match'} · <b>${n}</b> ${n === 1 ? 'question' : 'questions'}`
        : 'No countries match these choices — try fewer filters.';
    $('#cqStart').disabled = !n;
    $('#cqName').value = cq.name || '';
    const saved = store.get('customQuizzes', []);
    $('#cqSavedPanel').hidden = !saved.length;
    $('#cqSaved').innerHTML = saved.map((q, i) => `<div class="cq-saved"><div><b>${esc(q.name)}</b><small>${esc(customSummary(q))} · ${q.length === 'all' ? 'all' : q.length} questions</small></div>
      <button class="btn small primary" data-cq-play="${i}">Play</button><button class="btn small ghost" data-cq-edit="${i}">Edit</button><button class="btn small ghost cq-del" data-cq-del="${i}" aria-label="Delete ${esc(q.name)}">✕</button></div>`).join('');
  }
  $('#customQuiz').addEventListener('click', e => {
    const c = e.target.closest('[data-cq]');
    if (c) {
      const { cq: grp, val } = c.dataset;
      if (grp === 'types') cq.types = cq.types.includes(val) ? cq.types.filter(t => t !== val) : [...cq.types, val];
      else if (grp === 'regions') cq.regions = !val ? [] : cq.regions.includes(val) ? cq.regions.filter(r => r !== val) : [...cq.regions, val];
      else if (grp === 'length') cq.length = val === 'all' ? 'all' : Number(val);
      else cq[grp] = val;
      renderCustom(); return;
    }
    const saved = store.get('customQuizzes', []);
    const play = e.target.closest('[data-cq-play]'), edit = e.target.closest('[data-cq-edit]'), del = e.target.closest('[data-cq-del]');
    if (play) runCustom(saved[+play.dataset.cqPlay]);
    if (edit) { cq = JSON.parse(JSON.stringify(saved[+edit.dataset.cqEdit])); renderCustom(); window.scrollTo({ top: $('#cqTypes').offsetTop - 80, behavior: 'smooth' }); }
    if (del && confirm(`Delete “${saved[+del.dataset.cqDel].name}”?`)) { saved.splice(+del.dataset.cqDel, 1); store.set('customQuizzes', saved); renderCustom(); }
  });
  $('#cqName').addEventListener('input', e => { cq.name = e.target.value.slice(0, 40); });
  $('#cqSave').onclick = () => {
    const name = ($('#cqName').value || '').trim();
    if (!name) { toast('Give your quiz a name first.'); $('#cqName').focus(); return; }
    if (!cq.types.length) { toast('Pick at least one question type.'); return; }
    const saved = store.get('customQuizzes', []), conf = { ...cq, name };
    const i = saved.findIndex(q => q.name.toLowerCase() === name.toLowerCase());
    if (i >= 0) saved[i] = conf; else saved.unshift(conf);
    store.set('customQuizzes', saved.slice(0, 12));
    cq = conf;
    toast(i >= 0 ? `Updated “${name}”.` : `Saved “${name}”.`);
    renderCustom();
  };
  $('#cqStart').onclick = () => runCustom(cq);
  $('#cqBack').onclick = goHome;
  function runCustom(conf) {
    const pool = shuffle(cqPool(conf));
    const n = conf.length === 'all' ? pool.length : Math.min(conf.length, pool.length);
    const questions = [];
    for (const c of pool) {
      if (questions.length >= n) break;
      const ok = conf.types.filter(t => TYPES[t].ok(c));
      if (ok.length) questions.push({ c, type: pick(ok) });
    }
    if (!questions.length) { toast('No questions match this quiz.'); return; }
    settings.customLast = { ...conf }; saveSettings();
    startGame('custom', { questions, custom: { ...conf }, difficulty: conf.difficulty });
  }

  // =====================================================================
  // Mini questions — a small quiz engine shared by the new games
  // =====================================================================
  const MINI_TYPES = {
    capital: c => !!c.c, country: c => !!c.c, flag: () => true, flagname: () => true,
    currency: c => c.cur.length > 0, language: c => c.langs.length > 0, neighbour: c => c.nb.some(isActive)
  };
  function miniQ(c, type, diff = 'normal', allowed) {
    const types = (allowed || Object.keys(MINI_TYPES)).filter(t => MINI_TYPES[t](c));
    type = type && MINI_TYPES[type](c) ? type : pick(types.length ? types : ['flagname']);
    const prev = game;
    game = { difficulty: diff };
    let mo;
    try { mo = makeOptions({ c, type: { flag: 'country', flagname: 'flag' }[type] || type }); } finally { game = prev; }
    const asFlag = type === 'flag';
    const opt = label => {
      const right = norm(label) === norm(mo.correct);
      if (asFlag) { const x = NAME_INDEX.get(norm(label)); return { label, right, html: x ? `<img src="${flagUrl(x)}" alt="Flag option">` : esc(label) }; }
      return { label, right, html: esc(label) };
    };
    const prompt = {
      capital: `What is the capital of ${c.n}?`, country: `${c.c} is the capital of…`, flag: `Which is the flag of ${c.n}?`, flagname: 'Which country has this flag?',
      currency: `Which currency is used in ${c.n}?`, language: `Which language is official in ${c.n}?`, neighbour: `Which country borders ${c.n}?`
    }[type];
    return { c, type, prompt, media: type === 'flagname' ? `<img class="mini-flag" src="${flagUrl(c)}" alt="A flag">` : '', options: mo.options.map(opt), correct: mo.correct };
  }
  // Draws a mini question into a box; calls back with true/false once answered
  function miniRender(box, q, onAnswer, opts = {}) {
    box.innerHTML = `<div class="mini">${opts.title ? `<p class="mini-title">${opts.title}</p>` : ''}<p class="mini-q">${esc(q.prompt)}</p>${q.media}
      <div class="mini-opts ${q.type === 'flag' ? 'flags' : ''}">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div><p class="mini-fb"></p></div>`;
    let done = false;
    box.querySelector('.mini-opts').onclick = e => {
      const b = e.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const o = q.options[+b.dataset.i];
      $$('.mini-opt', box).forEach((el, i) => { el.disabled = true; if (q.options[i].right) el.classList.add('right'); });
      if (!o.right) b.classList.add('wrong');
      Sound.play(o.right ? 'good' : 'bad');
      box.querySelector('.mini-fb').innerHTML = o.right ? '✓ Correct!' : `✗ It was <b>${esc(q.correct)}</b>.`;
      Progress.record(q.c, o.right);
      Stats.answer(opts.mode || 'mini', o.right);
      setTimeout(() => onAnswer(o.right, q), opts.delay ?? 900);
    };
  }

  // =====================================================================
  // Explorer Voyages — replay famous journeys stop by stop
  // =====================================================================
  // stop: [place, lon, lat, clue for finding it, what happened there]
  const VOYAGES = [
    { id: 'magellan', who: 'Ferdinand Magellan', icon: '⛵', years: '1519 – 1522', title: 'The first trip around the world',
      intro: 'Five ships and about 270 men set out to find a western sea route to the Spice Islands. Only one ship would make it home.',
      stops: [
        ['Sanlúcar de Barrameda, Spain', -6.35, 36.78, '', 'The fleet left southern Spain in September 1519, paid for by the Spanish king.'],
        ['Canary Islands', -16.25, 28.47, 'First, a short hop south-west to islands off the coast of Africa.', 'The ships stocked up on water, wood and food before crossing the Atlantic.'],
        ['Rio de Janeiro, Brazil', -43.17, -22.9, 'Cross the Atlantic to a big bay on the coast of South America.', 'They arrived in December 1519 and traded with the local Tupi people for food.'],
        ['Río de la Plata', -57.9, -35.0, 'Follow the coast south to a huge, wide river mouth.', 'Magellan hoped this was the passage to the other ocean — but the water turned fresh. It was a river.'],
        ['Puerto San Julián, Argentina', -67.7, -49.3, 'Keep going south along the cold Patagonian coast.', 'The fleet waited out the winter here. Magellan crushed a mutiny, and one ship was wrecked scouting ahead.'],
        ['Strait of Magellan', -70.9, -53.5, 'Find the narrow passage near the very tip of South America.', 'It took 38 days to get through the twisting strait. One ship turned back to Spain on the way.'],
        ['Guam', 144.75, 13.45, 'Cross the enormous ocean on the other side — far, far to the west.', 'After 99 days at sea, with crew dying of scurvy, they finally reached land. Magellan had named the calm ocean the “Pacific”.'],
        ['Mactan, Philippines', 123.97, 10.3, 'Sail a bit further west to an island group in Southeast Asia.', 'Magellan was killed here in April 1521 in a battle against the chief Lapulapu. He never finished the trip.'],
        ['Tidore, Spice Islands', 127.4, 0.68, 'Head south to the famous Spice Islands near the equator.', 'At last: cloves! The two remaining ships loaded up with spices worth a fortune in Europe.'],
        ['Cape of Good Hope', 18.47, -34.35, 'Sail west across the Indian Ocean and round the southern tip of Africa.', 'Juan Sebastián Elcano led the last ship, the Victoria, around Africa, avoiding Portuguese ports.'],
        ['Sanlúcar de Barrameda, Spain', -6.35, 36.78, 'Head north all the way home.', 'In September 1522, just 18 men on one ship got back to Spain — the first people to sail around the whole world.']
      ] },
    { id: 'polo', who: 'Marco Polo', icon: '🐫', years: '1271 – 1295', title: 'Along the Silk Road to China',
      intro: 'A 17-year-old from Venice set out with his father and uncle to visit Kublai Khan, ruler of the Mongol Empire.',
      stops: [
        ['Venice, Italy', 12.33, 45.44, '', 'Marco left Venice in 1271 with his father Niccolò and uncle Maffeo, who had already met the Khan once.'],
        ['Acre', 35.07, 32.93, 'Sail across the Mediterranean to a port on the coast of the Holy Land.', 'They picked up holy oil from Jerusalem — a gift Kublai Khan had asked for.'],
        ['Hormuz', 56.45, 27.1, 'Travel overland through Persia to a port on the Persian Gulf.', 'They planned to sail on to China, but the ships looked too flimsy. They chose to go overland instead.'],
        ['Kashgar', 75.99, 39.47, 'Cross the high Pamir mountains to an oasis city on the Silk Road.', 'A busy trading town at the edge of the Taklamakan desert, full of merchants from everywhere.'],
        ['Dunhuang', 94.66, 40.14, 'Follow the desert route east to an oasis famous for its cave temples.', 'The edge of the Gobi desert. Marco wrote about strange voices that lured travellers away at night.'],
        ['Shangdu (Xanadu)', 116.2, 42.36, 'Head on to the Khan’s summer palace north of China.', 'They finally met Kublai Khan in 1275. Marco described the palace’s marble halls and huge parks.'],
        ['Beijing (Khanbaliq)', 116.4, 39.9, 'Go a little south to the Khan’s great capital city.', 'Marco served the Khan for about 17 years and was amazed by paper money, coal and the postal system.'],
        ['Quanzhou', 118.6, 24.9, 'Travel south to one of the world’s biggest ports on China’s south-east coast.', 'Around 1291 the Polos sailed from here, escorting a Mongol princess to marry a ruler in Persia.'],
        ['Sumatra', 95.3, 5.5, 'Sail south-west to a big island in today’s Indonesia.', 'They were stuck for five months waiting for the monsoon winds to change direction.'],
        ['Venice, Italy', 12.33, 45.44, 'After Persia, travel all the way home.', 'They returned in 1295 after 24 years. Later, in a prison in Genoa, Marco told his story to a writer — and it became a bestseller.']
      ] },
    { id: 'zhenghe', who: 'Admiral Zheng He', icon: '🐉', years: '1405 – 1433', title: 'China’s treasure fleets',
      intro: 'Zheng He led seven giant fleets for the Ming emperor — up to 300 ships and 27,000 sailors, some of the biggest wooden ships ever built.',
      stops: [
        ['Nanjing, China', 118.8, 32.06, '', 'The fleets were built and sailed from here, then the capital of Ming China.'],
        ['Champa (Vietnam)', 109.2, 13.8, 'Sail south along the coast to a kingdom in today’s Vietnam.', 'A friendly kingdom and the first stop on most voyages.'],
        ['Malacca', 102.25, 2.2, 'Head south-west to a port on the narrow strait between Malaysia and Sumatra.', 'Zheng He built a fortified base and warehouses here. The strait was the gateway to the Indian Ocean.'],
        ['Galle, Sri Lanka', 80.2, 6.03, 'Cross the Bay of Bengal to the southern tip of a big island.', 'He left a stone here in 1409 with a message written in three languages: Chinese, Tamil and Persian.'],
        ['Calicut, India', 75.78, 11.25, 'Sail north-west to a pepper port on India’s south-west coast.', 'The main trading stop of the early voyages — pepper, gems and cotton went back to China.'],
        ['Hormuz', 56.45, 27.1, 'Cross the Arabian Sea to the entrance of the Persian Gulf.', 'A rich market town where traders from Persia and Arabia sold horses, pearls and carpets.'],
        ['Malindi, Kenya', 40.1, -3.2, 'Sail all the way to the coast of East Africa.', 'Malindi sent a giraffe to the emperor. In China people thought it was a qilin, a lucky mythical animal.']
      ] },
    { id: 'battuta', who: 'Ibn Battuta', icon: '🕌', years: '1325 – 1354', title: 'The greatest traveller of the Middle Ages',
      intro: 'A 21-year-old from Morocco left home to go on pilgrimage to Mecca — and kept travelling for almost 30 years.',
      stops: [
        ['Tangier, Morocco', -5.8, 35.77, '', 'He left his home town in 1325, travelling alone on a donkey at first.'],
        ['Cairo, Egypt', 31.24, 30.04, 'Travel east along the coast of North Africa to a huge city on the Nile.', 'He called Cairo “the mother of cities” — at the time it was one of the biggest cities in the world.'],
        ['Damascus, Syria', 36.3, 33.5, 'Head north-east into the Levant.', 'He studied here for a few weeks and joined the pilgrim caravan heading south.'],
        ['Mecca', 39.83, 21.42, 'Follow the pilgrim road south through Arabia.', 'He completed the Hajj — and decided to keep exploring the world.'],
        ['Kilwa', 39.51, -8.96, 'Sail down the coast of East Africa to a rich island trading city.', 'He called Kilwa one of the most beautiful cities in the world. It grew rich on gold from inland Africa.'],
        ['Delhi, India', 77.2, 28.6, 'After crossing Central Asia, go to the capital of a sultanate in northern India.', 'The sultan made him a judge. He stayed about seven years, rich but often in danger.'],
        ['Maldives', 73.5, 4.17, 'Sail to a chain of tiny coral islands in the Indian Ocean.', 'He became the islands’ chief judge and married into local families.'],
        ['Quanzhou, China', 118.6, 24.9, 'Sail east all the way to a great port in China.', 'He saw huge Chinese junks and was amazed by paper money and porcelain.'],
        ['Timbuktu, Mali', -3.0, 16.77, 'Back home, cross the Sahara desert to a famous city on the Niger river.', 'In 1352 he visited the Mali Empire, the richest kingdom in West Africa.'],
        ['Fez, Morocco', -5.0, 34.03, 'Return north to a royal city in Morocco.', 'The sultan asked him to tell his story. His book, the Rihla, describes about 117,000 km of travel.']
      ] },
    { id: 'cook', who: 'James Cook', icon: '🧭', years: '1768 – 1771', title: 'The first voyage of the Endeavour',
      intro: 'A British navy captain set out to watch the planet Venus cross the sun — and to look for a mysterious southern continent.',
      stops: [
        ['Plymouth, England', -4.14, 50.37, '', 'The Endeavour left in August 1768 with 94 people, including scientists and artists.'],
        ['Rio de Janeiro, Brazil', -43.17, -22.9, 'Cross the Atlantic to a big harbour in South America.', 'The Portuguese governor thought they were spies and wouldn’t let the scientists go ashore.'],
        ['Tahiti', -149.5, -17.5, 'Round Cape Horn and sail deep into the Pacific to a tropical island.', 'On 3 June 1769 they watched Venus pass across the sun to help measure the distance from the Earth to the sun.'],
        ['New Zealand', 178.0, -38.67, 'Sail south-west to search for the southern land.', 'Cook spent six months mapping both main islands — with remarkable accuracy.'],
        ['Botany Bay, Australia', 151.2, -34.0, 'Head west across the Tasman Sea.', 'In April 1770 they landed on the east coast of Australia. The scientists found hundreds of new plants.'],
        ['Great Barrier Reef', 145.25, -15.47, 'Sail north along the coast, inside a giant coral reef.', 'The Endeavour hit the reef and almost sank. The crew spent seven weeks repairing it on the shore.'],
        ['Batavia (Jakarta)', 106.8, -6.1, 'Sail west to the Dutch trading city on the island of Java.', 'The ship was repaired, but many of the crew caught malaria and dysentery here.'],
        ['Cape Town, South Africa', 18.42, -33.92, 'Cross the Indian Ocean to the southern tip of Africa.', 'They rested and restocked at the Dutch colony at the Cape.'],
        ['England', 1.4, 51.22, 'Sail north all the way home.', 'The Endeavour returned in July 1771. Cook was soon sent out again — he made three great voyages in total.']
      ] },
    { id: 'columbus', who: 'Christopher Columbus', icon: '🌊', years: '1492 – 1493', title: 'Sailing west to reach Asia',
      intro: 'Columbus believed he could reach Asia by sailing west. He had three small ships: the Santa María, the Pinta and the Niña.',
      stops: [
        ['Palos de la Frontera, Spain', -6.89, 37.23, '', 'The three ships left on 3 August 1492, paid for by Queen Isabella and King Ferdinand of Spain.'],
        ['La Gomera, Canary Islands', -17.1, 28.1, 'First sail south-west to islands off Africa.', 'They repaired the Pinta’s rudder and took on supplies, then headed into the unknown.'],
        ['San Salvador, Bahamas', -74.5, 24.05, 'Sail west across the open Atlantic for over a month.', 'On 12 October 1492 they reached an island in the Bahamas. Columbus thought he was near Asia.'],
        ['Cuba', -75.7, 21.1, 'Head south-west to a large island.', 'Columbus was sure this was part of China or Japan and sent men inland to find the emperor.'],
        ['Hispaniola', -72.0, 19.7, 'Sail east to the next big island (today Haiti and the Dominican Republic).', 'The Santa María ran aground on Christmas Day. Columbus left 39 men behind in a small fort.'],
        ['Azores', -25.0, 37.0, 'Sail back north-east across the Atlantic to Portuguese islands.', 'A terrible storm nearly sank the Niña on the way back.'],
        ['Lisbon, Portugal', -9.14, 38.71, 'Another storm pushes you to a capital city on the Atlantic coast.', 'Columbus met the King of Portugal, who was not pleased that Spain had won the race.'],
        ['Palos de la Frontera, Spain', -6.89, 37.23, 'Sail the last bit home.', 'He arrived in March 1493 as a hero — though he never accepted that he had found a “New World”.']
      ] },
    { id: 'amundsen', who: 'Roald Amundsen', icon: '🐕', years: '1910 – 1912', title: 'The race to the South Pole',
      intro: 'Everyone thought the Norwegian was heading to the North Pole. Secretly, he was racing the British explorer Robert Scott to the South Pole.',
      stops: [
        ['Oslo, Norway', 10.75, 59.9, '', 'The ship Fram left in August 1910 with 19 men and nearly 100 sled dogs.'],
        ['Madeira', -16.9, 32.65, 'Sail south to an island off the coast of Morocco.', 'Here Amundsen finally told his crew the real plan: the South Pole. He sent Scott a telegram: “Proceeding south”.'],
        ['Bay of Whales, Antarctica', -164.0, -78.5, 'Sail all the way to the giant Ross Ice Shelf in Antarctica.', 'They built their base, Framheim, on the ice shelf in January 1911 and waited out the dark winter.'],
        ['South Pole', 0, -90, 'Sledge to the very bottom of the world.', 'On 14 December 1911 they reached the pole — 34 days before Scott, who died on the way back.'],
        ['Hobart, Tasmania', 147.33, -42.88, 'Sail north to the nearest telegraph to tell the world.', 'In March 1912 Amundsen sent the news of his victory around the world from here.']
      ] }
  ];
  let vy = null;
  function showVoyagesHome() {
    stopTimers(); game = null; vy = null;
    showScreen('voyages');
    $('#vyPlay').hidden = true; $('#vyHome').hidden = false;
    const best = store.get('vy:best', {});
    $('#vyHome').innerHTML = `<p class="tm-lead">Pick a famous journey and follow in the explorer’s footsteps. At every stop you get a clue — click where you think they went next. The closer you are, the more points you get, and you learn what happened there.</p>
      <div class="tm-eras">${VOYAGES.map(v => {
        const b = best[v.id], max = (v.stops.length - 1) * 100;
        return `<button class="tm-era" data-vy="${v.id}"><span class="tm-ic">${v.icon}</span><b>${esc(v.who)}</b><small class="tm-yrs">${v.years}</small><small>${esc(v.title)} · ${v.stops.length - 1} stops</small>
          <span class="tm-stars">${[1, 2, 3].map(k => `<i class="${b != null && vyStars(b / max) >= k ? 'on' : ''}">★</i>`).join('')}<em>${b != null ? `best ${b} pts` : 'not sailed yet'}</em></span></button>`;
      }).join('')}</div>`;
    $$('[data-vy]', $('#vyHome')).forEach(b => b.onclick = () => startVoyage(b.dataset.vy));
  }
  const vyStars = f => f >= 0.8 ? 3 : f >= 0.6 ? 2 : f >= 0.35 ? 1 : 0;
  function startVoyage(id) {
    const v = VOYAGES.find(x => x.id === id);
    vy = { v, i: 1, score: 0, start: Date.now(), log: [] };
    $('#vyHome').hidden = true; $('#vyPlay').hidden = false;
    $('#vyWho').textContent = `${v.who} · ${v.years}`;
    MapView.load().then(() => {
      if (!vy || vy.v !== v) return;
      MapView.prepare($('#vyMapSlot'), {});
      MapView.clearFx();
      MapView.onPoint = vyClick;
      const s0 = v.stops[0];
      MapView.drawPoint([s0[1], s0[2]], 'fx-target vy-stop');
      const lls = v.stops.map(s => [s[1], s[2]]), b = MapView.pointsBounds(lls, 60);
      if (b[1][0] - b[0][0] < MapView.W * 0.7 && !lls.some(p => p[1] < -80)) MapView.zoomToBounds(b, 4, 0.95); else MapView.resetView('All');
      vyAsk();
    });
    $('#vyStory').innerHTML = `<p class="tm-what">${esc(v.title)}</p><p class="tm-story">${esc(v.intro)}</p><p class="tm-story"><b>Start:</b> ${esc(v.stops[0][0])}. ${esc(v.stops[0][4])}</p>`;
  }
  function vyAsk() {
    const v = vy.v, s = v.stops[vy.i];
    vy.answered = false;
    $('#vyCount').textContent = `Stop ${vy.i} of ${v.stops.length - 1}`;
    $('#vyScore').textContent = `${vy.score} pts`;
    $('#vyBar').style.width = `${(vy.i - 1) / (v.stops.length - 1) * 100}%`;
    $('#vyClue').innerHTML = `<p class="eyebrow">Where did they go next?</p><p class="vy-clue">${esc(s[3])}</p><p class="muted vy-tap">Click on the map.</p>`;
    $('#vyNext').hidden = true;
  }
  function vyClick(ll) {
    if (!vy || vy.answered) return;
    vy.answered = true;
    const v = vy.v, s = v.stops[vy.i], prev = v.stops[vy.i - 1], target = [s[1], s[2]], from = [prev[1], prev[2]];
    const d = haversine(ll, target), leg = haversine(from, target);
    const tol = Math.min(1500, Math.max(300, leg * 0.3));
    const pts = d <= tol * 0.2 ? 100 : Math.max(0, Math.round(100 * (1 - (d - tol * 0.2) / (tol * 1.8))));
    const ok = d <= tol;
    vy.score += pts; vy.log.push([s, pts, d]);
    Stats.answer('voyages', ok); Sound.play(pts >= 70 ? 'good' : pts > 0 ? 'soft' : 'bad');
    MapView.drawClick(ll);
    MapView.drawLine(ll, target, 'fx-link bad vy-miss');
    MapView.drawLine(from, target, 'fx-link vy-route');
    MapView.drawPoint(target, 'fx-target vy-stop');
    const km = (Math.round(d / 10) * 10).toLocaleString('en-US');
    $('#vyScore').textContent = `${vy.score} pts`;
    $('#vyClue').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${pts === 100 ? '🎯 Spot on!' : ok ? `✓ Close — about ${km} km off.` : `✗ About ${km} km off.`} <b>+${pts}</b></p>`;
    $('#vyStory').innerHTML = `<p class="tm-what">📍 ${esc(s[0])}</p><p class="tm-story">${esc(s[4])}</p>`;
    $('#vyNext').hidden = false;
    $('#vyNext').textContent = vy.i + 1 < v.stops.length ? 'Next stop →' : 'Finish the voyage →';
    $('#vyNext').focus({ preventScroll: true });
  }
  $('#vyNext').onclick = () => { if (!vy) return; vy.i++; if (vy.i < vy.v.stops.length) vyAsk(); else vyEnd(); };
  function vyEnd() {
    const g = vy, v = g.v, secs = Math.round((Date.now() - g.start) / 1000), max = (v.stops.length - 1) * 100, stars = vyStars(g.score / max);
    const best = store.get('vy:best', {}), prev = best[v.id], isBest = prev == null || g.score > prev;
    if (isBest) { best[v.id] = g.score; store.set('vy:best', best); }
    Events.set('vyDone', VOYAGES.filter(x => best[x.id] != null).length);
    Events.max('vyBestPct', Math.round(g.score / max * 100));
    Stats.game('voyages', secs); Events.addMode('voyages');
    Sound.play('done'); if (stars === 3) Confetti.burst(80);
    XP.add(8 + Math.round(g.score / 40));
    $('#rMode').textContent = 'Explorer Voyages';
    $('#rTitle').textContent = stars === 3 ? `You navigated like ${v.who}!` : stars === 2 ? 'Fine seafaring!' : stars === 1 ? 'You made it home — just about.' : 'Lost at sea… try again!';
    $('#rBadges').innerHTML = `<span class="r-badge">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>` + (isBest && prev != null ? '<span class="r-badge">New best</span>' : '');
    $('#rStats').innerHTML = [[g.score, `of ${max} points`], [g.log.filter(x => x[1] >= 70).length, 'great guesses'], [`${Math.round(g.log.reduce((n, x) => n + x[2], 0) / g.log.length).toLocaleString('en-US')} km`, 'average miss'], [fmtDur(secs), 'time']]
      .map(([val, l]) => `<div class="stat"><b>${val}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'The voyage';
    $('#rMistakes').innerHTML = g.log.map(([s, pts]) => `<li><span class="vy-pts">${pts}</span><div><b>${esc(s[0])}</b><span>${esc(s[4])}</span></div></li>`).join('');
    setResultButtons({ again: ['Sail it again', () => { showScreen('voyages'); startVoyage(v.id); }], next: ['Pick another voyage', showVoyagesHome] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    vy = null;
  }
  $('#vyQuit').onclick = () => { if (vy) { vy = null; showVoyagesHome(); } else goHome(); };
  document.addEventListener('keydown', ev => { if (vy && $('#voyages').classList.contains('active') && ev.key === 'Enter' && !$('#vyNext').hidden) { ev.preventDefault(); $('#vyNext').click(); } });

  const TZ_ZONES = {
    dz: 'Africa/Algiers', ao: 'Africa/Luanda', bj: 'Africa/Porto-Novo', bw: 'Africa/Gaborone', bf: 'Africa/Ouagadougou', bi: 'Africa/Bujumbura', cv: 'Atlantic/Cape_Verde', cm: 'Africa/Douala',
    cf: 'Africa/Bangui', td: 'Africa/Ndjamena', km: 'Indian/Comoro', cd: 'Africa/Kinshasa', cg: 'Africa/Brazzaville', dj: 'Africa/Djibouti', eg: 'Africa/Cairo', gq: 'Africa/Malabo',
    er: 'Africa/Asmara', sz: 'Africa/Mbabane', et: 'Africa/Addis_Ababa', ga: 'Africa/Libreville', gm: 'Africa/Banjul', gh: 'Africa/Accra', gn: 'Africa/Conakry', gw: 'Africa/Bissau',
    ci: 'Africa/Abidjan', ke: 'Africa/Nairobi', ls: 'Africa/Maseru', lr: 'Africa/Monrovia', ly: 'Africa/Tripoli', mg: 'Indian/Antananarivo', mw: 'Africa/Blantyre', ml: 'Africa/Bamako',
    mr: 'Africa/Nouakchott', mu: 'Indian/Mauritius', ma: 'Africa/Casablanca', mz: 'Africa/Maputo', na: 'Africa/Windhoek', ne: 'Africa/Niamey', ng: 'Africa/Lagos', rw: 'Africa/Kigali',
    st: 'Africa/Sao_Tome', sn: 'Africa/Dakar', sc: 'Indian/Mahe', sl: 'Africa/Freetown', so: 'Africa/Mogadishu', za: 'Africa/Johannesburg', ss: 'Africa/Juba', sd: 'Africa/Khartoum',
    tz: 'Africa/Dar_es_Salaam', tg: 'Africa/Lome', tn: 'Africa/Tunis', ug: 'Africa/Kampala', zm: 'Africa/Lusaka', zw: 'Africa/Harare',
    af: 'Asia/Kabul', am: 'Asia/Yerevan', az: 'Asia/Baku', bh: 'Asia/Bahrain', bd: 'Asia/Dhaka', bt: 'Asia/Thimphu', bn: 'Asia/Brunei', kh: 'Asia/Phnom_Penh', cn: 'Asia/Shanghai',
    ge: 'Asia/Tbilisi', in: 'Asia/Kolkata', id: 'Asia/Jakarta', ir: 'Asia/Tehran', iq: 'Asia/Baghdad', il: 'Asia/Jerusalem', jp: 'Asia/Tokyo', jo: 'Asia/Amman', kz: 'Asia/Almaty',
    kw: 'Asia/Kuwait', kg: 'Asia/Bishkek', la: 'Asia/Vientiane', lb: 'Asia/Beirut', my: 'Asia/Kuala_Lumpur', mv: 'Indian/Maldives', mn: 'Asia/Ulaanbaatar', mm: 'Asia/Yangon',
    np: 'Asia/Kathmandu', kp: 'Asia/Pyongyang', om: 'Asia/Muscat', pk: 'Asia/Karachi', ps: 'Asia/Hebron', ph: 'Asia/Manila', qa: 'Asia/Qatar', sa: 'Asia/Riyadh', sg: 'Asia/Singapore',
    kr: 'Asia/Seoul', lk: 'Asia/Colombo', sy: 'Asia/Damascus', tw: 'Asia/Taipei', tj: 'Asia/Dushanbe', th: 'Asia/Bangkok', tl: 'Asia/Dili', tr: 'Europe/Istanbul', tm: 'Asia/Ashgabat',
    ae: 'Asia/Dubai', uz: 'Asia/Tashkent', vn: 'Asia/Ho_Chi_Minh', ye: 'Asia/Aden',
    al: 'Europe/Tirane', ad: 'Europe/Andorra', at: 'Europe/Vienna', by: 'Europe/Minsk', be: 'Europe/Brussels', ba: 'Europe/Sarajevo', bg: 'Europe/Sofia', hr: 'Europe/Zagreb',
    cy: 'Asia/Nicosia', cz: 'Europe/Prague', dk: 'Europe/Copenhagen', ee: 'Europe/Tallinn', fi: 'Europe/Helsinki', fr: 'Europe/Paris', de: 'Europe/Berlin', gr: 'Europe/Athens',
    hu: 'Europe/Budapest', is: 'Atlantic/Reykjavik', ie: 'Europe/Dublin', it: 'Europe/Rome', xk: 'Europe/Belgrade', lv: 'Europe/Riga', li: 'Europe/Vaduz', lt: 'Europe/Vilnius',
    lu: 'Europe/Luxembourg', mt: 'Europe/Malta', md: 'Europe/Chisinau', mc: 'Europe/Monaco', me: 'Europe/Podgorica', nl: 'Europe/Amsterdam', mk: 'Europe/Skopje', no: 'Europe/Oslo',
    pl: 'Europe/Warsaw', pt: 'Europe/Lisbon', ro: 'Europe/Bucharest', ru: 'Europe/Moscow', sm: 'Europe/San_Marino', rs: 'Europe/Belgrade', sk: 'Europe/Bratislava', si: 'Europe/Ljubljana',
    es: 'Europe/Madrid', se: 'Europe/Stockholm', ch: 'Europe/Zurich', ua: 'Europe/Kyiv', gb: 'Europe/London', va: 'Europe/Vatican',
    ag: 'America/Antigua', bs: 'America/Nassau', bb: 'America/Barbados', bz: 'America/Belize', ca: 'America/Toronto', cr: 'America/Costa_Rica', cu: 'America/Havana', dm: 'America/Dominica',
    do: 'America/Santo_Domingo', sv: 'America/El_Salvador', gd: 'America/Grenada', gt: 'America/Guatemala', ht: 'America/Port-au-Prince', hn: 'America/Tegucigalpa', jm: 'America/Jamaica',
    mx: 'America/Mexico_City', ni: 'America/Managua', pa: 'America/Panama', kn: 'America/St_Kitts', lc: 'America/St_Lucia', vc: 'America/St_Vincent', tt: 'America/Port_of_Spain',
    us: 'America/New_York', ar: 'America/Argentina/Buenos_Aires', bo: 'America/La_Paz', br: 'America/Sao_Paulo', cl: 'America/Santiago', co: 'America/Bogota', ec: 'America/Guayaquil',
    gy: 'America/Guyana', py: 'America/Asuncion', pe: 'America/Lima', sr: 'America/Paramaribo', uy: 'America/Montevideo', ve: 'America/Caracas',
    au: 'Australia/Sydney', fj: 'Pacific/Fiji', ki: 'Pacific/Tarawa', mh: 'Pacific/Majuro', fm: 'Pacific/Pohnpei', nr: 'Pacific/Nauru', nz: 'Pacific/Auckland', pw: 'Pacific/Palau',
    pg: 'Pacific/Port_Moresby', ws: 'Pacific/Apia', sb: 'Pacific/Guadalcanal', to: 'Pacific/Tongatapu', tv: 'Pacific/Funafuti', vu: 'Pacific/Efate'
  };
  // =====================================================================
  // Around the Clock — time zones, day and night
  // =====================================================================
  const TZ_ALIAS = { 'Europe/Kyiv': 'Europe/Kiev', 'Asia/Yangon': 'Asia/Rangoon', 'Asia/Kolkata': 'Asia/Calcutta', 'Asia/Ho_Chi_Minh': 'Asia/Saigon', 'Asia/Kathmandu': 'Asia/Katmandu' };
  const tzCache = {};
  function tzOffset(zone, date = new Date()) {    // minutes ahead of UTC, null if this browser doesn't know the zone
    const key = zone + Math.floor(date / 36e5);
    if (key in tzCache) return tzCache[key];
    let out = null;
    for (const z of [zone, TZ_ALIAS[zone]].filter(Boolean)) {
      try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(date);
        const g = t => +parts.find(p => p.type === t).value;
        const local = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
        out = Math.round((local - Math.floor(date / 6e4) * 6e4) / 9e5) * 15; break;
      } catch (e) { /* unknown zone in this browser */ }
    }
    return (tzCache[key] = out);
  }
  const fmtOff = m => `UTC${m < 0 ? '−' : '+'}${Math.floor(Math.abs(m) / 60)}${Math.abs(m) % 60 ? ':' + String(Math.abs(m) % 60).padStart(2, '0') : ''}`;
  const fmtClock = mins => { const m = ((mins % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const dayShift = mins => mins >= 1440 ? ' (next day)' : mins < 0 ? ' (the day before)' : '';
  const diffText = m => { const h = Math.floor(Math.abs(m) / 60), r = Math.abs(m) % 60; return `${h ? `${h} hour${h === 1 ? '' : 's'}` : ''}${h && r ? ' and ' : ''}${r ? `${r} minutes` : ''}`; };
  function sunNow(date = new Date()) {
    const d = (date - Date.UTC(2000, 0, 1, 12)) / 864e5, rad = Math.PI / 180;
    const g = (357.529 + 0.98560028 * d) * rad, q = (280.459 + 0.98564736 * d) % 360;
    const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
    const RA = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad, E = ((q - RA) % 360 + 540) % 360 - 180;
    const dec = Math.asin(Math.sin(e) * Math.sin(L)) / rad;
    const utc = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
    return { lon: ((15 * (12 - utc) - E) + 540) % 360 - 180, lat: dec };
  }
  function sunAlt([lon, lat], sun) {
    const r = Math.PI / 180;
    return Math.asin(Math.sin(lat * r) * Math.sin(sun.lat * r) + Math.cos(lat * r) * Math.cos(sun.lat * r) * Math.cos((lon - sun.lon) * r)) / r;
  }
  const isMorning = ([lon], sun) => ((lon - sun.lon + 540) % 360 - 180) < 0;   // west of the sun = it hasn't reached noon yet
  const TZ_FACTS = [
    ['How many time zones does China use?', '1', ['1', '3', '5', '4'], 'China is about as wide as five time zones, but the whole country uses Beijing time (UTC+8). In the far west the sun can rise at 10 in the morning!'],
    ['Which country’s time is 45 minutes off the hour?', 'Nepal', ['Nepal', 'India', 'Iran', 'Japan'], 'Nepal uses UTC+5:45 — 15 minutes ahead of India. Only a few places in the world use a 45-minute offset.'],
    ['Which country is the first to start each new day?', 'Kiribati', ['Kiribati', 'New Zealand', 'Japan', 'Fiji'], 'Kiribati’s Line Islands are at UTC+14 — the earliest time zone on Earth. They see New Year before anyone else.'],
    ['Which country has the most time zones (counting overseas territories)?', 'France', ['France', 'Russia', 'United States', 'China'], 'Thanks to islands all over the world, France has 12 time zones. Russia has the most on one piece of land: 11.'],
    ['How many time zones does Russia have?', '11', ['11', '7', '9', '15'], 'Russia stretches from Kaliningrad (UTC+2) to Kamchatka (UTC+12). When it’s evening in Moscow, it’s already the next morning in the far east.'],
    ['Which country skipped a whole day in 2011 to move across the date line?', 'Samoa', ['Samoa', 'Tonga', 'Fiji', 'Kiribati'], 'Samoa jumped from 29 to 31 December 2011, so its time would match Australia and New Zealand, its biggest trading partners.'],
    ['Where is “zero” for the world’s time zones measured from?', 'Greenwich, London', ['Greenwich, London', 'Paris', 'Rome', 'Washington'], 'The prime meridian runs through Greenwich in London. Time zones are counted from there: UTC used to be called GMT, Greenwich Mean Time.'],
    ['India’s whole country uses which time?', 'UTC+5:30', ['UTC+5:30', 'UTC+5', 'UTC+6', 'UTC+4:30'], 'India uses one half-hour time zone for the whole country, set halfway between its east and west.'],
    ['What happens when you fly west across the International Date Line?', 'You skip ahead a day', ['You skip ahead a day', 'You go back a day', 'Nothing happens', 'You lose one hour'], 'Going west across the date line (from America to Asia) the date jumps forward a day. Going east, you get to live the same day twice.'],
    ['Why do countries far from the equator change their clocks in summer?', 'To have more daylight in the evening', ['To have more daylight in the evening', 'Because the Earth spins slower', 'To save fuel for planes', 'Because of the moon'], 'Summer time moves an hour of daylight from the very early morning to the evening. Most countries near the equator don’t bother — their days hardly change.']
  ];
  let ck = null;
  function ckPool() {
    const now = new Date();
    return ACTIVE.filter(c => TZ_ZONES[c.a2] && tzOffset(TZ_ZONES[c.a2], now) != null && c.cap);
  }
  function startClock() {
    stopTimers(); game = null;
    const pool = ckPool(), byPop = pool.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0)), known = byPop.slice(0, 70);
    if (pool.length < 8) { toast('Your browser doesn’t know enough time zones for this game.'); return; }
    const plan = shuffle(['convert', 'convert', 'convert', 'ahead', 'now', 'now', 'daynight', 'daynight', 'sun']).concat([]);
    const facts = shuffle(TZ_FACTS).slice(0, 1);
    plan.splice(3 + Math.floor(Math.random() * 5), 0, 'fact');
    ck = { qs: plan.map((k, i) => ({ kind: k, fact: k === 'fact' ? facts[0] : null })), i: 0, right: 0, start: Date.now(), known, pool, log: [] };
    showScreen('clock');
    ckAsk();
  }
  function ckPair(known, minDiff = 60) {
    const now = new Date();
    for (let g = 0; g < 200; g++) {
      const a = pick(known), b = pick(known);
      if (a === b) continue;
      const oa = tzOffset(TZ_ZONES[a.a2], now), ob = tzOffset(TZ_ZONES[b.a2], now);
      if (Math.abs(oa - ob) >= minDiff) return [a, b, oa, ob];
    }
  }
  function ckBuild(q) {
    const now = new Date(), K = ck.known, opt = (html, right) => ({ html, right });
    const city = c => `<b>${esc(c.c)}</b> <span class="ck-country">(${esc(c.n)})</span>`;
    if (q.kind === 'convert') {
      const [a, b, oa, ob] = ckPair(K), base = (6 + Math.floor(Math.random() * 15)) * 60 + (Math.random() < .3 ? 30 : 0), diff = ob - oa, ans = base + diff;
      const wrongs = [base - diff, ans + 60, ans - 60, ans + 120, base].filter(m => fmtClock(m) !== fmtClock(ans));
      const uniq = [...new Map(wrongs.map(m => [fmtClock(m), m])).values()].slice(0, 3);
      Object.assign(q, { a, b, prompt: `It’s <b>${fmtClock(base)}</b> in ${city(a)}. What time is it in ${city(b)}?`,
        options: shuffle([opt(fmtClock(ans) + dayShift(ans), true), ...uniq.map(m => opt(fmtClock(m) + dayShift(m), false))]),
        correct: fmtClock(ans) + dayShift(ans),
        story: `Right now ${esc(b.c)} is on ${fmtOff(ob)} and ${esc(a.c)} on ${fmtOff(oa)}, so ${esc(b.c)} is <b>${diffText(diff)} ${diff > 0 ? 'ahead' : 'behind'}</b>.`, map: [a, b] });
    } else if (q.kind === 'ahead') {
      let set;
      for (let g = 0; g < 200; g++) { set = shuffle(K).slice(0, 4); const offs = set.map(c => tzOffset(TZ_ZONES[c.a2], now)); if (new Set(offs).size === 4) break; }
      const offs = set.map(c => tzOffset(TZ_ZONES[c.a2], now)), top = set[offs.indexOf(Math.max(...offs))];
      Object.assign(q, { prompt: 'In which of these cities is it <b>latest in the day</b> right now?', options: set.map(c => opt(`${esc(c.c)} <span class="ck-country">(${esc(c.n)})</span>`, c === top)), correct: top.c,
        story: set.map((c, i) => [c, offs[i]]).sort((x, y) => y[1] - x[1]).map(([c, o]) => `${esc(c.c)}: <b>${fmtClock(Math.floor((now / 6e4 + o) % 1440))}</b> (${fmtOff(o)})`).join('<br>') + '<br>Further east usually means later in the day.', map: set });
    } else if (q.kind === 'now') {
      const [a, b, oa, ob] = ckPair(K, 120), nowUtc = Math.floor(now / 6e4) % 1440;
      const others = shuffle(K.filter(c => c !== a && c !== b && Math.abs(tzOffset(TZ_ZONES[c.a2], now) - ob) >= 60));
      const picks = [];
      for (const c of others) { const o = tzOffset(TZ_ZONES[c.a2], now); if (!picks.some(p => Math.abs(tzOffset(TZ_ZONES[p.a2], now) - o) < 60)) picks.push(c); if (picks.length === 3) break; }
      Object.assign(q, { prompt: `Right now it’s <b>${fmtClock(nowUtc + oa)}</b> in ${city(a)}. In which city is it <b>${fmtClock(nowUtc + ob)}</b>?`,
        options: shuffle([opt(`${esc(b.c)} <span class="ck-country">(${esc(b.n)})</span>`, true), ...picks.map(c => opt(`${esc(c.c)} <span class="ck-country">(${esc(c.n)})</span>`, false))]), correct: b.c,
        story: `${esc(b.c)} is on ${fmtOff(ob)}, which is ${diffText(ob - oa)} ${ob > oa ? 'ahead of' : 'behind'} ${esc(a.c)} (${fmtOff(oa)}).`, map: [a, b] });
    } else if (q.kind === 'daynight') {
      const sun = sunNow(now);
      let c, alt;
      for (let g = 0; g < 50; g++) { c = pick(ck.pool); alt = sunAlt(c.cap, sun); if (Math.abs(alt) > 4) break; }
      const state = alt > 6 ? 'day' : alt < -6 ? 'night' : 'twilight', local = fmtClock(Math.floor(now / 6e4) % 1440 + tzOffset(TZ_ZONES[c.a2], now));
      const twi = isMorning(c.cap, sun) ? 'Sunrise' : 'Sunset';
      Object.assign(q, { c, prompt: `Look at the map. Is it day or night in ${city(c)} right now?`, sunMap: true,
        options: [opt('☀️ Day', state === 'day'), opt('🌙 Night', state === 'night'), opt(`🌅 ${twi}`, state === 'twilight')], correct: state === 'day' ? 'Day' : state === 'night' ? 'Night' : twi,
        story: `It’s ${local} in ${esc(c.c)} and the sun is ${alt > 0 ? `${Math.round(alt)}° above` : `${Math.round(-alt)}° below`} the horizon. The dark part of the map is where it’s night right now — the Earth turns towards the east, so the night moves west.`, map: [c] });
    } else if (q.kind === 'sun') {
      const rising = Math.random() < .5;
      Object.assign(q, { rising, prompt: `Click a place on the map where the <b>sun is ${rising ? 'rising' : 'setting'}</b> right now.`, sunMap: true, click: true, options: [] });
    } else {
      const [prompt, correct, opts, story] = q.fact;
      Object.assign(q, { prompt: esc(prompt), options: shuffle(opts.map(o => opt(esc(o), o === correct))), correct, story: esc(story) });
    }
    return q;
  }
  function ckDrawSun() {
    const sun = sunNow(), anti = [sun.lon + 180, -sun.lat];
    MapView.addFx({ t: 'geo', g: d3.geoCircle().center(anti).radius(90)(), cls: 'fx-night' });
    MapView.addFx({ t: 'geo', g: d3.geoCircle().center(anti).radius(80)(), cls: 'fx-night deep' });
    MapView.addFx({ t: 'pt', ll: [sun.lon, sun.lat], cls: 'fx-sun' });
  }
  function ckAsk() {
    const q = ckBuild(ck.qs[ck.i]);
    $('#ckCount').textContent = `Question ${ck.i + 1} of ${ck.qs.length}`;
    $('#ckBar').style.width = `${ck.i / ck.qs.length * 100}%`;
    const tick = () => { if (!ck) return; const d = new Date(); $('#ckUtc').textContent = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
    tick(); clearInterval(ck.timer); ck.timer = setInterval(tick, 10000);
    const box = $('#ckQ');
    box.innerHTML = `<div class="mini"><p class="mini-q">${q.prompt}</p>${q.click ? '<p class="muted vy-tap">Tip: the sun icon is where it’s noon. Sunrise and sunset happen along the edge of the dark area.</p>' : `<div class="mini-opts ${q.options.length === 3 ? 'three' : ''}">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div>`}</div>`;
    $('#ckFact').hidden = true;
    const slot = $('#ckMapSlot');
    slot.hidden = !q.sunMap;
    if (q.sunMap) MapView.load().then(() => {
      if (!ck || ck.qs[ck.i] !== q) return;
      MapView.prepare(slot, {});
      MapView.clearFx();
      ckDrawSun();
      if (q.click) MapView.onPoint = ll => ckClick(q, ll);
      MapView.resetView('All');
    });
    let done = false;
    const opts = $('.mini-opts', box);
    if (opts) opts.onclick = ev => {
      const b = ev.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const o = q.options[+b.dataset.i];
      $$('.mini-opt', box).forEach((el, i) => { el.disabled = true; if (q.options[i].right) el.classList.add('right'); });
      if (!o.right) b.classList.add('wrong');
      ckResolve(q, o.right);
    };
  }
  function ckClick(q, ll) {
    if (q.done) return;
    q.done = true;
    const sun = sunNow(), alt = sunAlt(ll, sun), morning = isMorning(ll, sun);
    const ok = Math.abs(alt) <= 9 && morning === q.rising;
    MapView.drawClick(ll);
    const where = alt > 9 ? 'the sun is already high in the sky' : alt < -9 ? 'it’s already dark' : morning ? 'the sun is rising' : 'the sun is setting';
    q.correct = q.rising ? 'the eastern edge of the dark area' : 'the western edge of the dark area';
    const sunTxt = Math.abs(alt) < 1 ? 'right on the horizon' : alt > 0 ? `${Math.round(alt)}° above the horizon` : `${Math.round(-alt)}° below the horizon`;
    q.story = `${ok ? 'Yes — ' : 'Not quite: '}where you clicked, ${where} (the sun is ${sunTxt}). ` + (q.rising
      ? 'Sunrise happens along the <b>eastern edge of the dark area</b>: the Earth spins towards the east, so places there are just turning into the sunlight.'
      : 'Sunset happens along the <b>western edge of the dark area</b>: places there are just turning away from the sun as the Earth spins east.');
    MapView.onPoint = null;
    ckResolve(q, ok);
  }
  function ckResolve(q, ok) {
    Sound.play(ok ? 'good' : 'bad'); Stats.answer('clock', ok);
    if (ok) ck.right++;
    ck.log.push([q, ok]);
    if (q.map && !q.sunMap) {
      // after answering, show where the cities are and where it's day or night right now
      const slot = $('#ckMapSlot'); slot.hidden = false;
      MapView.load().then(() => {
        if (!ck || ck.qs[ck.i] !== q) return;
        MapView.prepare(slot, {}); MapView.clearFx(); ckDrawSun();
        q.map.forEach(c => MapView.drawPoint(c.cap, 'fx-target'));
        MapView.resetView('All');
      });
    }
    $('#ckFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ Correct!' : `✗ ${q.click ? 'Not quite.' : `It was <b>${esc(q.correct)}</b>.`}`}</p><div class="tm-card"><p class="tm-story">${q.story}</p></div>
      <button class="btn primary" id="ckNext">${ck.i + 1 < ck.qs.length ? 'Next →' : 'See results →'}</button>`;
    $('#ckFact').hidden = false;
    $('#ckNext').onclick = () => { ck.i++; if (ck.i < ck.qs.length) ckAsk(); else ckEnd(); };
    $('#ckNext').focus({ preventScroll: true });
  }
  function ckEnd() {
    const g = ck; clearInterval(g.timer);
    const secs = Math.round((Date.now() - g.start) / 1000), best = store.get('best:clock', 0), isBest = g.right > best;
    if (isBest) store.set('best:clock', g.right);
    Stats.game('clock', secs); Events.addMode('clock'); Events.max('clockBest', g.right);
    Sound.play('done'); if (g.right >= 9) Confetti.burst(80);
    XP.add(6 + g.right * 2);
    $('#rMode').textContent = 'Around the Clock';
    $('#rTitle').textContent = g.right >= 9 ? 'You’re a human world clock!' : g.right >= 7 ? 'Great sense of time!' : g.right >= 5 ? 'Getting there — time zones are tricky.' : 'Time to practise more!';
    $('#rBadges').innerHTML = isBest && best ? '<span class="r-badge">New best</span>' : '';
    $('#rStats').innerHTML = [[`${g.right}/${g.qs.length}`, 'correct'], [fmtDur(secs), 'time']].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    const miss = g.log.filter(x => !x[1]);
    $('#mistakesTitle').textContent = miss.length ? 'Worth remembering' : 'Not a single mistake!';
    $('#rMistakes').innerHTML = miss.map(([q]) => `<li><span class="vy-pts">🕒</span><div><b>${q.prompt.replace(/<[^>]+>/g, '')}</b><span>${q.story.replace(/<br>/g, ' · ').replace(/<[^>]+>/g, '')}</span></div></li>`).join('');
    setResultButtons({ again: ['Play again', startClock] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    ck = null;
  }
  $('#ckQuit').onclick = () => { if (ck) clearInterval(ck.timer); ck = null; goHome(); };
  document.addEventListener('keydown', ev => {
    if (!ck || !$('#clock').classList.contains('active')) return;
    if (!$('#ckFact').hidden && ev.key === 'Enter') { ev.preventDefault(); $('#ckNext').click(); return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#ckFact').hidden) { const b = $$('#ckQ .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // Climate Detective — guess the city from its climate chart
  // =====================================================================
  // [city, a2, lon, lat, climate type, monthly mean temperature °C, monthly rainfall mm, fact] — rounded long-term averages
  const CLIMATES = [
    ['London', 'gb', -0.13, 51.5, 'Oceanic', [5, 5, 8, 10, 13, 16, 19, 18, 16, 12, 8, 6], [55, 41, 42, 44, 49, 45, 45, 50, 49, 69, 59, 55], 'Mild all year and some rain every month — the Atlantic Ocean keeps winters soft and summers cool.'],
    ['Moscow', 'ru', 37.6, 55.75, 'Continental', [-6, -6, -1, 7, 13, 17, 19, 17, 11, 6, -1, -4], [53, 44, 39, 37, 61, 77, 84, 78, 66, 70, 52, 51], 'Far from the ocean, so winters are freezing and summers warm. Most rain falls in summer.'],
    ['Cairo', 'eg', 31.24, 30.04, 'Hot desert', [14, 15, 18, 22, 25, 28, 29, 29, 27, 24, 19, 16], [5, 4, 4, 1, 0, 0, 0, 0, 0, 1, 3, 6], 'Almost no rain at all — Egypt depends on the Nile for its water.'],
    ['Singapore', 'sg', 103.82, 1.35, 'Tropical rainforest', [27, 27, 28, 28, 29, 29, 28, 28, 28, 28, 27, 27], [220, 150, 170, 160, 170, 135, 155, 170, 165, 160, 255, 290], 'Right next to the equator: hot and wet every single month, with no real seasons.'],
    ['Mumbai', 'in', 72.88, 19.08, 'Tropical monsoon', [24, 25, 27, 29, 30, 29, 28, 27, 28, 29, 28, 26], [1, 0, 0, 1, 12, 520, 840, 580, 330, 85, 15, 4], 'The monsoon: almost all of the year’s rain falls between June and September.'],
    ['Sydney', 'au', 151.21, -33.87, 'Humid subtropical', [23, 23, 22, 19, 16, 14, 13, 14, 17, 19, 20, 22], [92, 130, 120, 125, 100, 130, 70, 80, 60, 75, 85, 75], 'Warmest in January and coolest in July — the seasons are flipped in the southern hemisphere.'],
    ['Rome', 'it', 12.5, 41.9, 'Mediterranean', [8, 9, 11, 14, 18, 22, 25, 25, 22, 17, 12, 9], [67, 73, 58, 81, 53, 34, 19, 37, 73, 113, 111, 81], 'Hot, dry summers and mild, wet winters: the classic Mediterranean climate.'],
    ['Reykjavík', 'is', -21.9, 64.15, 'Subpolar oceanic', [0, 0, 0, 3, 6, 9, 11, 11, 8, 5, 1, 0], [90, 85, 85, 58, 44, 50, 52, 62, 67, 86, 73, 80], 'Surprisingly mild winters for so far north, thanks to the warm Gulf Stream — but the summers stay cool.'],
    ['Dubai', 'ae', 55.27, 25.2, 'Hot desert', [20, 21, 24, 28, 32, 34, 35, 35, 33, 30, 25, 21], [19, 25, 22, 7, 0, 0, 1, 0, 0, 1, 3, 16], 'Scorching summers above 40 °C in the day, and the little rain there is falls in winter.'],
    ['Yakutsk', 'ru', 129.7, 62.03, 'Extreme subarctic', [-39, -34, -20, -5, 8, 16, 20, 15, 6, -8, -27, -38], [8, 6, 5, 7, 13, 31, 41, 38, 23, 15, 12, 8], 'The coldest big city on Earth: −39 °C in January but around 20 °C in July — a swing of almost 60 degrees.'],
    ['Manaus', 'br', -60.02, -3.12, 'Tropical rainforest', [27, 26, 27, 27, 27, 27, 27, 28, 28, 28, 28, 27], [265, 290, 300, 290, 225, 115, 90, 65, 85, 125, 185, 230], 'In the middle of the Amazon rainforest: always hot, with a very wet season and a slightly drier one.'],
    ['Lima', 'pe', -77.03, -12.05, 'Coastal desert', [23, 23, 23, 21, 19, 17, 16, 16, 16, 17, 19, 21], [1, 0, 1, 0, 0, 1, 1, 1, 1, 0, 0, 0], 'One of the driest capitals on Earth. A cold ocean current keeps it cool and grey but almost rainless.'],
    ['Nairobi', 'ke', 36.82, -1.29, 'Subtropical highland', [20, 20, 21, 20, 19, 17, 16, 17, 18, 20, 19, 19], [60, 45, 75, 160, 140, 35, 15, 20, 25, 55, 130, 85], 'Almost on the equator but 1,800 m high, so it’s pleasantly cool. It has two rainy seasons: the “long rains” and the “short rains”.'],
    ['New York', 'us', -74.0, 40.71, 'Humid subtropical', [1, 2, 6, 12, 17, 22, 25, 25, 21, 15, 9, 4], [92, 80, 110, 105, 100, 110, 115, 105, 100, 100, 90, 100], 'Cold winters with snow, hot and humid summers, and rain spread evenly through the year.'],
    ['Bangkok', 'th', 100.5, 13.75, 'Tropical savanna', [27, 28, 30, 31, 30, 30, 29, 29, 28, 28, 28, 27], [13, 20, 42, 91, 248, 200, 206, 221, 334, 292, 48, 10], 'Hot all year with a long rainy season from May to October and a dry season in winter.'],
    ['Ulaanbaatar', 'mn', 106.92, 47.92, 'Cold semi-arid', [-22, -17, -7, 1, 8, 15, 17, 15, 9, 0, -11, -19], [1, 2, 3, 9, 16, 49, 73, 58, 24, 8, 4, 2], 'The coldest capital city in the world — high up, far inland and very dry.'],
    ['Cape Town', 'za', 18.42, -33.92, 'Mediterranean', [21, 21, 20, 18, 15, 13, 13, 13, 14, 16, 18, 20], [15, 17, 20, 41, 69, 93, 82, 77, 40, 30, 14, 17], 'A Mediterranean climate in the southern hemisphere: so the rainy winter is in June and July.'],
    ['Buenos Aires', 'ar', -58.38, -34.6, 'Humid subtropical', [25, 24, 22, 18, 15, 12, 11, 13, 15, 18, 21, 23], [140, 130, 140, 125, 90, 60, 75, 70, 75, 125, 120, 120], 'Hot, humid summers around January and mild winters around July.'],
    ['Tokyo', 'jp', 139.69, 35.69, 'Humid subtropical', [5, 6, 9, 14, 19, 22, 26, 27, 23, 18, 13, 8], [52, 56, 118, 125, 138, 168, 154, 168, 210, 198, 93, 51], 'A rainy season in June, typhoons in September and dry, sunny winters.'],
    ['New Delhi', 'in', 77.21, 28.61, 'Semi-arid / monsoon', [14, 17, 23, 29, 34, 35, 31, 30, 30, 26, 20, 15], [19, 20, 15, 7, 25, 70, 240, 250, 125, 15, 5, 8], 'Blazing hot in May and June before the monsoon rains arrive in July and cool things down a little.'],
    ['Oslo', 'no', 10.75, 59.91, 'Humid continental', [-3, -3, 0, 5, 11, 15, 17, 16, 11, 6, 1, -2], [49, 36, 47, 41, 53, 65, 81, 89, 90, 84, 73, 55], 'Cold, snowy winters and short, mild summers with very long days.'],
    ['Madrid', 'es', -3.7, 40.42, 'Hot-summer Mediterranean', [6, 8, 11, 13, 17, 22, 26, 25, 21, 15, 10, 7], [33, 35, 25, 45, 50, 20, 11, 10, 25, 60, 55, 50], 'High up in the middle of Spain: hot, very dry summers and chilly winters.'],
    ['Riyadh', 'sa', 46.72, 24.71, 'Hot desert', [15, 17, 22, 27, 33, 35, 36, 36, 33, 28, 21, 16], [15, 8, 25, 30, 5, 0, 0, 0, 0, 1, 10, 15], 'Deep in the Arabian desert: extremely hot summers and no rain at all from June to October.'],
    ['Kinshasa', 'cd', 15.27, -4.44, 'Tropical savanna', [26, 26, 27, 27, 26, 24, 23, 24, 25, 26, 26, 26], [140, 150, 195, 220, 155, 10, 4, 5, 50, 130, 240, 150], 'Hot all year, with a dry season from June to August — winter in the southern hemisphere.'],
    ['Quito', 'ec', -78.47, -0.18, 'Subtropical highland', [14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14], [100, 110, 140, 170, 110, 45, 25, 30, 75, 120, 105, 100], 'On the equator but 2,850 m high: the same spring-like 14 °C every month of the year.'],
    ['La Paz', 'bo', -68.15, -16.5, 'Cold highland', [9, 9, 9, 8, 6, 5, 5, 6, 7, 8, 9, 9], [115, 105, 70, 30, 10, 5, 7, 15, 30, 35, 50, 90], 'Around 3,600 m up in the Andes — cool all year, with rain in the southern summer.'],
    ['Wellington', 'nz', 174.78, -41.29, 'Oceanic', [17, 17, 16, 14, 12, 10, 9, 10, 11, 12, 14, 16], [80, 80, 90, 100, 115, 120, 135, 120, 100, 105, 90, 90], 'Mild and windy, with its wettest months in the southern winter (June–July).'],
    ['Mexico City', 'mx', -99.13, 19.43, 'Subtropical highland', [14, 16, 18, 19, 19, 18, 17, 18, 17, 16, 15, 14], [8, 5, 10, 25, 55, 135, 170, 160, 135, 55, 10, 5], 'In the tropics but 2,240 m high, so it’s mild all year. Afternoon thunderstorms bring rain in summer.'],
    ['Hanoi', 'vn', 105.85, 21.03, 'Humid subtropical', [16, 17, 20, 24, 27, 29, 29, 29, 28, 25, 22, 18], [20, 25, 45, 90, 190, 240, 290, 320, 260, 130, 45, 20], 'A cool, drizzly winter and a hot, rainy summer with the monsoon.'],
    ['Beijing', 'cn', 116.4, 39.9, 'Monsoon continental', [-3, 0, 7, 15, 21, 25, 27, 26, 21, 14, 5, -1], [3, 5, 10, 25, 35, 80, 185, 160, 45, 22, 10, 3], 'Freezing, bone-dry winters and hot summers when the monsoon brings almost all the rain.'],
    ['Athens', 'gr', 23.73, 37.98, 'Mediterranean', [10, 11, 13, 16, 21, 26, 28, 28, 25, 20, 15, 12], [55, 45, 45, 25, 15, 5, 5, 5, 15, 50, 60, 70], 'Long, hot, almost rainless summers — and the rain comes in winter.'],
    ['Darwin', 'au', 130.84, -12.46, 'Tropical savanna', [28, 28, 28, 28, 27, 25, 25, 26, 28, 29, 29, 29], [425, 370, 315, 100, 20, 1, 1, 5, 15, 70, 140, 250], 'Just two seasons: “the wet” (December–March) and “the dry” (May–September).'],
    ['Niamey', 'ne', 2.11, 13.51, 'Hot semi-arid', [24, 27, 31, 34, 34, 32, 29, 28, 29, 31, 28, 25], [0, 0, 5, 8, 35, 70, 140, 190, 90, 15, 1, 0], 'In the Sahel, on the edge of the Sahara: one of the hottest cities on Earth, with a short summer rainy season.'],
    ['Helsinki', 'fi', 24.94, 60.17, 'Humid continental', [-4, -5, -1, 4, 11, 15, 18, 16, 12, 6, 2, -2], [53, 37, 36, 32, 37, 57, 63, 80, 57, 76, 70, 58], 'Long, dark, freezing winters — the sea next to the city sometimes freezes over.'],
    ['Ottawa', 'ca', -75.7, 45.42, 'Humid continental', [-10, -8, -2, 6, 14, 19, 21, 20, 15, 8, 2, -6], [65, 55, 65, 75, 80, 90, 90, 85, 90, 85, 80, 75], 'One of the coldest capitals: winters around −10 °C, but warm, humid summers.'],
    ['Kabul', 'af', 69.17, 34.53, 'Cold semi-arid', [-2, -1, 6, 13, 17, 23, 25, 24, 20, 13, 6, 1], [35, 60, 70, 70, 25, 1, 5, 2, 2, 5, 20, 25], 'High in the mountains: snowy winters, dry hot summers, and most rain in spring.'],
    ['Bogotá', 'co', -74.07, 4.71, 'Subtropical highland', [13, 14, 14, 14, 14, 14, 13, 13, 13, 14, 14, 13], [40, 55, 80, 110, 100, 55, 45, 45, 60, 115, 100, 60], 'Near the equator and 2,640 m high: cool all year, with two rainier periods.'],
    ['Suva', 'fj', 178.44, -18.14, 'Tropical rainforest', [27, 27, 27, 26, 25, 24, 23, 23, 24, 24, 25, 26], [300, 290, 370, 350, 260, 170, 130, 160, 190, 220, 250, 310], 'A tropical island: warm and wet all year, wettest during the southern summer cyclone season.']
  ].map(([city, a2, lon, lat, type, t, r, fact]) => ({ city, a2, ll: [lon, lat], type, t, r, fact, c: BY_A2.get(a2) })).filter(x => x.c);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function climateChart(x) {
    const W = 520, padL = 34, padR = 8, cw = (W - padL - padR) / 12;
    const tMin = Math.min(0, Math.floor((Math.min(...x.t) - 2) / 5) * 5), tMax = Math.max(25, Math.ceil((Math.max(...x.t) + 2) / 5) * 5);
    const rMax = Math.max(100, Math.ceil(Math.max(...x.r) / 50) * 50);
    const H1 = 130, H2 = 110, gap = 34, top = 18;
    const ty = v => top + (tMax - v) / (tMax - tMin) * H1;
    const y2 = top + H1 + gap, ry = v => y2 + H2 - v / rMax * H2;
    const cx = i => padL + cw * i + cw / 2;
    const tStep = (tMax - tMin) > 50 ? 20 : 10, tTicks = []; for (let v = Math.ceil(tMin / tStep) * tStep; v <= tMax; v += tStep) tTicks.push(v);
    const rTicks = [0, rMax / 2, rMax];
    const bar = (i) => { const v = x.r[i], h = Math.max(0, v / rMax * H2), w = cw - 6, x0 = cx(i) - w / 2, y0 = y2 + H2 - h, rr = Math.min(4, h, w / 2);
      return h < 0.5 ? '' : `<path class="cl-bar" d="M${x0},${y2 + H2}V${y0 + rr}Q${x0},${y0} ${x0 + rr},${y0}H${x0 + w - rr}Q${x0 + w},${y0} ${x0 + w},${y0 + rr}V${y2 + H2}Z"/>`; };
    return `<svg class="cl-chart" viewBox="0 0 ${W} ${y2 + H2 + 22}" role="img" aria-label="Climate chart: monthly average temperature and rainfall">
      <text class="cl-title" x="${padL}" y="11">Average temperature (°C)</text>
      ${tTicks.map(v => `<line class="cl-gl ${v === 0 ? 'zero' : ''}" x1="${padL}" x2="${W - padR}" y1="${ty(v)}" y2="${ty(v)}"/><text class="cl-ax" x="${padL - 6}" y="${ty(v) + 3.5}">${v}</text>`).join('')}
      <path class="cl-line" d="${x.t.map((v, i) => `${i ? 'L' : 'M'}${cx(i)},${ty(v)}`).join('')}"/>
      ${x.t.map((v, i) => `<circle class="cl-dot" cx="${cx(i)}" cy="${ty(v)}" r="4"/>`).join('')}
      <text class="cl-title" x="${padL}" y="${y2 - 9}">Average rainfall (mm)</text>
      ${rTicks.map(v => `<line class="cl-gl" x1="${padL}" x2="${W - padR}" y1="${ry(v)}" y2="${ry(v)}"/><text class="cl-ax" x="${padL - 6}" y="${ry(v) + 3.5}">${v}</text>`).join('')}
      ${x.r.map((_, i) => bar(i)).join('')}
      ${MONTHS.map((m, i) => `<text class="cl-mon" x="${cx(i)}" y="${y2 + H2 + 15}">${m[0]}</text>`).join('')}
      ${MONTHS.map((m, i) => `<rect class="cl-hit" x="${padL + cw * i}" y="${top}" width="${cw}" height="${y2 + H2 - top}" data-m="${i}"/>`).join('')}
    </svg><div class="cl-tip" hidden></div>
    <details class="cl-table"><summary>Show as numbers</summary><table><tr><th></th>${MONTHS.map(m => `<th>${m}</th>`).join('')}</tr><tr><th>°C</th>${x.t.map(v => `<td>${v}</td>`).join('')}</tr><tr><th>mm</th>${x.r.map(v => `<td>${v}</td>`).join('')}</tr></table></details>`;
  }
  function wireClimateChart(box, x) {
    const tip = $('.cl-tip', box), svg = $('.cl-chart', box);
    $$('.cl-hit', box).forEach(r => {
      r.addEventListener('pointerenter', () => {
        const i = +r.dataset.m; $$('.cl-hit', box).forEach(h => h.classList.toggle('on', h === r));
        tip.innerHTML = `<b>${MONTHS[i]}</b> ${x.t[i]} °C · ${x.r[i]} mm`; tip.hidden = false;
        const br = svg.getBoundingClientRect(), rr = r.getBoundingClientRect();
        tip.style.left = `${Math.min(br.width - 120, Math.max(0, rr.left - br.left + rr.width / 2 - 60))}px`;
      });
    });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; $$('.cl-hit', box).forEach(h => h.classList.remove('on')); });
  }
  function climateClues(x) {
    const warm = x.t.indexOf(Math.max(...x.t)), cold = x.t.indexOf(Math.min(...x.t)), total = x.r.reduce((a, b) => a + b, 0);
    const range = Math.max(...x.t) - Math.min(...x.t), wet = Math.max(...x.r), dryMonths = x.r.filter(v => v < 20).length;
    const out = [];
    if (range <= 3) out.push(`The temperature hardly changes (only ${range}° between the warmest and coolest month) — a sign of being near the equator or high in the mountains.`);
    else if ([11, 0, 1].includes(warm)) out.push(`The warmest month is ${MONTHS[warm]} and the coldest is ${MONTHS[cold]} — summer around January means the <b>southern hemisphere</b>.`);
    else out.push(`The warmest month is ${MONTHS[warm]} and the coldest is ${MONTHS[cold]} — a <b>northern hemisphere</b> pattern.`);
    if (total < 150) out.push(`Only about ${total} mm of rain in a whole year — that’s a desert.`);
    else if (wet > total / 12 * 3) out.push(`Most of the ${total.toLocaleString('en-US')} mm of yearly rain falls in a few months: a strong rainy season.`);
    else if (dryMonths === 0 && total > 1500) out.push(`Lots of rain every month (${total.toLocaleString('en-US')} mm a year).`);
    else out.push(`About ${total.toLocaleString('en-US')} mm of rain a year${dryMonths ? `, with ${dryMonths} very dry month${dryMonths === 1 ? '' : 's'}` : ''}.`);
    return out;
  }
  const clDist = (a, b) => a.t.reduce((s, v, i) => s + (v - b.t[i]) ** 2, 0) + a.r.reduce((s, v, i) => s + ((v - b.r[i]) / 25) ** 2, 0);
  let cl = null;
  function startClimate() {
    stopTimers(); game = null;
    const picks = shuffle(CLIMATES).slice(0, 10);
    cl = { qs: picks.map(x => {
      const near = CLIMATES.filter(o => o !== x && o.c !== x.c).sort((a, b) => clDist(a, x) - clDist(b, x));
      const opts = [x, near[1 + Math.floor(Math.random() * 3)], ...shuffle(near.slice(6)).slice(0, 2)];
      return { x, options: shuffle(opts) };
    }), i: 0, right: 0, start: Date.now(), log: [] };
    showScreen('climate');
    clAsk();
  }
  function clAsk() {
    const q = cl.qs[cl.i], x = q.x;
    $('#clCount').textContent = `City ${cl.i + 1} of ${cl.qs.length}`;
    $('#clBar').style.width = `${cl.i / cl.qs.length * 100}%`;
    $('#clScore').textContent = `${cl.right} correct`;
    $('#clChart').innerHTML = climateChart(x);
    wireClimateChart($('#clChart'), x);
    $('#clQ').innerHTML = `<p class="mini-q">Which city has this climate?</p><div class="mini-opts">${q.options.map((o, i) => `<button class="mini-opt cl-opt" data-i="${i}"><img src="${flagUrl(o.c)}" alt="">${esc(o.city)}<small>${esc(o.c.n)}</small></button>`).join('')}</div>`;
    $('#clFact').hidden = true; $('#clMapSlot').hidden = true;
    let done = false;
    $('#clQ .mini-opts').onclick = ev => {
      const b = ev.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const o = q.options[+b.dataset.i], ok = o === x;
      $$('#clQ .mini-opt').forEach((el, i) => { el.disabled = true; if (q.options[i] === x) el.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      Sound.play(ok ? 'good' : 'bad'); Stats.answer('climate', ok);
      if (ok) cl.right++;
      cl.log.push([x, ok]);
      $('#clScore').textContent = `${cl.right} correct`;
      $('#clFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ Correct!' : `✗ It was <b>${esc(x.city)}</b>, ${esc(x.c.n)}.`}</p>
        <div class="tm-card"><p class="tm-what">${esc(x.city)} · <span class="cl-type">${esc(x.type)}</span></p><ul class="cl-clues">${climateClues(x).map(t => `<li>${t}</li>`).join('')}</ul><p class="tm-story">${esc(x.fact)}</p></div>
        <button class="btn primary" id="clNext">${cl.i + 1 < cl.qs.length ? 'Next city →' : 'See results →'}</button>`;
      $('#clFact').hidden = false;
      const slot = $('#clMapSlot'); slot.hidden = false;
      MapView.load().then(() => {
        if (!cl || cl.qs[cl.i] !== q) return;
        MapView.prepare(slot, {}); MapView.clearFx();
        if (!ok) MapView.drawPoint(o.ll, 'fx-click');
        MapView.drawPoint(x.ll, 'fx-target');
        MapView.zoomToBounds(MapView.pointsBounds(ok ? [x.ll] : [x.ll, o.ll], 120), 3, 0.8);
      });
      $('#clNext').onclick = () => { cl.i++; if (cl.i < cl.qs.length) clAsk(); else clEnd(); };
      $('#clNext').focus({ preventScroll: true });
    };
  }
  function clEnd() {
    const g = cl, secs = Math.round((Date.now() - g.start) / 1000), best = store.get('best:climate', 0), isBest = g.right > best;
    if (isBest) store.set('best:climate', g.right);
    Stats.game('climate', secs); Events.addMode('climate'); Events.max('climateBest', g.right);
    Sound.play('done'); if (g.right >= 8) Confetti.burst(80);
    XP.add(6 + g.right * 2);
    $('#rMode').textContent = 'Climate Detective';
    $('#rTitle').textContent = g.right >= 9 ? 'A true weather expert!' : g.right >= 7 ? 'Great climate reading!' : g.right >= 5 ? 'Not bad — you’re getting the hang of it.' : 'Climates are tricky — try again!';
    $('#rBadges').innerHTML = isBest && best ? '<span class="r-badge">New best</span>' : '';
    $('#rStats').innerHTML = [[`${g.right}/${g.qs.length}`, 'correct'], [fmtDur(secs), 'time']].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'The cities';
    $('#rMistakes').innerHTML = g.log.map(([x, ok]) => `<li><img src="${flagUrl(x.c)}" alt="" style="width:30px;height:22px;border-radius:3px;object-fit:cover"><div><b>${ok ? '✓' : '✗'} ${esc(x.city)} — ${esc(x.type)}</b><span>${esc(x.fact)}</span></div></li>`).join('');
    setResultButtons({ again: ['Play again', startClimate] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    cl = null;
  }
  $('#clQuit').onclick = () => { cl = null; goHome(); };
  document.addEventListener('keydown', ev => {
    if (!cl || !$('#climate').classList.contains('active')) return;
    if (!$('#clFact').hidden && ev.key === 'Enter') { ev.preventDefault(); $('#clNext').click(); return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#clFact').hidden) { const b = $$('#clQ .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // World Kitchen — serve dishes from around the world, fill your cookbook
  // =====================================================================
  // [dish, a2, emoji, what it is]
  const DISHES = [
    ['Paella', 'es', '🥘', 'Saffron rice cooked in a wide, flat pan with seafood or chicken — from Valencia.'],
    ['Pierogi', 'pl', '🥟', 'Half-moon dumplings filled with potato and cheese, meat or cabbage.'],
    ['Moussaka', 'gr', '🍆', 'Layers of aubergine and spiced minced meat, topped with creamy béchamel and baked.'],
    ['Goulash', 'hu', '🍲', 'A hearty beef and paprika stew — paprika is the spice of Hungary.'],
    ['Cheese fondue', 'ch', '🧀', 'Melted cheese in a pot, eaten by dipping bread on long forks.'],
    ['Smørrebrød', 'dk', '🥪', 'Open sandwiches on dark rye bread, piled with herring, egg or roast beef.'],
    ['Haggis', 'gb', '🍽️', 'Scotland’s national dish: sheep’s heart, liver and lungs mixed with oats and spices.'],
    ['Stroopwafel', 'nl', '🧇', 'Two thin waffles stuck together with a layer of syrup — from Gouda.'],
    ['Pastel de nata', 'pt', '🥧', 'A crispy custard tart, first made by monks in Lisbon.'],
    ['Borscht', 'ua', '🥣', 'A deep-red beetroot soup, often served with sour cream. It’s on UNESCO’s list as Ukrainian heritage.'],
    ['Wiener schnitzel', 'at', '🍖', 'A thin slice of veal, breaded and fried — Wien is the German name for Vienna.'],
    ['Pizza Margherita', 'it', '🍕', 'Tomato, mozzarella and basil — the colours of the Italian flag. Named after a queen, in Naples.'],
    ['Ratatouille', 'fr', '🥗', 'Stewed summer vegetables from Provence: aubergine, courgette, peppers and tomato.'],
    ['Bratwurst', 'de', '🌭', 'A grilled pork sausage — there are dozens of regional kinds.'],
    ['Pelmeni', 'ru', '🥟', 'Small meat dumplings, often frozen to last through the long winter.'],
    ['Moules-frites', 'be', '🦪', 'A pot of steamed mussels served with fries.'],
    ['Köttbullar', 'se', '🧆', 'Meatballs with creamy sauce, lingonberry jam and potatoes.'],
    ['Karelian pie', 'fi', '🥧', 'A thin rye crust filled with rice porridge, topped with egg butter.'],
    ['Khachapuri', 'ge', '🧀', 'A boat-shaped bread filled with melted cheese and a runny egg on top.'],
    ['Irish stew', 'ie', '🍲', 'Lamb or mutton slowly cooked with potatoes, onions and carrots.'],
    ['Sushi', 'jp', '🍣', 'Vinegared rice with raw fish or vegetables, often rolled in seaweed.'],
    ['Pho', 'vn', '🍜', 'A fragrant noodle soup with beef or chicken and fresh herbs.'],
    ['Pad thai', 'th', '🍝', 'Stir-fried rice noodles with egg, tofu or shrimp, peanuts and lime.'],
    ['Kimchi', 'kr', '🥬', 'Spicy fermented cabbage — served with almost every meal.'],
    ['Peking duck', 'cn', '🦆', 'Roast duck with crispy skin, wrapped in thin pancakes — from Beijing.'],
    ['Biryani', 'in', '🍛', 'Fragrant layered rice with spices and meat, cooked slowly in one pot.'],
    ['Rendang', 'id', '🍛', 'Beef slow-cooked for hours in coconut milk and spices — from Sumatra.'],
    ['Adobo', 'ph', '🍗', 'Chicken or pork simmered in vinegar, soy sauce, garlic and bay leaves.'],
    ['Nasi lemak', 'my', '🍚', 'Rice cooked in coconut milk with sambal, peanuts, egg and tiny fried fish.'],
    ['Hainanese chicken rice', 'sg', '🍗', 'Poached chicken with rice cooked in chicken stock — a favourite at hawker centres.'],
    ['Momo', 'np', '🥟', 'Steamed dumplings with spicy dipping sauce, loved all over the Himalayas.'],
    ['Plov', 'uz', '🍚', 'Rice cooked with lamb, carrots and onions in a big cauldron called a kazan.'],
    ['Döner kebab', 'tr', '🥙', 'Meat roasted on a turning spit, sliced thin — “döner” means “turning”.'],
    ['Mansaf', 'jo', '🍖', 'Lamb cooked in a sauce of dried yoghurt, served on rice — the national dish.'],
    ['Kabsa', 'sa', '🍗', 'Spiced rice with chicken or lamb, flavoured with cardamom and dried lime.'],
    ['Tahdig', 'ir', '🍚', 'The crispy, golden layer of rice from the bottom of the pot — the best part!'],
    ['Laap', 'la', '🥗', 'A minced meat salad with lime, mint and toasted rice — the national dish.'],
    ['Fish amok', 'kh', '🐟', 'Fish steamed in coconut curry inside a banana-leaf cup.'],
    ['Beshbarmak', 'kz', '🍖', 'Boiled meat on flat noodles — the name means “five fingers”, because it’s eaten by hand.'],
    ['Buuz', 'mn', '🥟', 'Steamed dumplings filled with mutton — eaten by the hundreds at Lunar New Year.'],
    ['Mohinga', 'mm', '🍜', 'A fish and rice-noodle soup, usually eaten for breakfast.'],
    ['Injera', 'et', '🫓', 'A spongy sourdough flatbread made from teff — you use it to scoop up stews.'],
    ['Tagine', 'ma', '🍲', 'A slow-cooked stew named after the cone-shaped clay pot it’s made in.'],
    ['Bobotie', 'za', '🥧', 'Spiced minced meat baked with an egg topping.'],
    ['Koshari', 'eg', '🍝', 'Rice, lentils and pasta topped with tomato sauce and crispy onions — street food in Cairo.'],
    ['Thieboudienne', 'sn', '🐟', 'Fish and rice cooked in tomato sauce with vegetables — the national dish.'],
    ['Kelewele', 'gh', '🍌', 'Spicy fried plantain with ginger and chilli — a popular street snack.'],
    ['Nyama choma', 'ke', '🍖', 'Grilled meat — usually goat — shared with friends. It means “roasted meat” in Swahili.'],
    ['Romazava', 'mg', '🍲', 'A beef and leafy-greens stew — the national dish.'],
    ['Brik', 'tn', '🥟', 'A crispy, deep-fried pastry with a whole egg inside.'],
    ['Egusi soup', 'ng', '🥣', 'A thick soup made with ground melon seeds and leafy vegetables.'],
    ['Ndolé', 'cm', '🥬', 'A stew of bitterleaf greens, peanuts and fish or meat — the national dish.'],
    ['Matoke', 'ug', '🍌', 'Green bananas steamed and mashed — eaten almost every day.'],
    ['Tacos al pastor', 'mx', '🌮', 'Pork roasted on a spit with pineapple, served in small corn tortillas.'],
    ['Poutine', 'ca', '🍟', 'Fries topped with cheese curds and gravy — from Québec.'],
    ['Ceviche', 'pe', '🐟', 'Raw fish “cooked” in lime juice with onion and chilli.'],
    ['Feijoada', 'br', '🫘', 'A black bean stew with pork, served with rice and orange slices.'],
    ['Asado', 'ar', '🥩', 'A barbecue of beef and sausages, cooked slowly over wood embers.'],
    ['Pabellón criollo', 've', '🍛', 'Shredded beef, black beans, rice and fried plantain — the national dish.'],
    ['Bandeja paisa', 'co', '🍳', 'A huge platter of beans, rice, meat, egg, avocado and plantain.'],
    ['Jerk chicken', 'jm', '🍗', 'Chicken marinated with fiery Scotch bonnet peppers and allspice, then smoked.'],
    ['Pupusa', 'sv', '🫓', 'A thick corn tortilla stuffed with cheese, beans or pork.'],
    ['Ropa vieja', 'cu', '🥩', 'Shredded beef in tomato sauce — the name means “old clothes”.'],
    ['Buffalo wings', 'us', '🍗', 'Spicy chicken wings with blue-cheese dip, first made in Buffalo, New York.'],
    ['Chivito', 'uy', '🥪', 'A giant steak sandwich with ham, cheese, egg and more — the national sandwich.'],
    ['Salteña', 'bo', '🥟', 'A juicy, slightly sweet baked pastry filled with meat stew.'],
    ['Curanto', 'cl', '🦪', 'Seafood, meat and potatoes cooked in a pit in the ground — from the island of Chiloé.'],
    ['Sopa paraguaya', 'py', '🍞', 'A “soup” that is actually a solid cornbread with cheese and onion.'],
    ['Griot', 'ht', '🍖', 'Marinated pork, fried until crispy, with spicy pickled cabbage.'],
    ['Mangú', 'do', '🍌', 'Mashed green plantains with pickled red onions — a classic breakfast.'],
    ['Doubles', 'tt', '🫓', 'Two pieces of fried flatbread filled with curried chickpeas — street-food breakfast.'],
    ['Hāngī', 'nz', '🔥', 'A Māori way of cooking meat and vegetables in an oven dug into the ground, with hot stones.'],
    ['Meat pie', 'au', '🥧', 'A hand-sized pie filled with minced meat and gravy — a classic at football matches.'],
    ['Lovo', 'fj', '🔥', 'Food wrapped in leaves and cooked in an earth oven for special occasions.'],
    ['Palusami', 'ws', '🥬', 'Taro leaves filled with coconut cream and baked.']
  ].map(([n, a2, e, d]) => ({ n, a2, e, d, c: BY_A2.get(a2) })).filter(x => x.c);
  const WK_LEN = 10, WK_TIME = 15;
  let wk = null;
  const wkBook = () => new Set(store.get('wk:book', []));
  function showKitchen() {
    stopTimers(); game = null; wk = null;
    showScreen('kitchen');
    $('#wkPlay').hidden = true; $('#wkHome').hidden = false;
    const book = wkBook(), coins = store.get('wk:coins', 0), groups = REGIONS.filter(r => r !== 'All');
    $('#wkHome').innerHTML = `<div class="wk-hero card"><div><p class="tm-lead">Customers from all over the world walk into your restaurant. Serve each order before they lose patience — the faster you are, the bigger the tip. Every dish you get right goes into your cookbook.</p>
        <p class="wk-stats"><span>📖 <b>${book.size}</b> / ${DISHES.length} dishes</span><span>🪙 <b>${coins}</b> tips earned</span></p></div>
        <button class="btn primary wk-open" id="wkOpen">Open the restaurant</button></div>
      <h3 class="wr-h">Your cookbook</h3>
      ${groups.map(r => { const ds = DISHES.filter(d => d.c.r === r); if (!ds.length) return '';
        return `<div class="wk-region"><p class="wk-rname">${r} <small>${ds.filter(d => book.has(d.n)).length}/${ds.length}</small></p><div class="wk-book">${ds.map(d => book.has(d.n)
          ? `<div class="wk-dish got" title="${esc(d.d)}"><span class="wk-e">${d.e}</span><b>${esc(d.n)}</b><small><img src="${flagUrl(d.c)}" alt="">${esc(d.c.n)}</small></div>`
          : `<div class="wk-dish"><span class="wk-e">❔</span><b>???</b><small>Not cooked yet</small></div>`).join('')}</div></div>`; }).join('')}`;
    $('#wkOpen').onclick = startKitchen;
  }
  function wkOrder(d) {
    const sameRegion = DISHES.filter(x => x !== d && x.c !== d.c && x.c.r === d.c.r);
    if (Math.random() < 0.6) {
      // which country is this dish from?
      const pool = shuffle(ACTIVE.filter(c => c.r === d.c.r && c !== d.c));
      const wrong = shuffle(sameRegion.map(x => x.c)).concat(pool).filter((c, i, a) => a.indexOf(c) === i).slice(0, 3);
      return { d, kind: 'country', prompt: `“One <b>${esc(d.n)}</b>, please!” Where is this dish from?`, sub: `<span class="wk-dishe">${d.e}</span>`,
        options: shuffle([d.c, ...wrong]).map(c => ({ html: `<img src="${flagUrl(c)}" alt="">${esc(c.n)}`, right: c === d.c })) };
    }
    const wrong = shuffle(sameRegion).concat(shuffle(DISHES.filter(x => x.c !== d.c))).filter((x, i, a) => a.indexOf(x) === i && x.c !== d.c).slice(0, 3);
    return { d, kind: 'dish', prompt: `A customer from <b>${esc(d.c.n)}</b> wants a taste of home. What do you serve?`, flag: d.c,
      options: shuffle([d, ...wrong]).map(x => ({ html: `<span class="wk-oe">${x.e}</span>${esc(x.n)}`, right: x === d })) };
  }
  function startKitchen() {
    const book = wkBook();
    // mix dishes you don't have yet with some you know
    const fresh = shuffle(DISHES.filter(d => !book.has(d.n))), known = shuffle(DISHES.filter(d => book.has(d.n)));
    const picks = fresh.slice(0, 7).concat(known).concat(fresh.slice(7)).slice(0, WK_LEN);
    wk = { qs: shuffle(picks).map(wkOrder), i: 0, right: 0, coins: 0, fresh: [], start: Date.now(), log: [] };
    $('#wkHome').hidden = true; $('#wkPlay').hidden = false;
    wkAsk();
  }
  function wkAsk() {
    const q = wk.qs[wk.i];
    $('#wkCount').textContent = `Order ${wk.i + 1} of ${wk.qs.length}`;
    $('#wkCoins').textContent = `🪙 ${wk.coins}`;
    $('#wkBar').style.width = `${wk.i / wk.qs.length * 100}%`;
    const guest = pick(['🧑', '👩', '👨', '🧓', '👵', '👴', '🧑‍🦱', '👩‍🦰', '👨‍🦳', '🧔']);
    $('#wkQ').innerHTML = `<div class="wk-order"><span class="wk-guest">${guest}</span><div class="wk-bubble"><p class="mini-q">${q.prompt}</p>${q.sub ? `<p class="wk-sub">${q.sub}</p>` : ''}${q.flag ? `<img class="wk-flag" src="${flagUrl(q.flag)}" alt="">` : ''}</div></div>
      <div class="wk-patience"><i></i><span>Patience</span></div>
      <div class="mini-opts wk-opts">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div>`;
    $('#wkFact').hidden = true;
    const bar = $('.wk-patience i'), t0 = performance.now();
    q.done = false;
    const tick = t => {
      if (!wk || wk.qs[wk.i] !== q || q.done) return;
      const left = Math.max(0, 1 - (t - t0) / (WK_TIME * 1000));
      bar.style.width = `${left * 100}%`; bar.classList.toggle('low', left < .3);
      q.left = left;
      if (left <= 0) return wkAnswer(q, -1);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    $('.wk-opts').onclick = ev => { const b = ev.target.closest('.mini-opt'); if (b) wkAnswer(q, +b.dataset.i); };
  }
  function wkAnswer(q, i) {
    if (q.done) return;
    q.done = true;
    const ok = i >= 0 && q.options[i].right, d = q.d;
    $$('.wk-opts .mini-opt').forEach((el, k) => { el.disabled = true; if (q.options[k].right) el.classList.add('right'); });
    if (i >= 0 && !ok) $$('.wk-opts .mini-opt')[i].classList.add('wrong');
    const tip = ok ? 10 + Math.round((q.left || 0) * 15) : 0;
    Sound.play(ok ? 'good' : 'bad'); Stats.answer('kitchen', ok);
    let isNew = false;
    if (ok) {
      wk.right++; wk.coins += tip;
      const book = wkBook(); if (!book.has(d.n)) { book.add(d.n); store.set('wk:book', [...book]); wk.fresh.push(d); isNew = true; }
    }
    wk.log.push([d, ok]);
    $('#wkCoins').textContent = `🪙 ${wk.coins}`;
    $('#wkFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? `✓ Happy customer! +${tip} 🪙 tip${isNew ? ' · <span class="wk-new">New in your cookbook!</span>' : ''}` : i < 0 ? '⏰ Too slow — the customer walked out.' : `✗ That’s not it — they wanted <b>${esc(d.n)}</b> from ${esc(d.c.n)}.`}</p>
      <div class="tm-card wk-card"><span class="wk-big">${d.e}</span><div><p class="tm-what">${esc(d.n)} <img src="${flagUrl(d.c)}" alt=""> <small>${esc(d.c.n)}</small></p><p class="tm-story">${esc(d.d)}</p></div></div>
      <button class="btn primary" id="wkNext">${wk.i + 1 < wk.qs.length ? 'Next order →' : 'Close the kitchen →'}</button>`;
    $('#wkFact').hidden = false;
    $('#wkNext').onclick = () => { wk.i++; if (wk.i < wk.qs.length) wkAsk(); else wkEnd(); };
    $('#wkNext').focus({ preventScroll: true });
  }
  function wkEnd() {
    const g = wk, secs = Math.round((Date.now() - g.start) / 1000);
    store.set('wk:coins', store.get('wk:coins', 0) + g.coins);
    const best = store.get('best:kitchen', 0), isBest = g.coins > best;
    if (isBest) store.set('best:kitchen', g.coins);
    const book = wkBook();
    Stats.game('kitchen', secs); Events.addMode('kitchen'); Events.set('wkBook', book.size);
    Sound.play('done'); if (g.right >= 9) Confetti.burst(80);
    XP.add(6 + g.right * 2);
    $('#rMode').textContent = 'World Kitchen';
    $('#rTitle').textContent = g.right >= 9 ? 'Five-star restaurant!' : g.right >= 7 ? 'The customers loved it!' : g.right >= 5 ? 'A decent shift in the kitchen.' : 'Rough night in the kitchen — try again!';
    $('#rBadges').innerHTML = (isBest && best ? '<span class="r-badge">Best shift yet</span>' : '') + (g.fresh.length ? `<span class="r-badge">+${g.fresh.length} new ${g.fresh.length === 1 ? 'dish' : 'dishes'}</span>` : '');
    $('#rStats').innerHTML = [[`${g.right}/${g.qs.length}`, 'happy customers'], [g.coins, 'tips'], [`${book.size}/${DISHES.length}`, 'in your cookbook'], [fmtDur(secs), 'time']].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'Tonight’s orders';
    $('#rMistakes').innerHTML = g.log.map(([d, ok]) => `<li><span class="vy-pts">${d.e}</span><div><b>${ok ? '✓' : '✗'} ${esc(d.n)} — ${esc(d.c.n)}</b><span>${esc(d.d)}</span></div></li>`).join('');
    setResultButtons({ again: ['Another shift', () => { showScreen('kitchen'); startKitchen(); }], next: ['Open the cookbook', showKitchen] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    wk = null;
  }
  $('#wkQuit').onclick = () => { if (wk) { wk = null; showKitchen(); } else goHome(); };
  document.addEventListener('keydown', ev => {
    if (!wk || !$('#kitchen').classList.contains('active')) return;
    if (!$('#wkFact').hidden && ev.key === 'Enter') { ev.preventDefault(); $('#wkNext').click(); return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#wkFact').hidden) { const b = $$('.wk-opts .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // Festivals of the World — a year of celebrations, month by month
  // =====================================================================
  // [festival, a2, month 1–12, moves (date changes every year), emoji, what it is — never says the name]
  const FESTIVALS = [
    ['Chinese New Year', 'cn', 1, true, '🧧', 'The biggest holiday of the year: red lanterns, dragon dances, fireworks and envelopes of money for children. The date follows the moon, so it falls in January or February.'],
    ['Up Helly Aa', 'gb', 1, false, '🔥', 'On the Shetland Islands, people dressed as Vikings march with flaming torches and set a Viking longship on fire.'],
    ['Timkat', 'et', 1, false, '✝️', 'An Orthodox Christian celebration of Jesus’s baptism, with colourful processions and water blessings. It lasts three days.'],
    ['Vodun Day', 'bj', 1, false, '🥁', 'A national holiday for the traditional Vodun religion, with drumming, dancing and ceremonies on the beach at Ouidah.'],
    ['Rio Carnival', 'br', 2, true, '💃', 'Huge samba school parades with giant floats and glittering costumes, held just before Lent.'],
    ['Venice Carnival', 'it', 2, true, '🎭', 'People wander the canals in elegant masks and costumes, a tradition that goes back hundreds of years.'],
    ['Sapporo Snow Festival', 'jp', 2, false, '❄️', 'Giant sculptures made of snow and ice — some as big as buildings — fill the parks of a northern city.'],
    ['Waitangi Day', 'nz', 2, false, '🛶', 'The national day remembers the treaty signed in 1840 between the British and Māori chiefs. Waka (canoes) are paddled to the treaty grounds.'],
    ['Holi', 'in', 3, true, '🌈', 'The festival of colours: people throw coloured powder and water at each other to welcome spring.'],
    ['St Patrick’s Day', 'ie', 3, false, '☘️', 'On 17 March the country’s patron saint is celebrated with parades, music and everything in green.'],
    ['Las Fallas', 'es', 3, false, '🎆', 'In Valencia, enormous papier-mâché figures are put up in the streets — and then all burned on the last night.'],
    ['Nowruz', 'ir', 3, false, '🌱', 'Persian New Year, on the first day of spring (around 20–21 March). Families set a table with seven symbolic items.'],
    ['King’s Day', 'nl', 4, false, '👑', 'On 27 April the whole country dresses in orange to celebrate the king’s birthday, with street markets and parties everywhere.'],
    ['Songkran', 'th', 4, false, '💦', 'New Year from 13 to 15 April — celebrated with the biggest water fight in the world.'],
    ['Hanami', 'jp', 4, false, '🌸', 'Picnics under the cherry blossom trees, which bloom for only a week or two in spring.'],
    ['Syttende Mai', 'no', 5, false, '🇳🇴', 'On 17 May, the national day, children march in parades with flags, and many people wear their traditional costume, the bunad.'],
    ['Vesak', 'lk', 5, true, '🪷', 'Buddhists celebrate the birth, enlightenment and death of the Buddha with thousands of lanterns and lights.'],
    ['Midsummer', 'se', 6, false, '🌼', 'Around the longest day of the year people dance around a flower-covered pole, wear flower crowns and eat herring and strawberries.'],
    ['Inti Raymi', 'pe', 6, false, '☀️', 'The Festival of the Sun, from the time of the Inca, is re-enacted every 24 June at Cusco.'],
    ['Gnaoua Festival', 'ma', 6, false, '🎶', 'A music festival in the coastal town of Essaouira celebrating Gnaoua music, with roots in West Africa.'],
    ['San Fermín', 'es', 7, false, '🐂', 'In Pamplona, people in white with red scarves run through the streets in front of bulls, every morning from 7 to 14 July.'],
    ['Bastille Day', 'fr', 7, false, '🎇', 'The national day on 14 July remembers the storming of a prison in 1789, at the start of the revolution. There’s a military parade and fireworks.'],
    ['Naadam', 'mn', 7, false, '🏹', 'The “three games of men”: wrestling, horse racing and archery, held every July since the time of Genghis Khan.'],
    ['Crop Over', 'bb', 8, false, '🎉', 'A summer festival that started as a celebration of the end of the sugar-cane harvest, ending in a huge costume parade.'],
    ['La Tomatina', 'es', 8, false, '🍅', 'On the last Wednesday of August, thousands of people in the town of Buñol throw tomatoes at each other for an hour.'],
    ['Obon', 'jp', 8, false, '🏮', 'A Buddhist festival to honour the spirits of ancestors, with lanterns floating on rivers and bon-odori dances.'],
    ['Oktoberfest', 'de', 9, false, '🍺', 'A giant folk festival in Munich with beer tents and traditional clothes. Despite its name, it mostly takes place in September!'],
    ['Mid-Autumn Festival', 'cn', 9, true, '🥮', 'Families gather to look at the full moon and eat mooncakes. The date follows the moon: September or early October.'],
    ['Independence Day (El Grito)', 'mx', 9, false, '🔔', 'On the night of 15 September, the president rings a bell and shouts “¡Viva!” to remember the call for independence in 1810.'],
    ['Balloon Fiesta', 'us', 10, false, '🎈', 'Every October, hundreds of hot-air balloons rise together into the sky over Albuquerque, New Mexico.'],
    ['Diwali', 'in', 10, true, '🪔', 'The festival of lights: houses are lit with oil lamps and fireworks to celebrate the victory of light over darkness. October or November.'],
    ['Day of the Dead', 'mx', 11, false, '💀', 'On 1–2 November families build colourful altars with marigolds, sugar skulls and photos to remember loved ones who have died.'],
    ['Guy Fawkes Night', 'gb', 11, false, '🎆', 'Bonfires and fireworks on 5 November remember a failed plot to blow up Parliament in 1605.'],
    ['Loy Krathong', 'th', 11, true, '🕯️', 'People float little baskets made of banana leaves, with candles and flowers, on rivers under the full moon.'],
    ['Thanksgiving', 'us', 11, false, '🥧', 'A big family dinner with turkey and pumpkin pie on the fourth Thursday of November.'],
    ['Sinterklaas', 'nl', 12, false, '🎁', 'On the evening of 5 December, children get presents and poems from a bishop with a long white beard who arrives by steamboat.'],
    ['St Lucia’s Day', 'se', 12, false, '🕯️', 'On 13 December, in the darkest time of the year, girls in white dresses with candles on their heads sing in processions.'],
    ['Junkanoo', 'bs', 12, false, '🪘', 'A street parade with cowbells, drums and huge colourful costumes, held on Boxing Day (26 December) and New Year’s Day.'],
    ['Hogmanay', 'gb', 12, false, '🥃', 'The Scottish New Year’s Eve, with street parties, fireworks and a tradition called “first-footing” — being the first guest of the new year.']
  ].map(([n, a2, m, moves, e, d]) => ({ n, a2, m, moves, e, d, c: BY_A2.get(a2) })).filter(x => x.c);
  // countries that celebrate the same (or almost the same) festival — never offered as a wrong answer
  const FE_ALSO = { 'Chinese New Year': ['tw', 'sg', 'vn', 'kr', 'my'], Timkat: ['er'], Holi: ['np'], Nowruz: ['af', 'tj', 'az', 'kz', 'uz', 'tm', 'kg', 'iq'], Songkran: ['la', 'kh', 'mm'],
    Vesak: ['th', 'mm', 'np', 'in', 'sg', 'my', 'kh', 'la', 'bt'], Midsummer: ['fi', 'no', 'dk', 'ee', 'lv', 'lt'], 'Mid-Autumn Festival': ['tw', 'vn', 'sg', 'my'], Diwali: ['np', 'lk', 'sg', 'my', 'fj', 'mu', 'gy', 'tt'],
    'Day of the Dead': ['gt'], 'Loy Krathong': ['la', 'mm'], 'St Lucia’s Day': ['no', 'fi', 'dk'], Thanksgiving: ['ca'], 'Rio Carnival': ['tt'] };
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let fe = null;
  const feStamps = () => new Set(store.get('fe:stamps', []));
  function showFestivals() {
    stopTimers(); game = null; fe = null;
    showScreen('festivals');
    $('#fePlay').hidden = true; $('#feHome').hidden = false;
    const got = feStamps();
    $('#feHome').innerHTML = `<div class="wk-hero card"><div><p class="tm-lead">Travel through one whole year, from January to December. Every month brings a festival somewhere in the world — work out where it is celebrated or which festival it is. Get it right and you collect its stamp.</p>
        <p class="wk-stats"><span>🎟️ <b>${got.size}</b> / ${FESTIVALS.length} festival stamps</span></p></div>
        <button class="btn primary wk-open" id="feStart">Start the year</button></div>
      <h3 class="wr-h">Your festival calendar</h3>
      <div class="fe-cal">${MONTH_NAMES.map((mn, i) => { const fs = FESTIVALS.filter(f => f.m === i + 1);
        return `<div class="fe-month"><p>${mn}</p><div>${fs.map(f => got.has(f.n) ? `<span class="fe-stamp got" title="${esc(f.n)} — ${esc(f.c.n)}">${f.e}<small>${esc(f.n)}</small></span>` : '<span class="fe-stamp" title="Not collected yet">❔<small>???</small></span>').join('')}</div></div>`; }).join('')}</div>`;
    $('#feStart').onclick = startFestivals;
  }
  function feQuestion(f) {
    // no “which month?” question: the year goes month by month, so the calendar would give it away
    const kinds = ['country', 'country', 'which'];
    const kind = pick(kinds), opt = (html, right) => ({ html, right });
    if (kind === 'country') {
      const also = FE_ALSO[f.n] || [];
      const near = shuffle(FESTIVALS.filter(x => x.c !== f.c).map(x => x.c)).concat(shuffle(ACTIVE.filter(c => c.r === f.c.r && c !== f.c)));
      const wrong = [...new Set(near)].filter(c => c !== f.c && !also.includes(c.a2)).slice(0, 3);
      return { f, kind, prompt: `Where in the world is <b>${esc(f.n)}</b> celebrated?`, options: shuffle([f.c, ...wrong]).map(c => opt(`<img src="${flagUrl(c)}" alt="">${esc(c.n)}`, c === f.c)) };
    }
    if (kind === 'which') {
      const wrong = shuffle(FESTIVALS.filter(x => x !== f && x.c !== f.c)).slice(0, 3);
      return { f, kind, prompt: `In <b>${esc(f.c.n)}</b>: ${esc(f.d)} <br><br>Which festival is this?`, options: shuffle([f, ...wrong]).map(x => opt(`<span class="wk-oe">${x.e}</span>${esc(x.n)}`, x === f)) };
    }
    const others = shuffle([...Array(12).keys()].map(i => i + 1).filter(m => Math.abs(m - f.m) >= 2 && Math.abs(m - f.m) <= 10)).slice(0, 3);
    return { f, kind, prompt: `In which month is <b>${esc(f.n)}</b> (${esc(f.c.n)})?`, options: shuffle([f.m, ...others]).map(m => opt(MONTH_NAMES[m - 1], m === f.m)) };
  }
  function startFestivals() {
    const got = feStamps();
    // one festival for every month — new stamps first
    const qs = MONTH_NAMES.map((_, i) => { const fs = FESTIVALS.filter(f => f.m === i + 1); const fresh = fs.filter(f => !got.has(f.n)); return feQuestion(pick(fresh.length ? fresh : fs)); });
    fe = { qs, i: 0, right: 0, fresh: [], start: Date.now(), log: [] };
    $('#feHome').hidden = true; $('#fePlay').hidden = false;
    feAsk();
  }
  function feStrip() {
    $('#feStrip').innerHTML = MONTH_NAMES.map((m, i) => { const r = fe.log[i]; return `<i class="${i === fe.i ? 'now' : r ? (r[1] ? 'ok' : 'no') : ''}" title="${m}">${r ? (r[1] ? r[0].e : '✗') : m.slice(0, 3)}</i>`; }).join('');
  }
  function feAsk() {
    const q = fe.qs[fe.i];
    $('#feMonth').textContent = MONTH_NAMES[fe.i];
    $('#feCount').textContent = `Month ${fe.i + 1} of 12`;
    feStrip();
    $('#feQ').innerHTML = `<div class="mini"><p class="mini-q">${q.prompt}</p><div class="mini-opts wk-opts">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div></div>`;
    $('#feFact').hidden = true;
    let done = false;
    $('#feQ .mini-opts').onclick = ev => {
      const b = ev.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const o = q.options[+b.dataset.i], ok = o.right, f = q.f;
      $$('#feQ .mini-opt').forEach((el, i) => { el.disabled = true; if (q.options[i].right) el.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      Sound.play(ok ? 'good' : 'bad'); Stats.answer('festivals', ok);
      let isNew = false;
      if (ok) { fe.right++; const got = feStamps(); if (!got.has(f.n)) { got.add(f.n); store.set('fe:stamps', [...got]); fe.fresh.push(f); isNew = true; } }
      fe.log.push([f, ok]);
      feStrip();
      $('#feFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? `✓ Correct!${isNew ? ' <span class="wk-new">New stamp collected!</span>' : ''}` : '✗ Not quite.'}</p>
        <div class="tm-card wk-card"><span class="wk-big">${f.e}</span><div><p class="tm-what">${esc(f.n)} <img src="${flagUrl(f.c)}" alt=""> <small>${esc(f.c.n)}</small></p>
        <p class="tm-when">${f.moves ? `Usually in ${MONTH_NAMES[f.m - 1]} — the date changes every year` : MONTH_NAMES[f.m - 1]}</p><p class="tm-story">${esc(f.d)}</p></div></div>
        <button class="btn primary" id="feNext">${fe.i + 1 < 12 ? `On to ${MONTH_NAMES[fe.i + 1]} →` : 'Finish the year →'}</button>`;
      $('#feFact').hidden = false;
      $('#feNext').onclick = () => { fe.i++; if (fe.i < 12) feAsk(); else feEnd(); };
      $('#feNext').focus({ preventScroll: true });
    };
  }
  function feEnd() {
    const g = fe, secs = Math.round((Date.now() - g.start) / 1000), got = feStamps();
    const best = store.get('best:festivals', 0), isBest = g.right > best;
    if (isBest) store.set('best:festivals', g.right);
    Stats.game('festivals', secs); Events.addMode('festivals'); Events.set('feStamps', got.size);
    Sound.play('done'); if (g.right >= 11) Confetti.burst(80);
    XP.add(6 + g.right * 2);
    $('#rMode').textContent = 'Festivals of the World';
    $('#rTitle').textContent = g.right >= 11 ? 'What a year of celebrations!' : g.right >= 8 ? 'You’re a real party traveller!' : g.right >= 5 ? 'A decent year of festivals.' : 'So many parties to discover — try again!';
    $('#rBadges').innerHTML = (isBest && best ? '<span class="r-badge">New best</span>' : '') + (g.fresh.length ? `<span class="r-badge">+${g.fresh.length} new ${g.fresh.length === 1 ? 'stamp' : 'stamps'}</span>` : '');
    $('#rStats').innerHTML = [[`${g.right}/12`, 'correct'], [`${got.size}/${FESTIVALS.length}`, 'stamps collected'], [fmtDur(secs), 'time']].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'Your year';
    $('#rMistakes').innerHTML = g.log.map(([f, ok], i) => `<li><span class="vy-pts">${f.e}</span><div><b>${ok ? '✓' : '✗'} ${MONTH_NAMES[i]}: ${esc(f.n)} — ${esc(f.c.n)}</b><span>${esc(f.d)}</span></div></li>`).join('');
    setResultButtons({ again: ['Another year', () => { showScreen('festivals'); startFestivals(); }], next: ['See your calendar', showFestivals] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    fe = null;
  }
  $('#feQuit').onclick = () => { if (fe) { fe = null; showFestivals(); } else goHome(); };
  document.addEventListener('keydown', ev => {
    if (!fe || !$('#festivals').classList.contains('active')) return;
    if (!$('#feFact').hidden && ev.key === 'Enter') { ev.preventDefault(); $('#feNext').click(); return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#feFact').hidden) { const b = $$('#feQ .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // Record Breakers — the extremes of the Earth, found on the map
  // =====================================================================
  // { q: question, a: answer, e: emoji, cat, pts: [[lon,lat],…] (any of these counts) or a2 for a whole country, story, next: runner-up }
  const RECORDS = [
    { cat: 'nature', e: '🏔️', q: 'the highest mountain on Earth', a: 'Mount Everest', pts: [[86.93, 27.99]], story: 'Everest is 8,849 m high, on the border of Nepal and China (Tibet). It’s still growing by a few millimetres a year as India pushes into Asia.', next: 'K2 in Pakistan and China, 8,611 m' },
    { cat: 'nature', e: '🌊', q: 'the deepest point in the ocean', a: 'Challenger Deep, Mariana Trench', pts: [[142.2, 11.35]], story: 'The Challenger Deep in the western Pacific is almost 11 km deep — Everest would fit inside with 2 km of water to spare.', next: 'the Tonga Trench in the South Pacific' },
    { cat: 'nature', e: '💧', q: 'the deepest lake in the world', a: 'Lake Baikal', pts: [[108.2, 53.5], [104.9, 51.9], [109.5, 55.3]], story: 'Lake Baikal in Siberia is 1,642 m deep and about 25 million years old. It holds around a fifth of all the unfrozen fresh water on Earth.', next: 'Lake Tanganyika in Africa, 1,470 m' },
    { cat: 'nature', e: '🗺️', q: 'the largest lake in the world (by area)', a: 'Caspian Sea', pts: [[50.5, 41.7], [51, 45], [51.5, 38.5]], story: 'The Caspian Sea is called a sea, but it’s a lake with no outlet to the ocean. It’s bigger than Germany.', next: 'Lake Superior in North America' },
    { cat: 'nature', e: '🌈', q: 'the tallest waterfall in the world', a: 'Angel Falls', pts: [[-62.54, 5.97]], story: 'Angel Falls in Venezuela drops 979 m from a flat-topped mountain. The water turns into mist before it reaches the ground.', next: 'Tugela Falls in South Africa' },
    { cat: 'nature', e: '🏜️', q: 'the driest non-polar desert on Earth', a: 'Atacama Desert', pts: [[-69.3, -24.5], [-69.8, -21], [-70, -27]], story: 'Some weather stations in Chile’s Atacama have never recorded rain. NASA tests Mars rovers there because the soil is so similar.', next: 'parts of the Sahara and the Namib' },
    { cat: 'nature', e: '🐪', q: 'the largest hot desert in the world', a: 'Sahara', pts: [[13, 23], [0, 24], [25, 24], [-8, 22], [8, 28], [20, 18]], story: 'The Sahara covers about 9 million km² — almost as big as the United States. (The biggest desert of all is Antarctica, a cold desert.)', next: 'the Arabian Desert' },
    { cat: 'nature', e: '🔥', q: 'the hottest air temperature ever recorded', a: 'Death Valley, USA', pts: [[-116.87, 36.46]], story: 'Furnace Creek in Death Valley, California, measured 56.7 °C in July 1913. It’s also the lowest point in North America.', next: 'Kebili in Tunisia, about 55 °C' },
    { cat: 'nature', e: '🥶', q: 'the coldest temperature ever recorded', a: 'Vostok Station, Antarctica', pts: [[106.84, -78.46]], story: 'A Russian research station in the middle of Antarctica measured −89.2 °C in July 1983. Satellites have spotted even colder spots nearby.', next: 'Oymyakon and Verkhoyansk in Siberia, about −68 °C' },
    { cat: 'nature', e: '🐊', q: 'the longest river in the world', a: 'Nile', pts: [[31.2, 30], [32.9, 24.1], [32.5, 15.6], [31.6, 9.5], [31.6, 4.8], [32.9, 0.4]], story: 'The Nile flows about 6,650 km north through 11 countries to the Mediterranean. Some scientists argue the Amazon is actually a little longer.', next: 'the Amazon, about 6,400 km' },
    { cat: 'nature', e: '🧊', q: 'the largest island in the world', a: 'Greenland', pts: [[-41, 72], [-45, 64], [-38, 78], [-30, 70], [-52, 69], [-60, 77]], story: 'Greenland is the biggest island (Australia counts as a continent). About 80% of it is covered by an ice sheet up to 3 km thick.', next: 'New Guinea' },
    { cat: 'nature', e: '🌳', q: 'the largest rainforest on Earth', a: 'Amazon rainforest', pts: [[-62, -4], [-55, -3], [-70, -6], [-60, -10], [-52, 0], [-73, -1]], story: 'The Amazon covers about 5.5 million km² across nine countries — around 60% of it is in Brazil.', next: 'the Congo rainforest in Central Africa' },
    { cat: 'nature', e: '☔', q: 'the wettest place on Earth', a: 'Mawsynram, India', pts: [[91.58, 25.3]], story: 'Mawsynram, in the hills of north-east India, gets almost 12 m of rain a year — most of it during the monsoon.', next: 'nearby Cherrapunji' },
    { cat: 'nature', e: '🐠', q: 'the biggest coral reef in the world', a: 'Great Barrier Reef', pts: [[145.5, -15], [147, -18.5], [150, -21.5], [152.5, -23.5], [144, -12]], story: 'The Great Barrier Reef stretches over 2,300 km along the coast of Queensland, Australia. You can see it from space.', next: 'the Mesoamerican Reef off Belize and Mexico' },
    { cat: 'nature', e: '🧂', q: 'the lowest point on land', a: 'The Dead Sea', pts: [[35.5, 31.5]], story: 'The shore of the Dead Sea, between Israel, the West Bank and Jordan, is about 430 m below sea level. The water is so salty you float.', next: 'Lake Assal in Djibouti, −155 m' },
    { cat: 'nature', e: '🌋', q: 'the largest active volcano on Earth', a: 'Mauna Loa, Hawaii', pts: [[-155.6, 19.48]], story: 'Mauna Loa makes up half of Hawaii’s Big Island. Measured from the sea floor it’s taller than Everest.', next: 'Kīlauea, right next to it' },
    { cat: 'nature', e: '⛰️', q: 'the longest mountain range on land', a: 'The Andes', pts: [[-75, 5], [-77, -10], [-69, -18], [-70, -30], [-71, -40], [-72, -48]], story: 'The Andes run about 7,000 km down the west of South America, through seven countries.', next: 'the Rocky Mountains' },
    { cat: 'nature', e: '🪨', q: 'the largest salt flat in the world', a: 'Salar de Uyuni', pts: [[-67.5, -20.2]], story: 'Bolivia’s Salar de Uyuni is over 10,000 km² of white salt. After rain it becomes the world’s biggest mirror.', next: 'Salar de Atacama in Chile' },
    { cat: 'nature', e: '🕳️', q: 'the biggest cave passage in the world', a: 'Sơn Đoòng Cave, Vietnam', pts: [[106.29, 17.46]], story: 'Sơn Đoòng was only explored in 2009. It’s so big it has its own jungle, river and clouds inside.', next: 'Deer Cave in Malaysia' },
    { cat: 'nature', e: '🌲', q: 'the tallest tree in the world', a: 'Hyperion, California', pts: [[-124.02, 41.3]], story: 'A coast redwood nicknamed Hyperion is about 116 m tall. Its exact location is kept secret to protect it.', next: 'other coast redwoods nearby' },
    { cat: 'nature', e: '🏝️', q: 'the most remote inhabited island', a: 'Tristan da Cunha', pts: [[-12.28, -37.11]], story: 'About 250 people live on Tristan da Cunha in the South Atlantic. The nearest town is over 2,400 km away and there’s no airport.', next: 'Easter Island in the Pacific' },
    { cat: 'nature', e: '🥶', q: 'the coldest town where people live all year', a: 'Oymyakon, Russia', pts: [[143.2, 63.46]], story: 'Around 500 people live in Oymyakon in Siberia, where it once reached −67.7 °C. Kids only stay home from school below about −52 °C.', next: 'Verkhoyansk, also in Siberia' },
    { cat: 'nature', e: '🏞️', q: 'the longest river in Europe', a: 'Volga', pts: [[37.5, 57], [44, 56.3], [49, 55.8], [48.5, 53], [46.5, 49], [47.9, 46.3]], story: 'The Volga flows about 3,500 km through Russia into the Caspian Sea. Russians call it “Mother Volga”.', next: 'the Danube' },
    { cat: 'nature', e: '🛶', q: 'the highest lake that big ships can sail on', a: 'Lake Titicaca', pts: [[-69.3, -15.8]], story: 'Lake Titicaca lies 3,812 m high between Peru and Bolivia. People live on floating islands made of reeds.', next: 'smaller lakes in the Himalayas' },
    { cat: 'nature', e: '🌏', q: 'the largest river delta in the world', a: 'Ganges–Brahmaputra Delta', pts: [[89.5, 22.5], [90.5, 23], [88.5, 22]], story: 'The delta of the Ganges and Brahmaputra covers most of Bangladesh and part of India. It’s home to the Bengal tigers of the Sundarbans.', next: 'the Amazon delta' },
    { cat: 'country', e: '🇷🇺', q: 'the biggest country in the world', a: 'Russia', a2: 'ru', story: 'Russia covers about 17 million km² — more than a ninth of all the land on Earth — and has 11 time zones.', next: 'Canada' },
    { cat: 'country', e: '⛪', q: 'the smallest country in the world', a: 'Vatican City', pts: [[12.45, 41.9]], story: 'Vatican City, inside Rome, is only 0.44 km² — you can walk around it in under an hour. It’s ruled by the Pope.', next: 'Monaco' },
    { cat: 'country', e: '👥', q: 'the country with the most people', a: 'India', a2: 'in', story: 'India passed China in 2023 and now has over 1.4 billion people.', next: 'China' },
    { cat: 'country', e: '🌊', q: 'the country with the longest coastline', a: 'Canada', a2: 'ca', story: 'With all its islands, Canada has over 200,000 km of coastline — enough to go around the Earth five times.', next: 'Norway (with all its fjords) and Indonesia' },
    { cat: 'country', e: '✈️', q: 'the country with the most tourists', a: 'France', a2: 'fr', story: 'France gets around 100 million international visitors a year — more than its own population.', next: 'Spain' },
    { cat: 'country', e: '🧭', q: 'the northernmost capital city of a country', a: 'Reykjavík', pts: [[-21.9, 64.15]], story: 'Iceland’s capital is at 64° north. In June the sun barely sets; in December there are only about four hours of daylight.', next: 'Helsinki' },
    { cat: 'country', e: '🧭', q: 'the southernmost capital city of a country', a: 'Wellington', pts: [[174.78, -41.29]], story: 'New Zealand’s capital is at 41° south, and it’s also famous as one of the windiest cities in the world.', next: 'Canberra' },
    { cat: 'country', e: '🥶', q: 'the coldest capital city in the world', a: 'Ulaanbaatar', pts: [[106.92, 47.92]], story: 'Mongolia’s capital averages about −22 °C in January. Almost half of the country’s people live there.', next: 'Astana in Kazakhstan' },
    { cat: 'country', e: '🏘️', q: 'the highest town in the world', a: 'La Rinconada, Peru', pts: [[-69.45, -14.63]], story: 'About 5,100 m up in the Andes, tens of thousands of people live in La Rinconada, mostly working in gold mines.', next: 'towns on the Tibetan Plateau' },
    { cat: 'built', e: '🏙️', q: 'the tallest building in the world', a: 'Burj Khalifa, Dubai', pts: [[55.27, 25.2]], story: 'The Burj Khalifa in Dubai is 828 m tall, with 163 floors. On a clear day you can see it from 95 km away.', next: 'Merdeka 118 in Kuala Lumpur, 679 m' },
    { cat: 'built', e: '🧱', q: 'the longest wall ever built', a: 'Great Wall of China', pts: [[116.57, 40.43], [113, 40.3], [110, 38.5], [106, 37.8], [102, 37.5], [98.2, 39.8]], story: 'All its sections together are over 21,000 km long. It was built and rebuilt over about 2,000 years.', next: 'nothing comes close!' },
    { cat: 'built', e: '🌉', q: 'the longest bridge in the world', a: 'Danyang–Kunshan Grand Bridge', pts: [[120.0, 31.6], [119.5, 32], [120.9, 31.4]], story: 'This railway bridge in China, near Shanghai, is about 164 km long. It carries high-speed trains between Beijing and Shanghai.', next: 'another high-speed rail bridge in China' },
    { cat: 'built', e: '🚂', q: 'the longest railway line in the world', a: 'Trans-Siberian Railway', pts: [[37.6, 55.75], [60.6, 56.8], [82.9, 55], [104.3, 52.3], [113.5, 52], [127.5, 50.3], [131.9, 43.1]], story: 'It runs about 9,300 km from Moscow to Vladivostok across 8 time zones. The journey takes about a week.', next: 'other routes across Russia and China' },
    { cat: 'built', e: '🏟️', q: 'the biggest stadium in the world', a: 'Narendra Modi Stadium, India', pts: [[72.6, 23.09]], story: 'This cricket stadium in Ahmedabad holds about 132,000 people.', next: 'the Rungrado May Day Stadium in Pyongyang' },
    { cat: 'built', e: '🛕', q: 'the largest religious monument in the world', a: 'Angkor Wat', pts: [[103.87, 13.41]], story: 'Built in the 1100s in Cambodia, Angkor Wat covers about 160 hectares. It’s even on Cambodia’s flag.', next: 'Borobudur in Indonesia' },
    { cat: 'built', e: '⚓', q: 'the busiest container port in the world', a: 'Shanghai', pts: [[121.8, 31.0]], story: 'Shanghai handles well over 40 million shipping containers a year — it has been number one since 2010.', next: 'Singapore' }
  ];
  const RB_LEN = 10, RB_CATS = { nature: 'Nature', country: 'Countries & cities', built: 'Built by people' };
  let rb = null;
  function rbDistance(r, ll) {
    if (r.a2) {
      const c = BY_A2.get(r.a2);
      if (c && c.feats.some(f => d3.geoContains(f, ll))) return 0;
      return c && c.cap ? Math.max(0, haversine(ll, c.ll || c.cap) - 800) : 9999;
    }
    return Math.min(...r.pts.map(p => haversine(ll, p)));
  }
  function startRecords() {
    stopTimers(); game = null;
    rb = { qs: shuffle(RECORDS).slice(0, RB_LEN), i: 0, score: 0, start: Date.now(), log: [] };
    showScreen('records');
    MapView.load().then(() => {
      if (!rb) return;
      MapView.prepare($('#rbMapSlot'), {});
      rbAsk();
    });
  }
  function rbAsk() {
    const r = rb.qs[rb.i];
    rb.answered = false;
    $('#rbCount').textContent = `Record ${rb.i + 1} of ${rb.qs.length}`;
    $('#rbScore').textContent = `${rb.score} pts`;
    $('#rbBar').style.width = `${rb.i / rb.qs.length * 100}%`;
    $('#rbQ').innerHTML = `<p class="eyebrow">${RB_CATS[r.cat]}</p><p class="rb-q"><span class="rb-e">${r.e}</span>Where is <b>${esc(r.q)}</b>?</p><p class="muted vy-tap">Click on the map. ${r.a2 ? 'Anywhere in the right country counts.' : ''}</p>`;
    $('#rbFact').hidden = true;
    MapView.clearFx(); MapView.clearMarks();
    MapView.resetView('All');
    MapView.onPoint = ll => rbClick(r, ll);
  }
  function rbClick(r, ll) {
    if (!rb || rb.answered) return;
    rb.answered = true;
    MapView.onPoint = null;
    const d = rbDistance(r, ll), full = r.a2 ? 0 : 350, zero = 2500;
    const pts = d <= full ? 100 : Math.max(0, Math.round(100 * (1 - (d - full) / (zero - full))));
    rb.score += pts; rb.log.push([r, pts, d]);
    Stats.answer('records', pts >= 50); Sound.play(pts >= 70 ? 'good' : pts > 0 ? 'soft' : 'bad');
    MapView.drawClick(ll);
    if (r.a2) { const c = BY_A2.get(r.a2); if (c) MapView.mark(c, 'target'); }
    else {
      const near = r.pts.reduce((b, p) => haversine(ll, p) < haversine(ll, b) ? p : b, r.pts[0]);
      r.pts.forEach(p => MapView.drawPoint(p, 'fx-target'));
      if (d > 50) MapView.drawLine(ll, near, 'fx-link bad vy-miss');
    }
    const km = (Math.round(d / 10) * 10).toLocaleString('en-US');
    $('#rbScore').textContent = `${rb.score} pts`;
    $('#rbFact').innerHTML = `<p class="tm-verdict ${pts >= 70 ? 'ok' : 'no'}">${pts === 100 ? '🎯 Spot on!' : pts >= 70 ? `✓ Close — about ${km} km off.` : `✗ About ${km} km off.`} <b>+${pts}</b></p>
      <div class="tm-card"><p class="tm-what">${r.e} ${esc(r.a)}</p><p class="tm-story">${esc(r.story)}</p><p class="tm-now">🥈 Runner-up: ${esc(r.next)}</p></div>
      <button class="btn primary" id="rbNext">${rb.i + 1 < rb.qs.length ? 'Next record →' : 'See results →'}</button>`;
    $('#rbFact').hidden = false;
    $('#rbNext').onclick = () => { rb.i++; if (rb.i < rb.qs.length) rbAsk(); else rbEnd(); };
    $('#rbNext').focus({ preventScroll: true });
  }
  function rbEnd() {
    const g = rb, secs = Math.round((Date.now() - g.start) / 1000), max = g.qs.length * 100;
    const best = store.get('best:records', 0), isBest = g.score > best;
    if (isBest) store.set('best:records', g.score);
    Stats.game('records', secs); Events.addMode('records'); Events.max('rbBest', g.score);
    Sound.play('done'); if (g.score >= 800) Confetti.burst(80);
    XP.add(6 + Math.round(g.score / 50));
    $('#rMode').textContent = 'Record Breakers';
    $('#rTitle').textContent = g.score >= 850 ? 'A record-breaking score!' : g.score >= 650 ? 'Impressive — you know your extremes!' : g.score >= 400 ? 'Not bad at all.' : 'The Earth is full of surprises — try again!';
    $('#rBadges').innerHTML = isBest && best ? '<span class="r-badge">New best</span>' : '';
    $('#rStats').innerHTML = [[g.score, `of ${max} points`], [g.log.filter(x => x[1] >= 70).length, 'great guesses'], [fmtDur(secs), 'time']].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'The records';
    $('#rMistakes').innerHTML = g.log.map(([r, pts]) => `<li><span class="vy-pts">${pts}</span><div><b>${r.e} ${esc(r.a)} — ${esc(r.q)}</b><span>${esc(r.story)}</span></div></li>`).join('');
    setResultButtons({ again: ['Play again', startRecords] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    rb = null;
  }
  $('#rbQuit').onclick = () => { rb = null; goHome(); };
  document.addEventListener('keydown', ev => { if (rb && $('#records').classList.contains('active') && ev.key === 'Enter' && !$('#rbFact').hidden) { ev.preventDefault(); $('#rbNext').click(); } });

  // =====================================================================
  // National Symbols — animals, plants and emblems that stand for a country
  // =====================================================================
  // [a2, symbol, kind, emoji, on the flag?, story, other countries with the same symbol]
  const SYMBOLS = [
    ['us', 'Bald eagle', 'bird', '🦅', false, 'On the Great Seal since 1782, the bald eagle was finally made the official national bird in 2024.'],
    ['nz', 'Kiwi', 'bird', '🥝', false, 'A small bird that can’t fly. It’s so loved that New Zealanders call themselves “Kiwis”.'],
    ['au', 'Kangaroo', 'animal', '🦘', false, 'The kangaroo and the emu hold up Australia’s coat of arms — both can’t easily walk backwards, a symbol of always moving forward.'],
    ['ca', 'Maple leaf', 'plant', '🍁', true, 'The red maple leaf has been on Canada’s flag since 1965. Canada also makes most of the world’s maple syrup.'],
    ['ca', 'Beaver', 'animal', '🦫', false, 'The fur trade in beaver pelts helped build Canada, and the beaver became its official national animal in 1975.'],
    ['in', 'Bengal tiger', 'animal', '🐅', false, 'India is home to most of the world’s wild tigers. Project Tiger, started in 1973, protects them.', ['bd', 'my']],
    ['in', 'Peacock', 'bird', '🦚', false, 'India’s national bird, famous for its huge fan of colourful tail feathers.'],
    ['cn', 'Giant panda', 'animal', '🐼', false, 'Seen as a national treasure. China has even lent pandas to zoos abroad as a sign of friendship.'],
    ['gb', 'Unicorn', 'animal', '🦄', false, 'Scotland’s national animal is a mythical one! A unicorn appears on the royal coat of arms, opposite the English lion.'],
    ['fr', 'Gallic rooster', 'bird', '🐓', false, 'In Latin, “gallus” means both rooster and a person from Gaul — the old name for France.'],
    ['de', 'Federal eagle (Bundesadler)', 'bird', '🦅', false, 'A black eagle with red claws on a golden background — one of the oldest coats of arms in Europe.'],
    ['mx', 'Eagle eating a snake on a cactus', 'emblem', '🦅', true, 'The Aztecs were told to build their city where they saw this sight — that city, Tenochtitlan, is now Mexico City.'],
    ['al', 'Double-headed eagle', 'emblem', '🦅', true, 'The black double-headed eagle on a red flag comes from the national hero Skanderbeg, who fought the Ottomans in the 1400s.'],
    ['pl', 'White eagle', 'emblem', '🦅', false, 'Legend says Lech, founder of Poland, saw a white eagle against a red sunset — which is also where the flag’s colours come from.'],
    ['kz', 'Steppe eagle under a sun', 'emblem', '🦅', true, 'The golden eagle flying under a sun on a sky-blue flag stands for freedom and the wide-open steppe.'],
    ['za', 'Springbok', 'animal', '🦌', false, 'A fast antelope that leaps high into the air. The national rugby team is called the Springboks.'],
    ['za', 'King protea', 'plant', '🌸', false, 'A giant, spiky flower — the national cricket team is called the Proteas.'],
    ['th', 'Elephant', 'animal', '🐘', false, 'Elephants have worked, fought and been honoured in Thailand for centuries. White elephants were a sign of royal power.', ['la']],
    ['np', 'Rhododendron', 'plant', '🌺', false, 'Whole Himalayan hillsides turn red when the rhododendron trees bloom in spring.'],
    ['bt', 'Thunder dragon (Druk)', 'emblem', '🐉', true, 'Bhutan calls itself “Druk Yul”, the Land of the Thunder Dragon — the dragon on the flag holds jewels in its claws.'],
    ['bt', 'Takin', 'animal', '🐂', false, 'A strange animal that looks like a mix of a goat and a cow. Legend says a saint made it by magic.'],
    ['jp', 'Green pheasant', 'bird', '🐦', false, 'Chosen as the national bird in 1947. It appears in many old Japanese folk tales.'],
    ['kr', 'Rose of Sharon (mugunghwa)', 'plant', '🌺', false, 'The name means “flower that never fades” — it blooms again and again all summer.'],
    ['my', 'Hibiscus (bunga raya)', 'plant', '🌺', false, 'The red hibiscus became the national flower in 1960. Its five petals stand for the five principles of the nation.'],
    ['ph', 'Sampaguita', 'plant', '🌼', false, 'A small, sweet-smelling white jasmine, often strung into garlands to welcome guests.'],
    ['id', 'Garuda', 'emblem', '🦅', false, 'A mythical golden bird from Hindu and Buddhist stories. The national airline is called Garuda Indonesia.'],
    ['sg', 'Orchid (Vanda Miss Joaquim)', 'plant', '🌸', false, 'A purple orchid first bred in Singapore in the 1890s, made the national flower in 1981.'],
    ['lb', 'Cedar tree', 'plant', '🌲', true, 'Cedars of Lebanon are mentioned in the Bible and were used by the Phoenicians to build ships. One is in the middle of the flag.'],
    ['ie', 'Shamrock', 'plant', '☘️', false, 'Legend says St Patrick used the three-leaved shamrock to explain Christianity. (Ireland’s official emblem is the harp.)'],
    ['nl', 'Tulip', 'plant', '🌷', false, 'Not official, but the tulip is everywhere. It actually came from the Ottoman Empire — in the 1630s single bulbs sold for the price of a house.'],
    ['fi', 'Brown bear', 'animal', '🐻', false, 'The bear is Finland’s national animal, and in old Finnish stories it was so respected that people avoided saying its real name.', ['ru']],
    ['pt', 'Rooster of Barcelos', 'bird', '🐓', false, 'A folk legend says a roasted rooster stood up and crowed to prove a pilgrim innocent. Painted roosters are a popular souvenir.'],
    ['ua', 'Trident (tryzub)', 'emblem', '🔱', false, 'The trident goes back to Volodymyr the Great, ruler of Kyivan Rus over 1,000 years ago.'],
    ['hu', 'Turul', 'bird', '🦅', false, 'A mythical falcon-like bird that, legend says, led the Hungarian tribes to their new home.'],
    ['cz', 'Double-tailed lion', 'emblem', '🦁', false, 'A white lion with two tails has been the symbol of Bohemia for about 800 years.'],
    ['sk', 'Double cross on three hills', 'emblem', '✝️', true, 'The double cross stands on three hills, which are said to be mountain ranges of Slovakia.'],
    ['hr', 'Red-and-white checkerboard', 'emblem', '🏁', true, 'The “šahovnica” is on Croatia’s flag — and on the famous shirts of its football team.'],
    ['se', 'Three Crowns (Tre Kronor)', 'emblem', '👑', false, 'Sweden’s emblem for over 600 years — the national ice hockey team is called Tre Kronor.'],
    ['dk', 'Mute swan', 'bird', '🦢', false, 'Made the national bird in 1984 — a nod to Danish writer Hans Christian Andersen’s story The Ugly Duckling.'],
    ['mt', 'George Cross', 'emblem', '✠', true, 'King George VI gave the whole island this medal for bravery during World War II. It’s on the flag’s top corner.'],
    ['va', 'Keys of St Peter', 'emblem', '🔑', true, 'A golden and a silver key stand for the keys to heaven, given to St Peter, the first pope.'],
    ['lk', 'Lion with a sword', 'emblem', '🦁', true, 'The golden lion holding a sword stands for the Sinhalese people, whose name means “lion people”.'],
    ['gh', 'Black Star', 'emblem', '⭐', true, 'The black star on the flag stands for African freedom — the football team is called the Black Stars.'],
    ['ar', 'Sun of May', 'emblem', '☀️', true, 'A sun with a face, named after the May Revolution of 1810 that started Argentina’s road to independence.', ['uy']],
    ['ug', 'Grey crowned crane', 'bird', '🐦', true, 'A beautiful crane with a golden crown of feathers stands in the middle of the flag.'],
    ['zw', 'Zimbabwe Bird', 'emblem', '🐦', true, 'Soapstone birds were found at the ancient stone city of Great Zimbabwe. One is on the flag.'],
    ['pg', 'Bird of paradise', 'bird', '🐦', true, 'Famous for males with spectacular feathers and wild courtship dances. A golden one flies across the flag.'],
    ['dm', 'Sisserou parrot', 'bird', '🦜', true, 'A rare parrot found only on Dominica — it makes the flag one of very few with the colour purple.'],
    ['ki', 'Frigatebird', 'bird', '🐦', true, 'A seabird with huge wings, flying over a rising sun on the flag. It stands for power and freedom.'],
    ['mn', 'Soyombo', 'emblem', '🔥', true, 'A column of symbols — fire, sun, moon and more — invented in the 1600s as part of a Mongolian alphabet.'],
    ['kh', 'Angkor Wat', 'emblem', '🛕', true, 'The only national flag with a building on it: the great temple of Angkor Wat.'],
    ['kg', 'Tunduk (yurt crown)', 'emblem', '🛖', true, 'The red flag shows the wooden crown at the top of a yurt, the round tent of nomad families.'],
    ['vu', 'Boar’s tusk', 'emblem', '🐗', true, 'A curled pig’s tusk, a sign of wealth, with two crossed fern leaves that stand for peace.'],
    ['sa', 'Palm tree and crossed swords', 'emblem', '🌴', false, 'The palm stands for growth and wealth; the two swords for strength and justice.'],
    ['ae', 'Falcon', 'bird', '🦅', false, 'Falconry is an old Gulf tradition — falcons even get their own passports to fly with their owners.', ['qa']],
    ['il', 'Menorah', 'emblem', '🕎', false, 'A seven-branched lampstand from the ancient Temple in Jerusalem, framed by olive branches on the state emblem.'],
    ['pk', 'Markhor', 'animal', '🐐', false, 'A wild mountain goat with spiral horns that can be over a metre long.'],
    ['bd', 'Water lily (shapla)', 'plant', '🪷', false, 'The white water lily grows in the country’s many ponds and rivers and appears on its emblem.'],
    ['dz', 'Fennec fox', 'animal', '🦊', false, 'A tiny desert fox with enormous ears. The national football team is nicknamed “Les Fennecs”.'],
    ['tz', 'Giraffe', 'animal', '🦒', false, 'The tallest animal on Earth. Hunting giraffes is completely banned in Tanzania.'],
    ['pe', 'Vicuña', 'animal', '🦙', false, 'A wild relative of the llama with super-fine wool, shown on Peru’s coat of arms.'],
    ['cl', 'Huemul', 'animal', '🦌', false, 'A rare Andean deer that holds up Chile’s coat of arms together with a condor.'],
    ['ec', 'Andean condor', 'bird', '🦅', true, 'One of the largest flying birds, with wings over 3 m across. It sits on top of the coat of arms on Ecuador’s flag.', ['co', 'bo', 'cl', 'pe']],
    ['ve', 'Troupial (turpial)', 'bird', '🐦', false, 'A bright orange and black songbird, chosen as the national bird in 1958.'],
    ['gt', 'Quetzal', 'bird', '🐦', true, 'A shimmering green bird with a very long tail. It’s on the flag — and Guatemala’s money is even called the quetzal.'],
    ['cu', 'Tocororo', 'bird', '🐦', false, 'The Cuban trogon has red, white and blue feathers — the same colours as the flag.'],
    ['jm', 'Doctor bird', 'bird', '🐦', false, 'A hummingbird with two long tail streamers — Jamaicans say it looks like an old doctor in a tailcoat.'],
    ['tt', 'Scarlet ibis', 'bird', '🦩', false, 'Thousands of bright red ibises fly into the Caroni Swamp every evening to roost.'],
    ['bs', 'Flamingo', 'bird', '🦩', false, 'The Bahamas have one of the biggest flamingo colonies in the world, on the island of Inagua.'],
    ['bz', 'Baird’s tapir', 'animal', '🐗', false, 'Locally called the “mountain cow”, it’s the largest land mammal in Central America.'],
    ['gy', 'Hoatzin', 'bird', '🐦', false, 'A strange, smelly bird whose chicks have claws on their wings to climb trees.']
  ].map(([a2, n, kind, e, flag, d, also]) => ({ a2, n, kind, e, flag, d, also: also || [], c: BY_A2.get(a2) })).filter(x => x.c);
  const NS_LEN = 10, NS_KIND = { animal: 'National animal', bird: 'National bird', plant: 'National plant', emblem: 'National emblem' };
  let ns = null;
  const nsAlbum = () => new Set(store.get('ns:album', []));
  const nsKey = s => `${s.a2}:${s.n}`;
  function showSymbols() {
    stopTimers(); game = null; ns = null;
    showScreen('symbols');
    $('#nsPlay').hidden = true; $('#nsHome').hidden = false;
    const got = nsAlbum(), groups = REGIONS.filter(r => r !== 'All');
    $('#nsHome').innerHTML = `<div class="wk-hero card"><div><p class="tm-lead">Every country has symbols that stand for it: animals, birds, plants and emblems — some of them right there on the flag. Match them to their countries and collect them in your album.</p>
        <p class="wk-stats"><span>📒 <b>${got.size}</b> / ${SYMBOLS.length} symbols collected</span></p></div>
        <button class="btn primary wk-open" id="nsStart">Start collecting</button></div>
      <h3 class="wr-h">Your symbol album</h3>
      ${groups.map(r => { const xs = SYMBOLS.filter(x => x.c.r === r); if (!xs.length) return '';
        return `<div class="wk-region"><p class="wk-rname">${r} <small>${xs.filter(x => got.has(nsKey(x))).length}/${xs.length}</small></p><div class="wk-book">${xs.map(x => got.has(nsKey(x))
          ? `<div class="wk-dish got" title="${esc(x.d)}"><span class="wk-e">${x.e}</span><b>${esc(x.n)}</b><small><img src="${flagUrl(x.c)}" alt="">${esc(x.c.n)}</small></div>`
          : `<div class="wk-dish"><span class="wk-e">❔</span><b>???</b><small>Not found yet</small></div>`).join('')}</div></div>`; }).join('')}`;
    $('#nsStart').onclick = startSymbols;
  }
  function nsQuestion(x) {
    const kinds = ['country', 'country', 'symbol'];
    if (x.flag) kinds.push('flag', 'flag');
    const kind = pick(kinds), bad = new Set([x.a2, ...x.also]);
    const flagPool = () => [...new Set(shuffle(SYMBOLS.map(s => s.c)).concat(shuffle(ACTIVE.filter(c => c.r === x.c.r))))].filter(c => !bad.has(c.a2));
    if (kind === 'country') {
      const wrong = flagPool().slice(0, 3);
      return { x, kind, prompt: `${x.e} The <b>${esc(x.n.charAt(0).toLowerCase() + x.n.slice(1))}</b> is a national symbol of which country?`.replace('The <b>t', 'The <b>t'),
        options: shuffle([x.c, ...wrong]).map(c => ({ html: `<img src="${flagUrl(c)}" alt="">${esc(c.n)}`, right: c === x.c })) };
    }
    if (kind === 'flag') {
      // pick from flags that show something too, so it isn't just “the one with a picture”
      const withPics = shuffle(SYMBOLS.filter(s => s.flag && !bad.has(s.a2)).map(s => s.c));
      const wrong = [...new Set(withPics.concat(flagPool()))].slice(0, 3);
      return { x, kind, prompt: `${x.e} Which flag shows the <b>${esc(x.n.charAt(0).toLowerCase() + x.n.slice(1))}</b>?`, flags: true,
        options: shuffle([x.c, ...wrong]).map(c => ({ html: `<img class="ns-big" src="${flagUrl(c)}" alt="A flag">`, right: c === x.c, c })) };
    }
    const wrong = shuffle(SYMBOLS.filter(s => s.a2 !== x.a2 && !s.also.includes(x.a2) && !x.also.includes(s.a2) && s.n !== x.n)).slice(0, 3);
    return { x, kind, prompt: `Which of these is a national symbol of <b>${esc(x.c.n)}</b>?`, flag: x.c,
      options: shuffle([x, ...wrong]).map(s => ({ html: `<span class="wk-oe">${s.e}</span>${esc(s.n)}`, right: s === x })) };
  }
  function startSymbols() {
    const got = nsAlbum();
    const fresh = shuffle(SYMBOLS.filter(x => !got.has(nsKey(x)))), known = shuffle(SYMBOLS.filter(x => got.has(nsKey(x))));
    const picks = fresh.slice(0, 7).concat(known).concat(fresh.slice(7));
    const seen = new Set(), list = [];
    for (const x of picks) { if (list.length >= NS_LEN) break; if (seen.has(x.a2)) continue; seen.add(x.a2); list.push(x); }   // one symbol per country per round
    ns = { qs: shuffle(list).map(nsQuestion), i: 0, right: 0, fresh: [], start: Date.now(), log: [] };
    $('#nsHome').hidden = true; $('#nsPlay').hidden = false;
    nsAsk();
  }
  function nsAsk() {
    const q = ns.qs[ns.i];
    $('#nsCount').textContent = `Symbol ${ns.i + 1} of ${ns.qs.length}`;
    $('#nsScore').textContent = `${ns.right} found`;
    $('#nsBar').style.width = `${ns.i / ns.qs.length * 100}%`;
    $('#nsQ').innerHTML = `<div class="mini"><p class="mini-title">${NS_KIND[q.x.kind]}${q.kind === 'flag' ? ' · on the flag' : ''}</p><p class="mini-q">${q.prompt}</p>${q.flag ? `<img class="wk-flag ns-flag" src="${flagUrl(q.flag)}" alt="">` : ''}
      <div class="mini-opts wk-opts ${q.flags ? 'ns-flags' : ''}">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div></div>`;
    $('#nsFact').hidden = true;
    let done = false;
    $('#nsQ .mini-opts').onclick = ev => {
      const b = ev.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const o = q.options[+b.dataset.i], ok = o.right, x = q.x;
      $$('#nsQ .mini-opt').forEach((el, i) => { el.disabled = true; if (q.options[i].right) el.classList.add('right'); if (q.flags) el.insertAdjacentHTML('beforeend', `<small class="ns-name">${esc(q.options[i].c.n)}</small>`); });
      if (!ok) b.classList.add('wrong');
      Sound.play(ok ? 'good' : 'bad'); Stats.answer('symbols', ok);
      let isNew = false;
      if (ok) { ns.right++; const got = nsAlbum(); if (!got.has(nsKey(x))) { got.add(nsKey(x)); store.set('ns:album', [...got]); ns.fresh.push(x); isNew = true; } }
      ns.log.push([x, ok]);
      $('#nsScore').textContent = `${ns.right} found`;
      const also = x.also.map(a => BY_A2.get(a)).filter(Boolean);
      $('#nsFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? `✓ Correct!${isNew ? ' <span class="wk-new">New in your album!</span>' : ''}` : '✗ Not quite.'}</p>
        <div class="tm-card wk-card"><span class="wk-big">${x.e}</span><div><p class="tm-what">${esc(x.n)} <img src="${flagUrl(x.c)}" alt=""> <small>${esc(x.c.n)}</small></p>
        <p class="tm-when">${NS_KIND[x.kind]}${x.flag ? ' · it’s on the flag' : ''}</p><p class="tm-story">${esc(x.d)}</p>${also.length ? `<p class="tm-now">Also a symbol of ${also.map(c => esc(c.n)).join(', ')}.</p>` : ''}</div></div>
        <button class="btn primary" id="nsNext">${ns.i + 1 < ns.qs.length ? 'Next symbol →' : 'See results →'}</button>`;
      $('#nsFact').hidden = false;
      $('#nsNext').onclick = () => { ns.i++; if (ns.i < ns.qs.length) nsAsk(); else nsEnd(); };
      $('#nsNext').focus({ preventScroll: true });
    };
  }
  function nsEnd() {
    const g = ns, secs = Math.round((Date.now() - g.start) / 1000), got = nsAlbum();
    const best = store.get('best:symbols', 0), isBest = g.right > best;
    if (isBest) store.set('best:symbols', g.right);
    Stats.game('symbols', secs); Events.addMode('symbols'); Events.set('nsAlbum', got.size);
    Sound.play('done'); if (g.right >= 9) Confetti.burst(80);
    XP.add(6 + g.right * 2);
    $('#rMode').textContent = 'National Symbols';
    $('#rTitle').textContent = g.right >= 9 ? 'You know your symbols!' : g.right >= 7 ? 'Great collecting!' : g.right >= 5 ? 'A good start to your album.' : 'Lots of symbols still to discover — try again!';
    $('#rBadges').innerHTML = (isBest && best ? '<span class="r-badge">New best</span>' : '') + (g.fresh.length ? `<span class="r-badge">+${g.fresh.length} new in your album</span>` : '');
    $('#rStats').innerHTML = [[`${g.right}/${g.qs.length}`, 'correct'], [`${got.size}/${SYMBOLS.length}`, 'in your album'], [fmtDur(secs), 'time']].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'This round’s symbols';
    $('#rMistakes').innerHTML = g.log.map(([x, ok]) => `<li><span class="vy-pts">${x.e}</span><div><b>${ok ? '✓' : '✗'} ${esc(x.n)} — ${esc(x.c.n)}</b><span>${esc(x.d)}</span></div></li>`).join('');
    setResultButtons({ again: ['Another round', () => { showScreen('symbols'); startSymbols(); }], next: ['Open your album', showSymbols] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    ns = null;
  }
  $('#nsQuit').onclick = () => { if (ns) { ns = null; showSymbols(); } else goHome(); };
  document.addEventListener('keydown', ev => {
    if (!ns || !$('#symbols').classList.contains('active')) return;
    if (!$('#nsFact').hidden && ev.key === 'Enter') { ev.preventDefault(); $('#nsNext').click(); return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#nsFact').hidden) { const b = $$('#nsQ .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // Ready to Travel — pack your bag: road side, plugs, phone codes, web, hello
  // =====================================================================
  // “the Philippines”, “the Netherlands”…
  const rtThe = c => /^(United |Netherlands|Philippines|Bahamas|Gambia|Maldives|Comoros|Seychelles|Marshall Islands|Solomon Islands|Central African|Dominican Republic|Czech Republic|Democratic Republic|Republic of)/.test(c.n) ? `the ${c.n}` : c.n;
  const RT_LEFT = new Set('gb ie mt cy jp in pk bd lk np bt th my sg id bn tl au nz fj pg ws to sb ki tv nr za na bw zw zm mz mw tz ke ug ls sz mu sc jm bs bb tt gy sr ag lc vc kn gd dm mv'.split(' '));
  const RT_PHONE = {
    us: '1', ca: '1', jm: '1 876', ru: '7', kz: '7', eg: '20', za: '27', gr: '30', nl: '31', be: '32', fr: '33', es: '34', hu: '36', it: '39', ro: '40', ch: '41', at: '43', gb: '44', dk: '45', se: '46', no: '47', pl: '48', de: '49',
    pe: '51', mx: '52', cu: '53', ar: '54', br: '55', cl: '56', co: '57', ve: '58', my: '60', au: '61', id: '62', ph: '63', nz: '64', sg: '65', th: '66', jp: '81', kr: '82', vn: '84', cn: '86', tr: '90', in: '91', pk: '92', af: '93', lk: '94', mm: '95', ir: '98',
    ss: '211', ma: '212', dz: '213', tn: '216', ly: '218', gm: '220', sn: '221', ml: '223', ci: '225', bf: '226', ne: '227', mu: '230', gh: '233', ng: '234', td: '235', cm: '237', cd: '243', ao: '244', sd: '249', rw: '250', et: '251', so: '252', dj: '253', ke: '254', tz: '255', ug: '256', bi: '257', mz: '258',
    zm: '260', mg: '261', zw: '263', na: '264', ls: '266', bw: '267', sz: '268', er: '291', pt: '351', lu: '352', ie: '353', is: '354', al: '355', mt: '356', cy: '357', fi: '358', bg: '359', lt: '370', lv: '371', ee: '372', md: '373', am: '374', by: '375', ad: '376', mc: '377', sm: '378', ua: '380', rs: '381', me: '382', hr: '385', si: '386', ba: '387', mk: '389',
    cz: '420', sk: '421', li: '423', gt: '502', sv: '503', hn: '504', ni: '505', cr: '506', pa: '507', bo: '591', ec: '593', py: '595', uy: '598', pg: '675', to: '676', sb: '677', vu: '678', fj: '679', ws: '685', ki: '686',
    kp: '850', kh: '855', la: '856', bd: '880', tw: '886', mv: '960', lb: '961', jo: '962', sy: '963', iq: '964', kw: '965', sa: '966', ye: '967', om: '968', ae: '971', il: '972', bh: '973', qa: '974', bt: '975', mn: '976', np: '977', tj: '992', tm: '993', az: '994', ge: '995', kg: '996', uz: '998'
  };
  const RT_PLUG_TYPES = {
    G: ['Type G', 'three big rectangular pins', 'the UK style — used in many former British colonies too, from Malta to Malaysia'],
    A: ['Type A/B', 'two flat pins (plus a round one)', 'the North American style — Japan uses it too'],
    C: ['Type C/F', 'two round pins', 'the European style used in most of mainland Europe'],
    E: ['Type E', 'two round pins, and a pin sticking out of the socket', 'the French style — the earth pin is in the wall, not the plug'],
    I: ['Type I', 'two flat pins in a V shape', 'the Australian style, also used in New Zealand and parts of the Pacific'],
    J: ['Type J', 'three round pins in a flat triangle', 'Switzerland’s very own plug'],
    K: ['Type K', 'two round pins and a curved earth pin', 'Denmark’s own plug — people say it looks like a smiley face'],
    L: ['Type L', 'three round pins in a straight line', 'the Italian style'],
    N: ['Type N', 'three round pins, one slightly off-centre', 'a newer standard that Brazil adopted for the whole country'],
    M: ['Type M', 'three large round pins', 'the big South African plug'],
    D: ['Type D', 'three round pins in a triangle', 'the old British plug that India kept using'],
    H: ['Type H', 'three pins in a V shape', 'Israel’s own plug']
  };
  const RT_PLUG = { gb: 'G', ie: 'G', mt: 'G', cy: 'G', sg: 'G', my: 'G', ae: 'G', sa: 'G', qa: 'G', bh: 'G', kw: 'G', ke: 'G', ug: 'G', tz: 'G', bn: 'G',
    au: 'I', nz: 'I', fj: 'I', pg: 'I', us: 'A', ca: 'A', mx: 'A', jp: 'A', pa: 'A', jm: 'A', co: 'A', ec: 'A', ve: 'A', tw: 'A', ph: 'A',
    de: 'C', nl: 'C', es: 'C', pt: 'C', at: 'C', se: 'C', no: 'C', fi: 'C', ru: 'C', gr: 'C', tr: 'C', ua: 'C', is: 'C', hu: 'C', ro: 'C', bg: 'C', hr: 'C', si: 'C', kr: 'C', id: 'C', eg: 'C',
    fr: 'E', be: 'E', pl: 'E', cz: 'E', sk: 'E', ch: 'J', li: 'J', dk: 'K', it: 'L', br: 'N', za: 'M', in: 'D', il: 'H' };
  const RT_PLUG_CLASH = { D: ['M'], M: ['D', 'N'], E: ['C'] };   // plugs that would also fit — never offered as wrong answers
  const RT_HELLO = { nl: ['Hoi', 'Dutch'], de: ['Guten Tag', 'German'], at: ['Grüß Gott', 'Austrian German'], fr: ['Bonjour', 'French'], es: ['Hola', 'Spanish'], mx: ['Hola', 'Spanish'], ar: ['Hola', 'Spanish'], pt: ['Olá', 'Portuguese'], br: ['Oi', 'Brazilian Portuguese'],
    it: ['Ciao', 'Italian'], gr: ['Yia sou', 'Greek'], tr: ['Merhaba', 'Turkish'], ru: ['Privet', 'Russian'], ua: ['Pryvit', 'Ukrainian'], pl: ['Cześć', 'Polish'], cz: ['Ahoj', 'Czech'], hu: ['Szia', 'Hungarian'], fi: ['Moi', 'Finnish'], se: ['Hej', 'Swedish'], is: ['Halló', 'Icelandic'],
    ie: ['Dia duit', 'Irish'], jp: ['Konnichiwa', 'Japanese'], cn: ['Nǐ hǎo', 'Mandarin Chinese'], kr: ['Annyeonghaseyo', 'Korean'], th: ['Sawasdee', 'Thai'], vn: ['Xin chào', 'Vietnamese'], in: ['Namaste', 'Hindi'], id: ['Selamat pagi', 'Indonesian'], ph: ['Kumusta', 'Filipino'],
    ke: ['Jambo', 'Swahili'], za: ['Sawubona', 'Zulu'], et: ['Selam', 'Amharic'], il: ['Shalom', 'Hebrew'], ir: ['Salam', 'Persian'], nz: ['Kia ora', 'Māori'], au: ['G’day', 'Australian English'], fj: ['Bula', 'Fijian'], ws: ['Talofa', 'Samoan'] };
  const RT_ITEMS = { drive: ['🚗', 'Road side'], plug: ['🔌', 'Plug'], phone: ['📱', 'Phone code'], web: ['💻', 'Web address'], hello: ['👋', 'Greeting'] };
  const RT_TRIPS = 3;
  const rtTld = c => c.a2 === 'gb' ? 'uk' : c.a2;
  const rtStickers = () => new Set(store.get('rt:stickers', []));
  let rt = null;
  function rtPool() { return ACTIVE.filter(c => RT_PHONE[c.a2] && c.a2 !== 'xk'); }
  function rtQuestion(kind, c) {
    const opt = (html, right, extra = {}) => ({ html, right, ...extra });
    if (kind === 'drive') {
      const left = RT_LEFT.has(c.a2);
      return { kind, c, prompt: `Which side of the road do cars drive on in <b>${esc(rtThe(c))}</b>?`, correct: left ? 'the left' : 'the right', two: true,
        options: [opt('⬅️ On the left', left), opt('On the right ➡️', !left)],
        story: left ? `${esc(rtThe(c)).replace(/^the/, 'The')} drives on the <b>left</b> — like the UK, Japan, India and Australia. Only about a third of the world’s people drive on the left, mostly in places that were once linked to Britain.` : `${esc(rtThe(c)).replace(/^the/, 'The')} drives on the <b>right</b>, like most of the world. Watch out in the UK, Ireland, Japan and Australia: they drive on the left!` };
    }
    if (kind === 'phone') {
      const code = RT_PHONE[c.a2], all = [...new Set(Object.values(RT_PHONE))].filter(x => x !== code);
      const near = all.filter(x => Math.abs(parseInt(x) - parseInt(code)) <= 3 && x.length === code.length);
      const wrong = shuffle(near).slice(0, 2).concat(shuffle(all)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      const shared = Object.keys(RT_PHONE).filter(k => k !== c.a2 && RT_PHONE[k].split(' ')[0] === code.split(' ')[0]).map(k => BY_A2.get(k)).filter(Boolean);
      return { kind, c, prompt: `You want to call home from abroad to someone in <b>${esc(rtThe(c))}</b>. Which country code do you dial?`, correct: `+${code}`,
        options: shuffle([opt(`+${code}`, true), ...wrong.map(w => opt(`+${w}`, false))]),
        story: `The country code for ${esc(rtThe(c))} is <b>+${code}</b>.${shared.length ? ` It shares the first part with ${shared.slice(0, 3).map(x => esc(x.n)).join(', ')}.` : ''} Codes starting with 1 are North America, 3 and 4 are Europe, 5 is Latin America, 6 is Southeast Asia and Oceania, 8 is East Asia, 9 the rest of Asia and 2 is Africa.` };
    }
    if (kind === 'web') {
      const t = rtTld(c), real = ACTIVE.map(rtTld).filter(x => x !== t && x !== 'xk');
      const guess = norm(c.n).replace(/[^a-z]/g, '').slice(0, 2);
      const sameReg = ACTIVE.filter(x => x.r === c.r && x !== c).map(rtTld);
      const pool = [guess, ...shuffle(sameReg), ...shuffle(real)].filter((v, i, a) => v && v !== t && a.indexOf(v) === i);
      return { kind, c, prompt: `Websites from <b>${esc(rtThe(c))}</b> usually end in…`, correct: `.${t}`,
        options: shuffle([opt(`.${t}`, true), ...pool.slice(0, 3).map(w => opt(`.${w}`, false))]),
        story: c.a2 === 'gb' ? 'The UK is the one big exception: its official code is GB, but websites end in <b>.uk</b>.' : `Every country has its own web ending, based on its two-letter country code: <b>.${t}</b> for ${esc(rtThe(c))}.${guess !== t && guess.length === 2 ? ` (Not .${guess} — that’s just the first letters of its English name.)` : ''}` };
    }
    if (kind === 'plug') {
      const p = RT_PLUG[c.a2], bad = new Set([p, ...(RT_PLUG_CLASH[p] || []), ...(p !== 'C' ? ['C'] : [])]);
      const wrong = shuffle(Object.keys(RT_PLUG_TYPES).filter(k => !bad.has(k))).slice(0, 3);
      const lbl = k => `<b>${RT_PLUG_TYPES[k][0]}</b><small>${RT_PLUG_TYPES[k][1]}</small>`;
      return { kind, c, prompt: `Which plug do you need to charge your phone in <b>${esc(rtThe(c))}</b>?`, correct: RT_PLUG_TYPES[p][0], plug: true,
        options: shuffle([opt(lbl(p), true), ...wrong.map(k => opt(lbl(k), false))]),
        story: `${esc(rtThe(c)).replace(/^the/, 'The')} uses <b>${RT_PLUG_TYPES[p][0]}</b>: ${RT_PLUG_TYPES[p][1]} — ${RT_PLUG_TYPES[p][2]}. There are about 15 plug types in the world, so a travel adapter is never a bad idea.` };
    }
    const [hi, lang] = RT_HELLO[c.a2], others = [...new Map(Object.values(RT_HELLO).filter(([h, l]) => h !== hi && l.split(' ').pop() !== lang.split(' ').pop()).map(v => [v[0], v])).values()];
    return { kind: 'hello', c, prompt: `How do you say <b>hello</b> in <b>${esc(rtThe(c))}</b>?`, correct: hi,
      options: shuffle([opt(esc(hi), true), ...shuffle(others).slice(0, 3).map(([h]) => opt(esc(h), false))]),
      story: `In ${esc(lang)}, “hello” is <b>${esc(hi)}</b>.${c.a2 === 'at' ? ' In Austria and southern Germany you’ll often hear “Grüß Gott” — literally “God greet you”.' : ''}` };
  }
  function showReady() {
    stopTimers(); game = null; rt = null;
    showScreen('ready');
    $('#rtPlay').hidden = true; $('#rtHome').hidden = false;
    const st = rtStickers(), pool = rtPool();
    $('#rtHome').innerHTML = `<div class="wk-hero card"><div><p class="tm-lead">You’re off on three trips! Before each one, pack your bag: which side of the road they drive on, which plug you need, the phone code, the web address and how to say hello. Pack everything right and you earn that country’s travel sticker.</p>
        <p class="wk-stats"><span>🧳 <b>${st.size}</b> / ${pool.length} travel stickers</span></p></div>
        <button class="btn primary wk-open" id="rtStart">Pack your bags</button></div>
      ${st.size ? `<h3 class="wr-h">Your suitcase stickers</h3><div class="rt-stickers">${[...st].map(a => BY_A2.get(a)).filter(Boolean).map(c => `<span class="rt-sticker" title="${esc(c.n)}"><img src="${flagUrl(c)}" alt="">${esc(c.n)}</span>`).join('')}</div>` : ''}`;
    $('#rtStart').onclick = startReady;
  }
  function startReady() {
    const st = rtStickers(), pool = rtPool();
    const rich = shuffle(pool.filter(c => !st.has(c.a2) && RT_PLUG[c.a2] && RT_HELLO[c.a2])), rest = shuffle(pool.filter(c => !st.has(c.a2))), any = shuffle(pool);
    const trips = [...new Set([...rich.slice(0, 2), ...rest, ...any])].slice(0, RT_TRIPS);
    rt = { trips: trips.map(c => ({ c, qs: shuffle(['drive', 'phone', 'web', ...(RT_PLUG[c.a2] ? ['plug'] : []), ...(RT_HELLO[c.a2] ? ['hello'] : [])]).map(k => rtQuestion(k, c)), res: [] })), t: 0, i: 0, right: 0, total: 0, fresh: [], start: Date.now() };
    rt.total = rt.trips.reduce((n, t) => n + t.qs.length, 0);
    $('#rtHome').hidden = true; $('#rtPlay').hidden = false;
    rtIntro();
  }
  function rtBag() {
    const trip = rt.trips[rt.t];
    $('#rtBag').innerHTML = trip.qs.map((q, i) => { const r = trip.res[i]; const [ic, lbl] = RT_ITEMS[q.kind];
      return `<span class="rt-item ${r == null ? (i === rt.i ? 'now' : '') : r ? 'ok' : 'no'}" title="${lbl}"><b>${ic}</b><small>${lbl}</small></span>`; }).join('');
  }
  function rtIntro() {
    const trip = rt.trips[rt.t], c = trip.c;
    rt.i = 0;
    $('#rtTrip').textContent = `Trip ${rt.t + 1} of ${RT_TRIPS}`;
    $('#rtDest').innerHTML = `<img src="${flagUrl(c)}" alt=""> ${esc(c.n)}`;
    rtBag();
    $('#rtQ').innerHTML = `<div class="rt-intro"><p class="eyebrow">Your next trip</p><img class="rt-bigflag" src="${flagUrl(c)}" alt=""><h2>${esc(c.n)}</h2><p class="muted">${trip.qs.length} things to pack. Get them all right for the travel sticker.</p><button class="btn primary" id="rtGo">Start packing</button></div>`;
    $('#rtFact').hidden = true;
    $('#rtGo').onclick = rtAsk;
    $('#rtGo').focus({ preventScroll: true });
  }
  function rtAsk() {
    const trip = rt.trips[rt.t], q = trip.qs[rt.i];
    rtBag();
    $('#rtQ').innerHTML = `<div class="mini"><p class="mini-title">${RT_ITEMS[q.kind][0]} ${RT_ITEMS[q.kind][1]}</p><p class="mini-q">${q.prompt}</p>
      <div class="mini-opts wk-opts ${q.two ? 'rt-two' : ''} ${q.plug ? 'rt-plugs' : ''}">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div></div>`;
    $('#rtFact').hidden = true;
    let done = false;
    $('#rtQ .mini-opts').onclick = ev => {
      const b = ev.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const ok = q.options[+b.dataset.i].right;
      $$('#rtQ .mini-opt').forEach((el, i) => { el.disabled = true; if (q.options[i].right) el.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      Sound.play(ok ? 'good' : 'bad'); Stats.answer('ready', ok);
      if (ok) rt.right++;
      trip.res[rt.i] = ok;
      rtBag();
      const last = rt.i + 1 >= trip.qs.length;
      $('#rtFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ Packed!' : `✗ It’s <b>${esc(q.correct)}</b>.`}</p><div class="tm-card"><p class="tm-story">${q.story}</p></div>
        <button class="btn primary" id="rtNext">${last ? (rt.t + 1 < RT_TRIPS ? 'Close the suitcase →' : 'Finish →') : 'Next item →'}</button>`;
      $('#rtFact').hidden = false;
      $('#rtNext').onclick = () => { rt.i++; if (!last) return rtAsk(); rtTripDone(); };
      $('#rtNext').focus({ preventScroll: true });
    };
  }
  function rtTripDone() {
    const trip = rt.trips[rt.t], c = trip.c, n = trip.res.filter(Boolean).length, perfect = n === trip.qs.length;
    let isNew = false;
    if (perfect) { const st = rtStickers(); if (!st.has(c.a2)) { st.add(c.a2); store.set('rt:stickers', [...st]); rt.fresh.push(c); isNew = true; } Sound.play('streak'); }
    $('#rtQ').innerHTML = `<div class="rt-intro"><p class="eyebrow">Suitcase closed</p>${perfect ? `<span class="rt-sticker big"><img src="${flagUrl(c)}" alt="">${esc(c.n)}</span>` : `<img class="rt-bigflag" src="${flagUrl(c)}" alt="">`}
      <h2>${perfect ? 'Perfectly packed! ✈️' : `${n} of ${trip.qs.length} packed`}</h2><p class="muted">${perfect ? (isNew ? 'A new sticker for your suitcase!' : 'You already had this sticker — still perfect!') : 'Get everything right next time to earn the travel sticker.'}</p>
      <button class="btn primary" id="rtGo">${rt.t + 1 < RT_TRIPS ? 'Next trip →' : 'See results →'}</button></div>`;
    $('#rtFact').hidden = true;
    $('#rtGo').onclick = () => { rt.t++; if (rt.t < RT_TRIPS) rtIntro(); else rtEnd(); };
    $('#rtGo').focus({ preventScroll: true });
  }
  function rtEnd() {
    const g = rt, secs = Math.round((Date.now() - g.start) / 1000), st = rtStickers(), perfect = g.trips.filter(t => t.res.every(Boolean)).length;
    const best = store.get('best:ready', 0), pct = Math.round(g.right / g.total * 100), isBest = pct > best;
    if (isBest) store.set('best:ready', pct);
    Stats.game('ready', secs); Events.addMode('ready'); Events.set('rtStickers', st.size);
    Sound.play('done'); if (perfect === RT_TRIPS) Confetti.burst(90);
    XP.add(6 + g.right * 2);
    $('#rMode').textContent = 'Ready to Travel';
    $('#rTitle').textContent = perfect === RT_TRIPS ? 'Three perfect suitcases — bon voyage!' : pct >= 75 ? 'Well prepared traveller!' : pct >= 50 ? 'You’d get there… with a few surprises.' : 'Maybe double-check before you fly!';
    $('#rBadges').innerHTML = (isBest && best ? '<span class="r-badge">New best</span>' : '') + (g.fresh.length ? `<span class="r-badge">+${g.fresh.length} new ${g.fresh.length === 1 ? 'sticker' : 'stickers'}</span>` : '');
    $('#rStats').innerHTML = [[`${g.right}/${g.total}`, 'packed right'], [`${perfect}/${RT_TRIPS}`, 'perfect trips'], [`${st.size}`, 'stickers in total'], [fmtDur(secs), 'time']].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'Your trips';
    $('#rMistakes').innerHTML = g.trips.map(t => `<li><img src="${flagUrl(t.c)}" alt="" style="width:30px;height:22px;border-radius:3px;object-fit:cover"><div><b>${t.res.every(Boolean) ? '✓' : '✗'} ${esc(t.c.n)} — ${t.res.filter(Boolean).length}/${t.qs.length} packed</b><span>${t.qs.map((q, i) => `${RT_ITEMS[q.kind][0]} ${esc(q.correct)}${t.res[i] ? '' : ' ✗'}`).join(' · ')}</span></div></li>`).join('');
    setResultButtons({ again: ['Three more trips', () => { showScreen('ready'); startReady(); }], next: ['See your stickers', showReady] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    rt = null;
  }
  $('#rtQuit').onclick = () => { if (rt) { rt = null; showReady(); } else goHome(); };
  document.addEventListener('keydown', ev => {
    if (!rt || !$('#ready').classList.contains('active')) return;
    if (ev.key === 'Enter') { const b = $('#rtNext') && !$('#rtFact').hidden ? $('#rtNext') : $('#rtGo'); if (b) { ev.preventDefault(); b.click(); } return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#rtFact').hidden) { const b = $$('#rtQ .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // Country of the Day — a daily spotlight with a short memory quiz
  // =====================================================================
  const COTD_START = new Date(2026, 0, 1);
  const COTD_ORDER = (() => { const r = seeded('wayfinder-country-of-the-day'), a = [...COUNTRIES]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; })();
  const cotdDayNum = key => { const [y, m, d] = key.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - COTD_START) / 864e5); };
  const cotdFor = key => COTD_ORDER[((cotdDayNum(key) % COTD_ORDER.length) + COTD_ORDER.length) % COTD_ORDER.length];
  const cotdLog = () => store.get('cotd:log', {});   // { 'YYYY-MM-DD': { a2, right, of, onDay } }
  function cotdStreak() {
    const log = cotdLog();
    const done = k => log[k] && log[k].onDay;
    let n = 0; const d = new Date();
    if (!done(dayKey(d))) d.setDate(d.getDate() - 1);   // today not done yet: the streak still counts up to yesterday
    while (done(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const fmtBig = n => n == null ? '—' : n >= 1e9 ? `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)} billion` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} million` : n.toLocaleString('en-US');
  let cd = null;
  // the world map is shared by every mode: move it out before this page's content is replaced, or it would be thrown away
  const cotdParkMap = () => { const w = $('#mapWrap'), body = $('#cdBody'); if (w && body && body.contains(w)) $('#quizMapSlot').appendChild(w); };
  function showCotd(key = dayKey()) {
    cotdParkMap();
    stopTimers(); game = null;
    const c = cotdFor(key), isToday = key === dayKey(), log = cotdLog();
    cd = { key, c, isToday };
    showScreen('cotd');
    const [y, m, dd] = key.split('-').map(Number), dateTxt = new Date(y, m - 1, dd).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    $('#cdDate').textContent = isToday ? `Country of the Day · ${dateTxt}` : `Country of ${dateTxt}`;
    $('#cdName').innerHTML = `<img src="${flagUrl(c)}" alt="">${esc(c.n)}`;
    $('#cdStreak').innerHTML = `<b>${cotdStreak()}</b><small>day streak</small>`;
    // facts
    const left = RT_LEFT.has(c.a2), hi = RT_HELLO[c.a2], plug = RT_PLUG[c.a2], phone = RT_PHONE[c.a2];
    const facts = [
      ['🏛️', 'Capital', c.c], ['🌍', 'Continent', c.r], ['👥', 'Population', fmtBig(c.pop)], ['📐', 'Area', c.area ? `${fmtBig(Math.round(c.area))} km²` : '—'],
      ['💰', 'Currency', c.cur.length ? c.cur.join(', ') : '—'], ['🗣️', 'Languages', c.langs.length ? c.langs.slice(0, 4).join(', ') : '—'],
      ['🚗', 'Drives on the', left ? 'left' : 'right'], ['📱', 'Phone code', phone ? `+${phone}` : '—'], ['💻', 'Web address', c.a2 === 'xk' ? '—' : `.${rtTld(c)}`],
      ...(hi ? [['👋', 'Hello', `${hi[0]} (${hi[1]})`]] : []), ...(plug ? [['🔌', 'Plug', RT_PLUG_TYPES[plug][0]]] : [])
    ];
    const nb = c.nb.length ? c.nb.map(x => `<span class="cd-chip"><img src="${flagUrl(x)}" alt="">${esc(x.n)}</span>`).join('') : '<span class="muted">None — it has no land borders.</span>';
    // everything else Wayfinder knows about it
    const extra = [
      ...DISHES.filter(x => x.c === c).map(x => [x.e, 'Food', x.n, x.d]),
      ...FESTIVALS.filter(x => x.c === c).map(x => [x.e, `Festival · ${MONTH_NAMES[x.m - 1]}`, x.n, x.d]),
      ...SYMBOLS.filter(x => x.c === c).map(x => [x.e, NS_KIND[x.kind], x.n, x.d]),
      ...CLIMATES.filter(x => x.c === c).map(x => ['🌦️', `Climate · ${x.type}`, x.city, x.fact]),
      ...TM_DATA.filter(x => x.lands.includes(c) && x.kind !== 'split').map(x => ['⏳', 'History', `${x.old} → ${x.kind === 'city' || x.kind === 'capital' ? x.nowCity : x.lands[0].n}`, x.fact]),
      ...TM_DATA.filter(x => x.lands.includes(c) && x.kind === 'split').map(x => ['⏳', 'History', `Once part of ${x.old}`, x.fact]),
      ...RECORDS.filter(x => x.a2 === c.a2).map(x => [x.e, 'World record', `${x.q[0].toUpperCase()}${x.q.slice(1)}`, x.story])
    ];
    const done = log[key];
    $('#cdBody').innerHTML = `
      <div class="cd-grid">
        <div class="cd-facts card">${facts.map(([ic, l, v]) => `<div class="cd-fact"><span>${ic}</span><small>${l}</small><b>${esc(String(v))}</b></div>`).join('')}
          <div class="cd-fact wide"><span>🧭</span><small>Neighbours</small><div class="cd-chips">${nb}</div></div></div>
        <div class="map-slot cd-map" id="cdMapSlot"></div>
      </div>
      ${extra.length ? `<h3 class="wr-h cd-h">More about ${esc(c.n)} in Wayfinder</h3><div class="cd-extra">${extra.map(([e, k, t, d]) => `<div class="cd-x"><span class="wk-e">${e}</span><div><small>${esc(k)}</small><b>${esc(t)}</b><p>${esc(d)}</p></div></div>`).join('')}</div>` : ''}
      <div class="cd-quizbox card">
        ${done ? `<p class="cd-done">✓ ${done.onDay ? 'Done' : 'Played'}: <b>${done.right}/${done.of}</b> on the quiz${done.onDay ? '' : ' (played later, so it doesn’t count for the streak)'}</p>` : ''}
        <p><b>Ready?</b> Five quick questions about ${esc(c.n)} — the facts above will be hidden, so take a good look first.</p>
        <button class="btn primary" id="cdQuiz">${done ? 'Take the quiz again' : 'Take today’s quiz'}</button>
      </div>
      <h3 class="wr-h cd-h">Your calendar</h3><div id="cdCal"></div>`;
    $('#cdQuiz').onclick = cotdQuiz;
    cotdCalendar();
    MapView.load().then(() => {
      if (!cd || cd.c !== c || !$('#cotd').classList.contains('active')) return;
      MapView.prepare($('#cdMapSlot'), {});
      MapView.clearFx(); MapView.clearMarks();
      MapView.mark(c, 'target');
      requestAnimationFrame(() => MapView.zoomToBounds(tmBounds([c]), c.area && c.area < 3000 ? 10 : 6, 0.55));
    });
  }
  function cotdCalendar() {
    const log = cotdLog(), now = new Date(), y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<i class="cd-day empty"></i>');
    for (let d = 1; d <= days; d++) {
      const key = dayKey(new Date(y, m, d)), c = cotdFor(key), r = log[key], future = key > dayKey();
      cells.push(future ? `<i class="cd-day future"><em>${d}</em></i>` : `<button class="cd-day ${r ? (r.onDay ? 'done' : 'late') : ''} ${key === cd.key ? 'sel' : ''}" data-day="${key}" title="${esc(c.n)}"><em>${d}</em><img src="${flagUrl(c)}" alt="${esc(c.n)}"></button>`);
    }
    $('#cdCal').innerHTML = `<p class="cd-month">${now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p><div class="cd-cal">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<b>${d}</b>`).join('')}${cells.join('')}</div>
      <p class="muted cd-legend">Tap a day to look back at that country. Only quizzes done on the day itself count for your streak.</p>`;
    $$('[data-day]', $('#cdCal')).forEach(b => b.onclick = () => { showCotd(b.dataset.day); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  }
  function cotdQuestions(c) {
    const opt = (html, right) => ({ html, right }), region = ACTIVE.length > 20 ? COUNTRIES.filter(x => x.r === c.r && x !== c) : COUNTRIES.filter(x => x !== c);
    const gens = [];
    gens.push(() => ({ prompt: `What is the capital of ${esc(c.n)}?`, correct: c.c, options: shuffle([opt(esc(c.c), true), ...shuffle(region).slice(0, 3).map(x => opt(esc(x.c), false))]) }));
    if (c.nb.length) gens.push(() => { const r = pick(c.nb), w = shuffle(region.filter(x => !c.nb.includes(x))).slice(0, 3); return w.length < 3 ? null : { prompt: `Which of these countries borders ${esc(c.n)}?`, correct: r.n, options: shuffle([opt(esc(r.n), true), ...w.map(x => opt(esc(x.n), false))]) }; });
    else gens.push(() => ({ prompt: `How many countries share a land border with ${esc(c.n)}?`, correct: 'None', options: shuffle(['None', '1', '2', '3'].map(v => opt(v, v === 'None'))) }));
    if (c.cur.length) gens.push(() => { const w = [...new Set(shuffle(COUNTRIES).flatMap(x => x.cur.slice(0, 1)))].filter(v => !c.cur.includes(v)).slice(0, 3); return { prompt: `Which currency do people pay with in ${esc(c.n)}?`, correct: c.cur[0], options: shuffle([opt(esc(c.cur[0]), true), ...w.map(v => opt(esc(v), false))]) }; });
    if (c.langs.length) gens.push(() => { const w = [...new Set(shuffle(region.concat(shuffle(COUNTRIES).slice(0, 40))).flatMap(x => x.langs.slice(0, 1)))].filter(v => !c.langs.includes(v)).slice(0, 3); return w.length < 3 ? null : { prompt: `Which of these is an official language of ${esc(c.n)}?`, correct: c.langs[0], options: shuffle([opt(esc(c.langs[0]), true), ...w.map(v => opt(esc(v), false))]) }; });
    if (c.pop) gens.push(() => { const vals = [c.pop, c.pop * 10, c.pop / 10, c.pop * (Math.random() < .5 ? 3.5 : 1 / 3.5)].map(v => Math.max(1000, v)); const lbl = vals.map(fmtBig); return new Set(lbl).size < 4 ? null : { prompt: `About how many people live in ${esc(c.n)}?`, correct: lbl[0], options: shuffle(lbl.map((l, i) => opt(l, i === 0))) }; });
    gens.push(() => ({ prompt: `Which side of the road do cars drive on in ${esc(c.n)}?`, correct: RT_LEFT.has(c.a2) ? 'The left' : 'The right', options: [opt('⬅️ The left', RT_LEFT.has(c.a2)), opt('The right ➡️', !RT_LEFT.has(c.a2))] }));
    const dish = DISHES.find(x => x.c === c);
    if (dish) gens.push(() => ({ prompt: `Which of these dishes comes from ${esc(c.n)}?`, correct: dish.n, options: shuffle([opt(`${dish.e} ${esc(dish.n)}`, true), ...shuffle(DISHES.filter(x => x.c !== c)).slice(0, 3).map(x => opt(`${x.e} ${esc(x.n)}`, false))]) }));
    const sym = SYMBOLS.find(x => x.c === c);
    if (sym) gens.push(() => ({ prompt: `Which of these is a national symbol of ${esc(c.n)}?`, correct: sym.n, options: shuffle([opt(`${sym.e} ${esc(sym.n)}`, true), ...shuffle(SYMBOLS.filter(x => x.a2 !== c.a2 && !x.also.includes(c.a2) && !sym.also.includes(x.a2))).slice(0, 3).map(x => opt(`${x.e} ${esc(x.n)}`, false))]) }));
    const fest = FESTIVALS.find(x => x.c === c);
    if (fest) gens.push(() => ({ prompt: `Which festival is celebrated in ${esc(c.n)}?`, correct: fest.n, options: shuffle([opt(`${fest.e} ${esc(fest.n)}`, true), ...shuffle(FESTIVALS.filter(x => x.c !== c && !(FE_ALSO[x.n] || []).includes(c.a2))).slice(0, 3).map(x => opt(`${x.e} ${esc(x.n)}`, false))]) }));
    const [first, ...rest] = gens;
    const out = [first()];
    for (const g of shuffle(rest)) { if (out.length >= 5) break; const q = g(); if (q && new Set(q.options.map(o => o.html)).size === q.options.length) out.push(q); }
    return out;
  }
  function cotdQuiz() {
    const c = cd.c;
    cd.qs = cotdQuestions(c); cd.i = 0; cd.right = 0;
    cotdParkMap();
    $('#cdBody').innerHTML = `<div class="card tm-qcard wk-play cd-quiz"><div class="tm-progress"><i id="cdBar"></i></div><div id="cdQ"></div><div id="cdFact" hidden></div></div>`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    cotdAsk();
  }
  function cotdAsk() {
    const q = cd.qs[cd.i];
    $('#cdBar').style.width = `${cd.i / cd.qs.length * 100}%`;
    $('#cdQ').innerHTML = `<div class="mini"><p class="mini-title">Question ${cd.i + 1} of ${cd.qs.length}</p><p class="mini-q">${q.prompt}</p><div class="mini-opts wk-opts ${q.options.length === 2 ? 'rt-two' : ''}">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div></div>`;
    $('#cdFact').hidden = true;
    let done = false;
    $('#cdQ .mini-opts').onclick = ev => {
      const b = ev.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const ok = q.options[+b.dataset.i].right;
      $$('#cdQ .mini-opt').forEach((el, i) => { el.disabled = true; if (q.options[i].right) el.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      Sound.play(ok ? 'good' : 'bad'); Stats.answer('cotd', ok);
      if (ok) cd.right++;
      $('#cdFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ Correct!' : `✗ It’s <b>${esc(q.correct)}</b>.`}</p><button class="btn primary" id="cdNext">${cd.i + 1 < cd.qs.length ? 'Next →' : 'Finish →'}</button>`;
      $('#cdFact').hidden = false;
      $('#cdNext').onclick = () => { cd.i++; if (cd.i < cd.qs.length) cotdAsk(); else cotdEnd(); };
      $('#cdNext').focus({ preventScroll: true });
    };
  }
  function cotdEnd() {
    const g = cd, log = cotdLog(), prev = log[g.key], onDay = g.isToday || !!(prev && prev.onDay);
    if (!prev || g.right >= prev.right || (g.isToday && !prev.onDay)) log[g.key] = { a2: g.c.a2, right: Math.max(g.right, prev ? prev.right : 0), of: g.qs.length, onDay };
    store.set('cotd:log', log);
    const streak = cotdStreak(), visited = new Set(Object.values(log).map(x => x.a2)).size;
    Events.max('cotdStreak', streak); Events.set('cotdVisited', visited); Events.addMode('cotd'); Stats.game('cotd', 0);
    Sound.play(g.right === g.qs.length ? 'streak' : 'done'); if (g.right === g.qs.length) Confetti.burst(60);
    XP.add(4 + g.right * 2);
    $('#cdBody').innerHTML = `<div class="card cd-result"><img src="${flagUrl(g.c)}" alt=""><h2>${g.right}/${g.qs.length} about ${esc(g.c.n)}</h2>
      <p>${g.right === g.qs.length ? 'Perfect — you really took it all in!' : g.right >= 3 ? 'Nicely remembered!' : 'Take another look at the facts — and try again tomorrow with a new country.'}</p>
      ${g.isToday ? `<p class="cd-streakline">🔥 <b>${streak}</b> day streak${streak > 1 ? ' — see you tomorrow!' : ' — come back tomorrow to keep it going!'}</p>` : '<p class="muted">This was a past day, so it doesn’t change your streak.</p>'}
      <div class="cd-btns"><button class="btn ghost" id="cdBack">Back to ${esc(g.c.n)}</button><button class="btn primary" id="cdHome">Home</button></div></div>`;
    $('#cdBack').onclick = () => showCotd(g.key);
    $('#cdHome').onclick = goHome;
    $('#cdStreak').innerHTML = `<b>${streak}</b><small>day streak</small>`;
    Achievements.check(); Unlocks.check();
  }
  $('#cdQuit').onclick = () => { cotdParkMap(); cd = null; goHome(); };
  document.addEventListener('keydown', ev => {
    if (!cd || !$('#cotd').classList.contains('active') || !$('#cdQ')) return;
    if ($('#cdFact') && !$('#cdFact').hidden && ev.key === 'Enter') { ev.preventDefault(); $('#cdNext').click(); return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#cdFact') && $('#cdFact').hidden) { const b = $$('#cdQ .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // Room decorating — wallpapers, rugs, lamps, plants, pets and extras
  // =====================================================================
  const ROOM_DECOR = [
    ['wall', 'Wallpaper', [['cream', 'Warm cream', null, '🟫'], ['stripes', 'Stripes', { lv: 2 }, '📏'], ['maps', 'Map paper', { lv: 4 }, '🗺️'], ['sky', 'Sky blue', { lv: 6 }, '☁️'], ['botanical', 'Botanical', { lv: 9 }, '🌿']]],
    ['rug', 'Rug', [['red', 'Red oval', null, '🟥'], ['blue', 'Blue round', { lv: 3 }, '🟦'], ['persian', 'Patterned', { ach: 10 }, '🧶'], ['world', 'World map rug', { stamps: 25 }, '🌍']]],
    ['lamp', 'Lighting', [['none', 'No lamp', null, '⬜'], ['desk', 'Desk lamp', { lv: 2 }, '💡'], ['floor', 'Floor lamp', { lv: 5 }, '🛋️'], ['lights', 'String lights', { lv: 8 }, '✨']]],
    ['plant', 'Plant', [['none', 'No plant', null, '⬜'], ['monstera', 'Monstera', { lv: 3 }, '🪴'], ['cactus', 'Cactus', { lv: 4 }, '🌵'], ['palm', 'Little palm', { lv: 7 }, '🌴']]],
    ['pet', 'Pet', [['none', 'No pet', null, '⬜'], ['parrot', 'Parrot', { lv: 5 }, '🦜'], ['cat', 'Cat', { lv: 8 }, '🐈'], ['fish', 'Goldfish', { ach: 15 }, '🐠']]],
    ['extra', 'Extra', [['none', 'Nothing', null, '⬜'], ['map', 'Wall map', { stamps: 10 }, '🗺️'], ['telescope', 'Telescope', { lv: 6 }, '🔭'], ['record', 'Record player', { lv: 10 }, '🎶']]]
  ];
  const decorOf = cat => { const [, , list] = ROOM_DECOR.find(x => x[0] === cat), id = (settings.room || {})[cat], it = list.find(x => x[0] === id); return it && REQ.ok(it[2]) ? it[0] : list[0][0]; };
  function roomDecorSvg(layer) {
    const wall = decorOf('wall'), rug = decorOf('rug'), lamp = decorOf('lamp'), plant = decorOf('plant'), pet = decorOf('pet'), extra = decorOf('extra');
    if (layer === 'defs') return `
      <pattern id="rmWStripes" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" class="rm-wall"/><rect width="16" height="44" class="rm-wall-alt"/></pattern>
      <pattern id="rmWMaps" width="160" height="120" patternUnits="userSpaceOnUse"><rect width="160" height="120" class="rm-wall"/><path d="M20 30q14-10 28 0t20 12M90 80q10-14 26-6t22-4M30 90q8 8 20 2" class="rm-wall-ink"/><circle cx="120" cy="30" r="9" class="rm-wall-ink"/><path d="M120 21v18M111 30h18" class="rm-wall-ink"/></pattern>
      <linearGradient id="rmWSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="rm-sky-a"/><stop offset="1" class="rm-sky-b"/></linearGradient>
      <pattern id="rmWBot" width="90" height="90" patternUnits="userSpaceOnUse"><rect width="90" height="90" class="rm-wall-green"/><path d="M20 70q10-30 30-40M28 52q-10-4-14-12M38 40q10 0 14-8M60 80q6-20 20-26M68 66q8 2 12-4" class="rm-leaf"/></pattern>`;
    if (layer === 'wall') return wall === 'cream' ? '<rect class="rm-wall" width="1200" height="530"/>'
      : wall === 'stripes' ? '<rect width="1200" height="530" fill="url(#rmWStripes)"/>'
      : wall === 'maps' ? '<rect width="1200" height="530" fill="url(#rmWMaps)"/>'
      : wall === 'sky' ? '<rect width="1200" height="530" fill="url(#rmWSky)"/><g class="rm-wall-clouds"><ellipse cx="420" cy="40" rx="50" ry="14"/><ellipse cx="900" cy="300" rx="60" ry="16"/><ellipse cx="640" cy="460" rx="44" ry="12"/></g>'
      : '<rect width="1200" height="530" fill="url(#rmWBot)"/>';
    if (layer === 'rug') return rug === 'red' ? '<ellipse class="rm-rug" cx="610" cy="672" rx="330" ry="40"/>'
      : rug === 'blue' ? '<ellipse class="rm-rug blue" cx="610" cy="676" rx="250" ry="36"/><ellipse class="rm-rug-line" cx="610" cy="676" rx="220" ry="28"/>'
      : rug === 'persian' ? '<ellipse class="rm-rug persian" cx="610" cy="672" rx="330" ry="40"/><ellipse class="rm-rug-line gold" cx="610" cy="672" rx="300" ry="32"/><ellipse class="rm-rug-line gold" cx="610" cy="672" rx="200" ry="20"/><ellipse class="rm-rug-dot" cx="610" cy="672" rx="60" ry="9"/>'
      : '<ellipse class="rm-rug world" cx="610" cy="672" rx="330" ry="40"/><path d="M380 668q30-14 60-4t40-6M560 662q20 10 50 2t30 8M700 670q30-12 70 0M520 684q30 6 60-2" class="rm-rug-land"/>';
    if (layer === 'back') {   // things standing behind the furniture
      let out = '';
      if (lamp === 'floor') out += `<g class="rm-deco"><rect class="rm-metal" x="976" y="420" width="6" height="230"/><ellipse class="rm-metal" cx="979" cy="652" rx="26" ry="6"/><path d="M948 420 L1010 420 L996 380 L962 380 Z" class="rm-shade"/><ellipse class="rm-glow" cx="979" cy="470" rx="90" ry="70"/></g>`;
      if (lamp === 'lights') out += `<g class="rm-deco rm-lights"><path d="M0 26 Q300 70 600 26 T1200 26" class="rm-wire"/>${Array.from({ length: 24 }, (_, i) => { const x = 25 + i * 49, y = 26 + Math.sin((x / 600) * Math.PI) * 22 * (x < 600 ? 1 : 1); return `<circle cx="${x}" cy="${y + 8}" r="5.5" class="rm-bulb b${i % 4}" style="animation-delay:${(i * 0.37) % 2}s"/>`; }).join('')}</g>`;
      if (extra === 'map') out += `<g class="rm-deco"><rect class="rm-wood" x="682" y="338" width="150" height="96" rx="3"/><rect class="rm-mapposter" x="688" y="344" width="138" height="84"/><path d="M700 372q14-12 28-2t16 8M760 360q12 10 24 4t20 10M712 404q10 8 26 0M774 400q14-6 30 6" class="rm-maplines"/></g>`;
      return out;
    }
    if (layer === 'front') {
      let out = '';
      if (lamp === 'desk') out += `<g class="rm-deco"><ellipse class="rm-metal" cx="830" cy="526" rx="14" ry="4"/><path d="M830 524 L842 470 L812 446" class="rm-arm"/><path d="M796 432 L828 452 L812 470 L786 452 Z" class="rm-shade"/><ellipse class="rm-glow" cx="800" cy="500" rx="80" ry="40"/></g>`;
      if (plant === 'monstera') out += `<g class="rm-deco"><path d="M318 670 L352 670 L346 622 L324 622 Z" class="rm-pot"/><path d="M335 622 q-30-40-40-70 M335 622 q10-50 0-90 M335 622 q30-40 50-60" class="rm-stem"/><ellipse cx="294" cy="548" rx="22" ry="14" class="rm-leaf-f" transform="rotate(-30 294 548)"/><ellipse cx="336" cy="528" rx="18" ry="24" class="rm-leaf-f"/><ellipse cx="384" cy="560" rx="22" ry="14" class="rm-leaf-f" transform="rotate(30 384 560)"/></g>`;
      if (plant === 'cactus') out += `<g class="rm-deco"><path d="M320 670 L350 670 L346 640 L324 640 Z" class="rm-pot"/><rect x="328" y="580" width="14" height="62" rx="7" class="rm-cactus"/><path d="M328 610 q-14 0-14-16 v-8" class="rm-cactus-arm"/><path d="M342 600 q12 0 12-14 v-6" class="rm-cactus-arm"/><circle cx="335" cy="578" r="4" fill="#f28fb3"/></g>`;
      if (plant === 'palm') out += `<g class="rm-deco"><path d="M318 670 L352 670 L346 630 L324 630 Z" class="rm-pot"/><path d="M335 630 q-4-40 2-70" class="rm-trunk"/><path d="M337 560 q-30-6-48 14 M337 560 q-8-26-30-34 M337 560 q22-22 46-18 M337 560 q30 2 44 22 M337 560 q4-30 24-40" class="rm-frond"/></g>`;
      if (extra === 'telescope') out += `<g class="rm-deco"><path d="M1090 330 L1076 300 M1090 330 L1104 300 M1090 330 L1090 300" class="rm-arm thin"/><rect x="1058" y="282" width="62" height="14" rx="6" transform="rotate(-24 1090 290)" class="rm-scope"/></g>`;
      if (extra === 'record') out += `<g class="rm-deco"><rect x="1036" y="304" width="108" height="26" rx="4" class="rm-wood"/><ellipse cx="1082" cy="304" rx="40" ry="8" class="rm-vinyl"/><ellipse cx="1082" cy="304" rx="10" ry="2.5" fill="#d6453d"/><path d="M1130 300 L1110 306" class="rm-arm thin"/><text x="1120" y="282" font-size="18" class="rm-notes">♪</text><text x="1104" y="270" font-size="14" class="rm-notes n2">♫</text></g>`;
      if (pet === 'parrot') out += `<g class="rm-deco rm-pet" data-room="pet"><g class="rm-parrot"><ellipse cx="270" cy="276" rx="13" ry="18" fill="#2fae5a"/><circle cx="272" cy="256" r="10" fill="#e8463a"/><path d="M280 254 q8 2 4 8 l-6-2z" fill="#f2b134"/><circle cx="275" cy="253" r="2" fill="#111"/><path d="M262 292 l-6 18 M272 293 l2 16" stroke="#2a6fb4" stroke-width="5" stroke-linecap="round"/></g></g>`;
      if (pet === 'cat') out += `<g class="rm-deco rm-pet" data-room="pet"><ellipse cx="520" cy="660" rx="40" ry="16" fill="#e0a25a"/><circle cx="556" cy="648" r="14" fill="#e0a25a"/><path d="M546 638 l4-12 6 10 M558 636 l6-11 4 12" fill="#e0a25a"/><path d="M552 650 q4 3 8 0" stroke="#5a3a1a" stroke-width="1.5" fill="none"/><path d="M482 662 q-24 -4 -26 -24" class="rm-tail" stroke="#e0a25a" stroke-width="8" fill="none" stroke-linecap="round"/><text x="590" y="630" font-size="14" class="rm-zzz">z</text></g>`;
      if (pet === 'fish') out += `<g class="rm-deco rm-pet" data-room="pet"><ellipse cx="262" cy="252" rx="26" ry="22" class="rm-bowl"/><rect x="242" y="232" width="40" height="5" rx="2" class="rm-bowl-rim"/><g class="rm-fish"><path d="M252 256 q8-8 16 0 q-8 8-16 0z M252 256 l-6-5 v10z" fill="#f28c28"/></g></g>`;
      return out;
    }
    return '';
  }
  function renderDecorate() {
    const box = $('#roomInfo'), cur = settings.room || {};
    box.innerHTML = `<div class="rd-head"><b>🎨 Decorate your room</b><button class="btn ghost small" id="rdDone">Done</button></div>
      ${ROOM_DECOR.map(([cat, label, list]) => `<div class="rd-cat"><p>${label}</p><div class="rd-items">${list.map(([id, name, req, ic]) => { const ok = REQ.ok(req), on = decorOf(cat) === id;
        return `<button class="rd-item ${on ? 'on' : ''}" data-rd="${cat}:${id}" ${ok ? '' : 'disabled'} title="${ok ? esc(name) : esc(REQ.label(req))}"><span>${ok ? ic : '🔒'}</span><b>${esc(name)}</b><small>${ok ? (on ? 'In your room' : 'Tap to use') : esc(REQ.label(req))}</small></button>`; }).join('')}</div></div>`).join('')}`;
    $('#rdDone').onclick = () => { showRoom(); };
    $$('[data-rd]', box).forEach(b => b.onclick = () => {
      const [cat, id] = b.dataset.rd.split(':');
      settings.room = Object.assign({}, settings.room || {}, { [cat]: id }); saveSettings();
      Sound.play('soft');
      const y = box.getBoundingClientRect().top;
      showRoom(true);
      renderDecorate();
      window.scrollBy(0, box.getBoundingClientRect().top - y);
    });
  }

  // =====================================================================
  // Explorer’s Room — every collection as a real object in one room
  // =====================================================================
  function roomData() {
    const mastered = ACTIVE.filter(c => Progress.level(c) === 3);
    const book = store.get('wk:book', []).map(n => DISHES.find(d => d.n === n)).filter(Boolean);
    const fest = store.get('fe:stamps', []).map(n => FESTIVALS.find(f => f.n === n)).filter(Boolean);
    const syms = store.get('ns:album', []).map(k => SYMBOLS.find(x => nsKey(x) === k)).filter(Boolean);
    const stick = store.get('rt:stickers', []).map(a => BY_A2.get(a)).filter(Boolean);
    const vyb = store.get('vy:best', {}), tmb = store.get('tm:best', {}), tmEras = TM_ERAS.filter(e => e.id !== 'mixed');
    let cards = 0, cardsAll = 0; try { cards = tcOwned().length; cardsAll = tcAll().length; } catch (e) { /* fine */ }
    return { mastered, book, fest, syms, stick, vyb, tmStars: tmEras.reduce((n, e) => n + tmStars(tmb[e.id] || 0), 0), tmMax: tmEras.length * 3,
      stamps: stampCount(), ach: Object.keys(Achievements.got).length, cards, cardsAll, streak: cotdStreak(), visited: new Set(Object.values(store.get('cotd:log', {})).map(x => x.a2)).size };
  }
  const ROOM_INFO = {
    window: ['🪟', 'The window', null, null],
    flags: ['🖼️', 'Flags of mastered countries', 'mode:progress', 'Every country you master gets a framed flag on the wall. Master a country by getting it right three times in a row.'],
    board: ['📌', 'Festival stamps', 'mode:festivals', 'Festival stamps from Festivals of the World, pinned to your corkboard.'],
    bottles: ['⛵', 'Ships in bottles', 'mode:voyages', 'One ship for every Explorer Voyage you’ve sailed.'],
    shelf: ['📚', 'Your cookbook', 'mode:kitchen', 'Every dish you’ve served right in World Kitchen, on the shelves.'],
    cabinet: ['🦅', 'Symbol cabinet', 'mode:symbols', 'Your National Symbols album, as little figures in a glass cabinet.'],
    suitcase: ['🧳', 'Your suitcase', 'mode:ready', 'Travel stickers from perfectly packed trips in Ready to Travel.'],
    globe: ['🌍', 'Desk globe', 'home:foryou', 'Your overall world explorer score — everything you’ve collected, together.'],
    passport: ['🛂', 'Passport', 'mode:passport', 'A stamp for every country you’ve mastered.'],
    cards: ['🃏', 'Country cards', 'mode:trumps', 'Your deck of Country Cards.'],
    trophy: ['🏆', 'Trophies', 'profile:ach', 'Your achievements.'],
    hourglass: ['⏳', 'Time Machine hourglass', 'mode:timemachine', 'Stars earned across the eras of Time Machine.'],
    calendar: ['📅', 'Country of the Day calendar', 'mode:cotd', 'Your daily streak and the countries you’ve visited.'],
    pet: ['🐾', 'Your pet', null, 'Your room’s companion. Change it with Decorate.']
  };
  function roomSeason() {
    const s = Seasons.now() || 'summer';
    const tree = (x, y, c) => `<rect x="${x - 2}" y="${y}" width="4" height="16" fill="#6b4a2f"/><circle cx="${x}" cy="${y - 4}" r="13" fill="${c}"/>`;
    if (s === 'winter') return `<path d="M74 230 Q140 196 200 222 T296 214 V256 H74Z" fill="#f4f8fc"/>${tree(110, 214, '#e9f0f6')}${tree(258, 206, '#e9f0f6')}${[[95, 90], [130, 150], [170, 110], [215, 190], [250, 140], [280, 95], [150, 200]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#fff"/>`).join('')}`;
    if (s === 'spring') return `${tree(110, 214, '#f6b6cf')}${tree(258, 206, '#f9c9dc')}`;
    if (s === 'autumn') return `${tree(110, 214, '#d9822b')}${tree(258, 206, '#c8552b')}`;
    return `${tree(110, 214, '#4f8f4a')}${tree(258, 206, '#5a9a52')}`;
  }
  function showRoom(keepPanel) {
    stopTimers(); game = null;
    showScreen('room');
    const d = roomData(), h = new Date().getHours(), sky = h >= 7 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : h >= 5 && h < 7 ? 'dusk' : 'night';
    const tiles = worldTiles(), pct = Math.round(tiles.reduce((n, t) => n + Math.min(1, t[3] / t[4]), 0) / tiles.length * 100);
    const E = (x, y, e, size = 30, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="central" ${extra}>${e}</text>`;
    // flags on the wall: 6 × 3 frames
    const fx0 = 690, fy0 = 64, fw = 66, fh = 46, gx = 10, gy = 16;
    let flags = '';
    for (let i = 0; i < 18; i++) {
      const col = i % 6, row = Math.floor(i / 6), x = fx0 + col * (fw + gx), y = fy0 + row * (fh + gy), c = d.mastered[i];
      flags += `<rect class="rm-frame ${c ? '' : 'empty'}" x="${x - 4}" y="${y - 4}" width="${fw + 8}" height="${fh + 8}" rx="3"/>` + (c ? `<image href="${flagUrl(c)}" x="${x}" y="${y}" width="${fw}" height="${fh}" preserveAspectRatio="xMidYMid slice"><title>${esc(c.n)}</title></image>` : '');
    }
    const moreFlags = d.mastered.length > 18 ? `<text class="rm-more" x="1150" y="262" text-anchor="end">+${d.mastered.length - 18} more</text>` : '';
    // corkboard with festival stamps
    let board = '';
    d.fest.slice(0, 12).forEach((f, i) => { const x = 372 + (i % 4) * 68, y = 110 + Math.floor(i / 4) * 54, r = ((i * 37) % 13) - 6;
      board += `<g transform="rotate(${r} ${x} ${y})"><rect class="rm-stamp" x="${x - 24}" y="${y - 20}" width="48" height="40" rx="4"/>${E(x, y + 1, f.e, 22)}</g><circle class="rm-pin" cx="${x}" cy="${y - 20}" r="3.5"/>`; });
    if (!d.fest.length) board = `<text class="rm-hint" x="490" y="168" text-anchor="middle">Festival stamps go here</text>`;
    // ships in bottles
    let bottles = '';
    VOYAGES.forEach((v, i) => { const x = 372 + i * 40, got = d.vyb[v.id] != null;
      bottles += `<g class="rm-bottle ${got ? 'got' : ''}"><title>${esc(v.who)}${got ? '' : ' — not sailed yet'}</title><rect x="${x - 13}" y="282" width="26" height="40" rx="9"/><rect x="${x - 5}" y="270" width="10" height="14" rx="2"/><rect class="rm-cork" x="${x - 5}" y="264" width="10" height="7" rx="2"/>${got ? E(x, 304, '⛵', 18) : ''}</g>`; });
    // bookshelf with dishes
    let shelf = '';
    [372, 452, 532].forEach((y, row) => { d.book.slice(row * 6, row * 6 + 6).forEach((x, i) => { shelf += E(78 + i * 38, y - 22, x.e, 26, `class="rm-item"`); }); });
    if (!d.book.length) shelf = `<text class="rm-hint light" x="175" y="430" text-anchor="middle">Dishes go here</text>`;
    // cabinet with symbols
    let cab = '';
    [400, 480, 560].forEach((y, row) => { d.syms.slice(row * 4, row * 4 + 4).forEach((x, i) => { cab += E(1042 + i * 34, y - 20, x.e, 24, `class="rm-item"`); }); });
    if (!d.syms.length) cab = `<text class="rm-hint" x="1090" y="470" text-anchor="middle">Symbols</text>`;
    // suitcase stickers
    let stick = '';
    d.stick.slice(0, 8).forEach((c, i) => { const x = 878 + (i % 4) * 27, y = 600 + Math.floor(i / 4) * 30;
      stick += `<clipPath id="rmst${i}"><circle cx="${x}" cy="${y}" r="11"/></clipPath><circle class="rm-sticker" cx="${x}" cy="${y}" r="13"/><image href="${flagUrl(c)}" x="${x - 16}" y="${y - 11}" width="32" height="22" preserveAspectRatio="xMidYMid slice" clip-path="url(#rmst${i})"/>`; });
    const skyEls = sky === 'day' ? `<circle cx="250" cy="110" r="20" fill="#ffd34d"/><ellipse cx="140" cy="125" rx="34" ry="11" fill="#fff" opacity=".9"/><ellipse cx="165" cy="117" rx="22" ry="10" fill="#fff" opacity=".9"/>`
      : sky === 'dusk' ? `<circle cx="210" cy="215" r="26" fill="#ffb347"/>`
      : `<circle cx="240" cy="110" r="15" fill="#f4f1dc"/><circle cx="246" cy="105" r="13" class="rm-sky-night"/>${[[110, 100], [150, 140], [200, 90], [270, 170], [120, 190], [180, 200]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#fff"/>`).join('')}`;
    const svg = `<svg class="rm-svg sky-${sky}" viewBox="0 0 1200 720" role="img" aria-label="Your Explorer’s Room">
      <defs><linearGradient id="rmSky" x1="0" y1="0" x2="0" y2="1">${sky === 'day' ? '<stop offset="0" stop-color="#7cc0ff"/><stop offset="1" stop-color="#cfe9ff"/>' : sky === 'dusk' ? '<stop offset="0" stop-color="#5a4b8f"/><stop offset=".6" stop-color="#f08a5d"/><stop offset="1" stop-color="#ffd08a"/>' : '<stop offset="0" stop-color="#0b1638"/><stop offset="1" stop-color="#26346b"/>'}</linearGradient>
        <radialGradient id="rmGlobe" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#bfe3f3"/><stop offset="1" stop-color="#4f93b7"/></radialGradient>
        ${roomDecorSvg('defs')}
        <pattern id="rmPlanks" width="160" height="40" patternUnits="userSpaceOnUse"><rect width="160" height="40" class="rm-floor"/><path d="M0 39.5H160M80 0V40" class="rm-plankline"/></pattern></defs>
      ${roomDecorSvg('wall')}
      <rect y="530" width="1200" height="190" fill="url(#rmPlanks)"/>
      <rect class="rm-base" y="522" width="1200" height="10"/>
      ${roomDecorSvg('rug')}
      ${roomDecorSvg('back')}
      <g class="rm-obj" data-room="window"><rect class="rm-wood" x="62" y="62" width="246" height="206" rx="6"/><rect x="74" y="74" width="222" height="182" fill="url(#rmSky)"/>${skyEls}
        <path d="M74 230 Q140 196 200 222 T296 214 V256 H74Z" class="rm-hill"/>${roomSeason()}<rect class="rm-wood" x="181" y="74" width="8" height="182"/><rect class="rm-wood" x="74" y="161" width="222" height="8"/><rect class="rm-sill" x="54" y="266" width="262" height="12" rx="3"/></g>
      <g class="rm-obj" data-room="board"><rect class="rm-wood" x="336" y="62" width="308" height="196" rx="6"/><rect class="rm-cork-bg" x="346" y="72" width="288" height="176" rx="3"/>${board}</g>
      <g class="rm-obj" data-room="bottles"><rect class="rm-wood" x="340" y="322" width="300" height="10" rx="2"/>${bottles}</g>
      <g class="rm-obj" data-room="flags">${flags}${moreFlags}</g>
      <g class="rm-obj" data-room="shelf"><rect class="rm-wood dark" x="50" y="300" width="250" height="372" rx="6"/><rect class="rm-inner" x="62" y="312" width="226" height="348"/>${[372, 452, 532, 612].map(y => `<rect class="rm-wood" x="62" y="${y}" width="226" height="9"/>`).join('')}${shelf}
        ${[[80, 612], [98, 612], [114, 612], [222, 612], [240, 612]].map(([x], i) => `<rect class="rm-book b${i % 4}" x="${x}" y="566" width="${14 + (i % 2) * 4}" height="46" rx="2"/>`).join('')}</g>
      <g class="rm-obj" data-room="cabinet"><rect class="rm-wood dark" x="1010" y="330" width="160" height="342" rx="6"/><rect class="rm-glass" x="1022" y="342" width="136" height="318"/>${[400, 480, 560, 640].map(y => `<rect class="rm-wood" x="1022" y="${y}" width="136" height="6"/>`).join('')}${cab}</g>
      <rect class="rm-wood" x="370" y="528" width="480" height="16" rx="4"/><rect class="rm-wood dark" x="390" y="544" width="16" height="128"/><rect class="rm-wood dark" x="814" y="544" width="16" height="128"/><rect class="rm-wood dark" x="660" y="544" width="150" height="70" rx="4"/>
      <g class="rm-obj" data-room="globe"><rect class="rm-metal" x="420" y="516" width="44" height="12" rx="3"/><rect class="rm-metal" x="438" y="486" width="8" height="32"/><circle cx="442" cy="470" r="34" fill="url(#rmGlobe)"/><path d="M420 452q12 8 8 20t10 14M454 446q-6 14 6 22t4 20" class="rm-globe-land"/><circle cx="442" cy="470" r="34" class="rm-globe-ring"/>
        <rect class="rm-label" x="414" y="396" width="56" height="22" rx="11"/><text class="rm-label-t" x="442" y="407" text-anchor="middle" dominant-baseline="central">${pct}%</text></g>
      <g class="rm-obj" data-room="passport"><rect x="494" y="500" width="42" height="28" rx="3" class="rm-passport" transform="rotate(-8 515 514)"/><text x="515" y="514" font-size="14" text-anchor="middle" dominant-baseline="central" transform="rotate(-8 515 514)">🛂</text><text class="rm-count" x="515" y="490" text-anchor="middle">${d.stamps}</text></g>
      <g class="rm-obj" data-room="cards">${[0, 1, 2].map(i => `<rect class="rm-card" x="${560 + i * 3}" y="${496 - i * 3}" width="30" height="32" rx="3"/>`).join('')}<text x="580" y="505" font-size="14" text-anchor="middle" dominant-baseline="central">🃏</text><text class="rm-count" x="580" y="478" text-anchor="middle">${d.cards}</text></g>
      <g class="rm-obj" data-room="trophy">${E(640, 500, '🏆', 40)}<text class="rm-count" x="640" y="466" text-anchor="middle">${d.ach}</text></g>
      <g class="rm-obj" data-room="hourglass">${E(700, 502, '⏳', 34)}<text class="rm-count" x="700" y="470" text-anchor="middle">${d.tmStars}★</text></g>
      <g class="rm-obj" data-room="calendar"><rect class="rm-calendar" x="742" y="476" width="62" height="52" rx="5"/><rect x="742" y="476" width="62" height="14" rx="5" class="rm-cal-top"/><text class="rm-cal-n" x="773" y="511" text-anchor="middle" dominant-baseline="central">${d.streak}</text><text class="rm-count" x="773" y="466" text-anchor="middle">🔥 streak</text></g>
      ${''}<g class="rm-obj" data-room="suitcase"><rect class="rm-handle" x="908" y="546" width="44" height="18" rx="7"/><rect class="rm-case" x="858" y="560" width="144" height="102" rx="12"/><rect class="rm-case-band" x="858" y="574" width="144" height="6"/>${stick || '<text class="rm-hint light" x="930" y="616" text-anchor="middle">Stickers</text>'}</g>
      ${roomDecorSvg('front')}
    </svg>`;
    $('#roomStage').innerHTML = svg;
    if (!keepPanel) $('#roomInfo').innerHTML = `<p class="muted">Tap anything in the room to see what it is and how to fill it up.<span class="rm-swipe"> Swipe sideways to look around.</span></p>`;
    $$('#roomStage [data-room]').forEach(g => g.addEventListener('click', () => roomPick(g.dataset.room, d, sky, pct)));
    // on phones the room is wider than the screen — start in the middle
    const st = $('#roomStage'); if (!keepPanel) requestAnimationFrame(() => { st.scrollLeft = (st.scrollWidth - st.clientWidth) / 2; });
    st.classList.toggle('lamp-on', decorOf('lamp') !== 'none');
  }
  function roomPick(k, d, sky, pct) {
    $$('#roomStage [data-room]').forEach(g => g.classList.toggle('sel', g.dataset.room === k));
    const [ic, title, go, text] = ROOM_INFO[k];
    const count = {
      window: `${sky === 'day' ? 'It’s daytime' : sky === 'dusk' ? 'The sun is low' : 'It’s night'} where you are`,
      flags: `${d.mastered.length} of ${ACTIVE.length} countries mastered`, board: `${d.fest.length} of ${FESTIVALS.length} festival stamps`, bottles: `${Object.keys(d.vyb).length} of ${VOYAGES.length} voyages sailed`,
      shelf: `${d.book.length} of ${DISHES.length} dishes`, cabinet: `${d.syms.length} of ${SYMBOLS.length} symbols`, suitcase: `${d.stick.length} travel stickers`, globe: `${pct}% world explorer`,
      passport: `${d.stamps} passport stamps`, cards: `${d.cards}${d.cardsAll ? ` of ${d.cardsAll}` : ''} country cards`, trophy: `${d.ach} of ${ACHIEVEMENTS.length} achievements`,
      hourglass: `${d.tmStars} of ${d.tmMax} stars`, calendar: `${d.streak} day streak · ${d.visited} countries visited`,
      pet: { parrot: 'Your parrot squawks every time you level up!', cat: 'Sleeping on the rug, as cats do.', fish: 'Swimming happy laps on the window sill.' }[decorOf('pet')] || ''
    }[k];
    const body = k === 'window' ? 'The view out of the window follows your real time of day — come back in the evening and see.' : text;
    $('#roomInfo').innerHTML = `<div class="rm-info"><span class="rm-info-ic">${ic}</span><div><b>${title}</b><p class="rm-info-count">${count}</p><p>${body}</p></div>${go ? `<button class="btn primary small" id="roomGo">Go there →</button>` : ''}</div>`;
    if (go) $('#roomGo').onclick = () => { if (go.startsWith('mode:')) { const id = go.slice(5); if (SETUP[id]) openSetup(id); else startGame(id); } else goTo(go); };
  }
  $('#roomBack').onclick = () => goHome();
  $('#roomDecor').onclick = () => { renderDecorate(); $('#roomInfo').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };

  // =====================================================================
  // Time Machine — countries and names from the past
  // =====================================================================
  // [old name, modern a2 codes, from, to (year it changed), era, kind, fact, noWhen]
  // kind: rename (same land, new name) · split (one country became several) · merge · part (now part of a bigger country) · city
  const TM_DATA = [
    // --- Recent (1990 – today)
    ['Swaziland', ['sz'], 1968, 2018, 'recent', 'rename', 'King Mswati III renamed the country Eswatini in 2018, on the 50th anniversary of independence. It means “land of the Swazi”.'],
    ['Macedonia', ['mk'], 1991, 2019, 'recent', 'rename', 'It became North Macedonia in 2019 after the Prespa Agreement with Greece, which has its own region called Macedonia.'],
    ['Czech Republic', ['cz'], 1993, 2016, 'recent', 'rename', 'In 2016 the country registered “Czechia” as its official short name with the United Nations. “Czech Republic” is still its full name.'],
    ['Cape Verde', ['cv'], 1975, 2013, 'recent', 'rename', 'In 2013 the islands asked the world to use the Portuguese name, Cabo Verde, instead of translating it.'],
    ['Zaire', ['cd'], 1971, 1997, 'recent', 'rename', 'Dictator Mobutu named the country Zaire in 1971. When he was overthrown in 1997 it became the Democratic Republic of the Congo.'],
    ['East Timor', ['tl'], 1975, 2002, 'recent', 'rename', 'A Portuguese colony, then occupied by Indonesia from 1975 to 1999. It became independent in 2002 as Timor-Leste — “leste” means “east” in Portuguese.'],
    ['Serbia and Montenegro', ['rs', 'me'], 2003, 2006, 'recent', 'split', 'The last piece of Yugoslavia. Montenegro voted for independence in 2006 and the two split peacefully.'],
    ['Burma', ['mm'], 1948, 1989, 'recent', 'rename', 'The military government changed the English name to Myanmar in 1989. Some countries still say Burma.'],
    ['Kampuchea', ['kh'], 1975, 1989, 'recent', 'rename', 'Under the Khmer Rouge the country was called Democratic Kampuchea. The name Cambodia came back in 1989.'],
    // --- Cold War (1945 – 1991)
    ['Soviet Union', ['ru', 'ua', 'by', 'md', 'ee', 'lv', 'lt', 'ge', 'am', 'az', 'kz', 'uz', 'tm', 'kg', 'tj'], 1922, 1991, 'cold', 'split', 'The USSR was the biggest country ever on the map. In 1991 it broke into 15 independent countries, with Russia the largest.'],
    ['Yugoslavia', ['si', 'hr', 'ba', 'rs', 'me', 'mk', 'xk'], 1918, 1992, 'cold', 'split', 'Yugoslavia means “land of the South Slavs”. It broke apart in the 1990s, partly through war, into seven countries (counting Kosovo).'],
    ['Czechoslovakia', ['cz', 'sk'], 1918, 1993, 'cold', 'split', 'On 1 January 1993 it split peacefully into Czechia and Slovakia — people call it the “Velvet Divorce”.'],
    ['East Germany', ['de'], 1949, 1990, 'cold', 'part', 'East Germany (the GDR) was a communist state with East Berlin as capital. The Berlin Wall fell in 1989 and Germany reunited in 1990.'],
    ['West Germany', ['de'], 1949, 1990, 'cold', 'part', 'West Germany had the small city of Bonn as its capital. After reunification in 1990, Berlin became the capital again.'],
    ['North Yemen', ['ye'], 1962, 1990, 'cold', 'part', 'North Yemen (capital Sanaa) and South Yemen joined together as one Yemen in 1990.'],
    ['South Yemen', ['ye'], 1967, 1990, 'cold', 'part', 'South Yemen, with Aden as its capital, was the only communist country in the Arab world. It joined North Yemen in 1990.'],
    ['United Arab Republic', ['eg', 'sy'], 1958, 1961, 'cold', 'merge', 'Egypt and Syria joined into one country in 1958, but Syria left again in 1961.'],
    ['East Pakistan', ['bd'], 1955, 1971, 'cold', 'rename', 'Pakistan used to have two parts, 1,600 km apart. After a war in 1971 the eastern part became independent as Bangladesh.'],
    ['Dahomey', ['bj'], 1960, 1975, 'cold', 'rename', 'Named after an old West African kingdom. In 1975 it became Benin, after the Bight of Benin, the bay along its coast.'],
    ['Upper Volta', ['bf'], 1960, 1984, 'cold', 'rename', 'Named after the Volta river. President Thomas Sankara renamed it Burkina Faso in 1984: “land of upright people”.'],
    // --- Decolonisation (1950s – 1980s)
    ['Gold Coast', ['gh'], 1867, 1957, 'colonies', 'rename', 'A British colony named after its gold. In 1957 it became independent as Ghana, named after an ancient West African empire.'],
    ['Belgian Congo', ['cd'], 1908, 1960, 'colonies', 'rename', 'A Belgian colony until independence in 1960. It has since been called Congo, Zaire and now the Democratic Republic of the Congo.', true],
    ['Rhodesia', ['zw'], 1965, 1980, 'colonies', 'rename', 'Named after the British colonist Cecil Rhodes. It became Zimbabwe in 1980, named after the great stone ruins of Great Zimbabwe.'],
    ['Northern Rhodesia', ['zm'], 1911, 1964, 'colonies', 'rename', 'At independence in 1964 it became Zambia, named after the Zambezi river.'],
    ['Nyasaland', ['mw'], 1907, 1964, 'colonies', 'rename', 'Named after Lake Nyasa. In 1964 both the country and the lake took the name Malawi.'],
    ['Bechuanaland', ['bw'], 1885, 1966, 'colonies', 'rename', 'A British protectorate that became independent Botswana in 1966. Diamonds were found soon after.'],
    ['Basutoland', ['ls'], 1884, 1966, 'colonies', 'rename', 'Became Lesotho in 1966 — a country completely surrounded by South Africa.'],
    ['Tanganyika', ['tz'], 1961, 1964, 'colonies', 'part', 'In 1964 Tanganyika joined the islands of Zanzibar. The new name, Tanzania, mixes the two.'],
    ['French Sudan', ['ml'], 1890, 1960, 'colonies', 'rename', 'A French colony that became Mali in 1960, named after the medieval Mali Empire of Mansa Musa.'],
    ['South West Africa', ['na'], 1915, 1990, 'colonies', 'rename', 'First a German colony, then ruled by South Africa. It became independent Namibia in 1990, named after the Namib desert.'],
    ['British Honduras', ['bz'], 1862, 1973, 'colonies', 'rename', 'Renamed Belize in 1973 and independent in 1981 — the only country in Central America with English as its official language.'],
    ['Dutch Guiana', ['sr'], 1667, 1975, 'colonies', 'rename', 'A Dutch colony that became independent Suriname in 1975. Dutch is still the official language.'],
    ['British Guiana', ['gy'], 1831, 1966, 'colonies', 'rename', 'Became independent Guyana in 1966 — the only English-speaking country in South America.'],
    ['Ceylon', ['lk'], 1948, 1972, 'colonies', 'rename', 'Became Sri Lanka (“resplendent island”) in 1972. Its famous tea is still sold as Ceylon tea.'],
    ['Malaya', ['my'], 1957, 1963, 'colonies', 'part', 'In 1963 Malaya joined Sabah, Sarawak and Singapore to form Malaysia. Singapore left two years later.'],
    ['Dutch East Indies', ['id'], 1800, 1949, 'colonies', 'rename', 'A Dutch colony of thousands of islands. Indonesia declared independence in 1945; the Netherlands accepted it in 1949.', true],
    ['French Indochina', ['vn', 'la', 'kh'], 1887, 1954, 'colonies', 'split', 'A French colony in Southeast Asia. It ended in 1954 and became Vietnam, Laos and Cambodia.'],
    ['Gilbert Islands', ['ki'], 1892, 1979, 'colonies', 'rename', 'Became Kiribati in 1979 — “Kiribati” is how the islanders say “Gilberts”.'],
    ['Ellice Islands', ['tv'], 1892, 1978, 'colonies', 'rename', 'Split from the Gilbert Islands and became independent Tuvalu in 1978, one of the smallest countries in the world.'],
    ['New Hebrides', ['vu'], 1906, 1980, 'colonies', 'rename', 'Ruled by Britain and France at the same time, with two of everything — even two police forces. It became Vanuatu in 1980.'],
    // --- Empires (1900 – 1930s)
    ['Ottoman Empire', ['tr', 'sy', 'iq', 'lb', 'il', 'ps', 'jo'], 1299, 1922, 'empires', 'split', 'Ruled from Constantinople for over 600 years. It ended after World War I, and Turkey became a republic in 1923.'],
    ['Austria-Hungary', ['at', 'hu', 'cz', 'sk', 'si', 'hr', 'ba'], 1867, 1918, 'empires', 'split', 'A huge empire ruled from Vienna and Budapest. It fell apart at the end of World War I in 1918.'],
    ['Russian Empire', ['ru', 'fi', 'ee', 'lv', 'lt', 'by', 'ua', 'md', 'ge', 'am', 'az', 'kz', 'uz', 'tm', 'kg', 'tj'], 1721, 1917, 'empires', 'split', 'Ruled by the tsars from Saint Petersburg. The revolution of 1917 ended it — and unlike the later USSR, it also included Finland.'],
    ['Persia', ['ir'], 1501, 1935, 'empires', 'rename', 'In 1935 Reza Shah asked other countries to use Iran, the name Iranians had always used. Persian is still the name of the language.'],
    ['Siam', ['th'], 1782, 1939, 'empires', 'rename', 'Renamed Thailand (“land of the free”) in 1939. It is the only country in Southeast Asia that was never colonised.'],
    ['Abyssinia', ['et'], 1270, 1941, 'empires', 'rename', 'The old European name for the Ethiopian Empire. Ethiopia was never colonised, apart from a short Italian occupation in 1936–41.', true],
    // --- Old city names
    ['Constantinople', ['tr'], 330, 1930, 'cities', 'city', 'Capital of the Byzantine and Ottoman empires. Its official name became Istanbul in 1930.', false, 'Istanbul'],
    ['Peking', ['cn'], 1421, 1958, 'cities', 'city', 'Beijing means “northern capital”. The spelling changed when China switched to the pinyin way of writing Chinese in Latin letters.', true, 'Beijing'],
    ['Edo', ['jp'], 1603, 1868, 'cities', 'city', 'When the emperor moved there in 1868, Edo was renamed Tokyo: “eastern capital”.', false, 'Tokyo'],
    ['Christiania', ['no'], 1624, 1925, 'cities', 'city', 'Named after King Christian IV of Denmark-Norway. In 1925 Norway’s capital went back to its old Norse name, Oslo.', false, 'Oslo'],
    ['Leningrad', ['ru'], 1924, 1991, 'cities', 'city', 'Saint Petersburg was named Leningrad after Lenin in Soviet times. People voted to change it back in 1991.', false, 'Saint Petersburg'],
    ['Stalingrad', ['ru'], 1925, 1961, 'cities', 'city', 'Famous for one of the biggest battles of World War II. It was renamed Volgograd, after the Volga river, in 1961.', false, 'Volgograd'],
    ['Danzig', ['pl'], 1308, 1945, 'cities', 'city', 'A German-speaking port for centuries. It became part of Poland after World War II and took the Polish name Gdańsk.', false, 'Gdańsk'],
    ['Königsberg', ['ru'], 1255, 1946, 'cities', 'city', 'A German city until World War II. It became part of the Soviet Union and was renamed Kaliningrad in 1946.', false, 'Kaliningrad'],
    ['Bombay', ['in'], 1661, 1995, 'cities', 'city', 'India’s biggest city was renamed Mumbai in 1995, after the local goddess Mumbadevi.', false, 'Mumbai'],
    ['Madras', ['in'], 1639, 1996, 'cities', 'city', 'Renamed Chennai in 1996 — one of several Indian cities that dropped their colonial-era names.', false, 'Chennai'],
    ['Calcutta', ['in'], 1690, 2001, 'cities', 'city', 'The capital of British India until 1911. Renamed Kolkata in 2001, the way it is said in Bengali.', false, 'Kolkata'],
    ['Saigon', ['vn'], 1698, 1976, 'cities', 'city', 'After the Vietnam War the city was renamed Ho Chi Minh City in 1976, but many people still call it Saigon.', false, 'Ho Chi Minh City'],
    ['Rangoon', ['mm'], 1852, 1989, 'cities', 'city', 'Renamed Yangon in 1989. It was Myanmar’s capital until the government moved to Naypyidaw in 2005.', false, 'Yangon'],
    ['Batavia', ['id'], 1619, 1942, 'cities', 'city', 'The Dutch called Indonesia’s capital Batavia. It became Jakarta during World War II.', true, 'Jakarta'],
    ['Salisbury', ['zw'], 1890, 1982, 'cities', 'city', 'Zimbabwe’s capital was renamed Harare in 1982, two years after independence.', false, 'Harare'],
    ['Léopoldville', ['cd'], 1881, 1966, 'cities', 'city', 'Named after King Leopold II of Belgium. Renamed Kinshasa in 1966 — today one of Africa’s biggest cities.', false, 'Kinshasa'],
    ['Lourenço Marques', ['mz'], 1876, 1976, 'cities', 'city', 'Mozambique’s capital was renamed Maputo in 1976, a year after independence from Portugal.', false, 'Maputo'],
    ['Fort-Lamy', ['td'], 1900, 1973, 'cities', 'city', 'Chad’s capital was named after a French officer. It became N’Djamena in 1973.', false, 'N’Djamena'],
    ['Bathurst', ['gm'], 1816, 1973, 'cities', 'city', 'The Gambia’s capital was renamed Banjul in 1973.', false, 'Banjul'],
    ['Usumbura', ['bi'], 1897, 1962, 'cities', 'city', 'Burundi’s main city became Bujumbura at independence in 1962.', false, 'Bujumbura'],
    ['Santa Isabel', ['gq'], 1827, 1973, 'cities', 'city', 'Equatorial Guinea’s capital, on the island of Bioko, was renamed Malabo in 1973.', false, 'Malabo'],
    ['Akmola', ['kz'], 1961, 1998, 'cities', 'city', 'Kazakhstan moved its capital here in 1997 and renamed it Astana (“capital”) in 1998.', false, 'Astana'],
    // --- Moving capitals: [old capital, country, from, year it moved, …, new capital]
    ['Rio de Janeiro', ['br'], 1763, 1960, 'capitals', 'capital', 'Brasília was built from nothing in the middle of the country in under four years, to bring people and money inland. From above, its plan looks like an aeroplane.', false, 'Brasília'],
    ['Istanbul', ['tr'], 1453, 1923, 'capitals', 'capital', 'When Atatürk founded the Turkish Republic, he chose Ankara in the heart of Anatolia — safer, and a fresh start away from the old Ottoman capital.', false, 'Ankara'],
    ['Lagos', ['ng'], 1914, 1991, 'capitals', 'capital', 'Abuja was planned in the centre of Nigeria, on land not tied to any of the biggest ethnic groups. Lagos is still the biggest city.', false, 'Abuja'],
    ['Almaty', ['kz'], 1929, 1997, 'capitals', 'capital', 'Kazakhstan moved its capital north to the steppe, where futuristic buildings now rise. The city has been renamed several times since.', false, 'Astana'],
    ['Melbourne', ['au'], 1901, 1927, 'capitals', 'capital', 'Sydney and Melbourne both wanted to be the capital, so Australia built a new city, Canberra, between them. Parliament moved there in 1927.', false, 'Canberra'],
    ['Saint Petersburg', ['ru'], 1712, 1918, 'capitals', 'capital', 'After the revolution, the new Bolshevik government moved the capital back to Moscow — further from the borders and the front lines.', false, 'Moscow'],
    ['Philadelphia', ['us'], 1790, 1800, 'capitals', 'capital', 'Washington, D.C. was built on land given by Maryland and Virginia. The government moved into the new city in 1800.', false, 'Washington, D.C.'],
    ['Calcutta', ['in'], 1772, 1911, 'capitals', 'capital', 'In 1911 the British moved the capital of India to Delhi. The new district built for it, New Delhi, opened in 1931.', false, 'Delhi'],
    ['Florence', ['it'], 1865, 1871, 'capitals', 'capital', 'Italy was only unified in the 1860s. Turin and then Florence were capital until Rome finally joined the new kingdom.', false, 'Rome'],
    ['Lisbon', ['pt'], 1255, 1808, 'capitals', 'capital', 'Fleeing Napoleon’s army, the Portuguese royal family sailed to Brazil — and Rio de Janeiro was capital of the whole Portuguese empire until 1821.', false, 'Rio de Janeiro'],
    ['Yangon', ['mm'], 1948, 2005, 'capitals', 'capital', 'Myanmar’s military government suddenly moved to a brand-new city, Naypyidaw, with enormous empty highways.', false, 'Naypyidaw'],
    ['Belize City', ['bz'], 1862, 1970, 'capitals', 'capital', 'After Hurricane Hattie flooded Belize City in 1961, a new capital, Belmopan, was built safely inland.', false, 'Belmopan'],
    ['Zomba', ['mw'], 1891, 1975, 'capitals', 'capital', 'Malawi moved its capital to Lilongwe, closer to the middle of the country, to help develop the central and northern regions.', false, 'Lilongwe'],
    ['Mafeking', ['bw'], 1895, 1965, 'capitals', 'capital', 'For 70 years the capital of Bechuanaland wasn’t even inside the country — Mafeking was in South Africa! Gaborone was built just before independence.', false, 'Gaborone'],
    ['Abidjan', ['ci'], 1934, 1983, 'capitals', 'capital', 'Yamoussoukro, the president’s home town, became the official capital — but most government offices stayed in Abidjan.', false, 'Yamoussoukro'],
    ['Nanjing', ['cn'], 1928, 1949, 'capitals', 'capital', 'When the People’s Republic was founded in 1949, Beijing became the capital again — as it had been for most of the time since the 1400s.', false, 'Beijing'],
    ['Huế', ['vn'], 1802, 1945, 'capitals', 'capital', 'Huế was the capital of Vietnam’s last emperors. After the emperor gave up the throne in 1945, Hanoi became the capital.', false, 'Hanoi'],
    ['Kaunas', ['lt'], 1920, 1939, 'capitals', 'capital', 'While Vilnius was controlled by Poland, Kaunas served as Lithuania’s “temporary capital” for almost 20 years.', false, 'Vilnius'],
    ['Karachi', ['pk'], 1947, 1967, 'capitals', 'capital', 'Pakistan built Islamabad as a new, planned capital next to the city of Rawalpindi, away from the busy coast.', true, 'Islamabad'],
    ['Kyoto', ['jp'], 794, 1869, 'capitals', 'capital', 'Kyoto was the emperor’s home for over 1,000 years. When Emperor Meiji moved to Edo, it was renamed Tokyo — “eastern capital”.', true, 'Tokyo'],
    ['Bonn', ['de'], 1949, 1990, 'capitals', 'capital', 'Bonn was West Germany’s “temporary” capital. Berlin became the capital again at reunification in 1990, and the government moved in 1999.', true, 'Berlin'],
    ['Dar es Salaam', ['tz'], 1964, 1974, 'capitals', 'capital', 'Tanzania chose Dodoma, in the middle of the country, as its capital in the 1970s — but it took decades for the government to move there.', true, 'Dodoma']
  ].map(([old, codes, from, to, era, kind, fact, noWhen, now]) => ({ old, codes, from, to, era, kind, fact, noWhen: !!noWhen, nowCity: now, lands: codes.map(a => BY_A2.get(a)).filter(Boolean) }))
   .filter(e => e.lands.length);
  const TM_ERAS = [
    { id: 'recent', icon: '📱', name: 'Recent changes', years: '1989 – today', blurb: 'Countries that changed their name in your lifetime (or just before).' },
    { id: 'cold', icon: '🧱', name: 'The Cold War', years: '1945 – 1991', blurb: 'The Soviet Union, a divided Germany and countries that split or merged.' },
    { id: 'colonies', icon: '⛵', name: 'End of the colonies', years: '1950s – 1980s', blurb: 'Colonies became independent countries — and picked new names.' },
    { id: 'empires', icon: '👑', name: 'The age of empires', years: '1900 – 1930s', blurb: 'Empires that ruled huge parts of the world, and old names like Persia and Siam.' },
    { id: 'cities', icon: '🏙️', name: 'Old city names', years: 'through history', blurb: 'Edo, Constantinople, Bombay… cities that are called something else today.' },
    { id: 'capitals', icon: '🏛️', name: 'Moving capitals', years: 'through history', blurb: 'Rio to Brasília, Istanbul to Ankara, Lagos to Abuja — why countries move their capitals.' },
    { id: 'mixed', icon: '🌀', name: 'Random time travel', years: 'all eras', blurb: 'Questions from every era, mixed together.' }
  ];
  const TM_LEN = 10;
  const tmStars = n => n >= 9 ? 3 : n >= 7 ? 2 : n >= 5 ? 1 : 0;
  const TM_THE = ['Soviet Union', 'Ottoman Empire', 'Russian Empire', 'United Arab Republic', 'Gold Coast', 'Dutch East Indies', 'Gilbert Islands', 'Ellice Islands', 'New Hebrides', 'Czech Republic'];
  const the = (e, cap) => TM_THE.includes(e.old) ? `${cap ? 'The' : 'the'} ${e.old}` : e.old;
  const tmModern = e => (e.kind === 'city' || e.kind === 'capital') ? e.nowCity : e.lands.length === 1 ? e.lands[0].n : e.old;
  const tmNow = e => (e.kind === 'city' || e.kind === 'capital') ? e.nowCity : e.lands.map(c => c.n).join(', ');
  let tm = null;
  // Russia wraps round the date line, which makes its box the whole map wide — use the countries' centres then
  function tmBounds(lands) {
    const b = MapView.unionBounds(lands);
    if (b && b[1][0] - b[0][0] < MapView.W * 0.55) return b;
    return MapView.pointsBounds(lands.map(c => c.ll || c.cap).filter(Boolean), lands.length > 3 ? 70 : 110);
  }
  function showTimeHome() {
    stopTimers(); game = null; tm = null;
    showScreen('timemachine');
    $('#tmPlay').hidden = true; $('#tmHome').hidden = false;
    const best = store.get('tm:best', {});
    $('#tmHome').innerHTML = `<p class="tm-lead">Borders and names change all the time. Pick an era, set the dial and see how well you know the world as it <i>used</i> to be. After every question you learn what happened.</p>
      <div class="tm-eras">${TM_ERAS.map(e => {
        const b = best[e.id] || 0, n = e.id === 'mixed' ? TM_DATA.length : TM_DATA.filter(x => x.era === e.id).length;
        return `<button class="tm-era" data-era="${e.id}"><span class="tm-ic">${e.icon}</span><b>${e.name}</b><small class="tm-yrs">${e.years}</small><small>${e.blurb}</small>
          <span class="tm-stars">${[1, 2, 3].map(k => `<i class="${tmStars(b) >= k ? 'on' : ''}">★</i>`).join('')}<em>${b ? `best ${b}/${TM_LEN}` : `${n} stories`}</em></span></button>`;
      }).join('')}</div>`;
    $$('[data-era]', $('#tmHome')).forEach(b => b.onclick = () => startTime(b.dataset.era));
  }
  function tmYears(y) {
    const out = [y], offs = shuffle([-30, -22, -15, -11, -7, -5, 5, 7, 11, 15, 22, 30]);
    for (const o of offs) { const v = y + o; if (out.length < 4 && v <= 2026 && v > 1000 && out.every(x => Math.abs(x - v) >= 4)) out.push(v); }
    return shuffle(out);
  }
  function tmQuestion(e) {
    if (e.kind === 'capital') return tmCapitalQ(e);
    const kinds = [];
    if (e.kind === 'rename' || e.kind === 'city') kinds.push('now', 'then');
    if (e.kind === 'part') kinds.push('partof');
    if (e.kind === 'split' || e.kind === 'merge') kinds.push('map', 'map', 'member');
    if (!e.noWhen) kinds.push('when');
    const kind = pick(kinds), c = e.lands[0];
    const others = TM_DATA.filter(x => x !== e);
    const opt = (html, right) => ({ html, right });
    if (kind === 'now') {
      if (e.kind === 'city') {
        const wrong = shuffle(others.filter(x => x.kind === 'city')).slice(0, 3).map(x => x.nowCity);
        return { kind, e, prompt: `What is ${e.old} called today?`, correct: e.nowCity, options: shuffle([opt(esc(e.nowCity), true), ...wrong.map(w => opt(esc(w), false))]) };
      }
      const pool = shuffle(ACTIVE.filter(x => x.r === c.r && x !== c)).slice(0, 2).concat(shuffle(others.filter(x => x.lands.length === 1 && x.lands[0] !== c && x.kind !== 'city').map(x => x.lands[0])).slice(0, 3));
      const wrong = [...new Set(pool)].filter(x => x !== c).slice(0, 3);
      return { kind, e, prompt: `${the(e, true)} is the old name of which country?`, correct: c.n, options: shuffle([opt(esc(c.n), true), ...wrong.map(w => opt(esc(w.n), false))]) };
    }
    if (kind === 'then') {
      const same = others.filter(x => (x.kind === 'city') === (e.kind === 'city') && tmModern(x) !== tmModern(e));
      const wrong = shuffle(same.filter(x => x.era === e.era)).concat(shuffle(same)).map(x => x.old).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      const now = e.kind === 'city' ? e.nowCity : c.n;
      return { kind, e, prompt: e.noWhen ? `${now} used to be called…` : `Before ${e.to}, ${now} was called…`, correct: e.old, options: shuffle([opt(esc(e.old), true), ...wrong.map(w => opt(esc(w), false))]) };
    }
    if (kind === 'partof') {
      const wrong = shuffle(c.nb.length >= 3 ? c.nb : ACTIVE.filter(x => x.r === c.r && x !== c)).slice(0, 3);
      return { kind, e, prompt: `${the(e, true)} is now part of which country?`, correct: c.n, options: shuffle([opt(esc(c.n), true), ...wrong.map(w => opt(esc(w.n), false))]) };
    }
    if (kind === 'map') {
      const year = e.kind === 'merge' ? e.to - 1 : Math.max(e.from + 1, e.to - (e.era === 'empires' ? 8 : 6));
      const wrong = shuffle(others.filter(x => x.kind === 'split' || x.kind === 'merge')).slice(0, 3).map(x => x.old);
      return { kind, e, year, prompt: `In ${year}, the highlighted area was ${e.kind === 'merge' ? 'joined into' : ''} one country. What was it called?`.replace('was  one', 'was one'), correct: e.old, options: shuffle([opt(esc(e.old), true), ...wrong.map(w => opt(esc(w), false))]) };
    }
    if (kind === 'member') {
      const right = pick(e.lands), set = new Set(e.lands);
      let wrong = shuffle([...new Set(e.lands.flatMap(x => x.nb))].filter(x => !set.has(x)));
      if (wrong.length < 3) wrong = wrong.concat(shuffle(ACTIVE.filter(x => x.r === right.r && !set.has(x))));
      wrong = [...new Set(wrong)].slice(0, 3);
      return { kind, e, prompt: `Which of these countries ${e.kind === 'merge' ? 'was part of' : 'used to be part of'} ${the(e)}?`, correct: right.n, right, options: shuffle([opt(esc(right.n), true), ...wrong.map(w => opt(esc(w.n), false))]) };
    }
    // when
    const o = the(e), verb = e.kind === 'split' ? `did ${o} break up` : e.kind === 'merge' ? `did ${o} end` : e.kind === 'part' ? `did ${o} become part of ${c.n}` : `did ${o} become ${e.kind === 'city' ? e.nowCity : c.n}`;
    return { kind, e, prompt: `In which year ${verb}?`, correct: String(e.to), options: tmYears(e.to).map(y => opt(String(y), y === e.to)) };
  }
  function tmCapitalQ(e) {
    const c = e.lands[0], caps = TM_DATA.filter(x => x.kind === 'capital' && x !== e), opt = (html, right) => ({ html, right });
    const kind = pick(e.noWhen ? ['capnow', 'capthen'] : ['capnow', 'capthen', 'when']);
    if (kind === 'capnow') {
      const wrong = shuffle([...new Set(caps.map(x => x.nowCity).concat(caps.map(x => x.old)))].filter(n => n !== e.nowCity && n !== e.old)).slice(0, 3);
      return { kind, e, prompt: e.noWhen ? `${c.n}’s capital used to be ${e.old}. Which city is the capital now?` : `In ${e.to - 1}, the capital of ${c.n} was ${e.old}. Which city became the capital in ${e.to}?`,
        correct: e.nowCity, options: shuffle([opt(esc(e.nowCity), true), ...wrong.map(w => opt(esc(w), false))]) };
    }
    if (kind === 'capthen') {
      const wrong = shuffle([...new Set(caps.map(x => x.old).concat(caps.map(x => x.nowCity)))].filter(n => n !== e.old && n !== e.nowCity)).slice(0, 3);
      return { kind, e, prompt: `Before ${e.nowCity}, which city was the capital of ${c.n}?`, correct: e.old, options: shuffle([opt(esc(e.old), true), ...wrong.map(w => opt(esc(w), false))]) };
    }
    return { kind: 'when', e, prompt: `In which year did ${c.n} move its capital from ${e.old} to ${e.nowCity}?`, correct: String(e.to), options: tmYears(e.to).map(y => opt(String(y), y === e.to)) };
  }
  function startTime(era) {
    const pool = era === 'mixed' ? TM_DATA : TM_DATA.filter(x => x.era === era);
    const picks = shuffle(pool).slice(0, Math.min(TM_LEN, pool.length));
    while (picks.length < TM_LEN) picks.push(pick(pool));
    tm = { era, qs: picks.map(tmQuestion), i: 0, right: 0, year: 2026, start: Date.now(), log: [] };
    $('#tmHome').hidden = true; $('#tmPlay').hidden = false;
    $('#tmEra').textContent = TM_ERAS.find(e => e.id === era).name;
    tmAsk();
  }
  function tmSetYear(y) {
    const el = $('#tmYear'), from = tm.year, t0 = performance.now(), dur = Math.min(900, 250 + Math.abs(from - y) * 6);
    tm.year = y;
    const step = t => { if (!tm) return; const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (y - from) * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function tmAsk() {
    const q = tm.qs[tm.i], e = q.e;
    $('#tmCount').textContent = `Question ${tm.i + 1} of ${tm.qs.length}`;
    $('#tmBar').style.width = `${tm.i / tm.qs.length * 100}%`;
    if (q.kind === 'when') $('#tmYear').textContent = '????'; else tmSetYear(q.kind === 'map' ? q.year : e.to);
    const box = $('#tmQ');
    box.innerHTML = `<div class="mini"><p class="mini-q">${esc(q.prompt)}</p><div class="mini-opts">${q.options.map((o, i) => `<button class="mini-opt" data-i="${i}">${o.html}</button>`).join('')}</div></div>`;
    $('#tmFact').hidden = true;
    const slot = $('#tmMapSlot');
    slot.hidden = q.kind !== 'map';
    if (q.kind === 'map') {
      MapView.load().then(() => {
        if (!tm || tm.qs[tm.i] !== q) return;
        MapView.prepare(slot, { onClick: null });
        MapView.clearMarks(); MapView.clearFx();
        e.lands.forEach(c => MapView.mark(c, 'target'));
        requestAnimationFrame(() => MapView.zoomToBounds(tmBounds(e.lands), 6, 0.8));
      });
    }
    let done = false;
    $('.mini-opts', box).onclick = ev => {
      const b = ev.target.closest('.mini-opt'); if (!b || done) return;
      done = true;
      const o = q.options[+b.dataset.i];
      $$('.mini-opt', box).forEach((el, i) => { el.disabled = true; if (q.options[i].right) el.classList.add('right'); });
      if (!o.right) b.classList.add('wrong');
      Sound.play(o.right ? 'good' : 'bad');
      Stats.answer('timemachine', o.right);
      if (o.right) tm.right++;
      tm.log.push([q, o.right]);
      tmFact(q, o.right);
    };
  }
  function tmFact(q, ok) {
    const e = q.e;
    tmSetYear(e.to);
    const flags = (e.kind === 'city' || e.kind === 'capital') ? [e.lands[0]] : e.lands.slice(0, 8);
    const label = (e.kind === 'city' || e.kind === 'capital') ? `${esc(e.old)} → <b>${esc(e.nowCity)}</b>` : e.kind === 'split' ? `${esc(e.old)} → <b>${e.lands.length} countries</b>` : e.kind === 'merge' ? `${esc(e.old)} = <b>${e.lands.map(c => esc(c.n)).join(' + ')}</b>` : `${esc(e.old)} → <b>${esc(e.lands[0].n)}</b>`;
    $('#tmFact').innerHTML = `<p class="tm-verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ Correct!' : `✗ It was <b>${esc(q.correct)}</b>.`}</p>
      <div class="tm-card"><div class="tm-flags">${flags.map(c => `<img src="${flagUrl(c)}" alt="${esc(c.n)}" title="${esc(c.n)}">`).join('')}${e.lands.length > flags.length ? `<span>+${e.lands.length - flags.length}</span>` : ''}</div>
      <p class="tm-what">${label}</p><p class="tm-when">${e.kind === 'capital' ? `${esc(e.lands[0].n)} moved its capital${e.noWhen ? '' : ` in ${e.to}`}` : e.kind === 'city' ? `Renamed${e.noWhen ? '' : ` in ${e.to}`}` : e.from < 1500 ? `Until ${e.to}` : `${e.from} – ${e.to}`}</p>
      <p class="tm-story">${esc(e.fact)}</p>${e.kind === 'split' ? `<p class="tm-now">Today: ${e.lands.map(c => esc(c.n)).join(', ')}</p>` : ''}</div>
      <button class="btn primary" id="tmNext">${tm.i + 1 < tm.qs.length ? 'Next →' : 'See results →'}</button>`;
    $('#tmFact').hidden = false;
    if (q.kind !== 'map' && e.kind !== 'city' && e.kind !== 'part' && e.lands.length > 1) {
      // show where it was on the map for splits and merges too
      const slot = $('#tmMapSlot'); slot.hidden = false;
      MapView.load().then(() => { if (!tm || tm.qs[tm.i] !== q) return; MapView.prepare(slot, { onClick: null }); MapView.clearMarks(); MapView.clearFx(); e.lands.forEach(c => MapView.mark(c, 'target')); requestAnimationFrame(() => MapView.zoomToBounds(tmBounds(e.lands), 6, 0.8)); });
    }
    $('#tmNext').onclick = () => { tm.i++; if (tm.i < tm.qs.length) tmAsk(); else tmEnd(); };
    $('#tmNext').focus({ preventScroll: true });
    $('#tmFact').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function tmEnd() {
    const t = tm, secs = Math.round((Date.now() - t.start) / 1000), stars = tmStars(t.right);
    const best = store.get('tm:best', {}), prev = best[t.era] || 0, isBest = t.right > prev;
    if (isBest) { best[t.era] = t.right; store.set('tm:best', best); }
    Events.set('tmFull', TM_ERAS.filter(e => e.id !== 'mixed' && tmStars(best[e.id] || 0) === 3).length);
    Stats.game('timemachine', secs); Events.addMode('timemachine');
    Sound.play('done'); if (stars === 3) Confetti.burst(80);
    XP.add(6 + t.right * 2);
    $('#rMode').textContent = 'Time Machine';
    $('#rTitle').textContent = stars === 3 ? 'A true historian!' : stars === 2 ? 'Nice time travelling!' : stars === 1 ? 'Not bad — the past is tricky.' : 'History is hard — try again!';
    $('#rBadges').innerHTML = `<span class="r-badge">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>` + (isBest && prev ? '<span class="r-badge">New best</span>' : '');
    $('#rStats').innerHTML = [[`${t.right}/${t.qs.length}`, 'correct'], [stars, stars === 1 ? 'star' : 'stars'], [TM_ERAS.find(e => e.id === t.era).name, 'era'], [fmtDur(secs), 'time']]
      .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'What you learned';
    const seen = new Set();
    $('#rMistakes').innerHTML = t.log.filter(([q]) => !seen.has(q.e) && seen.add(q.e)).map(([q, ok]) => `<li><img src="${flagUrl(q.e.lands[0])}" alt="" style="width:30px;height:22px;border-radius:3px;object-fit:cover"><div><b>${ok ? '✓' : '✗'} ${esc(q.e.old)} → ${esc(q.e.kind === 'split' ? `${q.e.lands.length} countries` : q.e.kind === 'merge' ? q.e.lands.map(c => c.n).join(' + ') : tmNow(q.e))}</b><span>${esc(q.e.fact)}</span></div></li>`).join('');
    setResultButtons({ again: ['Same era again', () => { showScreen('timemachine'); startTime(t.era); }], next: ['Pick another era', showTimeHome] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
    tm = null;
  }
  $('#tmQuit').onclick = () => { if (tm) { tm = null; showTimeHome(); } else goHome(); };
  document.addEventListener('keydown', ev => {
    if (!tm || !$('#timemachine').classList.contains('active')) return;
    if (!$('#tmFact').hidden && ev.key === 'Enter') { ev.preventDefault(); $('#tmNext').click(); return; }
    const n = +ev.key; if (n >= 1 && n <= 4 && $('#tmFact').hidden) { const b = $$('#tmQ .mini-opt')[n - 1]; if (b) b.click(); }
  });

  // =====================================================================
  // World Run — a roguelike: 12 stages, hearts, coins, shops, bosses
  // =====================================================================
  const WR_STAGES = 12, WR_BOSS = [4, 8, 12], WR_SHOP_AFTER = [3, 6, 9];
  const WR_PERKS = [
    ['heart', '❤️', 'Tough traveller', 'Start every run with 4 hearts instead of 3', 15],
    ['coins', '🪙', 'Coin magnet', 'Earn 50% more coins', 10],
    ['hint', '💡', 'Packed a map', 'Start every run with a free hint', 8],
    ['shield', '🛡️', 'Travel insurance', 'Start every run with a shield', 12],
    ['revive', '🔁', 'Second wind', 'Once per run, come back with 1 heart when you hit zero', 25]
  ];
  const WR_SHOP = [
    ['heart', '❤️', 'Extra heart', 'Patch yourself up', 25],
    ['hint', '💡', 'Hint', 'Removes two wrong answers', 12],
    ['shield', '🛡️', 'Shield', 'Blocks the next wrong answer', 18],
    ['skip', '⏭️', 'Skip ticket', 'Skip a question without losing a heart', 15]
  ];
  const WR_EVENTS = [
    ['tailwind', '🌬️', 'Tailwind!', 'A strong tailwind gets you there early. The airline pays you back.', r => { r.coins += 15; return '+15 coins'; }],
    ['lucky', '🍀', 'Lucky find', 'You find a forgotten travel kit under your seat.', r => { r.shield++; return '+1 shield'; }],
    ['market', '🧭', 'Local guide', 'A friendly guide shares some tips.', r => { r.hint++; return '+1 hint'; }],
    ['storm', '⛈️', 'Storm ahead', 'Turbulence! The next stage is harder.', r => { r.storm = true; return 'Next stage on hard'; }],
    ['luggage', '🧳', 'Lost luggage', 'The airline lost your bag…', r => { const lost = Math.min(r.coins, 12); r.coins -= lost; return lost ? `−${lost} coins` : 'Luckily you had nothing to lose'; }],
    ['pickpocket', '🫳', 'Pickpocket', 'Someone helped themselves to your pockets.', r => { if (r.hint) { r.hint--; return '−1 hint'; } const lost = Math.min(r.coins, 8); r.coins -= lost; return lost ? `−${lost} coins` : 'Nothing to take!'; }]
  ];
  const wrPerks = () => store.get('runPerks', { stars: 0, owned: [] });
  const wrHas = k => wrPerks().owned.includes(k);
  let wr = null;
  function showRunHome() {
    stopTimers(); game = null; wr = null;
    showScreen('worldrun');
    const p = wrPerks(), best = store.get('best:worldrun', 0);
    $('#wrTop').hidden = true;
    $('#wrBox').innerHTML = `<div class="wr-home">
      <p class="wr-lead">Travel through <b>12 stages</b> of questions. A wrong answer costs a heart — lose them all and the run is over. Bosses wait at stages 4, 8 and 12 (beat one to heal a heart), and there’s a shop every three stages.</p>
      <div class="wr-starsline"><span>⭐ <b>${p.stars}</b> stars to spend</span><span class="muted">${best ? `Best run: stage ${Math.min(best, 12)}${best > 12 ? ' — cleared!' : ''}` : 'Earn stars by clearing stages'}</span></div>
      <h3 class="wr-h">Perks <small class="muted">— permanent, for every run</small></h3>
      <div class="wr-shop">${WR_PERKS.map(([k, ic, name, desc, cost]) => {
        const own = p.owned.includes(k);
        return `<button class="wr-item ${own ? 'owned' : ''}" data-perk="${k}" ${own || p.stars < cost ? 'disabled' : ''}><span class="wr-ic">${ic}</span><b>${name}</b><small>${desc}</small><em>${own ? '✓ Owned' : `⭐ ${cost}`}</em></button>`;
      }).join('')}</div>
      <button class="btn primary wr-start" id="wrStart">Start a run</button></div>`;
    $$('[data-perk]', $('#wrBox')).forEach(b => b.onclick = () => {
      const k = b.dataset.perk, perk = WR_PERKS.find(x => x[0] === k), q = wrPerks();
      if (q.owned.includes(k) || q.stars < perk[4]) return;
      q.stars -= perk[4]; q.owned.push(k); store.set('runPerks', q);
      Sound.play('streak'); toast(`${perk[1]} ${perk[2]} unlocked!`);
      showRunHome();
    });
    $('#wrStart').onclick = startRun;
  }
  function startRun() {
    wr = { stage: 0, hearts: wrHas('heart') ? 4 : 3, maxHearts: wrHas('heart') ? 4 : 3, coins: 0, hint: wrHas('hint') ? 1 : 0, shield: wrHas('shield') ? 1 : 0, skip: 0,
      revive: wrHas('revive'), used: [], right: 0, wrong: 0, bosses: 0, start: Date.now(), log: [], storm: false };
    $('#wrTop').hidden = false;
    wrNextStage();
  }
  function wrHud() {
    $('#wrTrack').innerHTML = Array.from({ length: WR_STAGES }, (_, i) => {
      const n = i + 1, cls = n <= wr.stage - (wr.inStage ? 1 : 0) ? 'done' : n === wr.stage ? 'now' : '';
      return `<i class="${cls} ${WR_BOSS.includes(n) ? 'boss' : ''}" title="Stage ${n}${WR_BOSS.includes(n) ? ' — boss' : ''}">${WR_BOSS.includes(n) ? '💀' : n}</i>`;
    }).join('');
    $('#wrHearts').innerHTML = '❤️'.repeat(Math.max(0, wr.hearts)) + '<span class="wr-empty">♡</span>'.repeat(Math.max(0, wr.maxHearts - wr.hearts));
    $('#wrCoins').textContent = wr.coins;
    $('#wrItems').innerHTML = [['hint', '💡'], ['shield', '🛡️'], ['skip', '⏭️']].map(([k, ic]) => `<span class="${wr[k] ? '' : 'none'}" title="${k}">${ic} ${wr[k]}</span>`).join('');
  }
  function wrPickCountry(stage) {
    const pool = regionPool().filter(c => !wr.used.includes(c));
    const byPop = pool.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0));
    const cut = stage <= 4 ? 50 : stage <= 8 ? 110 : byPop.length;
    const c = pick(byPop.slice(0, Math.max(8, cut)));
    wr.used.push(c);
    return c;
  }
  function wrNextStage() {
    if (wr.stage >= WR_STAGES) return wrEnd(true);
    // the shop comes after stages 3, 6 and 9; a random event before some stages
    if (WR_SHOP_AFTER.includes(wr.stage) && !wr.shopped) { wr.shopped = true; return wrShop(); }
    wr.shopped = false;
    if (wr.stage > 0 && !wr.evented && Math.random() < 0.4) { wr.evented = true; return wrEvent(); }
    wr.evented = false;
    wr.stage++; wr.inStage = true;
    const boss = WR_BOSS.includes(wr.stage);
    const diff = boss || wr.storm ? 'hard' : wr.stage <= 4 ? 'easy' : wr.stage <= 8 ? 'normal' : 'hard';
    const stormed = wr.storm; wr.storm = false;
    const n = boss ? 5 : 3;
    const qs = [];
    if (boss) {
      for (let i = 0; i < n; i++) { const c = wrPickCountry(12); qs.push(miniQ(c, null, 'hard', ['capital', 'currency', 'language', 'neighbour', 'flag'])); }
    } else {
      const c = wrPickCountry(wr.stage);
      const types = shuffle(Object.keys(MINI_TYPES).filter(t => MINI_TYPES[t](c)));
      for (let i = 0; i < n; i++) qs.push(miniQ(c, types[i % types.length], diff));
    }
    wr.qs = qs; wr.qi = 0; wr.stageWrong = 0; wr.boss = boss;
    wrHud();
    const c = qs[0].c;
    $('#wrBox').innerHTML = `<div class="wr-intro ${boss ? 'boss' : ''}">
      <p class="eyebrow">Stage ${wr.stage} of ${WR_STAGES}${stormed ? ' · ⛈️ stormy' : ''}</p>
      ${boss ? `<div class="wr-bossic">💀</div><h2>Boss stage!</h2><p>Five hard questions from all over the world. Survive them for a big coin bonus.</p>`
        : `<img class="wr-flag" src="${flagUrl(c)}" alt=""><h2>Next stop: ${esc(c.n)}</h2><p>Three questions about ${esc(c.n)}. ${diff === 'hard' ? 'These ones are tough.' : ''}</p>`}
      <button class="btn primary" id="wrGo">${boss ? 'Fight!' : 'Land'}</button></div>`;
    $('#wrGo').onclick = wrAsk;
  }
  function wrAsk() {
    const q = wr.qs[wr.qi];
    const box = $('#wrBox');
    box.innerHTML = `<div class="wr-q"></div><div class="wr-use">
      <button class="btn ghost small" id="wrUseHint" ${wr.hint ? '' : 'disabled'}>💡 Use hint (${wr.hint})</button>
      <button class="btn ghost small" id="wrUseSkip" ${wr.skip ? '' : 'disabled'}>⏭️ Skip (${wr.skip})</button>
      ${wr.shield ? `<span class="wr-shielded">🛡️ Shield ready</span>` : ''}</div>`;
    const title = `${wr.boss ? '💀 Boss · ' : ''}Question ${wr.qi + 1} of ${wr.qs.length}`;
    let answered = false;
    miniRender($('.wr-q', box), q, ok => wrAnswered(ok, q), { title, mode: 'worldrun', delay: 1000 });
    $('.wr-q .mini-opts', box).addEventListener('click', () => { answered = true; $('#wrUseHint').disabled = true; $('#wrUseSkip').disabled = true; }, true);
    $('#wrUseHint').onclick = () => {
      if (!wr.hint || answered) return;
      wr.hint--; wrHud();
      const wrongs = shuffle($$('.mini-opt', box).filter((b, i) => !q.options[i].right && !b.disabled)).slice(0, 2);
      wrongs.forEach(b => { b.disabled = true; b.classList.add('gone'); });
      $('#wrUseHint').disabled = true; $('#wrUseHint').textContent = `💡 Used`;
    };
    $('#wrUseSkip').onclick = () => {
      if (!wr.skip || answered) return;
      answered = true; wr.skip--; wr.log.push([q, 'skip']);
      wrMoveOn();
    };
  }
  function wrAnswered(ok, q) {
    if (ok) { wr.right++; wr.log.push([q, 'right']); }
    else {
      wr.wrong++; wr.stageWrong++; wr.log.push([q, 'wrong']);
      if (wr.shield) { wr.shield--; toast('🛡️ Your shield blocked that one!'); }
      else {
        wr.hearts--;
        $('#wrHearts').classList.remove('hit'); void $('#wrHearts').offsetWidth; $('#wrHearts').classList.add('hit');
      }
      if (wr.hearts <= 0 && wr.revive) { wr.revive = false; wr.hearts = 1; toast('🔁 Second wind! You’re back with one heart.'); }
    }
    wrHud();
    if (wr.hearts <= 0) return wrEnd(false);
    wrMoveOn();
  }
  function wrMoveOn() {
    wr.qi++;
    if (wr.qi < wr.qs.length) return wrAsk();
    // stage cleared
    wr.inStage = false;
    const mult = wrHas('coins') ? 1.5 : 1, perfect = wr.stageWrong === 0;
    const earned = Math.round(((wr.boss ? 30 : 10) + (perfect ? 5 : 0) + wr.stage) * mult);
    wr.coins += earned;
    let healed = false;
    if (wr.boss) { wr.bosses++; Events.inc('runBosses'); if (wr.hearts < wr.maxHearts) { wr.hearts++; healed = true; } }
    Sound.play(wr.boss ? 'streak' : 'soft');
    if (wr.boss) Confetti.burst(60);
    wrHud();
    if (wr.stage >= WR_STAGES) return wrEnd(true);
    $('#wrBox').innerHTML = `<div class="wr-intro"><p class="eyebrow">Stage ${wr.stage} cleared</p>
      <h2>${wr.boss ? 'Boss defeated! 💀' : perfect ? 'Flawless! ✨' : 'Made it!'}</h2>
      <p class="wr-earn">+${earned} 🪙${perfect ? ' <small>(includes a +5 perfect bonus)</small>' : ''}</p>${healed ? '<p>❤️ Beating the boss healed one heart.</p>' : ''}
      <button class="btn primary" id="wrGo">Onwards →</button></div>`;
    $('#wrGo').onclick = wrNextStage;
  }
  function wrEvent() {
    const ev = pick(WR_EVENTS), result = ev[4](wr);
    wrHud();
    const good = ['tailwind', 'lucky', 'market'].includes(ev[0]);
    Sound.play(good ? 'good' : 'bad');
    $('#wrBox').innerHTML = `<div class="wr-intro wr-event ${good ? 'good' : 'bad'}"><p class="eyebrow">Random event</p>
      <div class="wr-bossic">${ev[1]}</div><h2>${ev[2]}</h2><p>${ev[3]}</p><p class="wr-earn">${result}</p>
      <button class="btn primary" id="wrGo">Continue</button></div>`;
    $('#wrGo').onclick = wrNextStage;
  }
  function wrShop() {
    wrHud();
    const draw = () => {
      $('#wrBox').innerHTML = `<div class="wr-intro"><p class="eyebrow">Airport shop</p><h2>Spend your coins</h2><p>You have <b>${wr.coins} 🪙</b>.</p>
        <div class="wr-shop">${WR_SHOP.map(([k, ic, name, desc, cost]) => {
          const full = k === 'heart' && wr.hearts >= wr.maxHearts + 1;
          return `<button class="wr-item" data-buy="${k}" ${wr.coins < cost || full ? 'disabled' : ''}><span class="wr-ic">${ic}</span><b>${name}</b><small>${full ? 'You’re at full health' : desc}</small><em>🪙 ${cost}</em></button>`;
        }).join('')}</div>
        <button class="btn primary" id="wrGo">Leave the shop →</button></div>`;
      $$('[data-buy]', $('#wrBox')).forEach(b => b.onclick = () => {
        const it = WR_SHOP.find(x => x[0] === b.dataset.buy);
        if (wr.coins < it[4]) return;
        wr.coins -= it[4];
        if (it[0] === 'heart') { wr.hearts++; if (wr.hearts > wr.maxHearts) wr.maxHearts = wr.hearts; } else wr[it[0]]++;
        Sound.play('soft'); wrHud(); draw();
      });
      $('#wrGo').onclick = wrNextStage;
    };
    draw();
  }
  function wrEnd(won) {
    const r = wr, secs = Math.round((Date.now() - r.start) / 1000);
    const cleared = won ? WR_STAGES : r.stage - 1;
    const stars = cleared + (won ? 5 : 0) + r.bosses * 2;
    const p = wrPerks(); p.stars += stars; store.set('runPerks', p);
    const best = store.get('best:worldrun', 0), score = won ? WR_STAGES + 1 : r.stage, isBest = score > best;
    if (isBest) store.set('best:worldrun', score);
    Stats.game('worldrun', secs); Events.addMode('worldrun'); if (won) Events.inc('runWins');
    Sound.play(won ? 'done' : 'bad'); if (won) Confetti.burst(120);
    XP.add(8 + cleared * 3 + r.bosses * 5);
    $('#wrTop').hidden = true;
    $('#rMode').textContent = 'World Run';
    $('#rTitle').textContent = won ? 'You conquered the World Run! 🌍' : `Out of hearts on stage ${r.stage}${WR_BOSS.includes(r.stage) ? ' — the boss got you' : ''}.`;
    $('#rBadges').innerHTML = (isBest && best ? '<span class="r-badge">New best run</span>' : '') + `<span class="r-badge">+${stars} ⭐ for perks</span>`;
    $('#rStats').innerHTML = [[`${cleared}/${WR_STAGES}`, 'stages'], [r.bosses, r.bosses === 1 ? 'boss beaten' : 'bosses beaten'], [r.coins, 'coins left'], [fmtDur(secs), 'time']]
      .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    const miss = r.log.filter(x => x[1] === 'wrong');
    $('#mistakesTitle').textContent = miss.length ? 'Questions you missed' : 'No mistakes!';
    $('#rMistakes').innerHTML = miss.map(([q]) => `<li><img src="${flagUrl(q.c)}" alt="" style="width:30px;height:22px;border-radius:3px;object-fit:cover"><div><b>${esc(q.prompt)}</b><span>${esc(q.correct)}</span></div></li>`).join('');
    setResultButtons({ again: ['New run', showRunHome] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    Achievements.check(); Unlocks.check();
  }
  $('#wrQuit').onclick = () => { wr = null; goHome(); };

  // =====================================================================
  // Country Cards — collect them, battle with them (Top Trumps)
  // =====================================================================
  const TC_STATS = [
    ['pop', 'People', c => c.pop, v => fmtPop(v)],
    ['area', 'Size', c => c.area, v => fmtArea(v)],
    ['nb', 'Neighbours', c => c.nb.length, v => String(v)],
    ['north', 'Furthest north', c => c.cap[1], v => latTxt(v)],
    ['dens', 'Crowded', c => c.pop / c.area, v => `${Math.round(v).toLocaleString('en-US')}/km²`]
  ];
  const TC_RARITY = [['legendary', 'Legendary', 1e5], ['epic', 'Epic', 1e6], ['rare', 'Rare', 1e7], ['common', 'Common', Infinity]];
  const tcRarity = c => TC_RARITY.find(r => c.pop < r[2]);
  const tcAll = () => ACTIVE.filter(c => c.pop && c.area && c.cap);
  const tcOwned = () => { const set = new Set(store.get('cards', [])); return tcAll().filter(c => set.has(c.a2) || stamped(c)); };
  const tcGive = cs => { const set = new Set(store.get('cards', [])); cs.forEach(c => set.add(c.a2)); store.set('cards', [...set]); Events.max('cardCount', tcOwned().length); };
  let tc = null, tcFilter = 'all';
  function tcCard(c, opts = {}) {
    if (opts.back) return `<div class="tc back"><div class="tc-backlogo"><svg viewBox="0 0 24 24">${ICONS.trumps}</svg><span>Wayfinder</span></div></div>`;
    const r = tcRarity(c);
    return `<div class="tc rar-${r[0]} ${opts.small ? 'small' : ''}">
      <div class="tc-top"><span class="tc-rar">${r[1]}</span><span>${esc(c.r)}</span></div>
      <img class="tc-flag" src="${flagUrl(c)}" alt=""><b class="tc-name">${esc(c.n)}</b>
      ${opts.small ? '' : `<ul class="tc-stats">${TC_STATS.map(([k, label, get, fmt]) => `<li class="${opts.pick ? 'pickable' : ''} ${opts.hl === k ? 'hl' : ''} ${opts.win && opts.hl === k ? opts.win : ''}" data-stat="${k}"><span>${label}</span><b>${esc(fmt(get(c)))}</b></li>`).join('')}</ul>`}
    </div>`;
  }
  function showCards() {
    stopTimers(); game = null; tc = null;
    let owned = tcOwned();
    if (!store.get('cards', []).length && owned.length < 8) {
      const pool = shuffle(tcAll().filter(c => !owned.includes(c)));
      const take = (rar, n) => pool.filter(c => tcRarity(c)[0] === rar).slice(0, n);
      const pack = [...take('common', 5), ...take('rare', 2), ...take('epic', 1)];
      tcGive(pack);
      owned = tcOwned();
      setTimeout(() => toast(`Your starter pack: ${pack.length} cards! Win battles or master countries to collect more.`), 300);
    }
    $('#tcBattle').hidden = true; $('#tcCollection').hidden = false;
    const all = tcAll();
    $('#tcTitle').textContent = `${owned.length} of ${all.length} cards`;
    const counts = Object.fromEntries(TC_RARITY.map(r => [r[0], owned.filter(c => tcRarity(c)[0] === r[0]).length]));
    $('#tcFilters').innerHTML = [['all', 'All'], ...TC_RARITY.map(r => [r[0], r[1]])].map(([k, l]) => `<button class="chip ${tcFilter === k ? 'on' : ''}" data-tcf="${k}">${l} <small>${k === 'all' ? owned.length : counts[k]}</small></button>`).join('');
    const shown = owned.filter(c => tcFilter === 'all' || tcRarity(c)[0] === tcFilter).sort((a, b) => TC_RARITY.findIndex(r => r === tcRarity(a)) - TC_RARITY.findIndex(r => r === tcRarity(b)) || a.n.localeCompare(b.n));
    $('#tcGrid').innerHTML = shown.map(c => `<button class="tc-cell" data-tc="${c.a2}">${tcCard(c, { small: true })}</button>`).join('') || '<p class="muted">No cards of this kind yet.</p>';
    $('#tcHint').textContent = `${all.length - owned.length} still to find. Win battles to take cards from the computer — or master a country (3 right in a row) to get its card.`;
    $('#tcStart').disabled = owned.length < 3;
    showScreen('trumps');
  }
  $('#tcFilters').addEventListener('click', e => { const b = e.target.closest('[data-tcf]'); if (b) { tcFilter = b.dataset.tcf; showCards(); } });
  $('#tcGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-tc]'); if (!b) return;
    const c = BY_A2.get(b.dataset.tc);
    $('#tcZoom').innerHTML = tcCard(c); $('#tcZoomWrap').hidden = false;
  });
  $('#tcZoomWrap').addEventListener('click', () => { $('#tcZoomWrap').hidden = true; });
  $('#tcBack').onclick = () => { if (tc && !tc.over) { tc = null; showCards(); } else goHome(); };
  $('#tcStart').onclick = () => startCardBattle();
  // Percentile of a stat, so the bot knows which of its numbers are strong
  let tcRank = null;
  function tcPct(k, v) {
    if (!tcRank) { tcRank = {}; TC_STATS.forEach(([key, , get]) => { tcRank[key] = tcAll().map(get).sort((a, b) => a - b); }); }
    const arr = tcRank[k]; let lo = 0; while (lo < arr.length && arr[lo] < v) lo++;
    return lo / arr.length;
  }
  function startCardBattle() {
    const owned = tcOwned(), n = Math.min(10, owned.length);
    const mine = shuffle(owned).slice(0, n);
    const notMine = shuffle(tcAll().filter(c => !owned.includes(c))), rest = shuffle(tcAll().filter(c => !mine.includes(c)));
    const bot = [...notMine.slice(0, Math.ceil(n * .7)), ...rest.filter(c => !notMine.slice(0, Math.ceil(n * .7)).includes(c))].slice(0, n);
    tc = { you: mine, bot: shuffle(bot), botStart: bot.slice(), pot: [], lead: 'you', round: 0, over: false, start: Date.now(), won: 0, lost: 0 };
    $('#tcCollection').hidden = true; $('#tcBattle').hidden = false; $('.tc-vs').hidden = false;
    $('#tcTitle').textContent = 'Battle!';
    tcRound();
    showScreen('trumps');
  }
  function tcRound() {
    if (!tc.you.length || !tc.bot.length || tc.round >= 30) return tcEnd();
    tc.round++; tc.picked = null;
    tcDraw();
    if (tc.lead === 'bot') {
      $('#tcMsg').textContent = 'The computer is choosing a stat…';
      setTimeout(() => {
        if (!tc || tc.over) return;
        const c = tc.bot[0];
        const scored = TC_STATS.map(([k, , get]) => [k, tcPct(k, get(c)) + Math.random() * .12]).sort((a, b) => b[1] - a[1]);
        tcCompare(scored[0][0]);
      }, 1100);
    } else $('#tcMsg').textContent = 'Your lead — tap the stat you think beats the computer’s card.';
  }
  function tcDraw(reveal = false, win = '') {
    $('#tcYou').innerHTML = tcCard(tc.you[0], { pick: tc.lead === 'you' && !tc.picked, hl: tc.picked, win: win === 'you' ? 'win' : win === 'bot' ? 'lose' : win === 'tie' ? 'tie' : '' });
    $('#tcBot').innerHTML = reveal ? tcCard(tc.bot[0], { hl: tc.picked, win: win === 'bot' ? 'win' : win === 'you' ? 'lose' : win === 'tie' ? 'tie' : '' }) : tcCard(tc.bot[0], { back: true });
    $('#tcPiles').innerHTML = `<span>You: <b>${tc.you.length}</b></span><span>Round ${tc.round}</span><span>Computer: <b>${tc.bot.length}</b></span>${tc.pot.length ? `<span class="tc-pot">${tc.pot.length} in the pot</span>` : ''}`;
    $('#tcNext').hidden = true;
  }
  $('#tcYou').addEventListener('click', e => {
    const li = e.target.closest('li.pickable'); if (!li || !tc || tc.picked || tc.lead !== 'you') return;
    tcCompare(li.dataset.stat);
  });
  function tcCompare(k) {
    tc.picked = k;
    const get = TC_STATS.find(s2 => s2[0] === k)[2], a = tc.you[0], b = tc.bot[0], va = get(a), vb = get(b);
    const win = va > vb ? 'you' : vb > va ? 'bot' : 'tie';
    tcDraw(true, win);
    const label = TC_STATS.find(s2 => s2[0] === k)[1].toLowerCase();
    tc.you.shift(); tc.bot.shift();
    if (win === 'tie') { tc.pot.push(a, b); $('#tcMsg').innerHTML = `It’s a tie on ${label}! Both cards go in the pot.`; Sound.play('soft'); }
    else {
      const pile = win === 'you' ? tc.you : tc.bot;
      pile.push(a, b, ...tc.pot); tc.pot = [];
      tc.lead = win;
      if (win === 'you') tc.won++; else tc.lost++;
      $('#tcMsg').innerHTML = win === 'you' ? `✓ ${esc(a.n)} wins on ${label}! You take ${esc(b.n)}.` : `✗ ${esc(b.n)} wins on ${label}. The computer takes ${esc(a.n)}.`;
      Sound.play(win === 'you' ? 'good' : 'bad');
    }
    $('#tcNext').hidden = false;
    $('#tcNext').textContent = !tc.you.length || !tc.bot.length ? 'See who won →' : 'Next round →';
  }
  $('#tcNext').onclick = () => { if (tc && !tc.over) tcRound(); };
  function tcEnd() {
    tc.over = true;
    const won = tc.you.length > tc.bot.length, secs = Math.round((Date.now() - tc.start) / 1000);
    Stats.game('trumps', secs); Events.addMode('trumps');
    $('#tcYou').innerHTML = ''; $('#tcBot').innerHTML = ''; $('#tcNext').hidden = true; $('.tc-vs').hidden = true;
    $('#tcPiles').innerHTML = `<span>You: <b>${tc.you.length}</b></span><span>Computer: <b>${tc.bot.length}</b></span>`;
    if (won) {
      Events.inc('cardWins'); Confetti.burst(); Sound.play('done');
      const owned = tcOwned(), prizes = shuffle(tc.botStart.filter(c => !owned.includes(c))).slice(0, 3);
      if (prizes.length) {
        $('#tcMsg').innerHTML = `<b>You won the battle!</b> Pick one of the computer’s cards to keep:`;
        $('#tcYou').innerHTML = `<div class="tc-prizes">${prizes.map(c => `<button class="tc-prize" data-prize="${c.a2}">${tcCard(c)}</button>`).join('')}</div>`;
      } else { $('#tcMsg').innerHTML = '<b>You won the battle!</b> You already own all of its cards — have some bonus XP.'; tcDone(true); }
    } else { $('#tcMsg').innerHTML = tc.you.length === tc.bot.length ? 'A draw!' : '<b>The computer won this time.</b> You keep all your cards — try again!'; tcDone(false); }
    XP.add(won ? 30 : 10);
    Achievements.check(); Unlocks.check();
  }
  function tcDone() {
    $('#tcNext').hidden = false; $('#tcNext').textContent = 'Back to my collection';
    $('#tcNext').onclick = () => { $('#tcNext').onclick = () => { if (tc && !tc.over) tcRound(); }; showCards(); };
  }
  $('#tcYou').addEventListener('click', e => {
    const b = e.target.closest('[data-prize]'); if (!b || !tc || !tc.over) return;
    const c = BY_A2.get(b.dataset.prize);
    tcGive([c]);
    toast(`${c.n} joins your collection!`);
    $('#tcYou').innerHTML = tcCard(c);
    $('#tcMsg').innerHTML = `<b>${esc(c.n)}</b> is yours.`;
    Achievements.check();
    tcDone(true);
  });

  // =====================================================================
  // World Conquest — you against three computer empires
  // =====================================================================
  const CW_BOTS = {
    rookie: { win: .45, aggr: .2, diff: 'easy', names: ['Baron Breadcrumb', 'Duchess Doodle', 'Sir Snooze'] },
    general: { win: .6, aggr: .38, diff: 'normal', names: ['General Gale', 'Admiral Anchor', 'Marshal Moss'] },
    emperor: { win: .74, aggr: .55, diff: 'hard', names: ['Empress Iron', 'The Grand Khan', 'Tsar Thunder'] }
  };
  let cw = null;
  function cwLinks(list) {
    const set = new Set(list), links = new Map(list.map(c => [c, new Set(c.nb.filter(n => set.has(n)))]));
    const dist = (a, b) => haversine(a.cap || a.ll && [a.ll[1], a.ll[0]], b.cap || b.ll && [b.ll[1], b.ll[0]]);
    const link = (a, b) => { links.get(a).add(b); links.get(b).add(a); };
    // islands get sea routes to their two nearest countries
    list.filter(c => links.get(c).size === 0 && c.cap).forEach(c => list.filter(x => x !== c && x.cap).sort((a, b) => dist(c, a) - dist(c, b)).slice(0, 2).forEach(x => link(c, x)));
    // join any separate groups to the biggest one, so every country can be reached
    for (let guard = 0; guard < 40; guard++) {
      const seen = new Set(), comps = [];
      list.forEach(c => { if (seen.has(c)) return; const comp = [], stack = [c]; seen.add(c); while (stack.length) { const x = stack.pop(); comp.push(x); links.get(x).forEach(y => { if (!seen.has(y)) { seen.add(y); stack.push(y); } }); } comps.push(comp); });
      if (comps.length < 2) break;
      comps.sort((a, b) => b.length - a.length);
      const main = comps[0].filter(c => c.cap), small = comps[comps.length - 1].filter(c => c.cap);
      let best = null;
      small.forEach(a => main.forEach(b => { const d = dist(a, b); if (!best || d < best[2]) best = [a, b, d]; }));
      if (!best) break;
      link(best[0], best[1]);
    }
    return links;
  }
  async function startConquest() {
    try { await MapView.load(); } catch (e) { toast('The map could not load.'); return; }
    stopTimers(); game = null;
    const o = settings.conquestOpts, B = CW_BOTS[o.bots] || CW_BOTS.general;
    const inRegion = c => o.map === 'World' ? true : o.map === 'Americas' ? (c.r === 'North America' || c.r === 'South America') : c.r === o.map;
    const list = ACTIVE.filter(c => inRegion(c) && onMap(c) && (c.cap || c.ll));
    const links = cwLinks(list);
    const owner = new Map();
    const landy = list.filter(c => c.nb.filter(n => list.includes(n)).length >= 2);   // start on solid ground, not a tiny island
    const starts = [pick(landy.length >= 4 ? landy : list.filter(c => links.get(c).size >= 2))];
    while (starts.length < 4) {
      const far = (landy.length >= 4 ? landy : list).filter(c => !starts.includes(c) && links.get(c).size >= 1).map(c => [c, Math.min(...starts.map(s2 => haversine(s2.cap || [0, 0], c.cap || [0, 0])))]).sort((a, b) => b[1] - a[1]);
      starts.push(pick(far.slice(0, 6))[0]);
    }
    starts.forEach((c, k) => owner.set(c, k));
    const extra = [...links.get(starts[0])].find(n => !owner.has(n));   // you start with a neighbour too
    if (extra) owner.set(extra, 0);
    cw = { o, B, list, links, owner, round: 1, phase: 'you', log: [], start: Date.now(), attacks: 0, wins: 0, defends: 0, held: 0,
      players: [{ name: 'You' }, ...shuffle(B.names).map(n => ({ name: n }))] };
    showScreen('conquest');
    MapView.prepare($('#cwMapSlot'), { onClick: cwClick, names: false });
    ACTIVE.filter(c => onMap(c) && !list.includes(c)).forEach(c => MapView.mark(c, 'cw-out'));
    if (o.map === 'World') MapView.resetView('All');
    else MapView.zoomToBounds(MapView.pointsBounds(list.filter(c => c.cap).map(c => c.cap), 40), 6, 0.95);   // capitals, so far-off territories don't stretch the view
    cwLog(`The war for ${o.map === 'World' ? 'the world' : o.map} begins! You start in <b>${esc(starts[0].n)}</b>${extra ? ` and ${esc(extra.n)}` : ''}. The others won’t attack you for the first two rounds.`);
    cwPaint();
    cwYourTurn();
  }
  const cwCount = k => [...cw.owner.values()].filter(v => v === k).length;
  const cwTargets = k => { const out = new Set(); cw.owner.forEach((v, c) => { if (v === k) cw.links.get(c).forEach(n => { if (cw.owner.get(n) !== k) out.add(n); }); }); return [...out]; };
  function cwPaint() {
    cw.list.forEach(c => { [0, 1, 2, 3].forEach(k => MapView.unmark(c, 'own-' + k)); MapView.unmark(c, 'attackable'); const v = cw.owner.get(c); if (v != null) MapView.mark(c, 'own-' + v); });
    if (cw.phase === 'you') cwTargets(0).forEach(c => MapView.mark(c, 'attackable'));
    $('#cwRound').textContent = `Round ${Math.min(cw.round, cw.o.rounds)} of ${cw.o.rounds}`;
    $('#cwTitle').textContent = `Your empire: ${cwCount(0)} ${cwCount(0) === 1 ? 'country' : 'countries'}`;
    const max = Math.max(1, ...cw.players.map((_, k) => cwCount(k)));
    $('#cwBoard').innerHTML = cw.players.map((p, k) => { const n = cwCount(k); return `<div class="cw-p ${n ? '' : 'out'}"><i class="cw-sw own-c${k}"></i><b>${esc(p.name)}</b>
      <span class="cw-bar"><i class="own-c${k}" style="width:${n / max * 100}%"></i></span><span class="cw-n">${n}</span></div>`; }).join('')
      + `<p class="muted cw-free">${cw.list.filter(c => !cw.owner.has(c)).length} countries still free</p>`;
  }
  function cwLog(html) {
    cw.log.unshift(html); cw.log = cw.log.slice(0, 7);
    $('#cwLog').innerHTML = cw.log.map(l => `<li>${l}</li>`).join('');
  }
  function cwYourTurn() {
    if (cwCheckEnd()) return;
    cw.phase = 'you';
    cwPaint();
    const t = cwTargets(0);
    if (!t.length) { cwLog('You have no one left to attack this round.'); return cwBots(); }
    $('#cwPanel').innerHTML = `<p class="cw-turn">⚔️ Your move</p><p class="muted">Tap a country with a dashed outline next to your empire to attack it. Answer right and it’s yours.</p>
      <button class="btn small ghost" id="cwSkip">Skip this turn</button>`;
    $('#cwSkip').onclick = () => { if (cw.phase === 'you') { cwLog('You held your positions.'); cwBots(); } };
  }
  function cwClick(c) {
    if (!cw || cw.phase !== 'you') return;
    if (!cwTargets(0).includes(c)) {
      const v = cw.owner.get(c);
      toast(v === 0 ? `${c.n} is already yours.` : cw.list.includes(c) ? `${c.n} isn’t next to your empire yet.` : `${c.n} isn’t part of this war.`);
      return;
    }
    cw.phase = 'attack';
    cwPaint(); MapView.mark(c, 'cw-hit');
    const def = cw.owner.get(c), who = def == null ? 'unclaimed' : `held by ${cw.players[def].name}`;
    miniRender($('#cwPanel'), miniQ(c, null, cw.B.diff), ok => {
      MapView.unmark(c, 'cw-hit');
      cw.attacks++;
      if (ok) { cw.owner.set(c, 0); cw.wins++; cwLog(`🏴 You captured <b>${esc(c.n)}</b>${def != null ? ` from ${esc(cw.players[def].name)}` : ''}!`); }
      else cwLog(`Your attack on <b>${esc(c.n)}</b> failed.`);
      cwPaint();
      cwBots();
    }, { title: `Attacking ${esc(c.n)} (${who})`, mode: 'conquest' });
  }
  async function cwBots() {
    cw.phase = 'bots';
    cwPaint();
    $('#cwPanel').innerHTML = '<p class="cw-turn">The other empires are moving…</p>';
    for (let k = 1; k <= 3; k++) {
      if (!cw || cw.phase === 'over') return;
      if (!cwCount(k)) continue;
      await new Promise(r => setTimeout(r, 650));
      if (!cw || !$('#conquest').classList.contains('active')) return;
      const t = cwTargets(k); if (!t.length) continue;
      const mine = cw.round <= 2 ? [] : t.filter(c => cw.owner.get(c) === 0), free = t.filter(c => !cw.owner.has(c));   // two quiet rounds to build up first
      const options = cw.round <= 2 ? t.filter(c => cw.owner.get(c) !== 0) : t;
      if (!options.length) continue;
      const target = mine.length && Math.random() < cw.B.aggr ? pick(mine) : free.length && Math.random() < .7 ? pick(free) : pick(options);
      const def = cw.owner.get(target);
      if (def === 0) { const held = await cwDefend(k, target); if (held) continue; cw.owner.set(target, k); cwPaint(); continue; }
      if (Math.random() < cw.B.win) { cw.owner.set(target, k); cwLog(`${esc(cw.players[k].name)} took <b>${esc(target.n)}</b>${def != null ? ` from ${esc(cw.players[def].name)}` : ''}.`); }
      else cwLog(`${esc(cw.players[k].name)} failed to take ${esc(target.n)}.`);
      cwPaint();
      MapView.pulse && MapView.pulse(target);
    }
    if (!cw || cw.phase === 'over') return;
    cw.round++;
    cwYourTurn();
  }
  function cwDefend(k, c) {
    return new Promise(resolve => {
      cw.phase = 'defend';
      MapView.mark(c, 'cw-hit');
      if (MapView.globe) MapView.zoomToBounds(MapView.unionBounds([c]), 3, 0.5);
      miniRender($('#cwPanel'), miniQ(c, null, cw.B.diff), ok => {
        MapView.unmark(c, 'cw-hit');
        cw.defends++;
        if (ok) { cw.held++; cwLog(`🛡️ You defended <b>${esc(c.n)}</b> against ${esc(cw.players[k].name)}!`); }
        else cwLog(`💥 ${esc(cw.players[k].name)} took <b>${esc(c.n)}</b> from you.`);
        cw.phase = 'bots';
        $('#cwPanel').innerHTML = '<p class="cw-turn">The other empires are moving…</p>';
        resolve(ok);
      }, { title: `🛡️ ${esc(cw.players[k].name)} is attacking your ${esc(c.n)}! Defend it:`, mode: 'conquest' });
    });
  }
  function cwCheckEnd() {
    const mine = cwCount(0);
    if (mine === cw.list.length) { Events.set('conquestAll', true); return cwEnd('domination'); }
    if (!mine) return cwEnd('defeated');
    if (cw.round > cw.o.rounds) return cwEnd('time');
    return false;
  }
  function cwEnd(how) {
    cw.phase = 'over';
    cwPaint();
    const ranks = cw.players.map((p, k) => ({ p, k, n: cwCount(k) })).sort((a, b) => b.n - a.n);
    const won = how === 'domination' || (how === 'time' && ranks[0].k === 0) || (how === 'time' && ranks[0].n === cwCount(0));
    const secs = Math.round((Date.now() - cw.start) / 1000);
    Stats.game('conquest', secs); Events.addMode('conquest');
    if (won) { Events.inc('conquestWins'); Confetti.burst(); Sound.play('done'); }
    $('#cwPanel').innerHTML = `<p class="cw-turn">${won ? '👑 Victory!' : how === 'defeated' ? '☠️ Your empire has fallen.' : 'The war is over.'}</p>`;
    const g = cw;
    setTimeout(() => {
      if (cw !== g) return;
      $('#rMode').textContent = `World Conquest · ${g.o.map === 'World' ? 'Whole world' : g.o.map}`;
      $('#rTitle').textContent = how === 'domination' ? 'Total domination!' : won ? 'You rule the map!' : how === 'defeated' ? 'Conquered…' : `You finished ${['1st', '2nd', '3rd', '4th'][ranks.findIndex(r => r.k === 0)]}.`;
      $('#rBadges').innerHTML = won ? '<span class="r-badge">Victory</span>' : '';
      $('#rStats').innerHTML = [[cwCount(0), 'countries'], [`${g.wins}/${g.attacks}`, 'attacks won'], [`${g.held}/${g.defends}`, 'defences held'], [fmtDur(secs), 'time']]
        .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
      $('#mistakesTitle').textContent = 'Final standings';
      $('#rMistakes').innerHTML = ranks.map((r, i) => `<li><i class="cw-sw own-c${r.k}"></i><div><b>${i + 1}. ${esc(r.p.name)}</b><span>${r.n} ${r.n === 1 ? 'country' : 'countries'}</span></div></li>`).join('');
      setResultButtons({ again: ['Play again', () => startConquest()] });
      $('#mistakesBtn').hidden = true;
      showScreen('results');
      XP.add(15 + cwCount(0) * 2 + (won ? 25 : 0));
      Achievements.check(); Unlocks.check();
    }, 1600);
    return true;
  }
  $('#cwQuit').onclick = () => { if (cw) cw.phase = 'over'; goHome(); };

  // =====================================================================
  // Catch the Thief — follow the clues around the world
  // =====================================================================
  const TH_THIEVES = ['The Velvet Fox', 'Dr. Smudge', 'The Gilded Gecko', 'Madame Mirage', 'Captain Crumb', 'The Silent Seagull', 'Lady Longitude', 'Baron von Bolt'];
  const TH_LOOT = ['the world’s oldest map', 'a golden compass', 'the Crown of Wayfinder', 'a jar of Atlantic fog', 'the last page of the atlas', 'a diamond-studded globe', 'the Meridian Medal', 'a talking parrot'];
  let th = null;
  const thHours = (a, b) => 2 + haversine(a.cap, b.cap) / 900;
  function thClues(t) {
    const L = (window.GEO_LANDMARKS || []).filter(l => l[2] === t.a2), clues = [];
    if (t.cur.length) { const cu = pick(t.cur); clues.push({ k: 'cur', icon: '💱', text: `They changed their money into the ${cu}.`, test: c => c.cur.includes(cu) }); }
    if (t.langs.length) { const lg = pick(t.langs); clues.push({ k: 'lang', icon: '🗣️', text: `They were practising their ${lg}.`, test: c => c.langs.includes(lg) }); }
    if (t.c) clues.push({ k: 'cap', icon: '🏨', text: `They booked a hotel in a capital starting with “${t.c[0]}”.`, test: c => !!c.c && c.c[0] === t.c[0] });
    const nb = t.nb.filter(isActive);
    if (nb.length) { const n = pick(nb); clues.push({ k: 'nb', icon: '🧭', text: `They said it shares a border with ${n.n}.`, test: c => c.nb.includes(n) }); }
    if (L.length) { const l = pick(L); clues.push({ k: 'lm', icon: '📸', text: `They wanted a photo of the ${l[0]}.`, test: c => c === t }); }
    clues.push({ k: 'reg', icon: '🌍', text: `Their ticket was for somewhere in ${t.r}.`, test: c => c.r === t.r });
    if (t.land) clues.push({ k: 'geo', icon: '⛰️', text: 'They grumbled that there’s no sea there.', test: c => c.land });
    else if (!t.nb.length) clues.push({ k: 'geo', icon: '⛴️', text: 'They took a boat — it’s an island nation.', test: c => !c.land && !c.nb.length });
    if (t.pop > 1e8) clues.push({ k: 'pop', icon: '👥', text: 'They said it’s a country of over 100 million people.', test: c => c.pop > 1e8 });
    else if (t.pop && t.pop < 1e6) clues.push({ k: 'pop', icon: '🏝️', text: 'They said it’s a tiny country — under a million people.', test: c => c.pop && c.pop < 1e6 });
    if (t.cap && t.cap[1] < 0) clues.push({ k: 'hemi', icon: '🧊', text: 'They packed for the Southern Hemisphere.', test: c => c.cap && c.cap[1] < 0 });
    else if (t.cap && t.cap[1] > 50) clues.push({ k: 'hemi', icon: '🧥', text: 'They packed a warm coat — it’s far north.', test: c => c.cap && c.cap[1] > 50 });
    // easy-ish clues last, so the first ones make you think
    const order = ['cur', 'lang', 'nb', 'lm', 'cap', 'geo', 'pop', 'hemi', 'reg'];
    return shuffle(clues).sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k) + (Math.random() - .5) * 3);
  }
  function startThief() {
    stopTimers(); game = null;
    const pool = ACTIVE.filter(c => c.cap && c.c && onMap(c));
    const route = [pick(pool)];
    while (route.length < 6) {
      const here = route[route.length - 1];
      const next = pool.filter(c => !route.includes(c) && haversine(here.cap, c.cap) > 900 && (route.length < 2 || c.r !== here.r || Math.random() < .35));
      route.push(pick(next.length ? next : pool.filter(c => !route.includes(c))));
    }
    let need = 0; for (let i = 1; i < route.length; i++) need += thHours(route[i - 1], route[i]);
    th = { route, i: 0, hours: Math.round(need * 1.5 + 10), total: 0, wrong: 0, asked: 0, thief: pick(TH_THIEVES), loot: pick(TH_LOOT), over: false, start: Date.now() };
    th.total = th.hours;
    showScreen('thief');
    $('#thCase').textContent = `${th.thief} stole ${th.loot}!`;
    thLeg();
    const mine = th;
    MapView.load().then(() => {
      if (th !== mine || !$('#thief').classList.contains('active')) return;
      MapView.prepare($('#thMapSlot'), { onClick: null });
      MapView.resetView('All');
      thMapUpdate();
    }).catch(() => {});
  }
  function thMapUpdate() {
    if (!MapView.ready || !th) return;
    MapView.clearMarks(); MapView.clearFx();
    th.route.slice(0, th.i + 1).forEach((c, k) => { MapView.mark(c, k === th.i ? 'target' : 'correct'); if (k) MapView.drawLine(th.route[k - 1].cap, c.cap, 'fx-link'); });
    (th.misses || []).forEach(m => MapView.drawLine(m.from.cap, m.to.cap, 'fx-miss'));
  }
  function thLeg() {
    const here = th.route[th.i], next = th.route[th.i + 1];
    $('#thHere').innerHTML = `<img src="${flagUrl(here)}" alt=""><div><small>You are in</small><b>${esc(here.n)}</b></div>`;
    thClock();
    if (!next) return;
    th.clues = thClues(next);
    th.shown = 3;
    // three decoys that each fail at least one of the clues you can see
    const visible = () => th.clues.slice(0, th.shown);
    const cands = shuffle(ACTIVE.filter(c => c !== next && c !== here && c.cap && !th.route.slice(0, th.i).includes(c)));
    const pool = [...cands.filter(c => c.r === next.r), ...cands.filter(c => c.r !== next.r)];   // look-alikes from the same region first
    const decoys = [];
    for (const c of pool) {
      if (decoys.length >= 3) break;
      if (!visible().every(cl => cl.test(c))) decoys.push(c);
    }
    th.options = shuffle([next, ...decoys]);
    th.tried = [];
    thDraw();
  }
  function thClock() {
    $('#thHours').textContent = `${Math.max(0, Math.round(th.hours))} h`;
    $('#thBar').style.width = `${Math.max(0, th.hours / th.total * 100)}%`;
    $('#thBar').classList.toggle('low', th.hours < th.total * .25);
    $('#thLegs').textContent = `Stop ${Math.min(th.i + 1, 5)} of 5`;
  }
  function thDraw(msg = '', cls = '') {
    $('#thClues').innerHTML = th.clues.slice(0, th.shown).map(cl => `<li><span>${cl.icon}</span>${esc(cl.text)}</li>`).join('');
    $('#thAsk').disabled = th.shown >= th.clues.length || th.over;
    $('#thAsk').textContent = th.shown >= th.clues.length ? 'No more witnesses' : 'Ask another witness (−3 h)';
    $('#thOpts').innerHTML = th.options.map(c => `<button class="th-opt ${th.tried.includes(c) ? 'tried' : ''}" data-a2="${c.a2}" ${th.tried.includes(c) || th.over ? 'disabled' : ''}>
      <img src="${flagUrl(c)}" alt=""><b>${esc(c.n)}</b><small>${Math.round(thHours(th.route[th.i], c))} h flight</small></button>`).join('');
    $('#thMsg').innerHTML = msg; $('#thMsg').className = 'th-msg ' + cls;
  }
  $('#thAsk').onclick = () => {
    if (!th || th.over || th.shown >= th.clues.length) return;
    th.shown++; th.asked++; th.hours -= 3; thClock(); thDraw('A witness remembers something else…');
    if (th.hours <= 0) thEnd(false);
  };
  $('#thOpts').addEventListener('click', e => {
    const b = e.target.closest('.th-opt'); if (!b || !th || th.over) return;
    const here = th.route[th.i], dest = BY_A2.get(b.dataset.a2), next = th.route[th.i + 1];
    const h = thHours(here, dest);
    th.hours -= h;
    if (dest === next) {
      th.i++;
      Sound.play('good');
      Progress.record(dest, !th.tried.length);
      Stats.answer('thief', !th.tried.length);
      if (MapView.ready) MapView.zoomToBounds(MapView.unionBounds([here, dest]), 4, 0.7);
      if (th.hours < 0) return thEnd(false);
      if (th.i === th.route.length - 1) { thMapUpdate(); thClock(); return thEnd(true); }
      thMapUpdate();
      thLeg();
      $('#thMsg').innerHTML = `✈️ You landed in <b>${esc(dest.n)}</b> — a witness saw ${esc(th.thief)} here! Where did they go next?`;
      $('#thMsg').className = 'th-msg good';
    } else {
      th.wrong++; th.tried.push(dest);
      (th.misses = th.misses || []).push({ from: here, to: dest });
      Sound.play('bad');
      Progress.record(next, false);
      thClock(); thMapUpdate();
      if (th.hours <= 0) return thEnd(false);
      thDraw(`No trace of ${esc(th.thief)} in <b>${esc(dest.n)}</b>. That trip cost ${Math.round(h)} hours — back to ${esc(here.n)}.`, 'bad');
    }
  });
  $('#thQuit').onclick = goHome;
  function thEnd(caught) {
    th.over = true;
    thDraw(caught ? `🚔 <b>Arrested!</b> ${esc(th.thief)} was hiding in ${esc(th.route[th.route.length - 1].n)} with ${esc(th.loot)}.`
      : `💨 Out of time — ${esc(th.thief)} got away from ${esc(th.route[th.i].n)}…`, caught ? 'good' : 'bad');
    $('#thOpts').innerHTML = ''; $('#thClues').innerHTML = '';
    const secs = Math.round((Date.now() - th.start) / 1000);
    Stats.game('thief', secs); Events.addMode('thief');
    if (caught) { Events.inc('thiefCaught'); Confetti.burst(); Sound.play('done'); }
    const g = th;
    setTimeout(() => {
      if (th !== g) return;
      $('#rMode').textContent = 'Catch the Thief';
      $('#rTitle').textContent = caught ? (g.wrong ? 'Case closed!' : 'Flawless detective work!') : 'The thief escaped…';
      $('#rBadges').innerHTML = caught && !g.wrong ? '<span class="r-badge">No wrong flights</span>' : '';
      $('#rStats').innerHTML = [[caught ? 'Caught' : 'Escaped', 'result'], [`${Math.max(0, Math.round(g.hours))} h`, 'time left'], [g.wrong, g.wrong === 1 ? 'wrong flight' : 'wrong flights'], [g.asked, 'extra witnesses']]
        .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
      $('#mistakesTitle').textContent = 'The route';
      $('#rMistakes').innerHTML = g.route.map((c, k) => `<li><img src="${flagUrl(c)}" alt="" style="width:30px;height:22px;border-radius:3px;object-fit:cover"><div><b>${k + 1}. ${esc(c.n)}</b><span>${k <= g.i ? (k ? 'tracked down' : 'the crime scene') : 'not reached'}</span></div></li>`).join('');
      setResultButtons({ again: ['New case', startThief] });
      $('#mistakesBtn').hidden = true;
      showScreen('results');
      XP.add(caught ? 40 - g.wrong * 4 : 10);
      Achievements.check(); Unlocks.check();
    }, 2400);
  }

  // =====================================================================
  // Pilot — fly a plane around the globe
  // =====================================================================
  const PL = { speed: 430, turn: 80, land: 100, sight: 700, legs: 5 };   // km per second, degrees per second, km
  let pl = null, plGeo = null;
  function plPrepareGeo() {
    if (plGeo || !window.WORLD_TOPO) return plGeo;
    const thin = (ring, tol) => { const out = [ring[0]]; for (let i = 1; i < ring.length - 1; i++) { const a = out[out.length - 1], b = ring[i]; if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) > tol) out.push(b); } out.push(ring[ring.length - 1]); return out; };
    const land = topojson.merge(WORLD_TOPO, WORLD_TOPO.objects.countries.geometries);
    land.coordinates = land.coordinates.map(poly => {
      const t = poly.map(r => thin(r, 0.12)).filter(r => r.length >= 4);
      const ok = p => p.length && d3.geoArea({ type: 'Polygon', coordinates: p }) < 2 * Math.PI;
      return ok(t) ? t : ok(poly) ? poly : null;   // thinning can flip a tiny ring inside out — fall back to the full outline
    }).filter(Boolean);
    const borders = topojson.mesh(WORLD_TOPO, WORLD_TOPO.objects.countries, (a, b) => a !== b);
    borders.coordinates = borders.coordinates.map(l => thin(l, 0.12));
    plGeo = { land, borders, grat: d3.geoGraticule10() };
    return plGeo;
  }
  function plDest([lon, lat], brg, km) {
    const d = km / 6371, t = toRad(brg), f1 = toRad(lat), l1 = toRad(lon);
    const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(t));
    const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
    return [((l2 * 180 / Math.PI + 540) % 360) - 180, f2 * 180 / Math.PI];
  }
  function plPickTarget(from, used) {
    const pool = regionPool().filter(c => c.cap && c.c && !used.includes(c));
    const near = pool.filter(c => { const d = haversine(from, c.cap); return d > 1200 && d < 5200; });
    return pick(near.length ? near : pool.length ? pool : ACTIVE.filter(c => c.cap && !used.includes(c)));
  }
  function startPilot() {
    stopTimers(); game = null;
    if (!plPrepareGeo()) { toast('The map could not load.'); return; }
    const start = pick(regionPool().filter(c => c.cap && c.c));
    pl = { pos: start.cap.slice(), heading: Math.random() * 360, from: start, used: [start], leg: 0, score: 0, landed: 0, trail: [], keys: {}, state: 'ready', start: Date.now(), hints: 0, legHints: 0 };
    showScreen('pilot');
    plResize();
    plNewLeg();
  }
  function plNewLeg() {
    const t = plPickTarget(pl.pos, pl.used);
    pl.target = t; pl.used.push(t);
    const dist = haversine(pl.pos, t.cap);
    pl.fuelMax = dist * 1.9 + 1100; pl.fuel = pl.fuelMax; pl.legDist = dist;
    pl.state = 'ready'; pl.trail = []; pl.hintUntil = 0;
    $('#plLeg').textContent = `Flight ${pl.leg + 1} of ${PL.legs}`;
    $('#plTarget').innerHTML = `Fly to <b>${esc(t.c)}</b>, ${esc(t.n)}`;
    $('#plFlag').src = flagUrl(t);
    plMsg(`You’re parked in ${esc(pl.from.c)}, ${esc(pl.from.n)}. Steer towards <b>${esc(t.c)}</b> — there are no signposts!`);
    $('#plGo').hidden = false; $('#plGo').textContent = pl.leg ? 'Take off again' : 'Take off';
    $('#plHint').disabled = false;
    plHud(); plDraw();
  }
  function plMsg(html) { $('#plMsg').innerHTML = html; $('#plMsg').hidden = !html; }
  function plHud() {
    const pct = Math.max(0, pl.fuel / pl.fuelMax);
    $('#plFuel').textContent = `${Math.round(pct * 100)}%`;
    $('#plFuelBar').style.width = `${pct * 100}%`;
    $('#plFuelBar').classList.toggle('low', pct < .2);
    $('#plScore').textContent = `${pl.score} pts · ${pl.landed} landed`;
  }
  function plResize() {
    const cv = $('#plCanvas'), r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    pl && (pl.dpr = dpr);
  }
  window.addEventListener('resize', () => { if (pl && $('#pilot').classList.contains('active')) { plResize(); plDraw(); } });
  function plColours() {
    const cs = getComputedStyle($('#pilot'));
    return { sea: cs.getPropertyValue('--sea').trim() || '#cfe0e6', land: cs.getPropertyValue('--land').trim() || '#efe7d6', border: cs.getPropertyValue('--border').trim() || '#b9ab8f', ink: cs.getPropertyValue('--ink').trim() || '#1d2a38', accent: cs.getPropertyValue('--accent').trim() || '#e4572e', good: cs.getPropertyValue('--good').trim() || '#2a9d6f' };
  }
  function plDraw() {
    if (!pl || !plGeo) return;
    const cv = $('#plCanvas'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, dpr = pl.dpr || 1;
    const col = pl.col || (pl.col = plColours());
    const proj = d3.geoOrthographic().clipAngle(90).precision(0.7)
      .scale(Math.min(W, H) * 0.85).translate([W / 2, H * 0.64]).rotate([-pl.pos[0], -pl.pos[1], pl.heading]);
    const path = d3.geoPath(proj, ctx);
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = col.sea; ctx.fill();
    ctx.beginPath(); path(plGeo.grat); ctx.strokeStyle = 'rgba(0,0,0,.06)'; ctx.lineWidth = dpr; ctx.stroke();
    ctx.beginPath(); path(plGeo.land); ctx.fillStyle = col.land; ctx.fill();
    ctx.beginPath(); path(plGeo.borders); ctx.strokeStyle = col.border; ctx.lineWidth = 0.8 * dpr; ctx.stroke();
    // trail
    if (pl.trail.length > 1) { ctx.beginPath(); path({ type: 'LineString', coordinates: pl.trail }); ctx.strokeStyle = col.accent; ctx.setLineDash([6 * dpr, 6 * dpr]); ctx.lineWidth = 2 * dpr; ctx.stroke(); ctx.setLineDash([]); }
    // the airport, once it's close
    const toT = haversine(pl.pos, pl.target.cap);
    if (toT < PL.sight || pl.state === 'landed' || pl.state === 'over') {
      const xy = proj(pl.target.cap);
      if (xy) { const pulse = 1 + Math.sin(Date.now() / 180) * .2; ctx.beginPath(); ctx.arc(xy[0], xy[1], 14 * dpr * pulse, 0, Math.PI * 2); ctx.strokeStyle = col.good; ctx.lineWidth = 3 * dpr; ctx.stroke();
        ctx.beginPath(); ctx.arc(xy[0], xy[1], 4 * dpr, 0, Math.PI * 2); ctx.fillStyle = col.good; ctx.fill();
        ctx.font = `700 ${13 * dpr}px Inter, system-ui, sans-serif`; ctx.fillStyle = col.ink; ctx.textAlign = 'center'; ctx.fillText(pl.target.c, xy[0], xy[1] - 22 * dpr); }
    }
    // radio hint: an arrow towards the target
    if (Date.now() < pl.hintUntil) {
      const b = (hcBearing(pl.pos, pl.target.cap) - pl.heading) * Math.PI / 180, cx = W / 2, cy = H * 0.64;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(b); ctx.beginPath(); ctx.moveTo(0, -70 * dpr); ctx.lineTo(10 * dpr, -50 * dpr); ctx.lineTo(-10 * dpr, -50 * dpr); ctx.closePath(); ctx.fillStyle = col.good; ctx.fill(); ctx.restore();
    }
    // the plane, always in the same spot, nose up
    ctx.save(); ctx.translate(W / 2, H * 0.64); ctx.scale(dpr * 1.25, dpr * 1.25);
    const tilt = pl.keys.left ? -0.22 : pl.keys.right ? 0.22 : 0; ctx.rotate(tilt * .3);
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.bezierCurveTo(2.5, -14, 2.5, -9, 2.5, -5); ctx.lineTo(16, 3); ctx.lineTo(16, 6); ctx.lineTo(2.5, 2.5); ctx.lineTo(2, 10); ctx.lineTo(6, 14); ctx.lineTo(6, 16);
    ctx.lineTo(0, 14.5); ctx.lineTo(-6, 16); ctx.lineTo(-6, 14); ctx.lineTo(-2, 10); ctx.lineTo(-2.5, 2.5); ctx.lineTo(-16, 6); ctx.lineTo(-16, 3); ctx.lineTo(-2.5, -5); ctx.bezierCurveTo(-2.5, -9, -2.5, -14, 0, -16);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = col.ink; ctx.lineWidth = 1.4; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 6; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke();
    ctx.restore();
  }
  function plLoop(t) {
    if (!pl || pl.state !== 'flying' || !$('#pilot').classList.contains('active')) return;
    const dt = Math.min(0.05, (t - (pl.last || t)) / 1000); pl.last = t;
    if (pl.keys.left) pl.heading -= PL.turn * dt;
    if (pl.keys.right) pl.heading += PL.turn * dt;
    const km = PL.speed * dt, before = pl.pos;
    const next = plDest(before, pl.heading, km);
    pl.heading = (hcBearing(next, before) + 180) % 360;   // keep flying straight along the great circle
    pl.pos = next; pl.fuel -= km;
    if (!pl.trail.length || haversine(pl.trail[pl.trail.length - 1], next) > 40) pl.trail.push(next);
    const toT = haversine(next, pl.target.cap);
    if (toT < PL.land) return plLand();
    if (pl.fuel <= 0) return plCrash();
    if (toT < PL.sight && !pl.sighted) { pl.sighted = true; plMsg(`🛬 ${esc(pl.target.c)} in sight — fly over the green ring to land!`); }
    if (toT >= PL.sight && pl.sighted) { pl.sighted = false; plMsg(''); }
    plHud(); plDraw();
    requestAnimationFrame(plLoop);
  }
  function plTakeOff() {
    if (!pl || pl.state !== 'ready') return;
    pl.state = 'flying'; pl.last = 0; pl.sighted = false;
    $('#plGo').hidden = true; plMsg('');
    requestAnimationFrame(plLoop);
  }
  function plLand() {
    pl.state = 'landed';
    const pct = Math.max(0, pl.fuel / pl.fuelMax), pts = Math.round(60 + pct * 140) - pl.legHints * 25;
    pl.score += Math.max(20, pts); pl.landed++; pl.leg++;
    Progress.record(pl.target, true); Stats.answer('pilot', true);
    Sound.play('good'); Confetti.burst(50);
    pl.pos = pl.target.cap.slice(); pl.from = pl.target; pl.legHints = 0;
    plHud(); plDraw();
    if (pl.leg >= PL.legs) { plMsg(`🛬 Perfect landing in <b>${esc(pl.target.c)}</b>! That’s all five flights.`); return plEnd(true); }
    plMsg(`🛬 Perfect landing in <b>${esc(pl.target.c)}</b>! +${Math.max(20, pts)} points with ${Math.round(pct * 100)}% fuel left.`);
    $('#plGo').hidden = false; $('#plGo').textContent = 'Next flight →';
    $('#plGo').onclick = () => { $('#plGo').onclick = plTakeOff; plNewLeg(); };
  }
  function plCrash() {
    pl.state = 'over';
    Progress.record(pl.target, false); Stats.answer('pilot', false);
    Sound.play('bad');
    plHud(); plDraw();
    plMsg(`⛽ Out of fuel! ${esc(pl.target.c)} was ${Math.round(haversine(pl.pos, pl.target.cap)).toLocaleString('en-US')} km away — the green ring shows where.`);
    plEnd(false);
  }
  function plEnd(all) {
    const secs = Math.round((Date.now() - pl.start) / 1000);
    Stats.game('pilot', secs); Events.addMode('pilot'); Events.max('pilotLegs', pl.landed);
    const best = store.get('best:pilot', null), isBest = !best || pl.score > best.score;
    if (isBest) store.set('best:pilot', { score: pl.score, legs: pl.landed });
    if (all) Sound.play('done');
    const g = pl;
    $('#plGo').hidden = false; $('#plGo').textContent = 'See results →';
    $('#plGo').onclick = () => {
      $('#plGo').onclick = plTakeOff;
      $('#rMode').textContent = 'Pilot';
      $('#rTitle').textContent = all ? 'Five perfect landings!' : g.landed ? `${g.landed} ${g.landed === 1 ? 'landing' : 'landings'} before the tank ran dry.` : 'Grounded on the first flight!';
      $('#rBadges').innerHTML = isBest && best ? '<span class="r-badge">New best score</span>' : '';
      $('#rStats').innerHTML = [[g.score, 'points'], [`${g.landed}/${PL.legs}`, 'landings'], [g.hints, g.hints === 1 ? 'radio call' : 'radio calls'], [fmtDur(secs), 'time']]
        .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
      $('#mistakesTitle').textContent = 'Your flights';
      $('#rMistakes').innerHTML = g.used.slice(1).map((c, k) => `<li><img src="${flagUrl(c)}" alt="" style="width:30px;height:22px;border-radius:3px;object-fit:cover"><div><b>${esc(c.c)}, ${esc(c.n)}</b><span>${k < g.landed ? 'landed' : 'didn’t make it'}</span></div></li>`).join('');
      setResultButtons({ again: ['Fly again', startPilot] });
      $('#mistakesBtn').hidden = true;
      showScreen('results');
      XP.add(10 + g.landed * 8);
      Achievements.check(); Unlocks.check();
    };
  }
  $('#plGo').onclick = plTakeOff;
  $('#plHint').onclick = () => {
    if (!pl || pl.state !== 'flying') { toast('Take off first!'); return; }
    pl.fuel -= pl.fuelMax * 0.12; pl.hints++; pl.legHints = (pl.legHints || 0) + 1;
    pl.hintUntil = Date.now() + 3500;
    plMsg(`📻 Tower: “${esc(pl.target.c)} is to your ${HC_DIRS[Math.round(hcBearing(pl.pos, pl.target.cap) / 45) % 8]}.” (−12% fuel)`);
    plHud();
  };
  $('#plQuit').onclick = () => { if (pl) pl.state = 'over'; goHome(); };
  const plHold = (id, key) => {
    const b = $(id);
    const on = e => { e.preventDefault(); if (pl) { pl.keys[key] = true; if (pl.state === 'ready') plTakeOff(); } };
    const off = () => { if (pl) pl.keys[key] = false; };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
  };
  plHold('#plLeft', 'left'); plHold('#plRight', 'right');
  document.addEventListener('keydown', e => {
    if (!pl || !$('#pilot').classList.contains('active')) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { pl.keys.left = true; e.preventDefault(); }
    else if (k === 'arrowright' || k === 'd') { pl.keys.right = true; e.preventDefault(); }
    else if ((k === ' ' || k === 'enter') && !$('#plGo').hidden) { e.preventDefault(); $('#plGo').click(); }
  });
  document.addEventListener('keyup', e => {
    if (!pl) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') pl.keys.left = false;
    if (k === 'arrowright' || k === 'd') pl.keys.right = false;
  });

  // =====================================================================
  // Sketch It — draw a country from memory
  // =====================================================================
  const SK_ICONIC = ['it', 'gb', 'jp', 'cl', 'fr', 'br', 'in', 'au', 'us', 'ca', 'no', 'se', 'gr', 'es', 'de', 'vn', 'nz', 'mx', 'ar', 'eg', 'za', 'cn', 'ie',
    'pt', 'pl', 'tr', 'ir', 'sa', 'th', 'ng', 'ma', 'pe', 'co', 'cu', 'is', 'fi', 'ua', 'mg', 'lk', 'kr', 'ru', 'nl', 'be', 'ch', 'at', 'hr', 'dk', 'kz',
    'mn', 'pk', 'af', 'iq', 'sy', 'il', 'ye', 'om', 'ly', 'dz', 'tn', 'sd', 'et', 'so', 'ke', 'tz', 'cd', 'ao', 'na', 'bw', 'zm', 'mz', 'ga', 'cm', 'gh',
    've', 'bo', 'py', 'uy', 'ec', 'pa', 'cr', 'ni', 'hn', 'gt', 'np', 'bd', 'mm', 'la', 'kh', 'my', 'ph', 'id', 'tw', 'kp', 'ro', 'bg', 'rs', 'hu', 'cz', 'sk', 'by', 'lt', 'lv', 'ee', 'ge', 'az', 'tm', 'uz'];
  const SK_ROUNDS = 5, SK_N = 120;
  let sk = null;
  function startSketch() {
    stopTimers(); game = null;
    const iconic = new Set(SK_ICONIC);
    let pool = regionPool().filter(c => c.feats.length && iconic.has(c.a2));
    if (pool.length < SK_ROUNDS) pool = regionPool().filter(c => c.feats.length && (c.area || 0) > 60000);
    if (pool.length < SK_ROUNDS) pool = ACTIVE.filter(c => c.feats.length && iconic.has(c.a2));
    sk = { list: shuffle(pool).slice(0, SK_ROUNDS), i: 0, results: [], strokes: [], done: false, start: Date.now() };
    Progress.totals.games++; Progress.save();
    showScreen('sketch');
    skRound();
  }
  function skRound() {
    const c = sk.list[sk.i];
    sk.strokes = []; sk.done = false;
    $('#skRound').textContent = `Sketch It · ${sk.i + 1} of ${sk.list.length}`;
    $('#skBar').style.width = `${sk.i / sk.list.length * 100}%`;
    $('#skName').textContent = c.n;
    $('#skFlag').src = flagUrl(c);
    $('#skScore').innerHTML = '<p class="muted">Draw the outline, then press <b>Done</b>. You can lift your finger and carry on — it all counts as one drawing.</p>';
    $('#skDone').hidden = false; $('#skUndo').hidden = false; $('#skClear').hidden = false; $('#skNext').hidden = true;
    skDraw();
  }
  function skDraw(overlay = '') {
    const line = st => st.length > 1 ? `<path class="sk-stroke" d="M${st.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}"/>` : '';
    $('#skPad').innerHTML = `<rect class="sk-bg" width="300" height="300" rx="14"/>${sk.strokes.map(line).join('')}${overlay}`;
    $('#skDone').disabled = !sk.strokes.some(st => st.length > 4);
  }
  const skPt = e => { const svg = $('#skPad'), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse()); return [Math.max(0, Math.min(300, q.x)), Math.max(0, Math.min(300, q.y))]; };
  $('#skPad').addEventListener('pointerdown', e => {
    if (!sk || sk.done) return;
    e.preventDefault();
    $('#skPad').setPointerCapture(e.pointerId);
    sk.drawing = true; sk.strokes.push([skPt(e)]); skDraw();
  });
  $('#skPad').addEventListener('pointermove', e => {
    if (!sk || !sk.drawing) return;
    const st = sk.strokes[sk.strokes.length - 1], p = skPt(e), last = st[st.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5) return;
    st.push(p);
    const path = $('#skPad .sk-stroke:last-of-type');
    if (path && st.length > 2) path.setAttribute('d', path.getAttribute('d') + `L${p[0].toFixed(1)},${p[1].toFixed(1)}`); else skDraw();
  });
  const skEndStroke = () => { if (sk && sk.drawing) { sk.drawing = false; skDraw(); } };
  $('#skPad').addEventListener('pointerup', skEndStroke);
  $('#skPad').addEventListener('pointercancel', skEndStroke);
  $('#skUndo').onclick = () => { if (sk && !sk.done) { sk.strokes.pop(); skDraw(); } };
  $('#skClear').onclick = () => { if (sk && !sk.done) { sk.strokes = []; skDraw(); } };
  $('#skQuit').onclick = goHome;

  // Compare drawing and real shape on a small grid: overlap ÷ combined area
  function skScore(strokes, c) {
    const cv = document.createElement('canvas'); cv.width = cv.height = SK_N;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const geo = outlineGeo(c), [lon, lat] = d3.geoCentroid(geo);
    const proj = d3.geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[10, 10], [SK_N - 10, SK_N - 10]], geo);
    const fillMask = draw => { ctx.clearRect(0, 0, SK_N, SK_N); ctx.fillStyle = '#000'; ctx.beginPath(); draw(); ctx.fill('evenodd'); return ctx.getImageData(0, 0, SK_N, SK_N).data; };
    const real = fillMask(() => d3.geoPath(proj, ctx)(geo));
    const pts = strokes.flat(), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const sc = (SK_N - 20) / Math.max(x1 - x0, y1 - y0, 1), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const tx = p => [(p[0] - cx) * sc + SK_N / 2, (p[1] - cy) * sc + SK_N / 2];
    const good = strokes.filter(st => st.length > 2);
    const iou = mask => { let inter = 0, uni = 0; for (let i = 3; i < mask.length; i += 4) { const a = mask[i] > 0, b = real[i] > 0; if (a && b) inter++; if (a || b) uni++; } return uni ? inter / uni : 0; };
    const each = fillMask(() => good.forEach(st => { st.forEach((p, k) => { const [x, y] = tx(p); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); }));
    const joined = fillMask(() => { good.flat().forEach((p, k) => { const [x, y] = tx(p); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); });
    const score = Math.max(iou(each), iou(joined));
    // the real outline, mapped back into the drawing pad so it lands on top of the drawing
    const overlay = `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${(1 / sc).toFixed(4)}) translate(${-SK_N / 2},${-SK_N / 2})"><path class="sk-real" d="${d3.geoPath(proj)(geo)}"/></g>`;
    return { score, overlay };
  }
  const SK_VERDICTS = [[85, 'Cartographer-level!'], [72, 'Really close!'], [60, 'Recognisable!'], [45, 'Abstract art…'], [0, 'Is that… a potato?']];
  $('#skDone').onclick = () => {
    if (!sk || sk.done || !sk.strokes.some(st => st.length > 4)) return;
    sk.done = true;
    const c = sk.list[sk.i], { score, overlay } = skScore(sk.strokes, c), pct = Math.round(score * 100);
    sk.results.push({ c, pct, svg: $('#skPad').innerHTML + overlay });
    skDraw(overlay);
    $('#skPad').classList.remove('reveal'); void $('#skPad').offsetWidth; $('#skPad').classList.add('reveal');
    Stats.answer('sketch', pct >= 60);
    Events.max('sketchBest', pct);
    Sound.play(pct >= 60 ? 'good' : 'soft');
    if (pct >= 80) Confetti.burst(80);
    $('#skScore').innerHTML = `<div class="sk-pct"><b>${pct}%</b><span>${SK_VERDICTS.find(v => pct >= v[0])[1]}</span></div>
      <div class="sk-meter"><i style="width:${pct}%"></i></div><p class="muted"><span class="sk-key you"></span>your drawing <span class="sk-key real"></span>the real ${esc(c.n)}</p>`;
    $('#skDone').hidden = true; $('#skUndo').hidden = true; $('#skClear').hidden = true;
    $('#skNext').hidden = false;
    $('#skNext').textContent = sk.i + 1 < sk.list.length ? 'Next country →' : 'See results →';
    $('#skBar').style.width = `${(sk.i + 1) / sk.list.length * 100}%`;
  };
  $('#skNext').onclick = () => { if (!sk) return; sk.i++; if (sk.i < sk.list.length) skRound(); else skFinish(); };
  function skFinish() {
    const secs = Math.round((Date.now() - sk.start) / 1000), avg = Math.round(sk.results.reduce((a, r) => a + r.pct, 0) / sk.results.length);
    const best = store.get('best:sketch', null), isBest = !best || avg > best.avg;
    if (isBest) store.set('best:sketch', { avg });
    Stats.game('sketch', secs); Events.addMode('sketch');
    $('#rMode').textContent = 'Sketch It';
    $('#rTitle').textContent = avg >= 75 ? 'You could draw maps for a living.' : avg >= 60 ? 'Nice sketching!' : avg >= 45 ? 'Getting the shapes in!' : 'Picasso would be proud.';
    $('#rBadges').innerHTML = isBest && best ? '<span class="r-badge">New best average</span>' : '';
    $('#rStats').innerHTML = [[`${avg}%`, 'average'], [`${Math.max(...sk.results.map(r => r.pct))}%`, 'best drawing'], [sk.results.length, 'countries'], [fmtDur(secs), 'time']]
      .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    $('#mistakesTitle').textContent = 'Your drawings';
    $('#rMistakes').innerHTML = sk.results.map(r => `<li class="sk-thumb"><svg viewBox="0 0 300 300">${r.svg}</svg><div><b>${esc(r.c.n)}</b><span>${r.pct}% · ${SK_VERDICTS.find(v => r.pct >= v[0])[1]}</span></div></li>`).join('');
    setResultButtons({ again: ['Draw again', startSketch] });
    $('#mistakesBtn').hidden = true;
    showScreen('results');
    XP.add(10 + Math.round(avg / 4));
    Achievements.check(); Unlocks.check();
  }

  // =====================================================================
  // Map Puzzle — rebuild a continent piece by piece
  // =====================================================================
  const PZ_VIEW = {   // lon from, lon to, lat from, lat to
    Europe: [-25, 45, 34, 71], Africa: [-26, 58, -36, 38], Asia: [25, 150, -12, 56],
    'North America': [-170, -52, 5, 72], 'South America': [-82, -34, -56, 13], Oceania: [110, 200, -48, 16]
  };
  const PZ_W = 1000;
  let pz = null;
  const pzSvg = () => $('#pzSvg');
  const pzUnits = px => px * PZ_W / Math.max(1, pzSvg().getBoundingClientRect().width);   // screen px → map units

  async function startPuzzle() {
    try { await MapView.load(); } catch (e) { toast('The map could not load.'); return; }
    stopTimers();
    const o = settings.puzzleOpts, region = TOUR_REGIONS.includes(o.region) ? o.region : 'Europe';
    const [l0, l1, b0, b1] = PZ_VIEW[region];
    const proj = d3.geoNaturalEarth1().rotate([-(l0 + l1) / 2, 0]);
    const box = { type: 'MultiPoint', coordinates: [] };
    for (let i = 0; i <= 12; i++) {
      const lo = l0 + (l1 - l0) * i / 12, la = b0 + (b1 - b0) * i / 12;
      box.coordinates.push([lo, b0], [lo, b1], [l0, la], [l1, la]);
    }
    proj.fitWidth(PZ_W, box);
    const H = Math.ceil(d3.geoPath(proj).bounds(box)[1][1]);
    proj.clipExtent([[0, 0], [PZ_W, H]]);
    const path = d3.geoPath(proj);

    const inRegion = ACTIVE.filter(c => c.r === region && (c.feats.length || POINTS[c.a2]));
    const pieces = (o.size === 15 && inRegion.length > 15 ? shuffle(inRegion).slice(0, 15) : shuffle(inRegion)).map(c => {
      let d, bx;
      if (c.feats.length) { const geo = { type: 'FeatureCollection', features: c.feats }; d = path(geo); bx = path.bounds(geo); }
      else { const [x, y] = proj(POINTS[c.a2]); d = `M${x - 3},${y}a3,3 0 1,0 6,0a3,3 0 1,0 -6,0`; bx = [[x - 3, y - 3], [x + 3, y + 3]]; }
      const w = bx[1][0] - bx[0][0], h = bx[1][1] - bx[0][1];
      return { c, d: d || '', cx: (bx[0][0] + bx[1][0]) / 2, cy: (bx[0][1] + bx[1][1]) / 2, w, h, tiny: Math.max(w, h) < 12, miss: 0, hinted: false };
    }).filter(p => p.d && p.w > 0);
    if (!pieces.length) { toast('No countries to place in this selection.'); return; }
    const pieceSet = new Set(pieces.map(p => p.c));
    const regionFeats = new Set(inRegion.flatMap(c => c.feats));

    const svg = pzSvg();
    svg.setAttribute('viewBox', `0 0 ${PZ_W} ${H}`);
    svg.style.setProperty('--pz-ratio', (PZ_W / H).toFixed(3));
    svg.innerHTML = `<rect class="pz-sea" width="${PZ_W}" height="${H}"/>
      <path class="pz-ctx" d="${MapView.allFeats.filter(f => !regionFeats.has(f)).map(f => path(f) || '').join('')}"/>
      <g class="pz-slots ${o.borders ? '' : 'no-borders'}">${inRegion.map(c => {
        const d = c.feats.length ? path({ type: 'FeatureCollection', features: c.feats }) : '';
        return d ? `<path class="pz-slot ${pieceSet.has(c) ? '' : 'given'}" data-a2="${c.a2}" d="${d}"/>` : '';
      }).join('')}</g>
      <g class="pz-rings"></g><g class="pz-drag" id="pzDrag" hidden></g>`;
    $('#pzMapWrap').dataset.style = activeStyle()[0];

    game = null;
    pz = { region, size: o.size, proj, path, H, queue: pieces.slice(), total: pieces.length, placed: 0, misses: 0, hints: 0, firstTry: 0,
      start: Date.now(), armed: false, drag: null, done: false, inRegion, missedList: [] };
    $('#pzRegion').textContent = `Map Puzzle · ${region}`;
    pzMsg('Drag the shape onto the map — or tap it, then tap where it goes.');
    showScreen('puzzle');
    Progress.totals.games++; Progress.save();
    pzNext();
    clockTimer = setInterval(pzTick, 500);
    pzTick();
  }
  function pzTick() {
    if (!pz || pz.done) return;
    $('#pzTime').textContent = fmtTime(Math.floor((Date.now() - pz.start) / 1000));
  }
  function pzMsg(text, cls = '') { const m = $('#pzMsg'); m.textContent = text; m.className = 'pz-msg ' + cls; }
  const pzCur = () => pz && pz.queue[0];
  function pzNext() {
    const p = pzCur();
    $('#pzCount').textContent = `${pz.placed} / ${pz.total}`;
    $('#pzMiss').textContent = `${pz.misses} ${pz.misses === 1 ? 'miss' : 'misses'}`;
    $('#pzBar').style.width = `${pz.placed / pz.total * 100}%`;
    if (!p) return pzFinish();
    pz.armed = false;
    $('#pzPiece').classList.remove('armed');
    $('#pzName').textContent = p.c.n;
    $('#pzFlag').src = flagUrl(p.c);
    const pad = Math.max(p.w, p.h) * .12 + 2, side = Math.max(p.w, p.h, 30) + pad * 2;
    $('#pzThumb').setAttribute('viewBox', `${p.cx - side / 2} ${p.cy - side / 2} ${side} ${side}`);
    $('#pzThumb').innerHTML = `<path d="${p.d}"/>${p.tiny ? `<circle cx="${p.cx}" cy="${p.cy}" r="${side * .3}" class="pz-tiny"/>` : ''}`;
    $('#pzSkip').disabled = pz.queue.length < 2;
  }
  function pzShowDrag(dx, dy) {
    const p = pzCur(), g = $('#pzDrag');
    if (g.hasAttribute('hidden') || g.dataset.a2 !== p.c.a2) {
      g.dataset.a2 = p.c.a2;
      g.innerHTML = `<path d="${p.d}"/>${p.tiny ? `<circle cx="${p.cx}" cy="${p.cy}" r="${pzUnits(16)}" class="pz-tiny"/>` : ''}`;
      g.removeAttribute('hidden');
    }
    g.setAttribute('transform', `translate(${dx.toFixed(1)},${dy.toFixed(1)})`);
  }
  function pzToSvg(x, y) {
    const svg = pzSvg(), pt = svg.createSVGPoint();
    pt.x = x; pt.y = y;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  function pzOffset(e) {
    const p = pzCur(), q = pzToSvg(e.clientX, e.clientY);
    const lift = e.pointerType === 'touch' ? pzUnits(46) : 0;   // keep the piece above your finger
    return [q.x - p.cx, q.y - lift - p.cy];
  }
  function pzDrop(dx, dy) {
    const p = pzCur(); if (!p) return;
    const tol = Math.max(Math.min(.28 * Math.min(p.w, p.h), 70), pzUnits(24));
    if (Math.hypot(dx, dy) <= tol) return pzPlace(p);
    // Missed: say whose spot it was, if any
    p.miss++; pz.misses++;
    const ll = pz.proj.invert([p.cx + dx, p.cy + dy]);
    const there = ll && pz.inRegion.find(c => c !== p.c && c.feats.some(f => d3.geoContains(f, ll)));
    pzMsg(there ? `That’s where ${there.n} goes. Try again!` : 'Not quite — try again!', 'bad');
    Sound.play('bad');
    const g = $('#pzDrag'); g.classList.add('bounce');
    setTimeout(() => { g.classList.remove('bounce'); g.setAttribute('hidden', ''); }, 260);
    $('#pzPiece').classList.remove('shake'); void $('#pzPiece').offsetWidth; $('#pzPiece').classList.add('shake');
    if (p.miss >= 3 && !p.hinted) pzHint(true);
    $('#pzMiss').textContent = `${pz.misses} ${pz.misses === 1 ? 'miss' : 'misses'}`;
  }
  function pzPlace(p) {
    $('#pzDrag').setAttribute('hidden', '');
    const slot = $(`.pz-slot[data-a2="${p.c.a2}"]`, pzSvg());
    if (slot) { slot.classList.remove('hint'); slot.classList.add('done', 'pop'); }
    if (p.tiny || !slot) $('.pz-rings', pzSvg()).insertAdjacentHTML('beforeend', `<circle class="pz-ring" cx="${p.cx}" cy="${p.cy}" r="${pzUnits(9)}"/>`);
    const first = p.miss === 0 && !p.hinted;
    if (first) pz.firstTry++; else pz.missedList.push(p.c);
    Progress.record(p.c, first);
    Stats.answer('puzzle', first);
    Sound.play(first ? 'good' : 'soft');
    pzMsg(first ? `✓ ${p.c.n}` : `✓ ${p.c.n} — got there!`, 'good');
    pz.placed++;
    pz.queue.shift();
    pzNext();
  }
  function pzHint(auto) {
    const p = pzCur(); if (!p) return;
    if (!p.hinted) { p.hinted = true; pz.hints++; }
    const slot = $(`.pz-slot[data-a2="${p.c.a2}"]`, pzSvg());
    if (slot) { slot.classList.remove('hint'); void slot.getBBox(); slot.classList.add('hint'); }
    const rings = $('.pz-rings', pzSvg());
    if (p.tiny || !slot) {
      rings.insertAdjacentHTML('beforeend', `<circle class="pz-ring hint" cx="${p.cx}" cy="${p.cy}" r="${pzUnits(22)}"/>`);
      setTimeout(() => { const r = $('.pz-ring.hint', rings); if (r) r.remove(); }, 2600);
    }
    pzMsg(auto ? `Here’s a hint: ${p.c.n} goes in the glowing spot.` : `${p.c.n} goes in the glowing spot.`);
  }

  // Dragging (mouse, touch and pen all use pointer events)
  $('#pzPiece').addEventListener('pointerdown', e => {
    if (!pzCur() || pz.done) return;
    e.preventDefault();
    $('#pzPiece').setPointerCapture(e.pointerId);
    pz.drag = { x: e.clientX, y: e.clientY, moved: false };
  });
  $('#pzPiece').addEventListener('pointermove', e => {
    if (!pz || !pz.drag) return;
    if (!pz.drag.moved && Math.hypot(e.clientX - pz.drag.x, e.clientY - pz.drag.y) > 6) { pz.drag.moved = true; pz.armed = false; $('#pzPiece').classList.add('dragging'); }
    if (pz.drag.moved) pzShowDrag(...pzOffset(e));
  });
  const pzEnd = e => {
    if (!pz || !pz.drag) return;
    const moved = pz.drag.moved; pz.drag = null;
    $('#pzPiece').classList.remove('dragging');
    if (moved) { pzDrop(...pzOffset(e)); return; }
    pz.armed = !pz.armed;   // a tap: pick it up, then tap the map
    $('#pzPiece').classList.toggle('armed', pz.armed);
    if (pz.armed) pzMsg(`Now tap where ${pzCur().c.n} goes.`);
  };
  $('#pzPiece').addEventListener('pointerup', pzEnd);
  $('#pzPiece').addEventListener('pointercancel', () => { if (pz) { pz.drag = null; $('#pzDrag').setAttribute('hidden', ''); } });
  $('#pzPiece').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && pz) { e.preventDefault(); pz.armed = true; $('#pzPiece').classList.add('armed'); pzMsg(`Now click where ${pzCur().c.n} goes.`); } });
  $('#pzSvg').addEventListener('click', e => {
    if (!pz || !pz.armed || pz.done) return;
    const p = pzCur(), q = pzToSvg(e.clientX, e.clientY), dx = q.x - p.cx, dy = q.y - p.cy;
    pz.armed = false; $('#pzPiece').classList.remove('armed');
    pzShowDrag(dx, dy);
    pzDrop(dx, dy);
  });
  $('#pzHint').onclick = () => pzHint(false);
  $('#pzSkip').onclick = () => { if (pz && pz.queue.length > 1) { pz.queue.push(pz.queue.shift()); pzMsg('Skipped — it’ll come back later.'); pzNext(); } };
  $('#pzQuit').onclick = goHome;

  function pzFinish() {
    if (pz.done) return;
    pz.done = true;
    stopTimers();
    const secs = Math.round((Date.now() - pz.start) / 1000), acc = Math.round(pz.firstTry / pz.total * 100);
    const key = `best:puzzle:${pz.region}:${pz.size}`, best = store.get(key, null);
    const isBest = !best || secs < best.secs;
    if (isBest) store.set(key, { secs, acc });
    Events.addMode('puzzle');
    if (acc === 100 && pz.size === 'all') Events.set('puzzlePerfect', true);
    Stats.game('puzzle', secs);
    Confetti.burst(); Sound.play('done');
    const g = pz;
    setTimeout(() => {
      if (pz !== g) return;
      $('#rMode').textContent = `Map Puzzle · ${g.region}${g.size === 15 ? ' · 15 pieces' : ''}`;
      $('#rTitle').textContent = acc === 100 ? 'Flawless map!' : acc >= 80 ? 'Expert cartographer.' : acc >= 50 ? 'Map complete!' : 'You rebuilt it!';
      $('#rBadges').innerHTML = isBest && best ? '<span class="r-badge">New best time</span>' : '';
      $('#rStats').innerHTML = [[fmtDur(secs), 'time'], [`${acc}%`, 'first try'], [g.misses, g.misses === 1 ? 'miss' : 'misses'], [g.hints, g.hints === 1 ? 'hint' : 'hints']]
        .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
      const missed = g.missedList;
      renderMistakes(missed.map(c => ({ c })), 'Every piece on the first try!');
      setResultButtons({ again: ['Play again', () => startPuzzle()] });
      $('#mistakesBtn').hidden = !missed.length;
      $('#mistakesBtn').onclick = () => startGame('locate', { questions: shuffle(missed).map(c => ({ c, type: 'locate' })) });
      showScreen('results');
      XP.add(20 + g.firstTry * 2);
      Achievements.check();
      Unlocks.check();
    }, 900);
  }

  // =====================================================================
  // Name them all
  // =====================================================================
  async function startNameAll() {
    try { await MapView.load(); } catch (e) { toast('The map could not load.'); return; }
    const pool = regionPool();
    const duration = settings.region === 'All' ? 15 * 60 : Math.max(3, Math.round(pool.length * 4.5 / 60)) * 60;
    game = { mode: 'nameall', pool, found: new Set(), start: Date.now(), endAt: Date.now() + duration * 1000, duration, over: false };
    MapView.prepare($('#quizMapSlot'));
    MapView.resetView(settings.region);
    els.quiz.dataset.map = 'true';
    els.quiz.dataset.bar = 'on';
    els.progress.style.width = '0%';
    setPanel('name');
    $('#nameTotal').textContent = pool.length;
    $('#nameCount').textContent = '0';
    nameMsg('Names are accepted as you type (press Enter if one doesn’t go in).');
    $('#nameInput').value = ''; $('#nameInput').disabled = false;
    $('#giveUpBtn').hidden = false; $('#nameResultsBtn').hidden = true;
    renderNameRegions();
    showScreen('quiz');
    Progress.totals.games++; Progress.save();
    tickName();
    clockTimer = setInterval(tickName, 250);
    if (!COARSE) setTimeout(() => $('#nameInput').focus(), 60);
  }

  function tickName() {
    if (!game || game.mode !== 'nameall' || game.over) return;
    const left = (game.endAt - Date.now()) / 1000;
    $('#nameTimer').textContent = fmtTime(Math.ceil(left));
    $('#nameTimer').classList.toggle('urgent', left <= 60);
    if (left <= 0) endNameAll('Time’s up!');
  }

  function renderNameRegions() {
    if (settings.region !== 'All') { $('#nameRegions').innerHTML = ''; return; }
    $('#nameRegions').innerHTML = REGIONS.slice(1).map(r => {
      const tot = game.pool.filter(c => c.r === r).length;
      const got = [...game.found].filter(c => c.r === r).length;
      return `<div class="name-region"><span>${r}</span><span class="bar"><i class="b-good" style="width:${tot ? got / tot * 100 : 0}%"></i></span><span>${got}/${tot}</span></div>`;
    }).join('');
  }

  function nameMsg(text, cls = '') { const m = $('#nameMsg'); m.textContent = text; m.className = 'name-msg ' + cls; }

  function tryName(c) {
    const input = $('#nameInput');
    input.value = '';
    if (!game.pool.includes(c)) { nameMsg(`${c.n} isn’t in ${isActive(c) ? settings.region : 'your country list'}.`, 'bad'); return; }
    if (game.found.has(c)) {
      nameMsg(`Already got ${c.n}.`, 'bad');
      input.classList.remove('wrong'); void input.offsetWidth; input.classList.add('wrong');
      return;
    }
    game.found.add(c);
    Stats.answer('nameall', true);
    MapView.mark(c, 'correct');
    Progress.record(c, true);
    Sound.play('soft');
    nameMsg(`✓ ${c.n}`, 'good');
    $('#nameCount').textContent = game.found.size;
    els.progress.style.width = `${game.found.size / game.pool.length * 100}%`;
    renderNameRegions();
    if (game.found.size === game.pool.length) endNameAll('You named them all!');
  }

  $('#nameInput').addEventListener('input', e => {
    if (!game || game.mode !== 'nameall' || game.over) return;
    e.target.classList.remove('wrong');
    const t = norm(e.target.value);
    const c = NAME_INDEX.get(t);
    if (!c || game.found.has(c)) return;
    // If a longer, still-unnamed country starts with what's typed (e.g. "niger" → "nigeria"), wait for Enter.
    for (const [k, other] of NAME_INDEX) {
      if (k.length > t.length && (other !== c || t.length <= 3) && k.startsWith(t) && !game.found.has(other) && game.pool.includes(other)) {
        nameMsg(`Press Enter for ${c.n}, or keep typing.`);
        return;
      }
    }
    tryName(c);
  });
  $('#nameInput').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !game || game.mode !== 'nameall' || game.over) return;
    const t = norm(e.target.value);
    if (!t) return;
    const exact = NAME_INDEX.get(t);
    if (exact) return tryName(exact);
    // Forgive one typo on longer names
    const close = t.length >= 5 ? game.pool.filter(c => !game.found.has(c) && [c.n, ...c.names].some(n => lev(norm(n), t) <= 1)) : [];
    if (close.length === 1) return tryName(close[0]);
    nameMsg(`“${e.target.value}” isn’t a country we know.`, 'bad');
    e.target.classList.remove('wrong'); void e.target.offsetWidth; e.target.classList.add('wrong');
  });
  $('#giveUpBtn').onclick = () => endNameAll('You gave up — the red ones are the ones you missed.');
  $('#nameResultsBtn').onclick = () => nameAllResults();

  function endNameAll(message) {
    if (!game || game.over) return;
    game.over = true;
    stopTimers();
    game.secs = Math.min(game.duration, Math.round((Date.now() - game.start) / 1000));
    const missed = game.pool.filter(c => !game.found.has(c));
    missed.forEach(c => MapView.mark(c, 'wrong'));
    $('#nameInput').disabled = true;
    $('#giveUpBtn').hidden = true; $('#nameResultsBtn').hidden = false;
    nameMsg(`${message} ${missed.length ? `You missed ${missed.length} (in red).` : ''}`, missed.length ? '' : 'good');
    MapView.showNames = true; // hover to learn the missed ones
    if (!missed.length) { Confetti.burst(); Sound.play('done'); } else Sound.play('soft');
  }

  function nameAllResults() {
    const g = game, total = g.pool.length, got = g.found.size, acc = Math.round(got / total * 100);
    const key = bestKey('nameall'), best = store.get(key, null);
    const isBest = got > 0 && (!best || got > best.score);
    if (isBest) store.set(key, { score: got, total, acc });
    if (settings.region === 'All') {
      Events.max('nameBest', got);
      if (got === total) Events.set('nameAll', true);
    }
    Events.addMode('nameall');
    Stats.game('nameall', g.secs);
    $('#rMode').textContent = `Name Them All · ${regionLabel(settings.region)}`;
    $('#rTitle').textContent = acc === 100 ? 'Every single one.' : acc >= 75 ? 'Seriously impressive.' : acc >= 50 ? 'More than half!' : acc >= 25 ? 'Good start.' : 'Keep exploring.';
    $('#rBadges').innerHTML = isBest && best ? '<span class="r-badge">New personal best</span>' : '';
    $('#rStats').innerHTML = [[`${got}/${total}`, 'named'], [`${acc}%`, 'of the list'], [total - got, 'missed'], [fmtDur(g.secs), 'time used']]
      .map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');
    const missed = g.pool.filter(c => !g.found.has(c));
    renderMistakes(missed.map(c => ({ c })), 'You got every country!');
    setResultButtons({ again: ['Play again', () => startGame('nameall')] });
    $('#mistakesBtn').hidden = !missed.length;
    $('#mistakesBtn').onclick = () => startGame('identify', { questions: shuffle(missed).map(c => ({ c, type: onMap(c) ? 'identify' : 'flag' })) });
    showScreen('results');
    XP.add(20 + got);
    Achievements.check();
    Unlocks.check();
  }

  // =====================================================================
  // Explore
  // =====================================================================
  async function startExplore() {
    game = null;
    try { await MapView.load(); } catch (e) { /* message shown on map */ }
    MapView.prepare($('#quizMapSlot'), { names: true, onClick: showInfo });
    MapView.resetView(settings.region);
    els.quiz.dataset.map = 'true';
    els.quiz.dataset.bar = 'off';
    setPanel('explore');
    els.search.value = '';
    els.infoCard.innerHTML = '<p class="muted">Pick a country on the map or search above to see its flag, capital, population, languages, currency and neighbours.</p>';
    showScreen('quiz');
  }

  function showInfo(c) {
    MapView.clearMarks();
    MapView.mark(c, 'selected');
    MapView.zoomTo(c, 8);
    const s = Progress.data[c.a2], lvl = Progress.level(c);
    const langs = c.langs.length ? esc(c.langs.join(', ')) : '—';
    els.infoCard.innerHTML = `
      <img src="${flagUrl(c)}" alt="Flag of ${esc(c.n)}">
      <h3>${esc(c.n)}</h3>
      <dl>
        <dt>Capital</dt><dd>${esc(c.c)}</dd>
        <dt>Region</dt><dd>${esc(c.r)}</dd>
        <dt>Population</dt><dd>~${fmtPop(c.pop)}</dd>
        <dt>Area</dt><dd>${fmtArea(c.area)}</dd>
        <dt>Languages</dt><dd>${langs}</dd>
        <dt>Currency</dt><dd>${esc(c.curS.join(', ') || '—')}</dd>
        <dt>Borders</dt><dd>${c.nb.length ? `<div class="nb-chips">${c.nb.map(n => `<button data-a2="${n.a2}">${esc(n.n)}</button>`).join('')}</div>` : (c.land ? '—' : 'None — surrounded by sea')}</dd>
      </dl>
      ${c.feats.length ? '' : '<p class="note">Too small to draw on this map, so it’s shown as a circle.</p>'}
      ${isActive(c) ? '' : '<p class="note">Not in your country list right now (see Settings).</p>'}
      <p class="record">Your record: ${s ? `${s.c}/${s.s} right` : 'not asked yet'} <span class="lvl lvl${lvl}">${LEVEL_NAMES[lvl]}</span></p>
      <p class="note">Population figures are 2018 estimates.</p>`;
  }
  els.infoCard.addEventListener('click', e => {
    const b = e.target.closest('[data-a2]');
    if (b) showInfo(BY_A2.get(b.dataset.a2));
  });
  $('#countryList').innerHTML = [...COUNTRIES].sort((a, b) => a.n.localeCompare(b.n)).map(c => `<option value="${esc(c.n)}">`).join('');
  els.search.addEventListener('change', () => {
    const c = NAME_INDEX.get(norm(els.search.value));
    if (c) { showInfo(c); els.search.blur(); }
  });

  // =====================================================================
  // Progress page
  // =====================================================================
  async function showProgress() {
    game = null;
    showScreen('progress');
    renderProgressStats();
    try { await MapView.load(); } catch (e) { return; }
    MapView.prepare($('#progressMapSlot'), {
      names: true,
      tipText: c => {
        const s = Progress.data[c.a2];
        return `${c.n} — ${LEVEL_NAMES[Progress.level(c)]}${s ? ` (${s.c}/${s.s})` : ''}`;
      }
    });
    MapView.showMastery();
    MapView.resetView('All');
  }

  function renderProgressStats() {
    const mastered = ACTIVE.filter(c => Progress.level(c) === 3).length;
    const t = Progress.totals, ds = dailyStreak();
    $('#pStats').innerHTML = [
      [`${mastered}/${ACTIVE.length}`, 'countries mastered'],
      [t.answered ? Math.round(t.correct / t.answered * 100) + '%' : '—', 'overall accuracy'],
      [t.answered.toLocaleString('en-US'), 'questions answered'],
      [`${ds.count}`, `day streak${ds.best ? ` · best ${ds.best}` : ''}`]
    ].map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('');

    $('#pRegions').innerHTML = REGIONS.slice(1).map(r => {
      const list = ACTIVE.filter(c => c.r === r);
      const cnt = [0, 0, 0, 0];
      let s = 0, ok = 0;
      list.forEach(c => { cnt[Progress.level(c)]++; const d = Progress.data[c.a2]; if (d) { s += d.s; ok += d.c; } });
      const pct = k => cnt[k] / list.length * 100;
      return `<div class="region-row">
        <b>${r}</b>
        <span class="bar"><i class="b-m3" style="width:${pct(3)}%"></i><i class="b-m2" style="width:${pct(2)}%"></i><i class="b-m1" style="width:${pct(1)}%"></i></span>
        <small>${cnt[3]}/${list.length} mastered${s ? ` · ${Math.round(ok / s * 100)}%` : ''}</small>
      </div>`;
    }).join('');

    const hardest = ACTIVE.filter(c => (Progress.data[c.a2] || {}).s >= 2)
      .map(c => ({ c, d: Progress.data[c.a2] }))
      .filter(x => x.d.c < x.d.s)
      .sort((a, b) => (a.d.c / a.d.s) - (b.d.c / b.d.s) || b.d.s - a.d.s)
      .slice(0, 8);
    $('#pHardest').innerHTML = hardest.length
      ? hardest.map(({ c, d }) => `<li><img src="${flagUrl(c)}" alt=""><div><b>${esc(c.n)}</b><span>${d.c}/${d.s} right · capital ${esc(c.c)}</span></div></li>`).join('')
      : '<li class="empty">Play a few rounds — the countries you struggle with will show up here.</li>';
  }

  function confirmReset() {
    if (!confirm('Reset all progress, XP, achievements, best scores and your daily streak? (Settings are kept.)')) return false;
    Progress.reset();
    toast('Progress reset.');
    return true;
  }
  $('#resetBtn').onclick = () => { if (confirmReset()) { renderProgressStats(); MapView.showMastery(); } };

  // =====================================================================
  // World Tour
  // =====================================================================
  const LOCK = '<svg viewBox="0 0 24 24" class="lock-ic"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  async function showTour() {
    stopTimers(); rng = Math.random; game = null;
    showScreen('tour');
    renderTour();
    try { await MapView.load(); } catch (e) { return; }
    MapView.prepare($('#tourMapSlot'), { names: true });
    TOUR_REGIONS.forEach((reg, r) => {
      const cls = Tour.regionDone(r) ? 'm3' : Tour.regionOpen(r) ? 'm2' : null;
      if (cls) ACTIVE.filter(c => c.r === reg).forEach(c => MapView.nodes(c).forEach(el => el.classList.add(cls)));
    });
    const hubs = TOUR_REGIONS.map(r => TOUR_HUBS[r]);
    for (let r = 0; r < hubs.length - 1; r++) MapView.drawLine(hubs[r], hubs[r + 1], 'tour-route ' + (Tour.regionDone(r) ? 'done' : 'todo'));
    hubs.forEach((h, r) => MapView.drawPoint(h, 'tour-hub ' + (Tour.regionDone(r) ? 'done' : Tour.regionOpen(r) ? 'open' : 'locked')));
    MapView.resetView('All');
  }
  function renderTour() {
    const cur = Tour.current();
    $('#tourStars').textContent = Tour.stars();
    $('#tourTotal').textContent = `/ ${TOUR_TOTAL} stars`;
    $('#tourSub').textContent = cur
      ? `Next stop: ${TOUR_REGIONS[cur[0]]}, stage ${cur[1] + 1}. Each stage has 8 questions — 60% earns ★, 80% ★★, 100% ★★★.`
      : 'You’ve cleared every stage! Go back and collect 3 stars everywhere.';
    $('#tourRegions').innerHTML = TOUR_REGIONS.map((reg, r) => {
      const open = Tour.regionOpen(r);
      return `<div class="tour-region ${open ? '' : 'locked'} ${Tour.regionDone(r) ? 'done' : ''}">
        <div class="tr-head"><b>${r + 1}. ${reg}</b><span>${Tour.regionStars(r)} / ${TOUR_STAGES.length * 3} ★</span></div>
        <div class="tr-stages">${TOUR_STAGES.map((st, i) => {
          const so = Tour.stageOpen(r, i), s = Tour.starsOf(r, i), isCur = cur && cur[0] === r && cur[1] === i;
          return `<button class="tstage ${so ? '' : 'locked'} ${s ? 'cleared' : ''} ${isCur ? 'current' : ''}" data-tr="${r}" data-ti="${i}" ${so ? '' : 'disabled'}>
            <span class="tstage-num">${so ? i + 1 : LOCK}</span><span class="tstage-name">${st.name}</span>
            <span class="tstage-stars">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span></button>`;
        }).join('')}</div>
        ${open ? '' : `<p class="muted">Clear every stage in ${TOUR_REGIONS[r - 1]} to unlock.</p>`}
      </div>`;
    }).join('');
  }
  $('#tourRegions').addEventListener('click', e => {
    const b = e.target.closest('.tstage:not([disabled])');
    if (b) startTourStage(Number(b.dataset.tr), Number(b.dataset.ti));
  });
  function startTourStage(r, i) {
    const region = TOUR_REGIONS[r], st = TOUR_STAGES[i], qs = [];
    for (const c of shuffle(ACTIVE.filter(x => x.r === region))) {
      if (qs.length >= 8) break;
      const types = st.types.filter(t => TYPES[t].ok(c));
      if (types.length) qs.push({ c, type: pick(types) });
    }
    startGame('tour', { questions: qs, tour: { r, i } });
  }

  // =====================================================================
  // Passport
  // =====================================================================
  const stamped = c => !!(Progress.data[c.a2] && Progress.data[c.a2].m);
  function stampHTML(c) {
    if (!stamped(c)) return `<div class="stamp empty"><span>${esc(c.n)}</span></div>`;
    let h = 7; for (const ch of c.a2 + c.n) h = (h * 31 + ch.charCodeAt(0)) % 100003;
    const colors = ['#c0392b', '#1f6fb2', '#2a8a57', '#7d3c98', '#b9770e', '#1b4f72', '#a93226', '#117a65'];
    const shape = ['round', 'rect', 'oval'][h % 3], rot = (h % 21) - 10;
    const date = new Date(Progress.data[c.a2].m).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
    return `<div class="stamp ${shape}" data-a2="${c.a2}" style="--sc:${colors[h % colors.length]};--rot:${rot}deg" title="${esc(c.n)} — mastered ${date}">
      <small class="st-top">WAYFINDER</small><b>${c.a2.toUpperCase()}</b><span>${esc(c.n)}</span><small>${date}</small></div>`;
  }
  function showPassport() {
    stopTimers(); game = null;
    const got = ACTIVE.filter(stamped).length;
    $('#passportCount').textContent = `${got} / ${ACTIVE.length}`;
    const cv = chosen('cover'), cover = $('.passport-cover');
    cover.style.setProperty('--pc1', cv[3]); cover.style.setProperty('--pc2', cv[4]); cover.style.setProperty('--pcg', cv[5]);
    $('#passportPages').dataset.stamps = chosen('stamp')[0];
    $('#passportBar').style.width = `${got / ACTIVE.length * 100}%`;
    $('#passportPages').innerHTML = REGIONS.slice(1).map(r => {
      const list = ACTIVE.filter(c => c.r === r).sort((a, b) => stamped(b) - stamped(a) || a.n.localeCompare(b.n));
      return `<section class="pp-page"><h3>${r} <small>${list.filter(stamped).length} / ${list.length}</small></h3>
        <div class="stamps">${list.map(stampHTML).join('')}</div></section>`;
    }).join('');
    // the book starts closed, with your cover on it
    const book = $('#pbBook');
    book.classList.add('closed'); book.style.setProperty('--pc1', cv[3]); book.style.setProperty('--pc2', cv[4]); book.style.setProperty('--pcg', cv[5]);
    $('#pbSpread').dataset.stamps = chosen('stamp')[0];
    const fresh = ACTIVE.filter(stamped).filter(c => !new Set(store.get('pp:seen', [])).has(c.a2)).length;
    $('#pbFresh').textContent = fresh ? `${fresh} new ${fresh === 1 ? 'stamp' : 'stamps'} since your last look` : '';
    pbShow('book');
    showScreen('passport');
  }

  // =====================================================================
  // Passport book — flip through your stamps page by page
  // =====================================================================
  const PB = { page: 0, per: 9 };
  function pbPages() {
    const got = COUNTRIES.filter(stamped).sort((a, b) => Progress.data[a.a2].m - Progress.data[b.a2].m);
    const pages = [{ kind: 'holder' }];
    for (let i = 0; i < got.length; i += PB.per) pages.push({ kind: 'stamps', list: got.slice(i, i + PB.per) });
    pages.push({ kind: 'blank' }); if (pages.length % 2) pages.push({ kind: 'blank' });   // always end on a spread with room to grow
    return { pages, got };
  }
  function pbHolder(got) {
    const { lvl } = XP.info(), first = got.length ? new Date(Progress.data[got[0].a2].m) : new Date();
    const fmt = d => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
    let h = 7; for (const ch of String(XP.total) + got.length) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
    const no = `WF${String(h).padStart(7, '0')}`;
    const exp = new Date(first); exp.setFullYear(exp.getFullYear() + 10);
    return `<div class="pb-holder">
      <p class="pb-kicker">Passport · Passeport · Pasaporte</p>
      <div class="pb-id"><span class="pb-photo">${avatarHTML()}</span>
        <dl><dt>Surname</dt><dd>EXPLORER</dd><dt>Given names</dt><dd>${esc(XP.title(lvl)).toUpperCase()}</dd><dt>Nationality</dt><dd>CITIZEN OF THE WORLD</dd>
        <dt>Level</dt><dd>${lvl}</dd><dt>Date of issue</dt><dd>${fmt(first)}</dd><dt>Date of expiry</dt><dd>${fmt(exp)}</dd><dt>Passport no.</dt><dd>${no}</dd><dt>Stamps</dt><dd>${got.length} / ${ACTIVE.length}</dd></dl></div>
      <p class="pb-sign">Holder’s signature <i>Explorer</i></p>
      <p class="pb-mrz">P&lt;WFDEXPLORER&lt;&lt;${esc(XP.title(lvl)).toUpperCase().replace(/[^A-Z]/g, '&lt;')}${'&lt;'.repeat(12)}<br>${no}&lt;0WLD${String(lvl).padStart(3, '0')}&lt;${String(got.length).padStart(3, '0')}&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</p>
    </div>`;
  }
  function pbPageHTML(p, n, got, fresh) {
    if (!p) return '<div class="pb-page empty-side"></div>';
    const body = p.kind === 'holder' ? pbHolder(got)
      : p.kind === 'stamps' ? `<div class="pb-stamps">${p.list.map(c => { const isNew = fresh.has(c.a2); return stampHTML(c).replace('class="stamp ', `class="stamp inked ${isNew ? 'thump' : ''} `); }).join('')}</div>`
      : `<p class="pb-blank">${got.length ? 'Room for your next stamps…' : 'Master a country — get it right 3 times in a row — to earn your first stamp.'}</p>`;
    return `<div class="pb-page ${p.kind}">${body}<span class="pb-no">${n + 1}</span></div>`;
  }
  function pbRender(dir = 0) {
    if (dir) Sound.play('page');
    const { pages, got } = pbPages(), one = window.innerWidth < 760, step = one ? 1 : 2;
    PB.page = Math.max(0, Math.min(PB.page - PB.page % step, pages.length - 1));
    const seen = new Set(store.get('pp:seen', [])), fresh = new Set(got.filter(c => !seen.has(c.a2)).map(c => c.a2));
    const left = pbPageHTML(pages[PB.page], PB.page, got, fresh), right = one ? '' : pbPageHTML(pages[PB.page + 1], PB.page + 1, got, fresh);
    const spread = $('#pbSpread');
    const swap = () => {
      spread.innerHTML = left + right;
      spread.classList.remove('turn-out-l', 'turn-out-r'); void spread.offsetWidth;
      if (dir) spread.classList.add(dir > 0 ? 'turn-in-r' : 'turn-in-l');
      // new stamps thump onto the page
      const th = $$('.stamp.thump', spread);
      th.forEach((s, i) => { s.style.animationDelay = `${0.25 + i * 0.28}s`; if (i < 5) setTimeout(() => Sound.play('tick'), 250 + i * 280 + 180); });
      if (th.length) { th.forEach(s => fresh.delete(s.dataset.a2)); const now = new Set(store.get('pp:seen', [])); $$('.stamp.thump', spread).forEach(s => now.add(s.dataset.a2)); store.set('pp:seen', [...now]); }
    };
    if (dir) { spread.classList.remove('turn-in-r', 'turn-in-l'); spread.classList.add(dir > 0 ? 'turn-out-l' : 'turn-out-r'); setTimeout(swap, 220); } else swap();
    $('#pbPrev').disabled = PB.page === 0;
    $('#pbNext').disabled = PB.page + step >= pages.length;
    $('#pbWhere').textContent = one ? `Page ${PB.page + 1} of ${pages.length}` : `Pages ${PB.page + 1}–${Math.min(pages.length, PB.page + 2)} of ${pages.length}`;
  }
  function pbTurn(d) {
    const { pages } = pbPages(), step = window.innerWidth < 760 ? 1 : 2, to = PB.page + d * step;
    if (to < 0 || to >= pages.length) return;
    PB.page = to; Sound.play('soft'); pbRender(d);
  }
  function pbShow(view) {
    $$('[data-pbview]').forEach(b => b.classList.toggle('on', b.dataset.pbview === view));
    $('#pbBook').hidden = view !== 'book'; $('#passportPages').hidden = view !== 'all';
  }
  $('#pbPrev').onclick = () => pbTurn(-1);
  $('#pbNext').onclick = () => pbTurn(1);
  $('#pbOpen').onclick = () => {
    const b = $('#pbBook'); b.classList.add('opening');
    Sound.play('soft');
    setTimeout(() => { b.classList.remove('closed', 'opening'); PB.page = 0; pbRender(); }, 520);
  };
  $$('[data-pbview]').forEach(b => b.onclick = () => pbShow(b.dataset.pbview));
  document.addEventListener('keydown', e => {
    if (!$('#passport').classList.contains('active') || $('#pbBook').hidden || $('#pbBook').classList.contains('closed')) return;
    if (e.key === 'ArrowRight') pbTurn(1); if (e.key === 'ArrowLeft') pbTurn(-1);
  });
  { let sx = null; const el = $('#pbSpread');
    el.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) pbTurn(dx < 0 ? 1 : -1); sx = null; }); }

  // =====================================================================
  // Unlock requirements + "you unlocked something" toasts
  // =====================================================================
  const stampCount = () => COUNTRIES.filter(stamped).length;
  const REQ = {
    ok(r) {
      if (!r) return true;
      if (r.lv) return XP.info().lvl >= r.lv;
      if (r.stamps) return stampCount() >= r.stamps;
      if (r.ach) return Object.keys(Achievements.got).length >= r.ach;
      if (r.tour != null) return Tour.regionDone(r.tour);
      if (r.tourAll) return Tour.allDone();
      return false;
    },
    label(r) {
      if (!r) return 'Free';
      if (r.lv) return `Reach level ${r.lv}`;
      if (r.stamps) return `Collect ${r.stamps} stamps (${stampCount()}/${r.stamps})`;
      if (r.ach) return `Unlock ${r.ach} achievements (${Object.keys(Achievements.got).length}/${r.ach})`;
      if (r.tour != null) return `Finish ${TOUR_REGIONS[r.tour]} in the World Tour`;
      if (r.tourAll) return 'Finish the whole World Tour';
      return '';
    }
  };
  const UNLOCK_KINDS = [
    ['avatar', 'Avatar', AVATARS, 'avatar'],
    ['theme', 'Game theme', THEMES, 'skin'],
    ['accent', 'App colour', ACCENTS, 'accent'],
    ['confetti', 'Confetti', CONFETTI_STYLES, 'confetti'],
    ['map', 'Map style', MAP_STYLES, 'mapStyle'],
    ['cover', 'Passport cover', COVERS, 'cover'],
    ['stamp', 'Stamp design', STAMP_STYLES, 'stampStyle']
  ];
  // The chosen item of a kind, falling back to the free one if it isn't unlocked
  function chosen(kind) {
    const [, , list, key] = UNLOCK_KINDS.find(k => k[0] === kind);
    const it = list.find(x => x[0] === settings[key]);
    return it && REQ.ok(it[2]) ? it : list[0];
  }
  const Unlocks = {
    check() {
      const stored = store.get('unlocksSeen', null), seen = new Set(stored || []), fresh = [];
      UNLOCK_KINDS.forEach(([kind, label, list]) => list.forEach(it => {
        const id = kind + ':' + it[0];
        if (it[2] && !seen.has(id) && REQ.ok(it[2])) { seen.add(id); fresh.push(`${label}: ${it[1]}`); }
      }));
      if (!fresh.length && stored) return;
      store.set('unlocksSeen', [...seen]);
      if (!stored) return;   // first run: quietly note what's already unlocked
      fresh.forEach(f => toast(`Unlocked — ${f}. Pick it in your Profile.`));
      if (fresh.length) setTimeout(() => Sound.play('unlock'), 500);
    }
  };

  // =====================================================================
  // Map styles
  // =====================================================================
  function activeStyle() {
    return chosen('map');
  }
  function renderGlobeSetting() {
    const el = $('#setGlobe'); if (!el) return;
    el.innerHTML = [[0, 'Flat map'], [1, '3D globe']].map(([v, l]) => `<button class="chip ${(settings.globe ? 1 : 0) === v ? 'on' : ''}" data-globe="${v}">${l}</button>`).join('');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-globe]'); if (!b) return;
    settings.globe = b.dataset.globe === '1'; saveSettings(); renderGlobeSetting();
    if (MapView.ready) MapView.setGlobe(settings.globe, true);
  });
  function applyMapStyle() { $('#mapWrap').dataset.style = activeStyle()[0]; }
  function renderStylePicker() {
    const cur = activeStyle()[0];
    $('#setStyles').innerHTML = MAP_STYLES.map(([id, name, need, sea, land]) => {
      const locked = !REQ.ok(need);
      return `<button class="style-card ${id === cur ? 'on' : ''} ${locked ? 'locked' : ''}" data-style-id="${id}" ${locked ? 'disabled' : ''}>
        <span class="style-swatch" style="--s1:${sea};--s2:${land}"></span>
        <b>${name}</b><small>${locked ? REQ.label(need) : id === cur ? 'In use' : 'Tap to use'}</small></button>`;
    }).join('');
  }

  // =====================================================================
  // Achievements & level page
  // =====================================================================
  const themeSwatch = it => `<span class="cp-theme" style="--t1:${it[3]};--t2:${it[4]};--t3:${it[5]};--t4:${it[6]}"><i></i><i></i><i></i></span>`;
  function previewOf(kind, it) {
    if (kind === 'avatar') return `<span class="cp-ava"><svg viewBox="0 0 24 24">${it[3]}</svg></span>`;
    if (kind === 'theme') return themeSwatch(it);
    if (kind === 'accent') return `<span class="cp-dot" style="--a:${settings.theme === 'dark' ? it[5] : it[3]}"></span>`;
    if (kind === 'map') return `<span class="style-swatch" style="--s1:${it[3]};--s2:${it[4]}"></span>`;
    if (kind === 'cover') return `<span class="cp-cover" style="--pc1:${it[3]};--pc2:${it[4]};--pcg:${it[5]}"><i></i></span>`;
    if (kind === 'stamp') return `<span class="cp-stamp" data-stamps="${it[0]}"><span class="stamp round" style="--sc:#1f6fb2;--rot:-6deg"><b>NL</b></span></span>`;
    const ic = { classic: '<rect x="5" y="6" width="5" height="3" transform="rotate(20 7 7)"/><rect x="14" y="12" width="5" height="3" transform="rotate(-30 16 13)"/><rect x="7" y="15" width="4" height="3"/>',
      stars: '<path d="M12 4l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5L4.8 9.2l5-.6z"/>', planes: '<path d="M3 11.5l18-7-4.5 16-4.5-6.5z"/><path d="M12 14l9-9.5"/>',
      globes: '<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="3.5" ry="8"/><path d="M4 12h16"/>', flags: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>' };
    return `<span class="cp-ava"><svg viewBox="0 0 24 24">${ic[it[0]]}</svg></span>`;
  }
  function renderCollection() {
    const total = UNLOCK_KINDS.reduce((a, [, , list]) => a + list.length, 0);
    const got = UNLOCK_KINDS.reduce((a, [, , list]) => a + list.filter(it => REQ.ok(it[2])).length, 0);
    $('#colTitle').textContent = `Your collection · ${got} of ${total} unlocked`;
    const flags = COUNTRIES.filter(stamped).sort((a, b) => a.n.localeCompare(b.n));
    $('#collection').innerHTML = UNLOCK_KINDS.map(([kind, label, list]) => {
      const cur = kind === 'avatar' && (settings.avatar || '').startsWith('flag:') ? null : chosen(kind)[0];
      const items = list.map(it => {
        const ok = REQ.ok(it[2]), on = it[0] === cur;
        return `<button class="col-item ${on ? 'on' : ''} ${ok ? '' : 'locked'}" data-kind="${kind}" data-id="${it[0]}" ${ok ? '' : 'disabled'}>
          ${previewOf(kind, it)}<b>${esc(it[1])}</b><small>${ok ? (on ? 'In use' : 'Tap to use') : esc(REQ.label(it[2]))}</small></button>`;
      }).join('');
      const flagRow = kind !== 'avatar' ? '' : `<p class="muted col-note">${flags.length ? 'Or use the flag of any country in your passport:' : 'Master a country (3 right in a row) and you can use its flag as your avatar too.'}</p>
        ${flags.length ? `<div class="col-flags">${flags.map(c => `<button class="col-flag ${settings.avatar === 'flag:' + c.a2 ? 'on' : ''}" data-kind="avatar" data-id="flag:${c.a2}" title="${esc(c.n)}"><img src="${flagUrl(c)}" alt="${esc(c.n)}"></button>`).join('')}</div>` : ''}`;
      return `<section class="col-group"><h4>${label}</h4><div class="col-grid">${items}</div>${flagRow}</section>`;
    }).join('');
  }
  $('#collection').addEventListener('click', e => {
    const b = e.target.closest('[data-kind]:not([disabled])');
    if (!b) return;
    const { kind, id } = b.dataset, key = UNLOCK_KINDS.find(k => k[0] === kind)[3];
    settings[key] = id; saveSettings();
    if (kind === 'accent') applyAccent();
    if (kind === 'theme') applyTheme();
    if (kind === 'map') applyMapStyle();
    if (kind === 'confetti') { Confetti.preview = id; Confetti.burst(90); }
    renderXpPill();
    const ava = $('.lvl-ava'); if (ava) ava.innerHTML = avatarHTML();
    renderCollection();
  });
  function showProfile() {
    game = null;
    stopTimers();
    const { lvl, into, need } = XP.info();
    const got = Achievements.got;
    const nextTitle = TITLES.find(([min]) => min > lvl);
    $('#profileHead').innerHTML = `
      <div class="lvl-badge"><small>Level</small><b>${lvl}</b><span class="lvl-ava">${avatarHTML()}</span></div>
      <div class="lvl-info">
        <p class="eyebrow">${XP.total.toLocaleString('en-US')} XP earned</p>
        <h2 class="r-title">${XP.title(lvl)}</h2>
        <div class="xp-track"><i style="width:${into / need * 100}%"></i></div>
        <p class="muted">${need - into} XP to level ${lvl + 1}${nextTitle ? ` · “${nextTitle[1]}” at level ${nextTitle[0]}` : ''}</p>
      </div>`;
    $('#achTitle').textContent = `Achievements · ${Object.keys(got).length} of ${ACHIEVEMENTS.length}`;
    $('#achGrid').innerHTML = ACHIEVEMENTS.map(([id, title, desc]) => `
      <div class="ach ${got[id] ? 'on' : ''}">
        <span class="ach-icon">${ICON.trophy}</span>
        <div><b>${esc(title)}</b><span>${esc(desc)}</span>${got[id] ? `<small>Unlocked ${new Date(got[id]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small>` : ''}</div>
      </div>`).join('');
    renderCollection();
    Confetti.flagImages();
    $('#titleList').innerHTML = TITLES.map(([min, name]) => `<span class="title-chip ${lvl >= min ? 'on' : ''}">Lv ${min} · ${name}</span>`).join('');
    $('#xpHow').textContent = 'Earn XP for every right answer (+10, more on a streak), +2 for trying, +20 per finished game and +50 per achievement.';
    showScreen('profile');
  }

  // =====================================================================
  // Settings page
  // =====================================================================
  // ---------- What's new (release notes) ----------
  const RELEASES = window.GEO_RELEASES || [];
  const groupLabel = g => (GROUPS.find(x => x[0] === g) || [, ''])[1];
  function whereText(spec) {
    if (!spec) return '';
    const [k, arg] = spec.split(':');
    if (k === 'mode') { const m = MODES[arg]; return m ? `Home → ${groupLabel(m.group)} → ${m.title}` : ''; }
    return ({ 'home:daily': 'Home → Daily Challenge (top of the page)', tour: 'Home → World Tour (top of the page)', passport: 'Home → You & your stats → Passport',
      'profile:collection': 'Tap your level (top right) → Your collection', 'profile:ach': 'Tap your level (top right) → Achievements',
      'archive': 'Home → under the Daily Challenge → Past challenges', 'home:foryou': 'Home → For you (below the Daily Challenge)', 'settings:news': 'Settings → What’s new', 'settings:countries': 'Settings → Which countries count', 'settings:styles': 'Settings → Map style',
      'settings:backup': 'Settings → Your progress', 'settings:install': 'Settings → Install as an app', 'settings:look': 'Settings → Look & feel' })[spec] || '';
  }
  const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  function renderNews() {
    $('#newsVersion').innerHTML = `You’re on <b>version ${APP_VERSION}</b>. Here’s what changed in each update and where to find it.`;
    $('#newsList').innerHTML = RELEASES.map((r, i) => `
      <details class="news-rel" ${i === 0 ? 'open' : ''}>
        <summary><span class="news-v">v${r.v}</span><b>${esc(r.title)}</b><small>${fmtDay(r.date)}</small></summary>
        <ul>${r.items.map(([text, spec]) => `<li><span>${esc(text)}${spec ? `<small class="news-where">${esc(whereText(spec))}</small>` : ''}</span>
          ${spec && spec !== 'settings:news' ? `<button class="btn small" data-goto="${spec}">Show me</button>` : ''}</li>`).join('')}</ul>
      </details>`).join('');
    store.set('seenVersion', APP_VERSION);
    $('#settingsBtn').classList.remove('has-news');
  }
  function spotlight(el) {
    if (!el) return;
    setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      $$('.spotlight').forEach(x => x.classList.remove('spotlight'));
      void el.offsetWidth; el.classList.add('spotlight');
      setTimeout(() => el.classList.remove('spotlight'), 2400);
    }, 120);
  }
  function goTo(spec) {
    const [k, arg] = spec.split(':');
    if (k === 'mode' || k === 'home') {
      goHome({ restore: false }); homeShowAll();
      spotlight(arg === 'daily' ? $('#dailyCard [data-mode="daily"]') : $(`#modeGroups [data-mode="${arg}"]`));
    } else if (k === 'tour') { goHome({ restore: false }); spotlight($('#dailyCard [data-mode="tour"]')); }
    else if (k === 'archive') { goHome({ restore: false }); spotlight($('#arcOpen')); }
    else if (spec === 'home:foryou') { goHome({ restore: false }); spotlight($('#forYou')); }
    else if (k === 'passport') { goHome({ restore: false }); homeShowAll(); spotlight($('#modeGroups [data-mode="passport"]')); }
    else if (k === 'profile') { startGame('profile'); spotlight(arg === 'collection' ? $('#colTitle') : $('#achTitle')); }
    else if (k === 'settings') spotlight($('#set-' + arg));
  }
  $('#newsList').addEventListener('click', e => { const b = e.target.closest('[data-goto]'); if (b) goTo(b.dataset.goto); });

  function showSettings() {
    stopTimers();
    rng = Math.random;
    game = null;
    MapView.prepare($('#quizMapSlot'));
    renderSettings();
    showScreen('settings');
  }
  function renderLook() {
    const cur = chosen('theme')[0];
    $('#setSkins').innerHTML = THEMES.map(it => { const ok = REQ.ok(it[2]);
      return `<button class="col-item ${it[0] === cur ? 'on' : ''} ${ok ? '' : 'locked'}" data-skin-pick="${it[0]}" ${ok ? '' : 'disabled'}>${themeSwatch(it)}<b>${esc(it[1])}</b><small>${ok ? (it[0] === cur ? 'In use' : 'Tap to use') : esc(REQ.label(it[2]))}</small></button>`; }).join('');
    $('#setSeasons').innerHTML = [['auto', `Follow the real season (${SEASON_NAMES[Seasons.real()]})`], ['winter', '❄️ Winter'], ['spring', '🌸 Spring'], ['summer', '☀️ Summer'], ['autumn', '🍂 Autumn'], ['off', 'Off']]
      .map(([v, l]) => `<button class="chip ${settings.seasons === v ? 'on' : ''}" data-season-pick="${v}">${l}</button>`).join('');
  }
  document.addEventListener('click', e => {
    const sk = e.target.closest('[data-skin-pick]:not([disabled])');
    if (sk) { settings.skin = sk.dataset.skinPick; saveSettings(); applyTheme(); renderLook(); return; }
    const se = e.target.closest('[data-season-pick]');
    if (se) { settings.seasons = se.dataset.seasonPick; saveSettings(); Seasons.apply(); renderLook(); }
  });
  function renderSettings() {
    renderLook();
    renderAutoBackup();
    renderGlobeSetting();
    renderNews();
    $('#setCountries').innerHTML = OPTIONAL.map(([a2, name, note]) => `
      <label class="toggle"><input type="checkbox" data-excl="${a2}" ${settings.excluded.includes(a2) ? '' : 'checked'}>
        <img src="flags/${a2}.svg" alt=""><span><b>${name}</b><small>${note}</small></span></label>`).join('');
    $('#setCount').textContent = `You’re playing with ${ACTIVE.length} countries.`;
    $('#setDifficulty').innerHTML = chips('difficulty');
    $('#setLength').innerHTML = chips('length');
    $('#setTimer').innerHTML = chips('timer');
    $('#setLives').innerHTML = chips('lives');
    $('#setVolume').innerHTML = chipRow([['quiet', 'Quiet'], ['normal', 'Normal'], ['loud', 'Loud']], settings.volume || 'normal', 'volume-set');
    $('#setTaps').innerHTML = chipRow([['on', 'On'], ['off', 'Off']], settings.taps === false ? 'off' : 'on', 'taps-set');
    $('#setTheme').innerHTML = chipRow([['light', 'Light'], ['dark', 'Dark']], settings.theme, 'theme-set');
    $('#setSound').innerHTML = chipRow([['on', 'On'], ['off', 'Off']], settings.muted ? 'off' : 'on', 'sound-set');
    renderStylePicker();
    Install.renderSettings();
  }
  $('#settings').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (chip && handleChip(chip)) { renderSettings(); return; }
    const sc = e.target.closest('.style-card:not([disabled])');
    if (sc) { settings.mapStyle = sc.dataset.styleId; saveSettings(); applyMapStyle(); renderSettings(); return; }
    if (e.target.closest('#presetUN')) { settings.excluded = OPTIONAL.map(o => o[0]); saveSettings(); refreshActive(); renderSettings(); toast('Now using the 193 UN member states.'); }
    if (e.target.closest('#preset197')) { settings.excluded = []; saveSettings(); refreshActive(); renderSettings(); toast('Now using all 197 countries.'); }
  });
  $('#settings').addEventListener('change', e => {
    const box = e.target.closest('[data-excl]');
    if (!box) return;
    const a2 = box.dataset.excl;
    settings.excluded = settings.excluded.filter(x => x !== a2);
    if (!box.checked) settings.excluded.push(a2);
    saveSettings(); refreshActive(); renderSettings();
  });
  $('#exportBtn').onclick = () => {
    const data = {};
    store.keys().forEach(k => { data[k] = localStorage.getItem(k); });
    const blob = new Blob([JSON.stringify({ app: 'wayfinder', version: 1, saved: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `wayfinder-backup-${dayKey()}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Backup saved to your Downloads.');
  };
  $('#importBtn').onclick = () => $('#importFile').click();
  $('#importFile').onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result);
        if (json.app !== 'wayfinder' || !json.data) throw new Error('Not a Wayfinder backup');
        if (!confirm('Replace your current progress with this backup?')) return;
        store.keys().forEach(k => localStorage.removeItem(k));
        Object.entries(json.data).forEach(([k, v]) => { if (k.startsWith('wayfinder:')) localStorage.setItem(k, v); });
        location.reload();
      } catch (err) { toast('That file isn’t a Wayfinder backup.'); }
    };
    reader.readAsText(file);
    e.target.value = '';
  };
  $('#resetBtn2').onclick = () => { if (confirmReset()) renderSettings(); };
  function renderAutoBackup() {
    const b = AutoBackup.latest(), el = $('#autoBackupInfo');
    if (!el) return;
    if (!b) { el.textContent = 'No automatic backup yet.'; $('#restoreAutoBtn').hidden = true; return; }
    const when = new Date(b.saved).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    el.innerHTML = `Automatic backup: <b>${when}</b> · ${b.reason === 'update' ? `made just before updating from v${b.version}` : `first save (v${b.version})`}. A fresh one replaces it before every update.`;
    $('#restoreAutoBtn').hidden = false;
  }
  $('#restoreAutoBtn').onclick = () => {
    if (!confirm('Put back your progress from the automatic backup? Anything you did after it was made will be replaced.')) return;
    if (AutoBackup.restore()) location.reload(); else toast('The automatic backup couldn’t be read.');
  };
  renderAutoBackup();

  // =====================================================================
  // "Install as an app" — a one-tap button where the browser allows it,
  // clear instructions where it doesn't (iPhone/iPad, Safari on Mac, Firefox)
  // =====================================================================
  const SHARE_ICON = '<svg class="share-ic" viewBox="0 0 24 24" aria-label="Share"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M6 11H5v10h14V11h-1"/></svg>';
  const Install = {
    deferred: null,
    isStandalone: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    isWeb: () => location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1',
    platform() {
      const ua = navigator.userAgent;
      const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      if (iOS) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'ios-other' : 'ios';
      if (/Android/.test(ua)) return /Firefox/.test(ua) ? 'android-firefox' : 'android';
      if (/Firefox/.test(ua)) return 'firefox';
      if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)) return 'mac-safari';
      return 'chromium';
    },
    howTo() {
      switch (this.platform()) {
        case 'ios': return `Tap the Share button ${SHARE_ICON} at the bottom (or top) of Safari, then <b>Add to Home Screen</b>.`;
        case 'ios-other': return `Tap the Share button ${SHARE_ICON} next to the address bar, then <b>Add to Home Screen</b>.`;
        case 'mac-safari': return 'In the menu bar choose <b>File → Add to Dock</b>.';
        case 'android-firefox': return 'Tap the <b>⋮</b> menu, then <b>Install</b>.';
        case 'android': return 'Tap the <b>⋮</b> menu, then <b>Install app</b> (or <b>Add to Home screen</b>).';
        case 'firefox': return 'Firefox can’t install apps on computers — open this page in <b>Chrome</b>, <b>Edge</b> or <b>Safari</b> to install it.';
        default: return 'Click the install icon at the right end of the address bar, or open the browser menu (⋮) and choose <b>Install Wayfinder</b>.';
      }
    },
    showBanner(force = false) {
      if (this.isStandalone() || !this.isWeb()) return;
      if (!force && Date.now() - store.get('installDismissed', 0) < 7 * 864e5) return;
      if (!force && document.body.classList.contains('in-game')) return;
      // In Chrome/Edge only offer it once the browser confirms it can install (one tap)
      if (!force && this.platform() === 'chromium' && !this.deferred) return;
      const can = !!this.deferred;
      $('#ibMsg').innerHTML = can ? 'Play offline from your home screen or desktop — it only takes a tap.' : this.howTo();
      $('#ibInstall').hidden = !can;
      $('#ibLater').textContent = can ? 'Not now' : 'Got it';
      $('#installBanner').hidden = false;
    },
    hideBanner() { $('#installBanner').hidden = true; },
    async prompt() {
      if (!this.deferred) { this.showBanner(true); return; }
      const ev = this.deferred;
      this.deferred = null;
      this.hideBanner();
      ev.prompt();
      try { const { outcome } = await ev.userChoice; if (outcome !== 'accepted') store.set('installDismissed', Date.now()); } catch (e) { /* ignore */ }
      this.renderSettings();
    },
    renderSettings() {
      const web = this.isWeb() && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1';
      $('#installWeb').hidden = !web;
      $('#installLocal').hidden = web;
      if (this.isStandalone()) {
        $('#installStatus').textContent = 'You’re using the installed app. Nice!';
        $('#installWeb').hidden = true; $('#installLocal').hidden = true;
        return;
      }
      if (web) {
        $('#installStatus').textContent = '';
        $('#installHow').innerHTML = this.deferred ? 'Your browser can install Wayfinder in one tap:' : this.howTo();
        $('#installNowBtn').hidden = !this.deferred;
      } else {
        $('#installStatus').textContent = location.protocol.startsWith('http')
          ? 'You’re running Wayfinder through the launcher, so you can install it now (step 2).'
          : 'You opened index.html directly, which is fine for playing. To install it as an app on this Mac, start it with the launcher first (step 1).';
      }
    }
  };
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    Install.deferred = e;
    Install.showBanner(!$('#installBanner').hidden);
    if ($('#settings').classList.contains('active')) Install.renderSettings();
  });
  window.addEventListener('appinstalled', () => {
    Install.deferred = null;
    Install.hideBanner();
    toast('Wayfinder is installed — find it on your home screen or in your apps.');
  });
  $('#ibInstall').onclick = () => Install.prompt();
  $('#installNowBtn').onclick = () => Install.prompt();
  $('#ibLater').onclick = () => { store.set('installDismissed', Date.now()); Install.hideBanner(); };

  // =====================================================================
  // Keyboard
  // =====================================================================
  document.addEventListener('keydown', e => {
    const active = ($('.screen.active') || {}).id;
    if (!$('#setupSheet').hidden) { if (e.key === 'Escape') closeSetup(); return; }
    if (e.key === 'Escape' && active !== 'home' && active !== 'results') { goHome(); return; }
    if (active !== 'quiz' || !game || game.mode === 'nameall' || !game.questions || e.target.matches('input')) return;
    const q = current();
    if (q.type === 'card' && !q.flipped && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flipCard(); return; }
    if (q.type === 'wordle' && !game.answered && !e.metaKey && !e.ctrlKey && !e.altKey && (/^[a-z]$/i.test(e.key) || e.key === 'Backspace' || e.key === 'Enter')) { e.preventDefault(); wdKey(q, e.key); return; }
    if (/^[1-4]$/.test(e.key) && !game.answered) {
      const b = $$('.option', els.options)[Number(e.key) - 1];
      if (b) b.click();
    } else if (e.key === 'Enter' && game.answered) {
      e.preventDefault(); next();
    }
  });

  // =====================================================================
  // Boot
  // =====================================================================
  refreshActive();
  applyMapStyle();
  applyTheme();
  applySound();
  renderXpPill();
  { const firstTime = !store.get('unlocksSeen', null); Unlocks.check();
    if (firstTime && XP.total > 0) setTimeout(() => toast('New: avatars, app colours, confetti and more to unlock — see Your collection under Achievements.'), 3000); }
  { const seen = store.get('seenVersion', null);
    if (seen !== APP_VERSION) {
      const returning = seen || XP.total > 0;
      if (returning) {
        $('#settingsBtn').classList.add('has-news');
        setTimeout(() => toast(`Wayfinder updated to v${APP_VERSION} — see what’s new in Settings.`), 1800);
      } else store.set('seenVersion', APP_VERSION);   // brand-new player: nothing to catch up on
    } }
  renderHome();
  setTimeout(() => MapView.load().catch(() => {}), 30);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadController = !!navigator.serviceWorker.controller;
    let backedUp = false;   // one backup per update
    const backupBeforeUpdate = () => {
      if (backedUp || !hadController) return;   // first install: nothing to update yet
      backedUp = AutoBackup.make('update');
      renderAutoBackup();
    };
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(reg => {
        // An update is downloading: save a fresh backup first (the old one is removed only after)
        reg.addEventListener('updatefound', backupBeforeUpdate);
        if (reg.installing || reg.waiting) backupBeforeUpdate();
        reg.update().catch(() => {});
      })
      .catch(() => {});
    // A new version finished downloading: reload into it (but never in the middle of a game)
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      backupBeforeUpdate();   // last chance: still running the old version, progress untouched
      const go = () => { if (reloaded) return; reloaded = true; location.reload(); };
      if (!document.body.classList.contains('in-game')) { toast('Wayfinder was updated — loading the new version…'); setTimeout(go, 1200); }
      else { toast('An update is ready — it will load when you go back to the home screen.'); $('#brandBtn').addEventListener('click', go, { once: true }); $('#quitBtn').addEventListener('click', go, { once: true }); }
    });
  }
  // hide the loading screen once everything is ready (kept up long enough to read, ~1.2s at most)
  (() => {
    const sp = $('#splash'); if (!sp) return;
    const wait = Math.max(0, 1200 - performance.now());
    setTimeout(() => { sp.classList.add('gone'); setTimeout(() => sp.remove(), 600); }, wait);
  })();
  // First visit: offer to install (Chrome/Edge show it as soon as the browser says it can install)
  setTimeout(() => Install.showBanner(), 2500);
  if (Install.isWeb() && !Install.isStandalone()) {
    $('.foot').insertAdjacentHTML('beforeend', ' <button class="link-btn" id="footInstall">Install as an app</button>');
    $('#footInstall').onclick = () => Install.prompt();
  }
})();
