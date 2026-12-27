// decisions.js – what every card and the game follow (design/couch-games/07-LOOK.md, 09-SCREENS.md; first set 26 October). The tokens and decisions card
// (tokens/decisions.html) prints this; lib/place.js and lib/layers.js read the camera, the sizes and the motion
// from it. Where an older card disagrees, this file and 07-LOOK.md win.
(function () {
  const D = {
    date: '26 October',
    // ── the camera: one, from above at a slant, following Harold through joined areas
    camera: {
      // how near the night is seen: big cells across and down that have to fit in. The new rooms set the measure (25 December)
      near: [36, 25],
      low: 15,          // the rows instead, where the window is low and wide (a phone held sideways): he is as large as upright
      view: 'from above, at a slant',
      room: { cols: 160, rows: 45, cw: 8, ch: 16 },         // the big grid: what you play with sits here
      texture: { cw: 6, ch: 12 },                          // the small marks' grid at 56K (213 × 60 a room)
      ground: 1.8,      // a circle on the ground is 1.8× as wide as tall on screen: a ring is an ellipse
      moon: [-0.55, -0.62],   // up and to the left; shadows fall down and to the right
      sort: 'feet',     // everything standing is drawn in order of where its feet are
      rules: [
        'the camera follows harold through joined areas; a puzzle area fits the smallest view',
        'the ground is seen at a slant: a ring on it is 1.8 times as wide as tall',
        'what stands rises up the screen; everything is sorted by its feet',
        'tall things stand behind the walk area – nobody walks behind a tree',
        'the moon is up and to the left; shadows fall down and to the right',
        'holes go through the page: the night below shows through them',
      ],
    },
    // ── the two sizes (07-LOOK.md: two sizes)
    sizes: {
      big: { px: 16, for: 'the cast, signs, loose letters, words, the status line – a gap of ink round each' },
      small: { px: 12, for: 'texture: grass, stone, soil, leaves, water, mist – it comes loose and settles, nobody picks it up' },
      tiers: [['14.4K', 24], ['28.8K', 18], ['33.6K', 14], ['56K', 12]],   // the texture's cell as friends come home; the big size never changes
    },
    type: {
      face: 'VT323',
      rules: ['every glyph is VT323 – never a system font in the world', 'things are upright; voices and thoughts are italic',
        'en dashes, never em dashes; no tilde (VT323 draws it like an N)', 'plain lowercase captions',
        'shade blocks only for built things and the ui, never for the world'],
    },
    // ── the palette: Voyager's six, tints mixed from them, and two sets kept for one thing each (keys of Webkeeper.P)
    palette: {
      six: [['ink', 'ink'], ['ocean', 'ocean'], ['phosphor', 'phosphor'], ['beige', 'beige'], ['red', 'signal red'], ['yellow', 'duck yellow']],
      tints: [['inkUp', 'ink up'], ['tealUp', 'teal up'], ['tealHi', 'teal hi'], ['phosphorDim', 'phosphor dim'], ['phosphorDeep', 'phosphor deep'],
        ['beigeDim', 'beige dim'], ['yellowDim', 'yellow dim'], ['redDim', 'red dim'], ['burgundy', 'burgundy']],
      named: [['brown', 'mishka'], ['brownDim', 'mishka shadow']],
      rules: ['harold is the only duck-yellow thing on screen', 'mishka\'s brown is for mishka; the rainbow\'s six for the rainbow',
        'tints are mixes of the six – never a new hue', 'ink is the darkest tone: shade is fewer, dimmer marks', 'flat colours: no blur, no glow, no smooth gradients'],
    },
    // ── each page's colours (07-LOOK.md: each page's colours). A place's `grade` names one of these; lib/brushes.js
    // grade() resolves it and every brush, layer, the sky, the mist, the light and the GPU's marks paint through it.
    // A colour is a palette key (Webkeeper.P), a hex, or a mix [a, b, k] of two of them – never a new hue.
    //   roles   the five of 07: dark, ground, lead, light, accent (the caption and the engine's slots read them)
    //   map     the brushes are written in the meadow's keys; map re-keys them for the whole page (phosphorDeep: the
    //           grass's dark, tealHi: the moonlight, beige: the lit tops …) – Dead Cells' gradient map, in keys
    //   surface the same, for one surface only (grass, tall, short, dry, reeds, moss, fur, soil, dug, pebble, flowers,
    //           stone, brick, pillar, wood, plank, leaf, water, mist, sky, deep, moon, light); a brush's own name
    //           first, then its group (tall → grass), then map
    //   things  what the layers draw in it: frame (signs, lamp posts, page frames), letters (loose letters at rest),
    //           flame and halo (a lamp's), motes (fireflies: bright, dim – null: none), moon, think (Harold's mind)
    //   lit     the light field: ambient (replaces the place's), pools (× each pool's strength), rad (× its reach), glow
    //           (× the GPU's lamp glow), blink (lamps on and off in steps)
    // The meadow re-keys nothing: chapter 0 and the prologue look as they did before the grade was read. `night` is
    // the meadow; `indoors` (the prologue, the room inside the yard's page) keeps chapter 0's colours too, until the
    // couch's own grade has been judged in lab 7 – then 0.1 can say `couch`.
    gradeAlias: { night: 'meadow', indoors: 'meadow' },
    grades: {
      couch: {
        page: 'the couch', chapter: '–', test: 'a warm room with one green rectangle',
        // (the dark is ink warmed with red dim, not ink up: ink up is a cold teal next to the red and the room went cold;
        // the accent is Harold in his seat – duck yellow is his alone, so nothing else takes it)
        roles: { dark: ['ink', 'redDim', 0.18], ground: 'redDim', lead: 'beige', light: 'beige', accent: 'yellow' },
        map: { phosphorDeep: ['ink', 'redDim', 0.6], phosphorDim: 'redDim', tealUp: ['redDim', 'beigeDim', 0.35], tealHi: ['redDim', 'beige', 0.45],
          ocean: ['inkUp', 'redDim', 0.4], yellowDim: ['redDim', 'beige', 0.3] },
        surface: {
          // the one green rectangle: the TV's phosphor, lying on the floor as the pool
          water: { ocean: 'phosphorDeep', tealUp: 'phosphorDim', tealHi: 'phosphor', beige: 'phosphor', beigeDim: 'phosphorDim' },
          leaf: { phosphorDeep: ['ink', 'burgundy', 0.5], phosphorDim: 'burgundy', yellowDim: ['burgundy', 'beige', 0.3] },
          mist: { tealUp: ['inkUp', 'redDim', 0.5], tealHi: ['redDim', 'beigeDim', 0.5] },
          sky: { ocean: ['inkUp', 'redDim', 0.3], tealUp: ['inkUp', 'redDim', 0.6], tealHi: 'beigeDim' },
          flowers: { redDim: 'beigeDim', red: 'beige', tealUp: 'beigeDim', tealHi: 'beige' },
        },
        things: { flame: 'beige', halo: ['beigeDim', 'beige'], motes: ['beige', 'beigeDim'] },
        lit: { ambient: 0.24 },
      },
      meadow: {
        page: 'the meadow', chapter: '0', test: 'a green meadow at night',
        roles: { dark: 'ink', ground: 'phosphorDeep', lead: 'tealHi', light: 'beigeDim', accent: 'beige' },
      },
      camp: {
        page: 'the camp', chapter: '–', test: 'the only warm-lit place outdoors',
        roles: { dark: 'ink', ground: 'beigeDim', lead: 'red', light: ['beige', 'red', 0.3], accent: 'phosphor' },
        // trampled ground and ash, dark away from the fire; what faces the fire is lit red and bone, not by the moon
        map: { phosphorDeep: ['ink', 'beigeDim', 0.3], phosphorDim: ['redDim', 'beigeDim', 0.5], tealUp: ['ink', 'redDim', 0.6], tealHi: ['red', 'beige', 0.45],
          ocean: ['ink', 'redDim', 0.45], yellowDim: ['red', 'beige', 0.3] },
        surface: {
          leaf: { phosphorDeep: ['ink', 'redDim', 0.45], phosphorDim: ['ink', 'redDim', 0.7], yellowDim: ['redDim', 'red', 0.5] },
          water: { ocean: ['ink', 'ocean', 0.6], tealUp: ['ocean', 'redDim', 0.5], tealHi: ['red', 'beige', 0.35] },
          mist: { tealUp: ['ink', 'beigeDim', 0.35], tealHi: ['beigeDim', 'redDim', 0.3] },
          flowers: { beigeDim: 'redDim', beige: 'red', tealUp: 'redDim', tealHi: 'red' },
        },
        things: { flame: 'beige', halo: ['red', 'beige'], motes: ['red', 'beige'] },
        lit: { ambient: 0.18, pools: 1.5, rad: 1.45, glow: 1.3 },
      },
      guestbook: {
        page: 'the guestbook meadow', chapter: '1', test: 'an exercise book at night',
        roles: { dark: ['ink', 'ocean', 0.5], ground: 'beigeDim', lead: 'beige', light: ['tealHi', 'ink', 0.35], accent: 'red' },
        // paper: beige dim strokes over a blue-black page, the lit ones a little paler, like rules in ink
        map: { phosphorDeep: ['ocean', 'beigeDim', 0.45], phosphorDim: 'beigeDim', tealUp: ['ocean', 'beigeDim', 0.62], tealHi: ['beigeDim', 'beige', 0.45],
          ocean: ['ink', 'ocean', 0.7], yellowDim: 'beige' },
        surface: {
          leaf: { phosphorDeep: ['ocean', 'beigeDim', 0.5], phosphorDim: 'beigeDim', yellowDim: 'beige' },
          water: { ocean: ['ink', 'ocean', 0.8], tealUp: ['ocean', 'tealHi', 0.3], tealHi: ['tealHi', 'beigeDim', 0.4] },
          flowers: { beigeDim: 'redDim', beige: 'red', tealUp: 'redDim', tealHi: 'red' },
          mist: { tealUp: ['ocean', 'tealHi', 0.3], tealHi: ['tealHi', 'ink', 0.3] },
        },
        things: { flame: 'beige', halo: [['tealHi', 'ink', 0.3], 'beigeDim'], motes: [['tealHi', 'ink', 0.2], ['tealHi', 'ink', 0.5]] },
        lit: { pools: 0.8 },
      },
      midi: {
        page: 'the MIDI hall', chapter: '2', test: 'a dark hall in cold light, with red velvet',
        roles: { dark: 'ink', ground: 'ocean', lead: 'tealHi', light: 'tealHi', accent: 'burgundy' },
        // a dark floor: most of it ocean on ink, lit only where the cold beams fall
        map: { phosphorDeep: ['ink', 'ocean', 0.75], phosphorDim: 'ocean', tealUp: ['ocean', 'tealUp', 0.5], beige: ['tealHi', 'beige', 0.5], beigeDim: ['ocean', 'tealUp', 0.6],
          yellowDim: 'tealUp', redDim: ['ink', 'burgundy', 0.5] },
        surface: {
          // the lab's trees stand in for the hall's velvet (speaker cloth, the jukebox's curtain): the accent, dark
          leaf: { phosphorDeep: ['ink', 'burgundy', 0.3], phosphorDim: ['ink', 'burgundy', 0.55], yellowDim: ['ink', 'burgundy', 0.8], beige: ['burgundy', 'beige', 0.25] },
          flowers: { redDim: ['ink', 'burgundy', 0.6], red: 'burgundy', beigeDim: ['ink', 'burgundy', 0.6], beige: 'burgundy', tealUp: ['ink', 'burgundy', 0.6], tealHi: 'burgundy' },
        },
        things: { flame: 'tealHi', halo: ['tealUp', 'tealHi'], motes: ['tealHi', 'tealUp'] },
        lit: { ambient: 0.16, pools: 1.4, glow: 1.3 },
      },
      frames: {
        page: 'the frames canyon', chapter: '3', test: 'grey, square and evenly lit',
        roles: { dark: 'inkUp', ground: ['beigeDim', 'inkUp', 0.5], lead: 'beige', light: ['beigeDim', 'inkUp', 0.3], accent: 'phosphorDim' },
        map: { phosphorDeep: ['inkUp', 'beigeDim', 0.3], phosphorDim: ['inkUp', 'beigeDim', 0.55], tealUp: ['inkUp', 'beigeDim', 0.45], tealHi: ['beigeDim', 'beige', 0.25],
          ocean: ['inkUp', 'beigeDim', 0.2], redDim: ['inkUp', 'beigeDim', 0.4], red: 'beigeDim', yellowDim: 'beigeDim', burgundy: 'beigeDim' },
        surface: {
          flowers: { inkUp: 'inkUp', ink: 'inkUp', redDim: ['inkUp', 'phosphorDim', 0.6], red: 'phosphorDim', beigeDim: ['inkUp', 'phosphorDim', 0.6], beige: 'phosphorDim',
            tealUp: ['inkUp', 'phosphorDim', 0.6], tealHi: 'phosphorDim' },
        },
        things: { flame: 'beigeDim', halo: null, motes: null },
        lit: { ambient: 0.6, pools: 0, glow: 0 },
      },
      // the fair switched off (a second ground for its gate, to choose from: ?fair=dense): the meadow's strokes in the fair's red and bone
      fairground: {
        page: 'the offline fair', chapter: '1', test: 'a fair at night with the power off',
        roles: { dark: 'ink', ground: 'redDim', lead: 'redDim', light: 'beigeDim', accent: null },
        map: { phosphorDeep: ['ink', 'redDim', 0.34], phosphorDim: ['ink', 'redDim', 0.62], tealUp: ['ink', 'beigeDim', 0.34], tealHi: ['ink', 'beigeDim', 0.62], beige: ['ink', 'beigeDim', 0.85], beigeDim: ['ink', 'beigeDim', 0.6],
          ocean: ['ink', 'redDim', 0.24], yellowDim: ['redDim', 'beigeDim', 0.45] },
        surface: {},
        things: { flame: 'red', halo: ['redDim', 'beigeDim'], motes: ['redDim', 'beigeDim'] },
        lit: {},
      },
      bazaar: {
        page: 'the bazaar', chapter: '4', test: 'a market that won\'t stop blinking',
        roles: { dark: ['ink', 'burgundy', 0.3], ground: 'redDim', lead: 'red', light: 'beige', accent: 'yellowDim' },
        map: { phosphorDeep: ['ink', 'redDim', 0.7], phosphorDim: 'redDim', tealUp: ['redDim', 'burgundy', 0.5], tealHi: ['burgundy', 'beige', 0.3],
          ocean: ['ink', 'redDim', 0.5], yellowDim: ['red', 'beige', 0.2] },
        surface: {
          leaf: { phosphorDeep: ['ink', 'red', 0.45], phosphorDim: 'red', yellowDim: 'beige' },
          flowers: { tealUp: 'redDim', tealHi: 'red' },
        },
        things: { flame: 'red', halo: ['red', 'beige'], motes: ['red', 'beige'] },
        lit: { blink: true },
      },
      den: {
        page: 'the den', chapter: '4', test: 'the darkest room in the game',
        roles: { dark: 'ink', ground: 'inkUp', lead: 'redDim', light: 'redDim', accent: null },
        map: { phosphorDeep: ['ink', 'inkUp', 0.5], phosphorDim: ['ink', 'inkUp', 0.75], tealUp: ['inkUp', 'redDim', 0.25], tealHi: ['inkUp', 'redDim', 0.5], beige: ['redDim', 'beigeDim', 0.4],
          beigeDim: ['inkUp', 'beigeDim', 0.35], ocean: ['ink', 'inkUp', 0.5], yellowDim: ['inkUp', 'redDim', 0.4], red: 'redDim' },
        things: { frame: ['inkUp', 'beigeDim', 0.65], letters: 'beigeDim', flame: 'redDim', halo: ['redDim', ['redDim', 'beigeDim', 0.3]], motes: null },
        lit: { ambient: 0.1, pools: 1, glow: 0.9 },
      },
      site: {
        page: 'the building site', chapter: '5', test: 'the palest, dustiest page',
        roles: { dark: 'ink', ground: 'beigeDim', lead: 'red', light: 'beige', accent: 'red' },
        map: { phosphorDeep: ['inkUp', 'beigeDim', 0.62], phosphorDim: ['beigeDim', 'beige', 0.2], tealUp: ['beigeDim', 'ocean', 0.25], tealHi: ['beigeDim', 'beige', 0.65],
          ocean: ['ocean', 'beigeDim', 0.3], yellowDim: ['beigeDim', 'beige', 0.5] },
        surface: {
          leaf: { phosphorDeep: ['ink', 'redDim', 0.7], phosphorDim: 'redDim', yellowDim: 'red' },
          flowers: { beigeDim: 'redDim', beige: 'red', tealUp: 'redDim', tealHi: 'red' },
          mist: { tealUp: ['beigeDim', 'ink', 0.4], tealHi: 'beigeDim' },
          sky: { ink: ['ink', 'ocean', 0.5] },
        },
        things: { frame: 'red', flame: 'beige', halo: ['beige', 'beige'], motes: ['beigeDim', ['beigeDim', 'ink', 0.4]] },
        lit: { ambient: 0.5, glow: 1.2 },
      },
      sea: {
        page: 'the 404 sea', chapter: '6', test: 'the only magenta in the game',
        roles: { dark: 'ink', ground: 'tealUp', lead: 'tealHi', light: 'beigeDim', accent: 'missing' },
        // rows of teal, lighter than the hall's floor: open water under the beam
        map: { phosphorDeep: ['ocean', 'tealUp', 0.35], phosphorDim: 'tealUp', tealUp: ['tealUp', 'tealHi', 0.4], tealHi: ['tealHi', 'beige', 0.25], beige: ['tealHi', 'beige', 0.55],
          beigeDim: ['tealUp', 'tealHi', 0.5], yellowDim: 'tealHi', redDim: 'ocean', red: 'tealHi' },
        surface: {
          leaf: { phosphorDeep: ['ink', 'ocean', 0.8], phosphorDim: 'ocean', yellowDim: 'tealUp' },
          // magenta at the cracks only: the flowers are where the page shows through
          flowers: { inkUp: 'inkUp', redDim: ['ink', 'missing', 0.6], red: 'missing', beigeDim: ['ink', 'missing', 0.6], beige: 'missing', tealUp: ['ink', 'missing', 0.6], tealHi: 'missing' },
        },
        things: { flame: 'beigeDim', halo: ['beigeDim', 'beigeDim'], motes: ['tealHi', 'tealUp'] },
        lit: { ambient: 0.38 },
      },
      tower: {
        page: 'the clocktower', chapter: '∞', test: 'green digits, high up',
        roles: { dark: 'ink', ground: 'redDim', lead: 'phosphor', light: 'beige', accent: 'beige' },
        // red dim counters underfoot; the tall grass, the leaves and the frames are the digits, the brightest green
        map: { phosphorDeep: ['ink', 'redDim', 0.7], phosphorDim: 'redDim', tealUp: ['redDim', 'burgundy', 0.4], tealHi: ['redDim', 'beige', 0.35], ocean: ['ink', 'redDim', 0.4] },
        surface: {
          tall: { phosphorDeep: 'phosphorDeep', tealUp: 'phosphorDim', tealHi: 'phosphor', phosphorDim: 'phosphor' },
          leaf: { phosphorDeep: 'phosphorDeep', phosphorDim: 'phosphorDim', yellowDim: 'phosphor', beige: 'phosphor' },
          flowers: { redDim: 'phosphorDim', red: 'phosphor', beigeDim: 'phosphorDim', beige: 'phosphor', tealUp: 'phosphorDim', tealHi: 'phosphor' },
          water: { ocean: ['ink', 'phosphorDeep', 0.6], tealUp: 'phosphorDeep', tealHi: 'phosphorDim', beige: 'phosphor', beigeDim: 'phosphorDim' },
          mist: { tealUp: 'beigeDim', tealHi: 'beige' },
        },
        things: { frame: 'phosphor', flame: 'beige', halo: ['phosphor', 'beige'], motes: ['beige', 'beigeDim'] },
        lit: { ambient: 0.4 },
      },
    },
    // ── controls (09-SCREENS.md: controls): one stick, two buttons, everywhere
    controls: {
      head: ['', 'move', 'A – quack', 'B – malifex', 'menu'],
      rows: [
        ['keyboard', 'arrows, wasd', 'space, j', 'shift, k', 'esc'],
        ['gamepad', 'stick, d-pad', 'a / cross', 'b / circle', 'start'],
        ['phone, tablet', 'drag, left half', 'big, right', 'small, right', 'corner'],
        ['in voyager', 'voyager\'s own keys, pad and touch stick, handed to the tv'],
      ],
      rules: ['the rings: a tap of A is the plain quack; held, the ring wheel turns – the next ring every half second, and letting go quacks with it (decided 29 October)', 'as malifex, A gives the nearest uniclone an order; B is harold again',
        'one target at a time: whatever A or a talk acts on is outlined first', 'the mouse and trackpad are for menus only',
        'nothing needs speed or precision; the game saves every 5 s and when the page is put away'],
    },
    // ── motion and the budget
    motion: {
      fps: 12, loop: 4, windSteps: 6,
      settle: [1, 0.6, 0.3, 0], settleAfter: 3,               // loose letters settle about three seconds after they come loose
      ring: { speed: 26, reach: 28,                           // the quack: 26 columns a second, out to 28 columns (on the ground)
        // the rings (03-GAMEPLAY.md#the-rings): held A brings the next one every half second; the slow ring hangs three
        // ticks, the echo comes again on the next three, the big ring reaches twice as far, the guide's line lasts 16 ticks
        hold: 0.5, slow: 3, echo: 3, big: 2, guide: 16 },
      // step 3 r2 (26 October, late): the living texture flows – every mark moved every frame on the GPU (lib/marks.js)
      grass: { fps: 'display', pivot: 'root', wind: 'the sketch\'s rolling waves and a gust front every 7.9 s, one field for every blade', flutter: 'none – the field moves as waves', sheen: 'a gust lightens what it passes', touch: { radius: 5, settle: 1.8, eased: true } },
      rules: ['the grass and everything that grows is never still and never steps: it moves every frame, each patch its own way',
        'feet and rings part it in the same frame; it settles back smoothly over about a second',
        'built things and letters keep their steps (twelve a second): the cut between what lives and what was made',
        'a card loops in four seconds; a room demo in eight', 'budget: 4 ms a frame on a mid-range phone; a slow device plays a tier lower'],
    },
  };
  window.WK_DECISIONS = D;
})();
