{
const $ = id => document.getElementById(id), C = Chess, { Pos, START, uci, name, MATE } = C, K = Coach;
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const low = t => t[0].toLowerCase() + t.slice(1);
const wait = ms => new Promise(r => setTimeout(r, ms));
const app = $('app'), pg = $('pg'), act = $('act'), board = new Board($('board'));
const ic = { today: '<path d="M12 4v2M5 7l1.500 1.500M19 7l-1.500 1.500M3 18h18M7 18a5 5 0 0 1 10 0"/>', learn: '<path d="M12 6c-2-1.500-5-2-8-1.500v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-13C17 4 14 4.500 12 6zM12 6v13"/>', puzzles: '<path d="M5 8h4a2.200 2.200 0 1 1 4 0h4v4a2.200 2.200 0 1 1 0 4v4H5z"/>', play: '<path d="M8 20h9M9 17c0-4 3-5 4-7-2 1.500-4 1.500-5.500 2.500L6 11c1-2.500 2-4 4-5.500L10 4c5 0 7 4 7 9 0 2-.5 3-1 4z"/>', progress: '<path d="M4 19h16M6 15l4-5 3 3 5-7"/>' };
const TICK = '<svg viewBox="0 0 24 24"><path d="M5 13l4.500 4.500L19 7"/></svg>', BACK = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';

/* ---------- saved progress ---------- */
const KEY = 'quietchess1', DAY = 864e5;
const blank = () => ({ v: 1, upd: 0, rating: 300, rh: [], pr: 500, ph: [], les: {}, srs: {}, seen: {}, th: {}, days: {}, mine: [], games: [], cur: null, set: { sound: true, danger: false } });
let S = blank(); try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v) S = { ...blank(), ...s, set: { ...blank().set, ...s.set } }; } catch {}
let doc = null, ready = false, kept = false, pushT = 0, busy = false, again = false;
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = () => S.days[today()] ||= { l: 0, p: 0, g: 0 };
function local() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
function save() { S.upd = Date.now(); local(); clearTimeout(pushT); pushT = setTimeout(push, 2000); }
async function push() {
  if (!doc || !ready) return; if (busy) { again = true; return; } busy = true;
  try { await doc.set(JSON.parse(JSON.stringify(S))); kept = true; status(); } catch (e) { if (e?.code === 'unavailable') { clearTimeout(pushT); pushT = setTimeout(push, 5000); } else if (e?.code === 'revoked' || e?.code === 'invalid_argument') doc = null; }
  busy = false; if (again) { again = false; push(); }
}
function merge(a, b) { // newest wins, but finished lessons, games, days and seen puzzles are never lost
  const [n, o] = a.upd >= b.upd ? [a, b] : [b, a], m = { ...blank(), ...n, set: { ...blank().set, ...n.set } };
  if (n.reset && n.reset > o.upd) return m;
  m.les = { ...o.les, ...n.les }; m.seen = { ...o.seen, ...n.seen }; m.days = { ...o.days };
  for (const d in n.days) { const x = o.days?.[d] || {}, y = n.days[d]; m.days[d] = { l: Math.max(x.l || 0, y.l || 0), p: Math.max(x.p || 0, y.p || 0), g: Math.max(x.g || 0, y.g || 0) }; }
  const ids = new Set(n.games.map(g => g.id)); m.games = [...n.games, ...(o.games || []).filter(g => !ids.has(g.id))].sort((x, y) => y.id - x.id).slice(0, 60);
  const mi = new Set(n.mine.map(g => g.id)); m.mine = [...n.mine, ...(o.mine || []).filter(g => !mi.has(g.id))].slice(0, 80);
  return m;
}
// Moving progress by hand: a code to copy in one place and paste in the other
const pipe = async (b, T) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new T('gzip'))).arrayBuffer());
async function toCode() { const b = await pipe(new TextEncoder().encode(JSON.stringify(S)), CompressionStream); let t = ''; for (const x of b) t += String.fromCharCode(x); return 'QC1.' + btoa(t); }
const plain = (v, n = 0) => v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && !/[<>"'&`]/.test(v)) || (n < 8 && typeof v === 'object' && Object.entries(v).every(([k, x]) => k !== '__proto__' && plain(k) && plain(x, n + 1)));
async function fromCode(t) {
  t = t.replace(/\s+/g, ''); if (!t.startsWith('QC1.')) throw 0;
  const r = JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(atob(t.slice(4)), c => c.charCodeAt(0)), DecompressionStream)));
  if (r?.v !== 1 || !plain(r) || !Array.isArray(r.games) || !Array.isArray(r.mine) || !Array.isArray(r.rh) || !Array.isArray(r.ph) || !isFinite(r.rating) || !isFinite(r.pr) || !r.les || !r.days || !r.seen) throw 0;
  const mine = { ...S, reset: 0 }, theirs = { ...blank(), ...r, reset: 0 }, more = theirs.games.length >= S.games.length;
  theirs.upd = more ? mine.upd + 1 : mine.upd - 1; const cur = S.cur || r.cur; S = merge(theirs, mine); S.cur = cur; save();
}
async function sync() {
  if (!window.claude?.use) return;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); const id = await user?.id(); if (!db || !id) return;
    doc = db.doc(`data/users/${id}/progress`);
    doc.onSnapshot(s => {
      if (s.metadata.hasPendingWrites) return;
      const r = s.exists ? JSON.parse(JSON.stringify(s.data())) : null;
      if (r?.v && r.upd !== S.upd) {
        const newer = r.upd > S.upd, live = V === 'game' || V === 'lesson' || V === 'puzzles' || V === 'review';
        if (newer && live && ready) return; // never disturb something in progress
        const cur = S.cur; S = merge(S, r); if (live && cur) S.cur = cur; local(); if (!live) show(V);
      }
      if (!s.metadata.fromCache && s.exists) { kept = true; status(); }
      if (!s.metadata.fromCache) { const first = !ready; ready = true; if (first && S.upd && (!r || JSON.stringify(r) !== JSON.stringify(S))) push(); }
    }, () => { doc = null; });
  } catch {}
}

/* ---------- sound ---------- */
let ac;
function tone(f, d = .12, v = .1, type = 'sine', at = 0) { if (!S.set.sound) return; try { ac ||= new (window.AudioContext || webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (type === 'triangle') o.frequency.exponentialRampToValueAtTime(f * .55, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); } catch {} }
const snd = { move: () => tone(230, .09, .22, 'triangle'), cap: () => { tone(170, .11, .28, 'triangle'); tone(320, .06, .1, 'triangle', .02); }, good: () => { tone(523, .28, .07); tone(784, .4, .06, 'sine', .09); }, no: () => tone(196, .22, .07), done: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .5, .05, 'sine', i * .1)) };
const moveSnd = (p, m) => p.b[C.mTo(m)] || C.mFlag(m) === 1 ? snd.cap() : snd.move();

/* ---------- shared bits ---------- */
const ALL = STAGES.flatMap(s => s.lessons.map(l => ({ ...l, st: s })));
// The path: every lesson, the practice that makes it stick, and the games that test it, in teaching order
const PATH = ALL.flatMap(l => { const o = [{ id: l.id, k: 'lesson', st: l.st, name: l.name, l }], d = DRILLS[l.id], m = MATCHES[l.id]; if (d) o.push({ id: 'd:' + l.id, k: 'drill', st: l.st, name: d.name, d }); if (m) o.push({ id: 'g:' + l.id, k: 'game', st: l.st, name: m.name, m }); return o; });
const rank = id => BOTS.findIndex(b => b.id === id);
// a game on the path counts once you win it, or after three honest tries, so one tough opponent never blocks the way
const played = m => { const l = S.games.filter(g => rank(g.bot) >= rank(m.bot) && (m.mode === 'coach' || g.mode === 'test')), full = l.filter(g => g.r === 1 || g.moves.split(' ').length >= 24); return m.win ? l.some(g => g.r === 1) || full.length >= 3 : full.length > 0; };
const isDone = it => !!S.les[it.id] || (it.k === 'game' && played(it.m));
const nextItem = () => PATH.find(it => !isDone(it));
const stDone = st => PATH.every(it => it.st !== st || isDone(it));
const basicsDone = () => STAGES[0].lessons.every(l => S.les[l.id]);
const itemAct = it => it.k === 'game' ? (S.cur ? ['resume', ''] : ['start', `data-id="${it.m.bot}" data-m="${it.m.mode}"`]) : [it.k, `data-id="${it.id}"`];
const itemSub = it => it.k === 'game' ? it.m.s : it.k === 'drill' ? `${it.d.n} short exercises` : it.l.steps.length > 1 ? `Lesson, ${it.l.steps.length} short steps` : it.l.steps[0].beat ? 'Lesson, a small game' : 'Lesson, one short step';
const itemBtn = (it, t) => { const [a, x] = itemAct(it); return btn(a, t || `Next: ${esc(it.name)}`, 'go', x); };
const btn = (a, t, c = '', x = '') => `<button type="button" class="btn ${c}" data-a="${a}" ${x}>${t}</button>`;
const face = b => `<span class="face" style="--h:${b.hue}">${pieceSvg(-C.LET.indexOf(b.piece.toUpperCase()))}</span>`;
const bot = id => BOTS.find(b => b.id === id) || BOTS[0];
const suggest = () => BOTS.slice(0, 9).reduce((a, b) => Math.abs(b.elo - S.rating) < Math.abs(a.elo - S.rating) ? b : a);
const row = (a, t, s, e = '', c = '', lead = '', x = '') => `<button type="button" class="row ${c}" data-a="${a}" ${x}>${lead}<span><strong>${t}</strong><small>${s}</small></span>${e ? `<em>${e}</em>` : ''}</button>`;
let V = 'today'; const TABS = { today: 'Today', learn: 'Learn', puzzles: 'Puzzles', play: 'Play', progress: 'Progress' };
const tabOf = v => ({ lesson: 'learn', game: 'play', review: 'play' })[v] || v;
function frame(cls, html, acts = '', keep) { app.className = cls; const y = pg.scrollTop; pg.innerHTML = html; act.innerHTML = acts; act.className = 'act' + (act.children.length > 3 ? ' many' : ''); pg.scrollTop = keep ? y : 0; if (!cls.includes('board')) scene(); }
function show(v) {
  const t = tabOf(v); V = v; if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t);
  $('nav').innerHTML = Object.entries(TABS).map(([k, n]) => `<button type="button" data-a="tab" data-v="${k}" ${k === t ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24">${ic[k]}</svg>${n}</button>`).join('');
  ({ today: vToday, learn: vLearn, lesson: vLesson, puzzles: vPuzzle, play: vPlay, game: vGame, review: vReview, progress: vProgress })[v]();
}

/* ---------- the climb ---------- */
const PT = [[96, 494], [296, 440], [158, 382], [330, 318], [214, 256], [306, 198], [258, 132]];
function scene() {
  const el = $('scene'), w = el.clientWidth || 400, h = el.clientHeight || 300, done = STAGES.map(s => s.lessons.filter(l => S.les[l.id]).length / s.lessons.length);
  let i = done.findIndex(d => d < 1); if (i < 0) i = 6; const f = i < 6 ? done[i] : 0, a = PT[i], b = PT[Math.min(6, i + 1)];
  const seg = PT.slice(1).map((p, k) => { const q = PT[k], y = (p[1] + q[1]) / 2; return [`M${q[0]} ${q[1]}C${q[0] + (p[0] - q[0]) * .1} ${y + 8} ${p[0] - (p[0] - q[0]) * .1} ${y - 4} ${p[0]} ${p[1]}`, 15 - k * 2]; });
  const T = f, bz = (p0, p1, p2, p3) => (1 - T) ** 3 * p0 + 3 * (1 - T) ** 2 * T * p1 + 3 * (1 - T) * T * T * p2 + T ** 3 * p3, my = (a[1] + b[1]) / 2, x = bz(a[0], a[0] + (b[0] - a[0]) * .1, b[0] - (b[0] - a[0]) * .1, b[0]), y = bz(a[1], my + 8, my - 4, b[1]);
  const small = h < 300, ar = w / h; let vb = '0 0 480 560'; if (small) { const vh = 480 / ar, vy = Math.max(0, Math.min(560 - vh, y - vh * .66)); vb = `0 ${vy} 480 ${vh}`; } else if (ar < 480 / 560) { const vh = 480 / ar; vb = `0 ${560 - vh} 480 ${vh}`; }
  const tree = (tx, ty, s) => `<path fill="var(--h5)" d="M${tx} ${ty}q${-11 * s} ${-8 * s} ${-3 * s} ${-26 * s}q${3 * s} ${-9 * s} ${3 * s} ${-14 * s}q0 ${5 * s} ${3 * s} ${14 * s}q${8 * s} ${18 * s} ${-3 * s} ${26 * s}z"/>`;
  const pc = [1, 1, 2, 3, 4, 5, 6][i], sz = 62;
  el.innerHTML = `<svg viewBox="${vb}" preserveAspectRatio="xMidYMax slice" role="img" aria-label="A path up a misty hill. You are at stage ${Math.min(6, i + 1)} of 6${i < 6 ? ', ' + STAGES[i].name : ''}.">
<defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--k1)"/><stop offset="1" stop-color="var(--k2)"/></linearGradient><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h2)"/><stop offset="1" stop-color="var(--h3)"/></linearGradient></defs>
<rect x="-300" y="-1200" width="1080" height="920" fill="var(--k1)"/><rect x="-300" y="-300" width="1080" height="760" fill="url(#g1)"/><circle cx="106" cy="112" r="40" fill="var(--sun)"/><circle cx="106" cy="112" r="66" fill="var(--sun)" opacity=".28"/>
<path fill="var(--h1)" d="M-300 300C-160 240-60 262 20 226S120 250 190 262 380 190 440 212 640 250 780 230V600H-300z"/>
<path fill="url(#g2)" d="M-300 460C-120 430-10 400 70 330 140 268 196 150 258 120 322 146 360 250 430 312 520 380 640 400 780 420V640H-300z"/>
<path fill="var(--h2s)" opacity=".7" d="M258 120C322 146 360 250 430 312 520 380 640 400 780 420V640H400C390 520 300 420 316 330 326 270 270 190 258 120z"/>
<path fill="var(--h3)" d="M-300 470C-160 420-40 446 60 424S230 372 330 392 560 470 780 420V700H-300z"/><path fill="var(--h4)" d="M-300 520C-120 470 0 500 110 474S330 432 440 456 620 500 780 470V760H-300z"/>
${seg.map(([d, sw]) => `<path d="${d}" fill="none" stroke="var(--road)" stroke-width="${sw}" stroke-linecap="round"/>`).join('')}
<path d="M258 130V92l24 8-24 9" fill="var(--glow)" stroke="var(--h5)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
${tree(38, 470, 1.200)}${tree(62, 462, .9)}${tree(430, 442, 1.300)}${tree(456, 452, 1)}${tree(404, 446, .8)}${tree(228, 418, .8)}${tree(244, 414, .6)}${tree(-60, 480, 1.300)}${tree(540, 474, 1.300)}${tree(590, 480, 1)}
<path fill="var(--h5)" d="M-300 560C-140 512-20 536 90 528S300 500 420 520 640 548 780 520V800H-300z"/>
${STAGES.map((s, k) => { const [mx, my] = PT[k], tw = s.name.length * 7.300 + 20, r = mx > 240, lx = r ? mx + 16 : mx - 16 - tw, inn = Math.max(8, Math.min(472 - tw, lx)); return `<circle class="m ${done[k] === 1 ? 'y' : ''}" cx="${mx}" cy="${my}" r="${8 - k * .5}"/>${small || (k === i && f === 0 && false) ? '' : `<g transform="translate(${k === 0 ? mx - 34 : inn === lx ? lx : r ? mx - tw - 16 : mx + 16} ${k === 0 ? my + 15 : my - 13})"><rect class="lb" width="${tw}" height="26" rx="13"/><text x="${tw / 2}" y="18" text-anchor="middle">${esc(s.name)}</text></g>`}`; }).join('')}
<svg x="${x - sz / 2}" y="${y - sz * .9}" width="${sz}" height="${sz}" viewBox="0 0 100 100"><g class="pc w">${pieceG[C.LET[pc]]}</g></svg></svg>`;
}
const rz = new ResizeObserver(() => { if (V === 'review' && R?.ev) evChart(); if (!app.classList.contains('board')) scene(); }); rz.observe($('left'));

/* ---------- today ---------- */
function plan() {
  const d = day(), o = [], did = PATH.filter(it => S.les[it.id] && today(new Date(S.les[it.id])) === today()), up = PATH.filter(it => !isDone(it)), basics = !basicsDone();
  const add = it => { const [a, x] = itemAct(it); o.push({ a, x, t: it.name, s: itemSub(it), done: isDone(it), k: it.k }); };
  const g = S.games[0], look = g && g.moves.split(' ').length > 10, fresh = look && today(new Date(g.end)) === today(), back = { a: 'openrev', x: `data-id="${g?.id}"`, t: 'Look back at your last game', s: 'Your biggest mistakes become puzzles', done: !!g?.ev };
  if (look && !fresh && !g.ev) o.push(back);
  if (basics) { [...did.slice(-2), ...up].slice(0, 4).forEach(add); if (S.cur && !o.some(x => x.a === 'resume')) o.push({ a: 'resume', t: `Your game with ${bot(S.cur.bot).name}`, s: 'Ready to continue', done: false }); if (fresh) o.push(back); return o; }
  const due = dueList().length; o.push({ a: 'tab', x: 'data-v="puzzles"', t: 'Warm up with five puzzles', s: due ? `${due} to look at again, then new ones` : `${Math.min(5, d.p)} of 5 solved today`, done: d.p >= 5 });
  [...did.slice(-2), ...up].slice(0, 2).forEach(add);
  if (!o.some(x => x.k === 'game')) {
    const b = suggest(), test = S.games.length % 3 === 2, mode = test ? 'test' : 'coach';
    o.push(S.cur ? { a: 'resume', t: `Your game with ${bot(S.cur.bot).name}`, s: `Move ${(S.cur.moves.length >> 1) + 1}, ready to continue`, done: false } : { a: 'start', x: `data-id="${b.id}" data-m="${mode}"`, t: test ? `Test game against ${b.name}` : `Coached game with ${b.name}`, s: test ? 'No hints. This one updates your rating' : 'Ask what each enemy move attacks', done: d.g > 0 });
  }
  if (fresh) o.push(back);
  return o;
}
function week() { const n = new Date(), s = new Date(n); s.setDate(n.getDate() - 6); let h = ''; for (let i = 0; i < 7; i++) { const d = new Date(s); d.setDate(s.getDate() + i); const x = S.days[today(d)]; h += `<span><i class="${x && x.l + x.p + x.g ? 'y' : ''} ${i === 6 ? 't' : ''}"></i>${d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</span>`; } return `<div class="week">${h}</div>`; }
function vToday() {
  const h = new Date().getHours(), p = plan(), n = p.find(x => !x.done), fresh = !S.upd, it = nextItem(), ch = it && STAGES.indexOf(it.st) + 1;
  frame('', `<div><h1>${h < 5 ? 'Still up?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}</h1><p class="dim" style="margin-top:6px">${fresh ? 'Start with how the pieces move. No experience needed.' : !n ? 'All done for today. Anything more is a bonus.' : it ? `<b>Chapter ${ch} of 6, ${esc(it.st.name.toLowerCase())}.</b> ${esc(it.st.why)}` : 'You have finished the whole path. Keep playing, and keep looking back at your games.'}</p></div>
<div class="rows">${p.map(x => row(x.a, esc(x.t), esc(x.s), '', x.done ? 'done' : x === n ? 'next' : '', `<i class="tick">${TICK}</i>`, x.x)).join('')}</div>${fresh ? '<button type="button" class="link" data-a="know">I already know the rules</button>' : week()}`, n ? btn(n.a, fresh ? 'Begin' : 'Continue', 'go', n.x) : btn('tab', 'Solve a few puzzles', 'go', 'data-v="puzzles"'));
}

/* ---------- lessons ---------- */
let L = null, openStage = null;
function vLearn() {
  const nx = nextItem(), cur = nx?.st.id; openStage ||= cur || 'basics';
  const st = STAGES.find(s => s.id === openStage), its = PATH.filter(it => it.st === st);
  frame('', `<div class="hd"><h1>Learn</h1>${btn('guide', 'Piece guide', 'sm')}</div><div class="chips">${STAGES.map(s => `<button type="button" data-a="stage" data-id="${s.id}" aria-pressed="${s === st}">${esc(s.name)}</button>`).join('')}</div>
<p class="dim">${esc(st.why)} ${its.filter(isDone).length} of ${its.length} done.</p>
<div class="rows">${its.map(it => { const [a, x] = itemAct(it); return row(a, esc(it.name), itemSub(it), '', isDone(it) ? 'done' : it === its.find(y => !isDone(y)) ? 'next' : '', `<i class="tick">${TICK}</i>`, x); }).join('')}</div>`);
  pg.querySelector('.chips [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function startLesson(id) { const l = ALL.find(x => x.id === id) || ALL.find(x => !S.les[x.id]) || ALL[0]; D = null; L = { l, i: 0 }; step(); }
/* practice: short sets right after a lesson. Get enough right first time and the path moves on, otherwise go round again */
let D = null;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const men = p => p.b.reduce((n, x) => n + (x ? 1 : 0), 0), army = s => s > 0 ? 'White' : 'Black';
function exercise(k, z) { // a tapping exercise from a real position, or null if this one does not suit
  const p = new Pos(z[1]), me = p.side, sq = []; for (let i = 0; i < 120; i++) if (!(i & 0x88)) sq.push(i);
  if (k === 'loose') { const big = sq.filter(i => p.b[i] * me < 0 && Math.abs(p.b[i]) > 1 && Math.abs(p.b[i]) < 6), l = big.filter(i => !p.attackers(i, -me).length); return big.length > 2 && l.length === 1 ? { f: z[1], flip: me < 0, t: `One of ${army(-me)}’s pieces has nothing protecting it. Do not count pawns. Tap it.`, tap: [name(l[0])], done: `Yes. Nothing protects the ${K.NM[Math.abs(p.b[l[0]])]} on ${name(l[0])}, so it is a target.` } : null; }
  if (k === 'danger') { const h = K.hanging(p, -me), u = z[2].split(' ')[0]; return /hanging/.test(z[3]) && h.length === 1 && name(h[0].s) === u.slice(2, 4) ? { f: z[1], flip: me > 0, t: `You are ${army(-me)}, and it is ${army(me)}’s turn. Which of your pieces could you lose? Tap it.`, tap: [u.slice(2, 4)], show: u, done: `Right. The ${K.NM[Math.abs(p.b[h[0].s])]} is in danger, and now you would have time to save it.` } : null; }
  const c = sq.filter(i => p.b[i] * me < 0 && [2, 3, 4].includes(Math.abs(p.b[i]))).map(i => [i, K.peek(p, i).to]).filter(x => x[1].length > 2 && x[1].length < 7); if (!c.length || p.inCheck()) return null; const [s, to] = c[Math.random() * c.length | 0], n = K.NM[Math.abs(p.b[s])];
  return { f: z[1], flip: me < 0, h: [name(s)], t: `Look at ${army(-me)}’s ${n} on ${name(s)}. Tap every square it could move to, captures included. There are ${to.length}.`, tap: to.map(name), done: 'Exactly. Do this with your eyes whenever an enemy piece worries you.' };
}
function startDrill(id) {
  const it = PATH.find(x => x.id === id), d = it.d; L = null;
  if (d.k !== 'puz') {
    const steps = [], pool = shuffle(PUZZLES.slice()).map(z => [men(new Pos(z[1])) + Math.random() * 6, z]).sort((a, b) => a[0] - b[0]).map(x => x[1]); let seen = {};
    for (const z of pool) { const e = exercise(d.k, z); if (!e) continue; const n = d.k === 'moves' ? e.t.split(' ')[3] : 1; if (d.k === 'moves' && (seen[n] || 0) >= 2) continue; seen[n] = (seen[n] || 0) + 1; steps.push(e); if (steps.length === d.n * 4) break; }
    D = null; L = { l: { id, name: d.name, st: it.st, steps: shuffle(steps).slice(0, d.n) }, i: 0, it, ok: 0 }; return step();
  }
  let l = PUZZLES.filter(p => d.th.test(p[3])), n = l.filter(p => !S.seen[p[0]]); if (n.length >= d.n) l = n;
  l = shuffle(l.sort((a, b) => a[4] - b[4]).slice(0, d.n * 2)).slice(0, d.n).sort((a, b) => a[4] - b[4]);
  D = { it, l, i: 0, ok: 0 }; V = 'puzzles'; newPuzzle({ p: pz(l[0]), rev: false }); show('puzzles');
}
function endDrill(it, ok, n) {
  const pass = ok >= it.d.need, was = stDone(it.st); if (pass && !S.les[it.id]) S.les[it.id] = Date.now(); day().l++; save(); const pos = L?.pos || Z?.pos; D = null; Z = null;
  L = { l: { name: it.name, st: it.st, steps: [] }, s: {}, fin: true, dr: { it, ok, n, pass }, pos, stage: pass && !was && stDone(it.st) }; if (L.stage) openStage = null; pass ? snd.done() : snd.good(); show('lesson');
}
const task = s => ['line', 'ok', 'any', 'tap', 'stars', 'ask', 'beat'].find(k => s[k]);
function step() { const s = L.l.steps[L.i]; Object.assign(L, { s, pos: new Pos(s.f), k: 0, done: !task(s), left: s.stars?.slice(), got: [], msg: '', hint: false, last: null, lock: false, mate: null, fin: false, pick: -1, tok: Math.random(), miss: false }); show('lesson'); }
function vLesson() {
  if (!L) return show('learn'); const { s, l } = L, tk = task(s), n = l.steps.length;
  if (L.fin) {
    const nx = nextItem(), d = L.dr, big = L.stage ? `You finished the chapter <b>${esc(l.st.name)}</b>. That is a whole stage of the climb.` : '';
    if (d) frame('board nobars lesson', `<h2>${d.pass ? 'That has stuck' : 'Nearly there'}</h2><p class="say">${d.ok} of ${d.n} right first time. ${big || (d.pass ? 'You can build on this now.' : 'One more round, with new positions, will make it stick.')}</p>`, (d.pass ? (nx ? itemBtn(nx) : '') : btn('drill', 'Another round', 'go', `data-id="${d.it.id}"`)) + btn('tab', 'Today', '', 'data-v="today"'));
    else frame('board nobars lesson', `<h2>${esc(l.name)}, done</h2><p class="say">${big || (nx?.k === 'drill' ? 'Now make it stick. A few quick exercises while it is fresh.' : nx?.k === 'game' ? 'Time to use it in a real game.' : 'Nicely done. Let it settle, or keep going.')}</p>`, (nx ? itemBtn(nx) : '') + btn('tab', 'Today', '', 'data-v="today"')); return;
  }
  const note = s.notes?.[L.k], text = L.done && s.done ? s.done : note || s.t;
  frame('board nobars lesson' + (L.s.ask ? ' ask' : '') + (L.mate ? ' mated' : ''), `<div class="top"><button type="button" class="back" data-a="tab" data-v="learn" aria-label="Back to lessons">${BACK}</button><h2>${esc(l.name)}</h2></div><div class="dots">${l.steps.map((_, i) => `<i class="${i < L.i ? 'f' : i === L.i ? 'n' : ''}"></i>`).join('')}</div>
<p class="say">${md(text)}</p>${L.mate ? ways(L.mate) : ''}${L.msg ? `<p class="dim">${esc(L.msg)}</p>` : ''}${s.ask ? `<div class="opts">${s.ask.map((o, i) => `<button type="button" data-a="ans" data-i="${i}" class="${L.done && i === s.ans ? 'good' : L.pick === i ? 'bad' : ''}">${esc(o)}</button>`).join('')}</div>` : ''}`,
    L.done ? btn('next', L.i === n - 1 ? 'Finish' : 'Next', 'go') : (tk === 'beat' ? btn('lhint', 'Hint') + btn('again', 'Start over') : s.ask ? '' : btn('lhint', 'Show me')));
  drawLesson();
}
function drawLesson() {
  const { s, pos } = L, tk = task(s), can = !L.done && !L.lock && ['line', 'ok', 'any', 'stars', 'beat'].includes(tk);
  board.set(pos, { flip: s.flip ?? (new Pos(s.f).side < 0 && !!tk), last: L.last, hl: s.h && !L.k && !L.last ? s.h : [], stars: L.left, good: [...L.got], bad: L.badsq ? [L.badsq] : [], arrows: [...(L.last ? [] : s.a || []).map(m => ({ m, c: 'bad' })), ...(L.arrow ? [L.arrow] : []), ...(L.done && s.show ? [{ m: s.show, c: 'bad' }] : [])], move: can, onMove: lessonMove, onTap: tk === 'tap' && !L.done ? lessonTap : null, ...(L.mate ? picture(L.mate) : {}) });
}
function lessonDone() { L.done = true; if (L.last && L.pos.over() === 'mate') L.mate = mateOf(L.pos, L.last); L.arrow = null; L.msg = ''; snd.good(); say(L.s.done || 'Correct'); vLesson(); }
function lessonNo(t) { L.miss = true; snd.no(); L.msg = t; vLesson(); board.el.classList.add('nudge'); setTimeout(() => board.el.classList.remove('nudge'), 340); }
function lessonTap(sq) { if (L.s.tap.includes(sq)) { if (L.got.includes(sq)) return; L.got.push(sq); L.badsq = null; if (L.got.length === L.s.tap.length) lessonDone(); else { snd.move(); L.msg = `${L.s.tap.length - L.got.length} more.`; vLesson(); } } else { L.badsq = sq; lessonNo(`That is ${sq}. Try again.`); } }
async function lessonMove(u, m) {
  const s = L.s, p = L.pos, tk = task(s), tok = L.tok; L.arrow = null; L.msg = '';
  const apply = () => { moveSnd(p, m); p.make(m); L.last = u; };
  if (tk === 'stars') { apply(); p.side = 1; L.pos = new Pos(p.fen()); L.left = L.left.filter(x => x !== u.slice(2, 4)); if (!L.left.length) return lessonDone(); return vLesson(); }
  if (tk === 'ok') { if (!s.ok.includes(u)) return lessonNo('A legal move, but not the idea here. Try again.'); apply(); return lessonDone(); }
  if (tk === 'any') { const q = new Pos(p.fen()); q.make(q.find(u)); const good = s.any === 'mate' ? q.over() === 'mate' : K.hanging(q, -q.side).every(h => h.g - C.VAL[Math.abs(p.b[C.mTo(m)])] < 100); if (!good) return lessonNo(s.any === 'mate' ? (q.over() === 'stalemate' ? 'That is stalemate, a draw. Look again.' : 'Not mate yet. The king can still get out.') : 'Black could still win something. Look again.'); apply(); return lessonDone(); }
  if (tk === 'line') {
    if (u !== s.line[L.k]) return lessonNo('A legal move, but not the idea here. Try again.');
    apply(); L.k++; if (L.k >= s.line.length) return lessonDone(); L.lock = true; vLesson(); await wait(560); if (L.tok !== tok) return;
    const r = p.find(s.line[L.k]); moveSnd(p, r); p.make(r); L.last = s.line[L.k]; L.k++; L.lock = false; if (L.k >= s.line.length) return lessonDone(); return vLesson();
  }
  if (tk === 'beat') {
    apply(); if (s.beat === 'queen' && C.mPromo(m)) return lessonDone(); const o = p.over(); if (o === 'mate') return lessonDone(); if (o) return beatFail(o);
    L.lock = true; vLesson(); const [r] = await Promise.all([s.beat === 'queen' ? K.botPlay(p.fen(), BOTS[0]).then(move => ({ lines: [{ move }] })) : K.own({ kind: 'think', fen: p.fen(), opt: { depth: 8, time: 350 } }), wait(450)]); if (L?.tok !== tok) return;
    const rm = p.find(r.lines[0].move); moveSnd(p, rm); p.make(rm); L.last = uci(rm); L.lock = false;
    if (s.beat === 'queen' && C.mPromo(rm)) return beatFail('raced');
    if (s.beat === 'promote') { const mat = K.material(p) * p.side; if ([...p.b].includes(5 * p.side) && mat >= 800) return lessonDone(); if (mat < 100) return beatFail('lost'); }
    const e = p.over(); if (e) return beatFail(e); vLesson();
  }
}
function beatFail(o) { L.lock = true; L.msg = { stalemate: 'Stalemate: no legal moves, so it is a draw.', material: 'There is not enough left to checkmate with.', fifty: 'Fifty moves without progress is a draw.', repetition: 'The same position came up three times, so it is a draw.', lost: 'The pawn is gone.', raced: 'Black got a pawn through first.' }[o] + ' Start over and try again.'; snd.no(); vLesson(); }
async function lessonHint() {
  L.miss = true;
  const s = L.s, tk = task(s); let u;
  if (tk === 'line') u = s.line[L.k]; else if (tk === 'ok') u = s.ok[0]; else if (tk === 'tap') { L.got = L.got.concat(s.tap.find(x => !L.got.includes(x))); if (L.got.length === s.tap.length) return lessonDone(); return vLesson(); }
  else if (tk === 'stars') { L.msg = 'Move to a glowing mark.'; for (const t of L.left) { const m = L.pos.legal().find(m => name(C.mTo(m)) === t); if (m) { u = uci(m); break; } } if (!u) { L.msg = 'You may need an extra move to reach the next mark.'; } }
  else if (s.any === 'mate') u = uci(L.pos.legal().find(m => { L.pos.make(m); const o = L.pos.over(); L.pos.undo(); return o === 'mate'; }));
  else if (!L.lock) { const tok = L.tok, f = L.pos.fen(), r = await K.analyse(f, { time: 500 }); if (L.tok !== tok || L.pos.fen() !== f) return; u = r[0]?.move; }
  L.arrow = u; vLesson();
}
function finishLesson() { if (L.it) return endDrill(L.it, L.ok, L.l.steps.length); const was = stDone(L.l.st); if (!S.les[L.l.id]) S.les[L.l.id] = Date.now(); day().l++; save(); L.fin = true; L.stage = !was && stDone(L.l.st); if (L.stage) openStage = null; snd.done(); vLesson(); }

/* ---------- puzzles ---------- */
const TH = { mate1: 'Checkmate in one', mate2: 'Checkmate in two', mate3: 'Checkmate in three', mate4: 'Checkmate in four', hanging: 'Free piece', material: 'Winning material', fork: 'Fork', pin: 'Pin', skewer: 'Skewer', discovered: 'Discovered attack', promotion: 'Promotion', backrank: 'Back-rank mate', mine: 'From your own game' };
const GROUP = { mix: ['Mixed', () => true], mate: ['Checkmates', t => /mate\d|backrank/.test(t)], free: ['Free pieces', t => /hanging/.test(t)], fork: ['Forks', t => /fork/.test(t)], line: ['Pins, skewers, discoveries', t => /pin|skewer|discovered/.test(t)], win: ['Winning material', t => /material|promotion/.test(t)], mine: ['My mistakes', () => false] };
const SK = { mate: 'Checkmates', free: 'Free pieces', fork: 'Forks', line: 'Line tactics', win: 'Combinations' };
const skill = t => Object.keys(SK).find(k => GROUP[k][1](t)) || null;
let Z = null, grp = 'mix';
const pz = a => ({ id: a[0], fen: a[1], sol: a[2].split(' '), th: a[3], r: a[4], last: a[5] }), byId = id => { const m = S.mine.find(x => x.id === id); if (m) return m; const a = PUZZLES.find(x => x[0] === id); return a && pz(a); };
const dueList = () => Object.entries(S.srs).filter(([id, s]) => s.due <= Date.now() && byId(id)).sort((a, b) => a[1].due - b[1].due).map(x => x[0]);
function pickPuzzle() {
  if (grp === 'mine') { const due = dueList().filter(id => id[0] === '~'); const l = S.mine.filter(m => m.id !== Z?.p.id); const p = byId(due.find(i => i !== Z?.p.id)) || l[Math.random() * l.length | 0] || S.mine[0]; return p && { p, rev: true }; }
  if (grp === 'mix') { const d = dueList().find(id => id !== Z?.p.id); if (d && Math.random() < .7) return { p: byId(d), rev: true }; }
  let l = PUZZLES.filter(p => GROUP[grp][1](p[3]) && p[0] !== Z?.p.id), n = l.filter(p => !S.seen[p[0]]); if (n.length) l = n;
  if (grp === 'mix') { const weak = Object.entries(S.th).filter(([, [o, t]]) => t >= 4).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0]; const free = l.filter(p => !/mate\d|hanging/.test(p[3]) && Math.abs(p[4] - S.pr) < 260); if (weak && Math.random() < .3) { const w = l.filter(p => GROUP[weak[0]][1](p[3]) && Math.abs(p[4] - S.pr) < 260); if (w.length) l = w; } else if (free.length > 5 && Math.random() < .35) l = free; }
  l = l.map(p => [Math.abs(p[4] - S.pr - 20) + Math.random() * 90, p]).sort((a, b) => a[0] - b[0]); return { p: pz(l[Math.min(l.length - 1, Math.random() * 5 | 0)][1]), rev: false };
}
function newPuzzle(own) { const x = own || pickPuzzle(); if (!x) { Z = null; return vPuzzle(); } Z = { p: x.p, rev: x.rev, pos: new Pos(x.p.fen), k: 0, last: x.p.last, fail: false, done: false, hl: [], arrow: null, msg: null, h: 0, tok: Math.random() }; Z.me = Z.pos.side; vPuzzle(); }
function vPuzzle() {
  const chips = D ? `<div class="top"><button type="button" class="back" data-a="tab" data-v="learn" aria-label="Back to the path">${BACK}</button><h2>${esc(D.it.name)}</h2></div><div class="dots">${D.l.map((_, i) => `<i class="${i < D.i ? 'f' : i === D.i ? 'n' : ''}"></i>`).join('')}</div>` : `<div class="chips">${Object.entries(GROUP).filter(([k]) => k !== 'mine' || S.mine.length).map(([k, g]) => `<button type="button" data-a="grp" data-id="${k}" aria-pressed="${k === grp}">${g[0]}</button>`).join('')}</div>`;
  if (!Z) return newPuzzle();
  const d = day(), w = Z.me > 0 ? 'White' : 'Black', t = Z.p.th.split(' ')[0], hd = Z.done ? (Z.mate ? 'Checkmate' : 'Solved') + (Z.fail ? ', with some help' : '') : `${w} to move`;
  const goal = t === 'mine' ? 'You went wrong here in one of your games. Find the better move.' : Z.rev && !Z.done ? 'You missed this one before. See it now?' : Z.k ? 'Good. Keep going.' : 'Find the strongest move.';
  frame('board nobars' + (D ? ' drill' : '') + (Z.mate ? ' mated' : '') + (Z.msg ? ' said' : ''), `${chips}<div><h2>${hd}</h2></div>${Z.msg ? `<p class="say">${Z.msg}</p>` : `<p class="say">${goal}</p>`}${Z.mate ? ways(Z.mate) : ''}${D ? '' : `<div class="goal" style="margin-top:auto"><p class="dim" style="display:flex;justify-content:space-between;font-size:15px;margin-bottom:6px"><span>${Math.min(d.p, 5)} of 5 today</span><span>Puzzle rating ${Math.round(S.pr)}${Z.delta ? ` (${Z.delta > 0 ? '+' : '−'}${Math.abs(Z.delta)})` : ''}</span></p><div class="prog"><i style="width:${Math.min(100, d.p * 20)}%"></i></div></div>`}`,
    Z.done ? btn('znext', D ? (D.i === D.l.length - 1 ? 'Finish' : 'Next') : 'Next puzzle', 'go') : btn('zhint', ['Hint', 'Which piece?', 'Show the move'][Math.min(2, Z.h)]) + btn('znext', 'Skip'), true);
  pg.querySelector('.chips [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  board.set(Z.pos, { flip: Z.me < 0, last: Z.last, move: !Z.done && !Z.lock, peek: Z.me, onMove: puzMove, hl: Z.hl, arrows: Z.arrow ? [].concat(Z.arrow) : [], ...(Z.mate ? picture(Z.mate) : {}) });
}
function score(ok) { // first try decides
  if (Z.scored) return; Z.scored = true; const id = Z.p.id, s = S.srs[id];
  if (!Z.rev) { if (!D) { const e = 1 / (1 + 10 ** ((Z.p.r - S.pr) / 400)), n = S.ph.length, k = n < 15 ? 56 : 28, dl = Math.round(k * ((ok ? 1 : 0) - e)); S.pr = Math.max(100, S.pr + dl); Z.delta = dl; S.ph.push([Date.now(), S.pr]); if (S.ph.length > 300) S.ph.splice(0, 100); } const g = skill(Z.p.th); if (g) { const t = S.th[g] ||= [0, 0]; t[1]++; if (ok) t[0]++; if (t[1] > 40) { t[0] *= .5; t[1] *= .5; } } }
  if (!ok) S.srs[id] = { n: 0, due: Date.now() + DAY * .6 }; else if (s) { const n = s.n + 1; if (n >= 4) delete S.srs[id]; else S.srs[id] = { n, due: Date.now() + DAY * [1, 3, 8, 20][n] }; }
  if (id[0] !== '~') S.seen[id] = 1;
}
async function puzMove(u, m) {
  const p = Z.pos, want = Z.p.sol[Z.k], tok = Z.tok, s = K.words(p, m).full, i = K.idea(p, m), q = new Pos(p.fen()); q.make(q.find(u)); const mate = q.over() === 'mate';
  if (u !== want && !mate) {
    if (!Z.scored) { score(false); save(); } Z.fail = true; snd.no(); Z.hl = []; Z.arrow = null; Z.lock = true; Z.pos = q; Z.last = u; Z.msg = `<b>${esc(s)}</b> is not it. Checking why.`; vPuzzle();
    const [r] = await Promise.all([K.analyse(q.fen(), { time: 300 }), wait(500)]); if (Z?.tok !== tok) return; let why = '';
    if (r[0]) { const w = K.whyBad(p, u, r, null); why = w.text === 'It lets your opponent take over.' || /easier game/.test(w.text) ? `It is playable, but there is something much stronger.` : w.text; if (w.arrows[0]) Z.arrow = { m: w.arrows[0], c: 'bad' }; }
    Z.msg = `<b>${esc(s)}</b> is not it. ${esc(why)}`; vPuzzle(); await wait(1500); if (Z?.tok !== tok) return; Z.pos = p; Z.last = Z.k ? Z.p.sol[Z.k - 1] : Z.p.last; Z.arrow = null; Z.lock = false; Z.msg += ' Try again.'; return vPuzzle();
  }
  const why1 = K.tell(p, m).slice(0, -1); moveSnd(p, m); p.make(m); Z.last = u; Z.k++; Z.hl = []; Z.arrow = null; Z.msg = null; Z.why ||= [why1, i]; const chk = K.check(p, 'Your', u);
  if (mate || Z.k >= Z.p.sol.length) { Z.done = true; score(!Z.fail); day().p++; save(); snd.good(); const [a, b] = Z.why, t = Z.p.th.split(' ')[0]; if (mate) { Z.mate = mateOf(p, u); Z.msg = mateTip; say('Checkmate. ' + Z.mate.why.steps[0].t); return vPuzzle(); }
    Z.msg = `<b>${esc(TH[t] || 'Well spotted')}.</b> ${esc(a)}.${chk ? ` It ends with check: ${esc(chk.past)}.` : ''}`; if (chk) Z.arrow = chk.arrows; say('Solved'); return vPuzzle(); }
  // a check gets a moment on the board before the reply, and the words stay after it
  if (chk) { Z.arrow = chk.arrows; Z.msg = `<b>Check.</b> ${esc(chk.t)}`; } Z.lock = true; vPuzzle(); await wait(chk ? 1300 : 520); if (Z?.tok !== tok) return; const r = p.find(Z.p.sol[Z.k]); moveSnd(p, r); p.make(r); Z.last = Z.p.sol[Z.k]; Z.k++; Z.lock = false; Z.arrow = null; Z.msg = chk ? `Good. That was check: ${esc(chk.past)}. Keep going.` : null; vPuzzle();
}
function puzHint() {
  if (Z.lock) return; const u = Z.p.sol[Z.k], p = Z.pos, m = p.find(u), t = Z.p.th; if (Z.h > 0 && !Z.scored) { score(false); save(); } if (Z.h > 0) Z.fail = true;
  if (Z.h === 0) Z.msg = /mate\d|backrank/.test(t) ? 'You can force checkmate. Look at every move that attacks the king.' : /hanging/.test(t) ? 'One enemy piece has no protection.' : /fork/.test(t) ? 'Find one move that attacks two things.' : /pin|skewer/.test(t) ? 'Look for two pieces on the same line.' : /discovered/.test(t) ? 'Move one piece to open a line for another.' : /promotion/.test(t) ? 'A pawn is closer than it looks.' : 'Something can be won by force. Try checks and captures first.';
  else if (Z.h === 1) { Z.hl = [u.slice(0, 2)]; Z.msg = `It starts with the ${K.NM[Math.abs(p.b[C.mFrom(m)])]} on ${u.slice(0, 2)}.`; } else { Z.arrow = u; const q = new Pos(p.fen()); q.make(q.find(u)); const c = K.check(q, 'Your', u); Z.msg = `Play <b>${esc(low(K.words(p, m).full))}</b>.${!c ? '' : q.over() === 'mate' ? ' That is checkmate. Make the move to see why.' : ` That is check, because ${esc(c.because)}.`}`; }
  Z.h++; vPuzzle();
}

/* ---------- play ---------- */
let pick = null, mode = 'coach', color = 'w', G = null;
const BK = BOOK.map(b => { const p = new Pos(), o = []; for (const s of b.moves) { const m = p.fromSan(s); if (!m) break; o.push(uci(m)); p.make(m); } return { name: b.name, m: o }; });
const opening = mv => { let n = ''; for (const b of BK) { let i = 0; while (i < b.m.length && b.m[i] === mv[i]) i++; if (i >= 3 && i > (n.i || 0)) n = { i, name: b.name }; } return n ? n.name : ''; };
function vPlay() {
  const s = suggest(); pick ||= s.id; const b = bot(pick);
  frame('board nobars lobby', `<h1>Play</h1>${S.cur ? row('resume', `Continue against ${bot(S.cur.bot).name}`, `Move ${(S.cur.moves.length >> 1) + 1}`, '', 'pick', face(bot(S.cur.bot))) : ''}
<div class="seg" role="group" aria-label="Game type"><button type="button" data-a="mode" data-v="coach" aria-pressed="${mode === 'coach'}">Coached</button><button type="button" data-a="mode" data-v="test" aria-pressed="${mode === 'test'}">Test</button></div>
<p class="dim">${mode === 'coach' ? 'Hints, takebacks, and a word before a mistake costs you. Your rating stays put.' : `No help, like a real game. Your rating of ${Math.round(S.rating)} moves with the result.`}</p>
<div class="seg" role="group" aria-label="Your color">${[['w', 'White'], ['b', 'Black'], ['r', 'Either']].map(([k, n]) => `<button type="button" data-a="col" data-v="${k}" aria-pressed="${color === k}">${n}</button>`).join('')}</div>
<p class="dim">The numbers show strength: higher is harder. You’re about ${Math.round(S.rating)}.</p>
<div class="rows">${[s, ...BOTS.filter(x => x !== s)].map(x => row('pick', x.name, x === s ? 'A good match for you. ' + x.line : x.line, 'about ' + x.elo, x.id === pick ? 'pick' : '', face(x), `data-id="${x.id}" aria-pressed="${x.id === pick}"`)).join('')}</div>`, btn('start', `Play ${b.name}`, 'go', `data-id="${b.id}" data-m="${mode}"`), true);
  board.set(new Pos(), { flip: color === 'b' });
}
function startGame(id, m) { const me = color === 'r' ? (Math.random() < .5 ? 1 : -1) : color === 'b' ? -1 : 1; S.cur = { id: Date.now(), bot: id, me, mode: m, moves: [], h: 0 }; save(); openGame(); }
function openGame() { D = null; const c = S.cur; if (!c) return show('play'); const pos = new Pos(); for (const u of c.moves) pos.make(pos.find(u)); G = { c, pos, b: bot(c.bot), msg: null, pause: null, pre: null, h: 0, hint: null, over: null, tok: 0 }; K.startSf(); show('game'); turn(); }
function turn() {
  if (G.over) return; G.tok = Math.random(); G.h = 0; G.hint = null;
  if (G.pos.over()) return endGame(); if (G.pos.side !== G.c.me) return botTurn(); if (G.c.mode === 'coach') G.pre = K.analyse(G.pos.fen(), { time: 1200, multi: 3 }); vGame();
}
async function botTurn() {
  const tok = G.tok, b = G.b, c = G.c; vGame(); let u = null;
  if (b.book && c.moves.length < 14 && Math.random() < b.book) { const o = BK.filter(x => x.m.length > c.moves.length && c.moves.every((m, i) => x.m[i] === m)); if (o.length) u = o[Math.random() * o.length | 0].m[c.moves.length]; }
  const g = G; [u] = await Promise.all([u || K.botPlay(G.pos.fen(), b), wait(650 + Math.random() * 500)]); if (G !== g || G.tok !== tok || G.over) return;
  const m = G.pos.find(u) || G.pos.legal()[0]; moveSnd(G.pos, m); const s = low(K.words(G.pos, m).full); G.pos.make(m); c.moves.push(uci(m)); say(`${b.name} played ${s}`); G.eye = c.mode === 'coach' ? K.watch(G.pos, c.me, C.mTo(m)) : -1; save(); turn();
}
async function gameMove(u, m) {
  const c = G.c, before = new Pos(G.pos.fen()), pre = G.pre, s = low(K.words(G.pos, m).full); moveSnd(G.pos, m); G.pos.make(m); c.moves.push(u); G.hint = null; G.msg = null; G.pre = null; G.eye = -1; const tok = G.tok = Math.random(); save();
  if (G.pos.over()) return endGame(); if (c.mode !== 'coach' || !pre) return turn();
  G.check = true; vGame(); pre.hurry(); const g = G, best = await pre; if (G !== g || G.tok !== tok) return;
  const top = best[0], alt = best.find(l => l.move === u); let loss = 0, reply = null;
  if (top && top.move !== u) { let sc = alt ? alt.score : null; if (sc === null || K.win(top.score) - K.win(sc) >= 9) { reply = await K.analyse(G.pos.fen(), { time: 450 }); if (G !== g || G.tok !== tok) return; if (reply[0]) sc = -reply[0].score; } if (sc !== null) loss = K.win(top.score) - K.win(sc); }
  const limit0 = S.rating < 700 ? 16 : S.rating < 1200 ? 13 : 10;
  if (loss >= limit0) { const c2 = await K.lossOf(before.fen(), u, 600); if (G !== g || G.tok !== tok) return; loss = c2.loss; if (c2.reply[0]?.move) reply = c2.reply; if (c2.best[0]) best.splice(0, best.length, ...c2.best); }
  G.check = false; const limit = S.rating < 700 ? 16 : S.rating < 1200 ? 13 : 10;
  if (loss >= limit && reply) { const w = K.whyBad(before, u, reply, best); G.pause = { u, s, w, best, before, reply }; snd.no(); say('Hold on. ' + w.text); return vGame(); }
  const i = K.idea(before, m); G.msg = loss < 2 ? { k: 'yes', h: /takes|wins|forks|checkmate/.test(i) ? 'Excellent' : 'Good move', t: K.tell(before, m) } : loss < 6 ? { k: '', h: 'Fine', t: K.tell(before, m) } : { k: '', h: 'Playable', t: `A little stronger was ${K.better(before, best)}` };
  turn();
}
function back(n) { for (let i = 0; i < n && G.c.moves.length; i++) { G.c.moves.pop(); G.pos.undo(); } G.eye = -1; G.pause = null; G.check = false; G.msg = null; G.c.h++; save(); turn(); }
async function gameHint() { if (!G.pre || G.pos.side !== G.c.me) return; const g = G, tok = G.tok; G.pre.hurry(); const best = await G.pre; if (G !== g || G.tok !== tok || !best[0]) return; const h = K.hint(G.pos, best, Math.min(2, G.h)); G.h++; G.c.h++; G.hint = h; G.msg = { k: '', h: 'Hint', t: h.text }; vGame(); }
function bars(pos, me, b, sub) {
  const cnt = s => { const n = [0, 8, 2, 2, 2, 1]; for (const p of pos.b) if (p * s > 0 && Math.abs(p) < 6) n[Math.abs(p)]--; return n; }, mat = K.material(pos) / 100;
  const cap = s => cnt(-s).map((n, p) => p && n > 0 ? pieceSvg(p * -s).repeat(n) : '').reverse().join('') + (Math.round(mat * s) > 0 ? `<span>+${Math.round(mat * s)}</span>` : '');
  $('barT').innerHTML = `${face(b)}<div>${b.name} <small>${sub || 'about ' + b.elo}</small></div><div class="cap">${cap(-me)}</div>`; $('barB').innerHTML = `<div>You <small>${Math.round(S.rating)}</small></div><button type="button" class="qm" data-a="guide" aria-label="Piece guide">?</button><div class="cap">${cap(me)}</div>`;
}
function vGame() {
  if (!G) return S.cur ? openGame() : show('play'); const { pos, c, b, pause: P } = G, my = pos.side === c.me && !P && !G.over, last = c.moves[c.moves.length - 1], op = opening(c.moves);
  if (V !== 'game') return;
  const o = { flip: c.me < 0, last, move: my && !G.check, peek: G.over || P ? 0 : c.me, onPeek: peekNote, onMove: gameMove, hl: G.hint?.sq, arrows: G.hint?.arrow ? [G.hint.arrow] : [] };
  if (S.set.danger && c.mode === 'coach' && !G.over) { o.ring = {}; for (const h of K.hanging(pos, c.me)) o.ring[name(h.s)] = 'me'; for (const h of K.hanging(pos, -c.me)) o.ring[name(h.s)] = 'opp'; }
  let h = '', a = '';
  if (G.over) { const e = G.over; h = `<h1>${e.h}</h1><p class="say">${esc(e.t)}</p>${e.d !== undefined ? `<p class="dim">Your rating is now <b>${Math.round(S.rating)}</b> (${e.d >= 0 ? '+' : '−'}${Math.abs(e.d)}).</p>` : ''}`; a = btn('review', 'Review the game', 'go') + btn('rematch', 'Play again'); if (e.why) { h += ways(e); Object.assign(o, picture(e)); } }
  else if (P) { h = `<div class="note warn"><h3>Hold on, ${esc(P.s)}?</h3><p>${esc(P.w.text)}</p></div>${P.shown ? `<p class="dim">Stronger was ${esc(K.better(P.before, P.best))}</p>` : ''}`; a = btn('undo1', 'Take it back', 'go') + (P.shown ? '' : btn('showme', 'Show me')) + btn('keep', 'Keep it'); o.move = false; if (P.shown && P.w.arrows[0]) o.arrows = P.w.arrows.map(m => ({ m, c: 'bad' })); }
  else {
    const m = G.msg; h = m ? `<div class="note ${m.k}"><h3>${m.h}</h3><p>${esc(m.t)}</p></div>` : `<p class="say">${G.check ? 'Checking your move…' : !my ? `${b.name} is thinking…` : pos.inCheck() ? 'You are in check. Move, block or capture.' : c.moves.length < 2 ? (c.mode === 'coach' ? `Your move. Tap any piece, yours or ${b.name}’s, to see where it can go.` : 'Your move. Good luck.') : 'Your move.'}</p>`;
    const eye = my && !G.check && !pos.inCheck() && G.eye >= 0 && pos.b[G.eye] ? `<button type="button" class="eye" data-a="eye">What does ${b.name}’s ${K.NM[Math.abs(pos.b[G.eye])]} want?</button>` : '';
    h = '<div class="note" id="pk" hidden></div>' + eye + h + moveList(c.moves, -1) + (op && !eye ? `<p class="dim">${esc(op)}</p>` : '');
    a = G.quit ? btn('resign', 'Yes, resign', 'go') + btn('noquit', 'Keep playing') : c.mode === 'coach' ? btn('hint', ['Hint', 'Which piece?', 'Show me'][Math.min(2, G.h)], '', my ? '' : 'disabled') + btn('undo', 'Undo', '', my && c.moves.length > 1 ? '' : 'disabled') + btn('danger', 'Danger', S.set.danger ? 'on' : '', `aria-pressed="${S.set.danger}"`) + btn('quit', 'Resign') : btn('quit', 'Resign');
  }
  frame(G.over?.why ? 'board mated' : 'board', `<div class="ingame" style="display:contents">${h}</div>`, a); bars(pos, c.me, b); board.set(pos, o); if (!G.over && !P) { const l = pg.querySelector('.moves'); if (l) l.scrollLeft = 1e6; }
}
// words for the enemy piece being looked at. Test games only show the squares, as the rules do
function peekNote(s) { const e = $('pk'); if (!e || !G) return; e.hidden = s < 0; if (s < 0) return; const k = K.peek(G.pos, s, G.b.name + '’s', G.c.mode === 'coach'); e.innerHTML = `<h3>${esc(k.h)}</h3><p>${esc(k.t)}</p>`; pg.scrollTop = 0; say(k.h + '. ' + k.t); }
// the checkmate, explained: one line for the check and one for each way out. Tapping a line draws just that part on the board
const ways = e => `<div class="ways">${e.why.steps.map((s, i) => `<button type="button" data-a="why" data-i="${i}" aria-pressed="${e.on === i}"><b>${s.h}</b><span>${esc(s.t)}</span></button>`).join('')}</div><p class="way">${esc(e.why.steps[e.on < 0 ? e.why.key : e.on].t)}</p>`;
const picture = e => ({ arrows: [], hl: [], bad: [], wall: [], ...(e.on < 0 ? e.why.all : e.why.steps[e.on]) });
// the same explanation for a puzzle or lesson that ends in checkmate. It opens on the check itself
const mateOf = (pos, u) => ({ why: K.whyMate(pos, 'Your', army(pos.side) + "'s", u), on: 0 });
const mateTip = 'Check has three ways out. Tap to see why each fails.';
function showWay(i) { const e = V === 'puzzles' ? Z?.mate : V === 'lesson' ? L?.mate : G?.over; if (!e?.why) return; e.on = e.on === i ? -1 : i; pg.querySelectorAll('.ways button').forEach((b, k) => b.setAttribute('aria-pressed', k === e.on)); const s = e.why.steps[e.on < 0 ? e.why.key : e.on]; pg.querySelector('.way').textContent = s.t; board.opts(picture(e)); say(s.t); }
function moveList(mv, at, gr) { const p = new Pos(); let h = ''; mv.forEach((u, i) => { const m = p.find(u), w = K.words(p, m), t = pieceSvg(p.b[C.mFrom(m)]) + w.tag; if (i % 2 === 0) h += `${i ? '</div>' : ''}<div><i>${i / 2 + 1}.</i>`; h += gr ? `<button type="button" data-a="ply" data-i="${i + 1}" class="${gr[i] || ''} ${i + 1 === at ? 'at' : ''}" aria-label="${w.full}">${t}</button>` : `<span role="img" aria-label="${w.full}">${t}</span>`; p.make(m); }); return h ? `<div class="moves">${h}</div></div>` : ''; }
function endGame(resign) {
  const { c, pos, b } = G, o = resign ? 'resign' : pos.over(), won = o === 'mate' && pos.side !== c.me, lost = resign || (o === 'mate' && pos.side === c.me), r = won ? 1 : lost ? 0 : .5; let d;
  if (c.mode === 'test') { const e = 1 / (1 + 10 ** ((b.elo - S.rating) / 400)), n = S.rh.length, k = n < 8 ? 80 : n < 20 ? 48 : 28; d = Math.round(k * (r - e)); S.rating = Math.max(100, S.rating + d); S.rh.push([Date.now(), S.rating]); }
  const why = { mate: mateTip, stalemate: 'Stalemate. No legal moves, so it is a draw.', material: 'Neither side has enough left to checkmate.', fifty: 'Fifty quiet moves in a row make a draw.', repetition: 'The same position came up three times.', resign: 'You resigned. The review will show where it turned.' }[o];
  S.games.unshift({ id: c.id, end: Date.now(), bot: c.bot, me: c.me, mode: c.mode, r, moves: c.moves.join(' '), d: d ?? null, h: c.h }); S.games.length = Math.min(60, S.games.length); S.cur = null; for (const it of PATH) if (it.k === 'game' && !S.les[it.id] && played(it.m)) S.les[it.id] = Date.now(); if (c.moves.length > 5) day().g++; save();
  G.over = { h: o === 'mate' ? `Checkmate, ${won ? 'you' : b.name} won` : won ? 'You won' : lost ? `${b.name} won` : 'A draw', t: why, d, on: -1, why: o === 'mate' ? won ? K.whyMate(pos, 'Your', b.name + "'s", c.moves[c.moves.length - 1]) : K.whyMate(pos, b.name + "'s", 'Your', c.moves[c.moves.length - 1]) : null }; won ? snd.done() : snd.no(); say(G.over.h + '. ' + why); vGame();
}

/* ---------- review ---------- */
let R = null;
function openReview(id) { const g = S.games.find(x => x.id === +id) || S.games[0]; if (!g) return show('play'); const mv = g.moves ? g.moves.split(' ') : [], ps = [new Pos().fen()], p = new Pos(); for (const u of mv) { p.make(p.find(u)); ps.push(p.fen()); } R = { g, mv, ps, at: mv.length, n: 0, note: null, ev: g.ev || null }; if (R.ev) grades(); show('review'); if (!R.ev) analyse(); }
async function analyse() {
  const r = R, out = []; const last = new Pos(); for (const u of r.mv) last.make(last.find(u));
  for (let i = 0; i < r.ps.length; i++) {
    const p = new Pos(r.ps[i]), l = p.legal().length ? await K.analyse(r.ps[i], { time: 200 }) : [], s = l[0] ? l[0].score : p.inCheck() ? -MATE : 0; if (R !== r) return;
    out.push([Math.round(s * p.side), l[0] ? l[0].move : '']); r.n = i + 1; const b = $('rp'); if (b) b.style.width = r.n / r.ps.length * 100 + '%';
  }
  for (let i = 0; i < r.mv.length; i++) { // look twice before calling anything a mistake
    const s = i % 2 ? -1 : 1, l = out[i][1] === r.mv[i] ? 0 : K.win(out[i][0] * s) - K.win(out[i + 1][0] * s); if (l < 9 || !out[i + 1][1]) continue;
    const c = await K.lossOf(r.ps[i], r.mv[i], 450); if (R !== r) return; if (c.best[0]) out[i] = [Math.round(c.best[0].score * s), c.best[0].move]; if (c.reply[0]) out[i + 1] = [Math.round(-c.reply[0].score * s), c.reply[0].move || ''];
  }
  r.ev = r.g.ev = out; grades(); save(); if (V === 'review') { const k = r.keys[0]; if (k !== undefined) r.at = k + 1; vReview(); explain(); }
  for (const i of r.keys) { // your own mistakes become puzzles
    if (r.loss[i] < 12) continue; const f = r.ps[i], l = await K.analyse(f, { time: 700, multi: 2 }); if (!l[0] || (l[1] && K.win(l[0].score) - K.win(l[1].score) < 9) || l[0].move === r.mv[i]) continue; const pid = `~${r.g.id}.${i}`; if (S.mine.some(m => m.id === pid)) continue;
    S.mine.unshift({ id: pid, fen: f, sol: [l[0].move], th: 'mine', r: Math.round(S.pr), last: r.mv[i - 1] || null }); S.mine.length = Math.min(80, S.mine.length); S.srs[pid] = { n: 0, due: Date.now() + DAY * .6 }; save();
  }
}
function grades() {
  const { ev, mv, g } = R; R.loss = mv.map((u, i) => { const s = i % 2 ? -1 : 1; return ev[i][1] === u ? 0 : Math.max(0, K.win(ev[i][0] * s) - K.win(ev[i + 1][0] * s)); }); R.gr = R.loss.map(K.grade); const mine = i => (i % 2 ? -1 : 1) === g.me;
  const acc = f => { const l = R.loss.filter((_, i) => mine(i) === f).map(K.accuracy); return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : 0; }; R.acc = [acc(true), acc(false)];
  R.keys = R.loss.map((l, i) => [l, i]).filter(([l, i]) => mine(i) && l >= 11).sort((a, b) => b[0] - a[0]).slice(0, 4).map(x => x[1]).sort((a, b) => a - b);
}
async function explain() {
  const r = R, i = r.at - 1; r.note = null; if (i < 0 || !r.ev) return vReview(); const p = new Pos(r.ps[i]), u = r.mv[i], m = p.find(u), g = r.gr[i], s = K.words(p, m).full, my = p.side === r.g.me;
  if (g === 'mistake' || g === 'blunder') { vReview(); const [best, reply] = [await K.analyse(r.ps[i], { time: 350 }), await K.analyse(r.ps[i + 1], { time: 350 })]; if (R !== r || r.at !== i + 1) return; const w = K.whyBad(p, u, reply, best); let t = w.text; if (!my) { const o = p.side > 0 ? 'Black' : 'White'; t = t.replace(/your opponent/g, '@').replace(/\byour\b/g, 'their').replace(/\byou\b/g, 'they').replace(/\bYou\b/g, 'They').replace(o + ' has', 'You have').replace(o + ' wins', 'You win').replace(new RegExp('^' + o), 'You').replace(o, 'you').replace(/@/g, 'you'); } r.note = { k: 'warn', h: `${s}, a ${g === 'blunder' ? 'big mistake' : 'mistake'}`, t: `${t} ${best[0] && best[0].move !== u ? 'Stronger was ' + K.better(p, best) : ''}`, a: best[0] ? [best[0].move] : [] }; }
  else r.note = { k: g === 'best' || g === 'good' ? 'yes' : '', h: `${s}, ${{ best: 'the best move', good: 'a good move', ok: 'playable' }[g]}`, t: `It ${K.idea(p, m)}.`, a: g === 'ok' && r.ev[i][1] ? [r.ev[i][1]] : [] };
  vReview();
}
function vReview() {
  if (!R) return show('play'); if (V !== 'review') return; const { g, mv, at, ev } = R, b = bot(g.bot), p = new Pos(R.ps[at]), n = R.note, i = at - 1, before = n?.a?.length && i >= 0 && (R.gr[i] === 'mistake' || R.gr[i] === 'blunder');
  const res = `${g.r === 1 ? 'You beat' : g.r === 0 ? 'You lost to' : 'You drew with'} ${b.name}`;
  let h = '';
  if (!ev) h += `<h2>${res}</h2><p class="say">Looking through every move…</p><div class="prog"><i id="rp" style="width:${R.n / R.ps.length * 100}%"></i></div>`;
  else {
    h += n ? `<div class="note ${n.k}"><h3>${esc(n.h)}</h3><p>${esc(n.t)}</p></div>` : '';
    h += `<h2>${res}</h2><svg class="chart" id="evc" role="img" aria-label="Who was ahead during the game"></svg>${R.keys.length ? `<div><h3>Moments that mattered</h3><div class="chips" style="margin-top:8px">${R.keys.map(k => { const q = new Pos(R.ps[k]); return `<button type="button" data-a="ply" data-i="${k + 1}" aria-pressed="${k + 1 === at}">Move ${(k >> 1) + 1}, ${esc(low(K.words(q, q.find(mv[k])).full))}</button>`; }).join('')}</div></div>` : '<p>No real mistakes from you in this game. Lovely.</p>'}
<div class="big"><div><b>${R.acc[0]}%</b><span>your accuracy</span></div><div><b>${R.acc[1]}%</b><span>${b.name}</span></div></div>${moveList(mv, at, R.gr)}${opening(mv) ? `<p class="dim">Opening: ${esc(opening(mv))}</p>` : ''}`;
  }
  const mineBad = before && (i % 2 ? -1 : 1) === g.me;
  frame('board', h, btn('closerev', 'Done') + btn('ply', '‹', '', `data-i="${at - 1}" aria-label="Previous move" ${at < 1 ? 'disabled' : ''}`) + btn('ply', '›', '', `data-i="${at + 1}" aria-label="Next move" ${at >= mv.length ? 'disabled' : ''}`) + (mineBad ? btn('retry', 'Try again', 'go') : ''), true);
  // on a mistake, show the position before it with both moves drawn
  bars(p, g.me, b); board.set(before ? new Pos(R.ps[i]) : p, { flip: g.me < 0, last: before ? mv[i - 1] : mv[i], arrows: before ? [{ m: mv[i], c: 'bad' }, ...n.a] : [] }); if (ev) evChart();
}
function evChart() {
  const el = $('evc'); if (!el) return; const w = el.clientWidth || 320, h = 120, n = Math.max(1, R.ev.length - 1), me = R.g.me, y = s => 8 + (100 - K.win(s * me)) / 100 * (h - 16), x = i => i / n * w, pts = R.ev.map((e, i) => `${x(i).toFixed(1)},${y(e[0]).toFixed(1)}`);
  el.innerHTML = `<path d="M0 ${h / 2}L${pts.join('L')}L${w} ${h / 2}z" fill="var(--mist)"/><path d="M0 ${h / 2}H${w}" stroke="var(--line)"/><path d="M${pts.join('L')}" fill="none" stroke="var(--deep)" stroke-width="2.500" stroke-linejoin="round"/><path d="M${x(R.at)} 0V${h}" stroke="var(--glow)" stroke-width="2"/>${R.keys.map(k => `<circle cx="${x(k + 1)}" cy="${y(R.ev[k + 1][0])}" r="5" fill="var(--bad)" stroke="var(--bg)" stroke-width="2"/>`).join('')}<text x="2" y="15">You ahead</text><text x="2" y="${h - 5}">${bot(R.g.bot).name} ahead</text>`;
  const mv = e => { const b = el.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round((e.clientX - b.left) / b.width * n))); if (i !== R.at) { R.at = i; explain(); } }; el.onpointerdown = mv;
}

/* ---------- progress ---------- */
let sure = false, moving = false, code = '';
function status() { const e = $('st'); if (e) e.textContent = (kept ? 'Progress is saved to your Claude account, so it follows you between devices. ' : self.WEB ? 'Progress is saved on this device only. ' : 'Progress is saved in this browser only. ') + (eng === null ? '' : eng ? 'The coach is running Stockfish.' : 'Stockfish could not load, so the coach is using the built-in engine.'); }
let eng = null;
function vProgress() {
  const wins = S.games.filter(g => g.r === 1).length, sk = Object.keys(SK).map(k => [SK[k], S.th[k]]), done = ALL.filter(l => S.les[l.id]).length;
  frame('', `<h1>Progress</h1><div class="big"><div><b>${Math.round(S.rating)}</b><span>game rating</span></div><div><b>${Math.round(S.pr)}</b><span>puzzle rating</span></div><div><b>${done}<small style="font-size:20px">/${ALL.length}</small></b><span>lessons</span></div></div>
${S.rh.length > 1 ? '<svg class="chart" id="rc" role="img" aria-label="Your rating over time"></svg>' : '<p class="dim">Play test games to see your rating move. It starts at 300, a normal place for someone new, and is an estimate against these opponents only.</p>'}
${week()}<div><h3 style="margin-bottom:6px">Puzzle skills</h3>${sk.map(([n, t]) => `<div class="skill"><span>${n}</span><u><i style="width:${t ? Math.round(t[0] / t[1] * 100) : 0}%"></i></u><em>${t && t[1] ? Math.round(t[0] / t[1] * 100) + '%' : 'new'}</em></div>`).join('')}</div>
<div><h3>Your games${S.games.length ? `, ${wins} won` : ''}</h3>${S.games.length ? `<div class="rows">${S.games.slice(0, 20).map(g => row('openrev', `${g.r === 1 ? 'Beat' : g.r === 0 ? 'Lost to' : 'Drew with'} ${bot(g.bot).name}`, `${new Date(g.end).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${g.mode === 'test' ? 'test' : 'coached'}, ${Math.ceil(g.moves.split(' ').length / 2)} moves`, g.d ? (g.d > 0 ? '+' : '−') + Math.abs(g.d) : '', '', face(bot(g.bot)), `data-id="${g.id}"`)).join('')}</div>` : '<p class="dim">Finished games appear here, ready to review.</p>'}</div>
<div><h3>Settings</h3><button type="button" class="sw" role="switch" data-a="snd" aria-checked="${S.set.sound}"><span>Sounds</span><i></i></button><button type="button" class="sw" role="switch" data-a="danger2" aria-checked="${S.set.danger}"><span>Circle pieces in danger during coached games</span><i></i></button>
${sure ? `<p style="margin:8px 0">This erases your lessons, games and ratings for good.</p><div class="act" style="padding:0">${btn('wipe', 'Erase everything')}${btn('nowipe', 'Keep it', 'go')}</div>` : `<button type="button" class="link" data-a="move" aria-expanded="${moving}">Move progress to another app</button>${moving ? `<div class="mv"><p>Copy a code from the place that has your progress, then paste it in the other one.</p>${btn('copy', 'Copy my code', 'go', code ? '' : 'disabled')}<textarea class="code" id="code" aria-label="Code from another app" placeholder="Paste a code here" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>${btn('bring', 'Bring progress in')}<p id="mvs" role="status"></p></div>` : ''}<br><button type="button" class="link" data-a="askwipe">Start over</button>`}</div>
<p class="dim" style="font-size:14px">Analysis by <a style="color:inherit" href="https://github.com/nmrugg/stockfish.js">Stockfish.js 10</a>, free software under GPL-3.0. <span id="st"></span></p>`, '', true); status(); K.startSf().then(ok => { eng = ok; status(); });
  const el = $('rc'); if (el) { const w = el.clientWidth || 320, d = [[0, 300], ...S.rh], v = d.map(x => x[1]), lo = Math.min(...v) - 40, hi = Math.max(...v) + 40, X = i => 4 + i / (d.length - 1) * (w - 12), Y = r => 112 - (r - lo) / (hi - lo) * 100, p = d.map((x, i) => `${X(i).toFixed(1)} ${Y(x[1]).toFixed(1)}`); el.innerHTML = `<path d="M${p.join('L')}L${X(d.length - 1)} 120L4 120z" fill="var(--mist)"/><path d="M${p.join('L')}" fill="none" stroke="var(--deep)" stroke-width="2.500" stroke-linejoin="round"/><circle cx="${X(d.length - 1)}" cy="${Y(v[v.length - 1])}" r="5" fill="var(--glow)"/>`; }
}

/* ---------- actions ---------- */
const A = {
  tab: d => { if (D || (d.v === 'puzzles' && Z?.done)) Z = D = null; if (d.v === 'play' && G && !G.over && S.cur) return show('game'); if (d.v === 'play') G = null; sure = moving = false; show(d.v); if (d.v === 'learn') L = null; },
  know: () => { PATH.forEach(it => { if (it.st === STAGES[0]) S.les[it.id] = Date.now() - 2 * DAY; }); S.rating = 600; S.pr = 650; save(); show('today'); },
  stage: d => { openStage = d.id; vLearn(); }, lesson: d => startLesson(d.id), drill: d => startDrill(d.id), guide: () => openGuide(), eye: () => { board.look(G.eye); board.paint(); }, next: () => { if (L.it && !L.miss) L.ok++; if (L.i < L.l.steps.length - 1) { L.i++; L.badsq = null; L.arrow = null; step(); } else finishLesson(); },
  lhint: lessonHint, again: () => { L.arrow = null; step(); }, ans: d => { if (L.done) return; if (+d.i === L.s.ans) { L.pick = -1; lessonDone(); } else { L.pick = +d.i; lessonNo('Think again.'); } },
  grp: d => { grp = d.id; newPuzzle(); }, znext: () => { if (!Z.done && !Z.scored && (Z.h || D)) { score(false); save(); } if (D) { if (Z.done && !Z.fail) D.ok++; if (++D.i >= D.l.length) return endDrill(D.it, D.ok, D.l.length); return newPuzzle({ p: pz(D.l[D.i]), rev: false }); } newPuzzle(); }, zhint: puzHint,
  mode: d => { mode = d.v; vPlay(); }, col: d => { color = d.v; vPlay(); }, pick: d => { pick = d.id; vPlay(); }, start: d => startGame(d.id, d.m), resume: openGame,
  hint: gameHint, undo: () => back(2), undo1: () => back(1), keep: () => { const p = G.pause; G.pause = null; G.msg = { k: '', h: 'All right', t: 'Playing on. This moment will be in your review.' }; turn(); }, showme: () => { G.pause.shown = true; vGame(); },
  danger: () => { S.set.danger = !S.set.danger; save(); vGame(); }, quit: () => { G.quit = true; vGame(); }, noquit: () => { G.quit = false; vGame(); }, resign: () => { G.tok = 0; endGame(true); },
  why: d => showWay(+d.i), review: () => openReview(G.c.id), rematch: () => { const c = G.c; color = c.me > 0 ? 'b' : 'w'; startGame(c.bot, c.mode); }, openrev: d => openReview(d.id), closerev: () => { R = null; G = null; show('play'); },
  ply: d => { const i = +d.i; if (i < 0 || i > R.mv.length || !R.ev) return; R.at = i; explain(); }, retry: () => { D = null; const i = R.at - 1; grp = 'mix'; const id = `~${R.g.id}.${i}`, p = S.mine.find(m => m.id === id) || { id, fen: R.ps[i], sol: [R.ev[i][1]], th: 'mine', r: S.pr, last: R.mv[i - 1] }; V = 'puzzles'; Z = {}; Z.p = p; newPuzzle({ p, rev: true }); show('puzzles'); },
  move: () => { moving = !moving; code = ''; vProgress(); if (moving) toCode().then(c => { code = c; const b = document.querySelector('[data-a=copy]'); if (b) b.disabled = false; }, () => { $('mvs').textContent = 'This browser is too old to make a code.'; }); },
  copy: () => { const say = t => { const e = $('mvs'); if (e) e.textContent = t; }; const hand = () => { const c = $('code'); c.value = code; c.focus(); c.select(); say('Copy the selected text, then paste it in the other app.'); }; try { navigator.clipboard.writeText(code).then(() => say('Copied. Now open the other app and paste it there.'), hand); } catch { hand(); } },
  bring: () => { const t = $('code').value; if (!t.trim()) return void ($('mvs').textContent = 'Paste a code first.'); fromCode(t).then(() => { moving = false; vProgress(); pg.scrollTop = 0; $('live').textContent = 'Progress brought in.'; snd.done(); }, () => { const e = $('mvs'); if (e) e.textContent = 'That code did not work. Copy it again and paste all of it.'; }); },
  snd: () => { S.set.sound = !S.set.sound; save(); snd.move(); vProgress(); }, danger2: () => { S.set.danger = !S.set.danger; save(); vProgress(); }, askwipe: () => { sure = true; vProgress(); }, nowipe: () => { sure = false; vProgress(); }, wipe: () => { S = blank(); S.reset = Date.now(); L = Z = G = R = null; openStage = null; save(); S.upd = Date.now(); sure = false; show('today'); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset); });
document.addEventListener('keydown', e => { if (V === 'review' && R?.ev && document.activeElement !== board.el) { if (e.key === 'ArrowLeft') A.ply({ i: R.at - 1 }); if (e.key === 'ArrowRight') A.ply({ i: R.at + 1 }); } });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS[h] && h !== tabOf(V)) A.tab({ v: h }); });
const h0 = location.hash.slice(1); show(TABS[h0] ? h0 : 'today'); sync();
}
