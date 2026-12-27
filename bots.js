// Opponent ladder. Ratings are approximate; the gaps were set by having the bots play each other.
(function (root) {
root.BOTS = [
  { id: 'pip',     name: 'Pip',     elo: 250,  piece: 'p', hue: 28,  line: 'Just learned the rules. Often misses what you attack.', opt: { depth: 1, noise: 240, blind: .62, mate: .4 } },
  { id: 'wren',    name: 'Wren',    elo: 450,  piece: 'p', hue: 350, line: 'Grabs any piece in sight, safe or not.', opt: { depth: 2, noise: 200, blind: .5, mate: .5, style: 'grab' } },
  { id: 'moss',    name: 'Moss',    elo: 650,  piece: 'n', hue: 95,  line: 'Loves knights and hops them everywhere.', opt: { depth: 2, noise: 150, blind: .33, mate: .7, style: 'knights' }, book: .5 },
  { id: 'juniper', name: 'Juniper', elo: 850,  piece: 'n', hue: 215, line: 'Goes for early attacks and checks.', opt: { depth: 2, noise: 128, blind: .25, mate: .85, style: 'attack' }, book: .7 },
  { id: 'otter',   name: 'Otter',   elo: 1050, piece: 'b', hue: 190, line: 'Develops well, sometimes loses the thread.', opt: { depth: 2, noise: 108, blind: .18, mate: .95 }, book: .85 },
  { id: 'hazel',   name: 'Hazel',   elo: 1250, piece: 'b', hue: 42,  line: 'Castles early and defends patiently.', opt: { depth: 3, noise: 98, blind: .14, style: 'solid' }, book: .95 },
  { id: 'fern',    name: 'Fern',    elo: 1500, piece: 'r', hue: 140, line: 'Few blunders. You need a real plan.', opt: { depth: 3, noise: 84, blind: .1 }, book: 1 },
  { id: 'heron',   name: 'Heron',   elo: 1750, piece: 'r', hue: 265, line: 'Patient, then sudden. Punishes loose pieces.', opt: { depth: 3, noise: 66, blind: .06 }, book: 1 },
  { id: 'sable',   name: 'Sable',   elo: 2000, piece: 'q', hue: 320, line: 'Club-champion strength.', opt: { depth: 4, noise: 48, blind: .035, time: 900 }, book: 1 },
  { id: 'stock',   name: 'Stockfish', elo: 2700, piece: 'k', hue: 205, line: 'Stronger than any human. For curiosity.', opt: { depth: 30, noise: 0, blind: 0, time: 1500 }, sf: true, book: 1 },
];
})(typeof self !== 'undefined' ? self : globalThis);
