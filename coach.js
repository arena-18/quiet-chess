// Engines plus the plain-English explanations.
(function (root) {
const C = Chess, { Pos, VAL, MATE, sq, name, uci, mFrom, mTo, mPromo, mFlag } = C;
const NM = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const abs = Math.abs, isM = s => s > MATE - 300;
const win = s => isM(s) ? 100 : isM(-s) ? 0 : 50 + 50 * (2 / (1 + Math.exp(-0.003 * s)) - 1); // chance of winning, 0-100

/* own engine, in a worker; falls back to the page itself if workers are blocked */
let wk = null, wid = 0; const wait = new Map();
function own(msg) {
  if (wk === null) try { wk = new Worker('worker.js'); wk.onmessage = e => { wait.get(e.data.id)?.(e.data); wait.delete(e.data.id); }; wk.onerror = () => { wk = false; for (const [, r] of wait) r(null); wait.clear(); }; } catch (e) { wk = false; }
  const local = () => { const p = new Pos(msg.fen); return msg.kind === 'bot' ? { move: uci(C.botMove(p, msg.opt)) } : { lines: C.think(p, msg.opt).map(l => ({ move: uci(l.m), score: l.score, pv: l.pv.map(uci) })) }; };
  if (!wk) return new Promise(r => setTimeout(() => r(local()), 30));
  return new Promise(r => { const id = ++wid; wait.set(id, d => r(d || local())); wk.postMessage({ ...msg, id }); });
}

/* Stockfish 10 (GPL-3.0), loaded from cdnjs on first use. Everything still works without it. */
const SF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';
let sf = null, sfReady = null, job = null; const queue = [];
function startSf() {
  if (sfReady) return sfReady;
  return sfReady = new Promise(res => {
    const no = () => { sf = null; res(false); };
    const t = setTimeout(no, 25000);
    try {
      const go = src => { const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onerror = () => { clearTimeout(t); no(); if (job) { const j = job; job = null; fallback(j); } while (queue.length) fallback(queue.shift()); };
      w.onmessage = e => {
        const l = String(e.data);
        if (l.startsWith('uciok')) { w.postMessage('setoption name Hash value 16'); w.postMessage('setoption name Contempt value 0'); w.postMessage('setoption name Analysis Contempt value Off'); w.postMessage('isready'); }
        else if (l === 'readyok' && !sf) { clearTimeout(t); sf = w; res(true); }
        else if (job) onLine(l);
      };
      w.postMessage('uci'); };
      // the Home Screen app fetches it itself, so the copy saved for offline use is found
      if (self.WEB) fetch(SF_URL).then(r => r.ok ? r.text() : Promise.reject()).then(go).catch(() => { clearTimeout(t); no(); }); else go(`importScripts(${JSON.stringify(SF_URL)})`);
    } catch (e) { clearTimeout(t); no(); }
  });
}
function onLine(l) {
  const m = l.match(/^info .*?depth (\d+).*? multipv (\d+) score (cp|mate) (-?\d+)(.*?) pv (.+)$/);
  if (m) {
    if (/bound/.test(m[5])) return; const v = +m[4];
    const score = m[3] === 'cp' ? v : v > 0 ? MATE - (2 * v - 1) : -MATE - 2 * v;
    (job.by[+m[1]] ||= [])[m[2] - 1] = { move: m[6].split(' ')[0], score, pv: m[6].split(' ').slice(0, 10) }; job.depth = +m[1];
  } else if (l.startsWith('bestmove')) {
    const j = job; job = null; const n = Math.min(j.multi, j.n);
    let d = j.depth || 0; while (d > 0 && (j.by[d] || []).filter(Boolean).length < n) d--;
    const lines = (j.by[d] || []).filter(Boolean); lines.depth = d;
    lines.length ? j.res(lines) : fallback(j); pump();
  }
}
function pump() {
  if (job || !queue.length) return; job = queue.shift();
  if (!sf) { const j = job; job = null; fallback(j); return pump(); }
  job.by = {}; sf.postMessage('setoption name MultiPV value ' + job.multi); sf.postMessage('setoption name Skill Level value 20');
  sf.postMessage('position fen ' + job.fen); sf.postMessage('go movetime ' + job.time);
}
const fallback = j => own({ kind: 'think', fen: j.fen, opt: { depth: 12, time: Math.max(250, j.time), multi: j.multi } }).then(r => j.res(r.lines));
// analyse(fen) -> [{move, score, pv}] from the side to move. The promise has .hurry() to finish early.
function analyse(fen, { time = 500, multi = 1 } = {}) {
  const n = new Pos(fen).legal().length; if (!n) return Object.assign(Promise.resolve([]), { hurry() {} });
  let j; const p = new Promise(res => { j = { fen, time, multi, n, res }; startSf().then(ok => { if (ok) { queue.push(j); pump(); } else fallback(j); }); });
  p.hurry = () => { if (job === j && (j.depth || 0) >= 10) sf.postMessage('stop'); else if (job === j) setTimeout(() => job === j && sf.postMessage('stop'), 350); };
  return p;
}
async function botPlay(fen, bot) {
  if (bot.sf && await startSf()) { const l = await analyse(fen, { time: 900 }); if (l[0]) return l[0].move; }
  return (await own({ kind: 'bot', fen, opt: bot.opt })).move;
}

/* ---------- reading positions ---------- */
const side = s => s > 0 ? 'White' : 'Black';
const pieceAt = (p, s) => NM[abs(p.b[s])];
const an = w => (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w;
// pieces of `s` that the other side could win by capturing
function hanging(p, s) {
  const o = []; for (let i = 0; i < 120; i++) if (!(i & 0x88) && p.b[i] * s > 0 && abs(p.b[i]) < 6 && p.attackers(i, -s).length) { const g = p.see(i, -s); if (g >= (abs(p.b[i]) === 1 ? 100 : 150)) o.push({ s: i, g }); }
  return o.sort((a, b) => b.g - a.g);
}
function material(p) { let m = 0; for (let i = 0; i < 120; i++) if (!(i & 0x88) && p.b[i] && abs(p.b[i]) < 6) m += Math.sign(p.b[i]) * VAL[abs(p.b[i])]; return m; }
// enemy pieces hit by the piece on s that are worth attacking
function hits(p, s) {
  const me = Math.sign(p.b[s]), o = [];
  for (let i = 0; i < 120; i++) if (!(i & 0x88) && p.b[i] * me < 0 && p.attackers(i, me).includes(s) && (abs(p.b[i]) === 6 || VAL[abs(p.b[i])] > VAL[abs(p.b[s])] + 60 || (abs(p.b[i]) > 1 && !p.attackers(i, -me).length))) o.push(i);
  return o;
}
const join = a => { a = [...new Set(a)].map(w => a.filter(x => x === w).length > 1 ? `two ${w}s` : w); return join0(a); };
const join0 = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// what a move does, as a verb phrase: "develops a knight", "wins the bishop on g4"
function idea(p, m) {
  const f = mFrom(m), t = mTo(m), me = p.side, pc = abs(p.b[f]), cap = abs(p.b[t]) || (mFlag(m) === 1 ? 1 : 0), gain = cap && p.b[t] ? p.see(t, me) : cap ? 100 : 0;
  const before = hanging(p, me).map(h => h.s), q = new Pos(p.fen()); q.make(m);
  if (q.over() === 'mate') return 'is checkmate';
  const chk = q.inCheck(), h = hits(q, t), safe = !hanging(q, me).some(x => x.s === t);
  if (mPromo(m)) return `turns your pawn into a ${NM[mPromo(m)]}`.replace('your', 'the');
  if (mFlag(m) === 2) return 'gets the king to safety and brings the rook into play';
  if (cap && gain >= 100) return gain >= VAL[cap] ? `takes the ${NM[cap]} on ${name(t)} for free` : `wins material on ${name(t)}`;
  if (safe && h.length >= 2) return `forks ${join(h.slice(0, 3).map(s => pieceAt(q, s))).replace(/^(?!two )/, 'the ')}`;
  if (before.includes(f) && safe) return `moves the ${NM[pc]} out of danger`;
  const saved = before.filter(s => s !== f && !hanging(q, me).some(x => x.s === s));
  if (saved.length) return `protects the ${pieceAt(p, saved[0])} on ${name(saved[0])}`;
  if (cap) return `trades on ${name(t)}`;
  if (chk) return 'gives check and keeps the initiative';
  if (safe && h.length) return `attacks the ${pieceAt(q, h[0])} on ${name(h[0])}`;
  const home = me > 0 ? 0 : 7;
  if ((pc === 2 || pc === 3) && f >> 4 === home) return `develops the ${NM[pc]}`;
  if (pc === 1 && [51, 52, 67, 68].includes(t)) return 'claims space in the center';
  if (pc === 4) { let open = true; for (let r = 0; r < 8; r++) if (abs(q.b[r * 16 + (t & 7)]) === 1) open = false; if (open) return `puts the rook on the open ${'abcdefgh'[t & 7]}-file`; }
  if (pc === 1) return 'is a useful, solid pawn move';
  return `finds a better square for the ${NM[pc]}`;
}
/* A move in plain words, never chess shorthand.
   full: "King takes the bishop on e8"   to: "king to e8", for use inside a sentence   tag: "takes e8", shown beside a picture of the piece */
const up = s => s[0].toUpperCase() + s.slice(1);
function words(p, m) {
  const f = mFrom(m), t = mTo(m), k = abs(p.b[f]), cap = abs(p.b[t]) || (mFlag(m) === 1 ? 1 : 0), at = name(t);
  if (mFlag(m) === 2) return { full: 'Castling', to: 'castling', tag: 'castles', k };
  const two = p.legal().some(x => mTo(x) === t && mFrom(x) !== f && abs(p.b[mFrom(x)]) === k), who = NM[k] + (two ? ' from ' + name(f) : ''), pr = mPromo(m) ? `, becoming a ${NM[mPromo(m)]}` : '';
  return { full: up(cap ? `${who} takes the ${NM[cap]} on ${at}` : `${who} to ${at}`) + pr, to: `${who} to ${at}`, tag: (cap ? 'takes ' : '') + at, k };
}
// what a move does, without naming its square twice
const does = (p, m) => idea(p, m).replace(/^trades on \S+$/, () => { const a = pieceAt(p, mFrom(m)), b = p.b[mTo(m)] ? pieceAt(p, mTo(m)) : 'pawn'; return a === b ? `trades ${a}s` : `trades the ${a} for the ${b}`; }).replace(new RegExp(`^((?:takes|wins) .*?) on ${name(mTo(m))}\\b`), '$1');
const tell = (p, m) => `${up(words(p, m).to)} ${does(p, m)}.`;
// why a move was bad: { text, arrows }  before: Pos, mv: uci played, reply: engine line after it, best: engine line before it
function whyBad(before, mv, reply, best) {
  const me = before.side, opp = side(-me), after = new Pos(before.fen()); after.make(after.find(mv));
  const r = reply && reply[0], arrows = []; let text = '';
  if (after.over() === 'stalemate') return { text: 'That is stalemate: your opponent has no legal move, so the game is a draw.', arrows };
  if (r) {
    const rm = after.find(r.move), rs = words(after, rm).to, Rs = up(rs), t = mTo(rm); arrows.push(r.move);
    const q = new Pos(after.fen()); q.make(rm);
    // follow the line four plies and count material
    const l = new Pos(after.fen()); let n = 0; for (const u of r.pv.slice(0, 5)) { const m = l.find(u); if (!m) break; l.make(m); n++; } if (n % 2 === 0 && n) l.undo();
    const lost = (material(before) - material(l)) * me;
    if (q.over() === 'mate') text = `${opp} has checkmate with ${rs}.`;
    else if (isM(r.score)) text = `This lets ${opp} force checkmate, starting with ${rs}.`;
    else {
      const h = hits(q, t), cap = after.b[t] && after.see(t, -me);
      if (cap >= 100 && abs(after.b[t]) !== 1) text = cap >= VAL[abs(after.b[t])] - 10 ? `${opp} can take your ${pieceAt(after, t)} on ${name(t)} for free with the ${pieceAt(after, mFrom(rm))}.` : `${opp} wins material by taking your ${pieceAt(after, t)} on ${name(t)} with the ${pieceAt(after, mFrom(rm))}. That ${pieceAt(after, t)} is worth more than what you get back.`;
      else if (h.length >= 2 && lost >= 80) text = `${Rs} attacks your ${join(h.slice(0, 3).map(s => pieceAt(after, s)))} at the same time.`;
      else if (lost >= 250) text = `After ${rs} you end up losing about ${lost >= 800 ? 'a queen' : lost >= 450 ? 'a rook' : 'a piece'}.`;
      else if (lost >= 90) text = `${Rs} wins a pawn or more.`;
      else if (q.inCheck()) text = `${Rs} gives check and leaves your king exposed.`;
    }
  }
  const b = best && best[0];
  if (b && b.move !== mv) {
    const bm = before.find(b.move), i = idea(before, bm);
    if (isM(b.score)) { const n = Math.ceil((MATE - b.score) / 2); text = (text ? text + ' ' : '') + (n <= 1 ? 'You had checkmate in one.' : `You had a forced checkmate in ${n}.`); }
    else if (!text) text = /^(takes|wins|forks)/.test(i) ? 'You missed a chance to win something.' : 'It gives your opponent the easier game.';
  }
  return { text: text || 'It lets your opponent take over.', arrows };
}
function better(before, best) { const b = best && best[0]; if (!b) return ''; const m = before.find(b.move); return m ? `${words(before, m).to}, which ${does(before, m)}.` : ''; }
// three hints, each saying a little more
function hint(p, best, level) {
  const b = best[0], m = p.find(b.move), i = idea(p, m), me = p.side, f = mFrom(m);
  if (level === 0) {
    const h = hanging(p, me);
    if (isM(b.score)) return { text: 'You have a forced checkmate here. Look at every check.' };
    if (/^(takes|wins)/.test(i)) return { text: 'Something of your opponent’s is not properly protected.' };
    if (/^forks/.test(i)) return { text: 'You can attack two things with one move.' };
    if (h.length && p.b[h[0].s]) return { text: 'One of your pieces is in danger. Deal with that first.' };
    if (/safety/.test(i)) return { text: 'Think about your king.' };
    if (/develops/.test(i)) return { text: 'You still have a piece sleeping at home.' };
    return { text: 'Nothing is forcing. Which of your pieces is doing the least?' };
  }
  if (level === 1) return { text: `Look at your ${pieceAt(p, f)} on ${name(f)}.`, sq: [name(f)] };
  return { text: tell(p, m), arrow: b.move };
}
// grade by how much winning chance a move gave away
const grade = loss => loss < 1.5 ? 'best' : loss < 5 ? 'good' : loss < 11 ? 'ok' : loss < 20 ? 'mistake' : 'blunder';
// how much a move gave away, from two searches of equal length so they compare fairly
async function lossOf(before, u, time) {
  const p = new Pos(before), a = await analyse(before, { time }); p.make(p.find(u));
  const b = p.legal().length ? await analyse(p.fen(), { time }) : [{ score: p.inCheck() ? -MATE : 0, move: '', pv: [] }];
  return { loss: !a[0] || a[0].move === u ? 0 : Math.max(0, win(a[0].score) - win(-b[0].score)), best: a, reply: b };
}
/* How the side to move is in check, in plain words. u is the move that gave it, so a check from a piece that did not move can be explained.
   Returns null when there is no check. t: a sentence   past: the same, once the moment has passed   because: for "That is check, because ..." */
function check(p, win, u) {
  const k = p.king(p.side), chk = p.attackers(k, -p.side); if (!chk.length) return null;
  const at = s => `${NM[abs(p.b[s])]} on ${name(s)}`, c = chk[0], n = abs(p.b[c]), df = abs((c & 7) - (k & 7)), dr = abs((c >> 4) - (k >> 4)), w = win === 'Your' ? 'your' : win;
  const how = n === 2 ? 'with its L-shaped jump' : n === 1 ? 'diagonally, the way pawns take' : Math.max(df, dr) === 1 ? 'from right next to it' : !dr ? 'straight across the row' : !df ? 'straight along the column' : 'along the diagonal';
  const f = u ? sq(u.slice(0, 2)) : -1, t = u ? sq(u.slice(2, 4)) : -1, castled = u && abs(p.b[t]) === 6 && abs(f - t) === 2, arrows = chk.map(s => ({ m: name(s) + name(k) }));
  if (chk.length > 1) { const two = join0(chk.map(at)); return { t: `${win} ${two} both attack the king at once.`, past: `${w} ${two} both attacked the king at once`, because: 'two pieces attack the king at once', arrows }; }
  if (u && t !== c && !castled) { const m = NM[abs(p.b[t])]; return { t: `Moving the ${m} opened the way for ${w} ${at(c)}. It attacks the king ${how}.`, past: `moving the ${m} opened the way for ${w} ${at(c)} to attack the king`, because: `it opens the way for ${w} ${at(c)} to attack the king`, arrows }; }
  return { t: `${win} ${at(c)} attacks the king ${how}.`, past: `${w} ${at(c)} attacked the king ${how}`, because: castled ? `${w} ${at(c)} attacks the king` : `it attacks the king ${how}`, arrows };
}
/* Why a position is checkmate: the check, then the three ways out and why each one fails.
   win and lose are how the two sides are named, such as "Your" and "Pip's". Each step carries what to draw on the board. */
function whyMate(p, win, lose, u) {
  const L = p.side, W = -L, k = p.king(L), chk = p.attackers(k, W), low = s => s === 'Your' ? 'your' : s, w = low(win), l = low(lose), n = name, ar = (a, b, c) => ({ m: n(a) + n(b), c });
  const nm = s => NM[abs(p.b[s])], many = s => p.b.reduce((c, x) => c + (x === p.b[s]), 0) > 1, at = s => `${nm(s)} on ${n(s)}`, short = s => many(s) ? at(s) : nm(s), near = s => Math.max(abs((s & 7) - (k & 7)), abs((s >> 4) - (k >> 4))) === 1;
  const group = a => join0([...new Set(a)].map(x => { const c = a.filter(y => y === x).length; return c > 1 ? `${['two', 'three', 'four', 'five'][c - 2]} ${x}s` : x; }));
  // who would hit the king if it stood on s
  const guards = s => { const a = p.b[s]; p.b[k] = 0; p.b[s] = L * 6; const g = p.attackers(s, W); p.b[k] = L * 6; p.b[s] = a; return g; };
  // moves that look possible but would open a line to the king
  const pinned = f => { const o = []; for (const m of p.gen()) { const s = mFrom(m); if (s === k || !f(m) || o.some(x => x[0] === s)) continue; const q = new Pos(p.fen()); q.b[mTo(m)] = q.b[s]; q.b[s] = 0; if (mFlag(m) === 1) q.b[mTo(m) - 16 * L] = 0; const g = q.attackers(k, W)[0]; if (g !== undefined) o.push([s, g]); } return o; };
  const pin = ([s, g], v) => `${lose} ${at(s)} could ${v}, but that would open the king to ${w} ${at(g)}.`;
  const alone = !p.b.some(x => x * L > 0 && x !== L * 6), steps = [], c = chk[0], two = chk.length > 1, touch = chk.filter(near);
  steps.push({ h: 'Check', t: check(p, win, u).t, arrows: chk.map(s => ar(s, k)) });
  const prot = touch.map(s => { const g = guards(s).sort((a, b) => VAL[abs(p.b[a])] - VAL[abs(p.b[b])])[0]; return { s, g }; });
  const safe = prot.map(x => `${win} ${at(x.g)} protects the ${nm(x.s)}, and a king can't take a protected piece.`);
  const caps = two ? [] : pinned(m => mTo(m) === c || (mFlag(m) === 1 && mTo(m) - 16 * L === c));
  steps.push({ h: 'Take it?', t: [...safe, two ? 'Taking one piece would still leave the other giving check.' : '', ...caps.map(x => pin(x, 'take it')), two || caps.length ? '' : alone ? `${lose} king has no other pieces left to help.` : touch.length ? 'Nothing else can reach it.' : `None of ${l} pieces can reach it.`].filter(Boolean).join(' '), arrows: [...prot.map(x => ar(x.g, x.s, 'ok')), ...caps.map(x => ar(x[1], k, 'bad'))], hl: touch.length ? touch.map(n) : chk.map(n) });
  let line = [], bt = '', ba = [];
  if (two) bt = 'Blocking one check would still leave the other.';
  else if (near(c)) bt = `The ${nm(c)} is right next to the king, so there is no space in between.`;
  else if (nm(c) === 'knight') bt = 'Knights jump, so a knight\'s check can never be blocked.';
  else {
    const df = Math.sign((c & 7) - (k & 7)) + 16 * Math.sign((c >> 4) - (k >> 4)); for (let s = k + df; s !== c; s += df) line.push(s);
    const b = pinned(m => line.includes(mTo(m))); bt = b.length ? b.map(x => pin(x, 'step in the way')).join(' ') : alone ? `${lose} king has no pieces left to step in between.` : `None of ${l} pieces can step in between.`; ba = b.map(x => ar(x[1], k, 'bad'));
  }
  steps.push({ h: 'Block it?', t: bt, hl: line.map(n), arrows: two || line.length ? [...chk.map(s => ar(s, k)), ...ba] : [] });
  const own = [], cov = [];
  for (const d of [15, 16, 17, -1, 1, -17, -16, -15]) { const s = k + d; if (s & 0x88 || chk.includes(s)) continue; if (p.b[s] * L > 0) own.push(s); else cov.push([s, guards(s)]); }
  // name as few guarding pieces as possible
  const by = []; let left = cov.slice(); while (left.length) { const cnt = new Map(); for (const [, g] of left) for (const x of g) cnt.set(x, (cnt.get(x) || 0) + 1); let b = -1; for (const [x, c] of cnt) if (b < 0 || c > cnt.get(b)) b = x; if (b < 0) break; by.push([b, left.filter(x => x[1].includes(b)).map(x => x[0])]); left = left.filter(x => !x[1].includes(b)); }
  const run = by.map(([g, s]) => `${win} ${short(g)} covers ${join0(s.map(n))}.`);
  if (own.length) run.push(`${lose} own ${group(own.map(nm))} ${own.length > 1 ? 'fill' : 'fills'} ${join0(own.map(n))}.`);
  steps.push({ h: 'Run?', t: run.join(' ') || 'There is no square to run to.', bad: cov.map(x => n(x[0])), wall: own.map(n), arrows: by.flatMap(([g, s]) => s.map(x => ar(g, x, 'bad'))) });
  // the picture shown first: what guards the checking piece, and every square the king has lost
  return { steps, key: prot.length ? 1 : 3, all: { arrows: [...chk.filter(s => !near(s)).map(s => ar(s, k)), ...prot.map(x => ar(x.g, x.s, 'ok'))], bad: cov.map(x => n(x[0])), wall: own.map(n) } };
}
/* What the piece on s could do if it were its turn. Squares for the board, and words for the coach */
function peek(p0, s, whose, rate) {
  const p = new Pos(p0.fen()), sd = Math.sign(p.b[s]), k = abs(p.b[s]); if (p.side !== sd) { p.side = sd; p.ep = -1; }
  const to = [...new Set(p.legal().filter(m => mFrom(m) === s).map(mTo))]; if (!whose) return { to };
  const hit = to.filter(x => p.b[x]).sort((a, b) => VAL[abs(p.b[b])] - VAL[abs(p.b[a])]), free = to.length - hit.length, t = [];
  if (!to.length) t.push(k !== 6 && p.gen().some(m => mFrom(m) === s) ? 'It is stuck, because moving it would leave the king in check.' : 'It has nowhere to go right now.');
  else if (!rate) t.push('The marks show where it can go.');
  else if (hit.some(x => abs(p.b[x]) === 6)) t.push('It is giving check to your king.');
  else {
    const g = x => { const v = abs(p.b[x]), n = NM[v] + ' on ' + name(x); return !p.attackers(x, -sd).length ? [2, 'take your ' + n + ' for free'] : k !== 6 && VAL[v] > VAL[k] + 60 ? [2, 'take your ' + n + ', which is worth more than a ' + NM[k]] : [0, n]; }, r = hit.map(g), bad = r.filter(x => x[0]), ok = r.filter(x => !x[0]);
    if (bad.length) t.push(`It could ${bad.slice(0, 2).map(x => x[1]).join(', or ')}.`);
    if (ok.length) t.push(`It ${bad.length ? 'also ' : ''}attacks your ${join0(ok.slice(0, 2).map(x => x[1]))}, but you could take back.`);
    if (!hit.length) t.push(`It attacks nothing of yours yet. It has ${free} ${free === 1 ? 'square' : 'squares'} to go to.`);
  }
  if (rate) { const pr = []; for (let i = 0; i < 120; i++) if (!(i & 0x88) && i !== s && p.b[i] * sd > 0 && abs(p.b[i]) < 6 && p.attackers(i, -sd).length && p.attackers(i, sd).includes(s)) pr.push(i); if (pr.length) t.push(`It protects the ${join0(pr.slice(0, 2).map(x => NM[abs(p.b[x])] + ' on ' + name(x)))}.`); }
  return { to, h: `${whose} ${NM[k]} on ${name(s)}`, t: t.join(' ') };
}
// the enemy piece to ask about: the one that threatens to win something
function watch(p, me, last) { const h = hanging(p, me)[0]; if (!h) return -1; const a = p.attackers(h.s, -me); return a.includes(last) ? last : a.sort((x, y) => VAL[abs(p.b[x])] - VAL[abs(p.b[y])])[0]; }
const accuracy = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

root.Coach = { words, tell, analyse, botPlay, own, startSf, hanging, idea, whyBad, better, hint, grade, accuracy, lossOf, check, whyMate, peek, watch, win, isM, material, NM, get strong() { return !!sf; } };
})(self);
