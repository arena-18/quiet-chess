// Chess rules, evaluation and search. Loaded by the page, the worker and the Node test tools.
// Board is 0x88: square = rank*16 + file, a1 = 0. White pieces are 1..6, black are -1..-6.
(function (root) {
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const LET = ' PNBRQK';
const NDIR = [31, 33, 14, 18, -31, -33, -14, -18], BDIR = [15, 17, -15, -17], RDIR = [1, 16, -1, -16], KDIR = [1, 16, -1, -16, 15, 17, -15, -17];
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const sq = s => s.charCodeAt(0) - 97 + (s.charCodeAt(1) - 49) * 16;
const name = i => 'abcdefgh'[i & 7] + ((i >> 4) + 1);

// moves are integers: from | to<<7 | promotion<<14 | flag<<17   flags: 1 en passant, 2 castle, 3 double push
const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlag = m => m >> 17;
const uci = m => m ? name(mFrom(m)) + name(mTo(m)) + (mPromo(m) ? LET[mPromo(m)].toLowerCase() : '') : '0000';

let seed = 20261226;
const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const ZA = new Int32Array(13 * 128), ZB = new Int32Array(13 * 128), ZC = new Int32Array(16), ZCb = new Int32Array(16), ZE = new Int32Array(128), ZEb = new Int32Array(128);
for (let i = 0; i < ZA.length; i++) { ZA[i] = rnd32(); ZB[i] = rnd32(); }
for (let i = 0; i < 16; i++) { ZC[i] = rnd32(); ZCb[i] = rnd32(); }
for (let i = 0; i < 128; i++) { ZE[i] = rnd32(); ZEb[i] = rnd32(); }
const ZS = rnd32(), ZSb = rnd32();

// castling rights lost when a square is touched
const CM = new Uint8Array(128).fill(15);
CM[sq('a1')] = 13; CM[sq('h1')] = 14; CM[sq('e1')] = 12; CM[sq('a8')] = 7; CM[sq('h8')] = 11; CM[sq('e8')] = 3;

class Pos {
  constructor(fen) { this.b = new Int8Array(128); this.load(fen || START); }
  load(fen) {
    const [bd, s, c, e, h, f] = fen.trim().split(/\s+/);
    this.b.fill(0); this.k = [-1, -1];
    let r = 7, x = 0;
    for (const ch of bd) {
      if (ch === '/') { r--; x = 0; } else if (ch > '0' && ch < '9') x += +ch;
      else { const p = LET.indexOf(ch.toUpperCase()), w = ch < 'a'; this.b[r * 16 + x] = w ? p : -p; if (p === K) this.k[w ? 0 : 1] = r * 16 + x; x++; }
    }
    this.side = s === 'b' ? -1 : 1;
    this.c = 0; for (const ch of c || '-') this.c |= { K: 1, Q: 2, k: 4, q: 8 }[ch] || 0;
    this.ep = e && e !== '-' ? sq(e) : -1;
    this.half = +h || 0; this.full = +f || 1; this.st = [];
    this.h1 = 0; this.h2 = 0;
    for (let i = 0; i < 128; i++) if (!(i & 0x88) && this.b[i]) this.x(this.b[i], i);
    if (this.side < 0) { this.h1 ^= ZS; this.h2 ^= ZSb; }
    this.h1 ^= ZC[this.c]; this.h2 ^= ZCb[this.c];
    if (this.ep >= 0) { this.h1 ^= ZE[this.ep]; this.h2 ^= ZEb[this.ep]; }
    return this;
  }
  x(p, s) { const i = (p + 6) * 128 + s; this.h1 ^= ZA[i]; this.h2 ^= ZB[i]; }
  fen() {
    let o = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) { const p = this.b[r * 16 + f]; if (!p) { e++; continue; } if (e) { o += e; e = 0; } o += p > 0 ? LET[p] : LET[-p].toLowerCase(); }
      if (e) o += e; if (r) o += '/';
    }
    const c = (this.c & 1 ? 'K' : '') + (this.c & 2 ? 'Q' : '') + (this.c & 4 ? 'k' : '') + (this.c & 8 ? 'q' : '');
    return `${o} ${this.side > 0 ? 'w' : 'b'} ${c || '-'} ${this.ep >= 0 ? name(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  king(side) { return this.k[side > 0 ? 0 : 1]; }
  attacked(s, by) {
    if (s < 0) return false; // lesson boards may have no king
    const b = this.b;
    const d = by > 0 ? -1 : 1;
    let t = s + d * 15; if (!(t & 0x88) && b[t] === by * P) return true;
    t = s + d * 17; if (!(t & 0x88) && b[t] === by * P) return true;
    for (let i = 0; i < 8; i++) {
      t = s + NDIR[i]; if (!(t & 0x88) && b[t] === by * N) return true;
      t = s + KDIR[i]; if (!(t & 0x88) && b[t] === by * K) return true;
    }
    for (let i = 0; i < 4; i++) {
      for (t = s + BDIR[i]; !(t & 0x88); t += BDIR[i]) { const p = b[t]; if (p) { if (p === by * B || p === by * Q) return true; break; } }
      for (t = s + RDIR[i]; !(t & 0x88); t += RDIR[i]) { const p = b[t]; if (p) { if (p === by * R || p === by * Q) return true; break; } }
    }
    return false;
  }
  // every square holding a `by` piece that attacks s
  attackers(s, by) {
    const o = [], b = this.b, d = by > 0 ? -1 : 1;
    for (const k of [15, 17]) { const t = s + d * k; if (!(t & 0x88) && b[t] === by * P) o.push(t); }
    for (const k of NDIR) { const t = s + k; if (!(t & 0x88) && b[t] === by * N) o.push(t); }
    for (const k of KDIR) { const t = s + k; if (!(t & 0x88) && b[t] === by * K) o.push(t); }
    for (const k of BDIR) for (let t = s + k; !(t & 0x88); t += k) if (b[t]) { if (b[t] === by * B || b[t] === by * Q) o.push(t); break; }
    for (const k of RDIR) for (let t = s + k; !(t & 0x88); t += k) if (b[t]) { if (b[t] === by * R || b[t] === by * Q) o.push(t); break; }
    return o;
  }
  inCheck(side = this.side) { return this.attacked(this.king(side), -side); }
  gen(capsOnly) {
    const b = this.b, s = this.side, o = [];
    for (let f = 0; f < 120; f++) {
      if (f & 0x88) { f += 7; continue; }
      const p = b[f] * s; if (p <= 0) continue;
      if (p === P) {
        const d = 16 * s, last = s > 0 ? 7 : 0, home = s > 0 ? 1 : 6;
        let t = f + d;
        if (!(t & 0x88) && !b[t]) {
          if (t >> 4 === last) { o.push(f | t << 7 | Q << 14); if (!capsOnly) o.push(f | t << 7 | N << 14, f | t << 7 | R << 14, f | t << 7 | B << 14); }
          else if (!capsOnly) { o.push(f | t << 7); if (f >> 4 === home && !b[t + d]) o.push(f | (t + d) << 7 | 3 << 17); }
        }
        for (const k of [d - 1, d + 1]) {
          t = f + k; if (t & 0x88) continue;
          if (b[t] * s < 0) { if (t >> 4 === last) { o.push(f | t << 7 | Q << 14); if (!capsOnly) o.push(f | t << 7 | N << 14, f | t << 7 | R << 14, f | t << 7 | B << 14); } else o.push(f | t << 7); }
          else if (t === this.ep) o.push(f | t << 7 | 1 << 17);
        }
      } else if (p === N || p === K) {
        const D = p === N ? NDIR : KDIR;
        for (let i = 0; i < 8; i++) { const t = f + D[i]; if (t & 0x88) continue; const c = b[t] * s; if (c < 0 || (!c && !capsOnly)) o.push(f | t << 7); }
        if (p === K && !capsOnly) {
          const h = s > 0 ? 4 : 116, kf = s > 0 ? 1 : 4, qf = s > 0 ? 2 : 8;
          if (f === h && this.c & (kf | qf) && !this.attacked(h, -s)) {
            if (this.c & kf && !b[h + 1] && !b[h + 2] && b[h + 3] === R * s && !this.attacked(h + 1, -s) && !this.attacked(h + 2, -s)) o.push(h | (h + 2) << 7 | 2 << 17);
            if (this.c & qf && !b[h - 1] && !b[h - 2] && !b[h - 3] && b[h - 4] === R * s && !this.attacked(h - 1, -s) && !this.attacked(h - 2, -s)) o.push(h | (h - 2) << 7 | 2 << 17);
          }
        }
      } else {
        const slide = D => { for (let i = 0; i < 4; i++) for (let t = f + D[i]; !(t & 0x88); t += D[i]) { const c = b[t] * s; if (c > 0) break; if (c < 0 || !capsOnly) o.push(f | t << 7); if (c) break; } };
        if (p !== R) slide(BDIR); if (p !== B) slide(RDIR);
      }
    }
    return o;
  }
  // returns false (and restores) if the move leaves the mover's king in check
  make(m) {
    const b = this.b, s = this.side, f = mFrom(m), t = mTo(m), fl = mFlag(m), pr = mPromo(m), p = b[f];
    let cap = b[t];
    this.st.push([m, cap, this.c, this.ep, this.half, this.h1, this.h2, this.full]);
    if (this.ep >= 0) { this.h1 ^= ZE[this.ep]; this.h2 ^= ZEb[this.ep]; }
    this.ep = -1;
    this.x(p, f); if (cap) this.x(cap, t);
    b[f] = 0; const np = pr ? pr * s : p; b[t] = np; this.x(np, t);
    if (fl === 1) { const c = t - 16 * s; this.x(b[c], c); b[c] = 0; cap = 1; }
    else if (fl === 2) { const [a, z] = t > f ? [f + 3, f + 1] : [f - 4, f - 1]; this.x(b[a], a); b[z] = b[a]; b[a] = 0; this.x(b[z], z); }
    else if (fl === 3) {
      // only record en passant when a pawn could use it, so repetition works properly
      if ((!((t + 1) & 0x88) && b[t + 1] === -s * P) || (!((t - 1) & 0x88) && b[t - 1] === -s * P)) { this.ep = f + 16 * s; this.h1 ^= ZE[this.ep]; this.h2 ^= ZEb[this.ep]; }
    }
    if (p === K * s) this.k[s > 0 ? 0 : 1] = t;
    this.h1 ^= ZC[this.c]; this.h2 ^= ZCb[this.c];
    this.c &= CM[f] & CM[t];
    this.h1 ^= ZC[this.c]; this.h2 ^= ZCb[this.c];
    this.half = cap || p === P * s ? 0 : this.half + 1;
    if (s < 0) this.full++;
    this.side = -s; this.h1 ^= ZS; this.h2 ^= ZSb;
    if (this.attacked(this.king(s), -s)) { this.undo(); return false; }
    return true;
  }
  undo() {
    const b = this.b, [m, cap, c, ep, half, h1, h2, full] = this.st.pop();
    this.side = -this.side; const s = this.side, f = mFrom(m), t = mTo(m), fl = mFlag(m);
    b[f] = mPromo(m) ? P * s : b[t]; b[t] = cap;
    if (fl === 1) b[t - 16 * s] = -s * P;
    else if (fl === 2) { const [a, z] = t > f ? [f + 3, f + 1] : [f - 4, f - 1]; b[a] = b[z]; b[z] = 0; }
    if (b[f] === K * s) this.k[s > 0 ? 0 : 1] = f;
    this.c = c; this.ep = ep; this.half = half; this.h1 = h1; this.h2 = h2; this.full = full;
    return m;
  }
  nullMove() { this.st.push([0, 0, this.c, this.ep, this.half, this.h1, this.h2, this.full]); if (this.ep >= 0) { this.h1 ^= ZE[this.ep]; this.h2 ^= ZEb[this.ep]; } this.ep = -1; this.half++; this.side = -this.side; this.h1 ^= ZS; this.h2 ^= ZSb; }
  undoNull() { const s = this.st.pop(); this.side = -this.side; this.ep = s[3]; this.half = s[4]; this.h1 = s[5]; this.h2 = s[6]; }
  legal() { return this.gen().filter(m => { if (!this.make(m)) return false; this.undo(); return true; }); }
  find(u) { return this.legal().find(m => uci(m) === u) || (u && u.length === 4 ? this.legal().find(m => uci(m) === u + 'q') : 0) || 0; }
  reps() { let n = 1; for (let i = this.st.length - 1; i >= 0 && this.st.length - i <= this.half; i--) if (this.st[i][5] === this.h1 && this.st[i][6] === this.h2) n++; return n; }
  bare() {
    let mn = 0; const bs = [];
    for (let i = 0; i < 120; i++) { if (i & 0x88) { i += 7; continue; } const p = Math.abs(this.b[i]); if (!p || p === K) continue; if (p === P || p === R || p === Q) return false; mn++; if (p === B) bs.push(((i >> 4) + (i & 7)) & 1); }
    return mn <= 1 || (bs.length === mn && bs.every(c => c === bs[0]));
  }
  over() {
    if (!this.legal().length) return this.inCheck() ? 'mate' : 'stalemate';
    if (this.bare()) return 'material'; if (this.half >= 100) return 'fifty'; if (this.reps() >= 3) return 'repetition';
    return '';
  }
  san(m) {
    const f = mFrom(m), t = mTo(m), p = Math.abs(this.b[f]); let o;
    if (mFlag(m) === 2) o = t > f ? 'O-O' : 'O-O-O';
    else {
      const cap = this.b[t] || mFlag(m) === 1; o = '';
      if (p === P) { if (cap) o = 'abcdefgh'[f & 7]; }
      else {
        o = LET[p];
        const same = this.legal().filter(x => mTo(x) === t && mFrom(x) !== f && Math.abs(this.b[mFrom(x)]) === p).map(mFrom);
        if (same.length) o += !same.some(x => (x & 7) === (f & 7)) ? 'abcdefgh'[f & 7] : !same.some(x => x >> 4 === f >> 4) ? (f >> 4) + 1 : name(f);
      }
      o += (cap ? 'x' : '') + name(t) + (mPromo(m) ? '=' + LET[mPromo(m)] : '');
    }
    this.make(m); if (this.inCheck()) o += this.legal().length ? '+' : '#'; this.undo();
    return o;
  }
  fromSan(s) { const c = x => x.replace(/[+#!?]/g, ''); return this.legal().find(m => c(this.san(m)) === c(s)) || 0; }
  // material result of the best capture sequence on square t, started by `by`
  see(t, by) {
    const seq = (side) => {
      const at = this.attackers(t, side).sort((a, b) => VAL[Math.abs(this.b[a])] - VAL[Math.abs(this.b[b])]);
      if (!at.length) return 0;
      const f = at[0], v = VAL[Math.abs(this.b[t])], a = this.b[f], c = this.b[t];
      if (Math.abs(a) === K && this.attackers(t, -side).length) return 0;
      this.b[f] = 0; this.b[t] = a; const r = Math.max(0, v - seq(-side)); this.b[f] = a; this.b[t] = c; return r;
    };
    return seq(by);
  }
}

/* ---------- evaluation ---------- */
const VAL = [0, 100, 320, 330, 500, 900, 20000];
const T = { // piece-square tables from White's side, rank 8 first
  [P]: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,22,22,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [N]: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [B]: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [R]: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [Q]: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [K]: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};
const KE = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
const PST = new Int16Array(13 * 128), PSE = new Int16Array(13 * 128);
for (let p = 1; p <= 6; p++) for (let s = 0; s < 128; s++) if (!(s & 0x88)) {
  const r = s >> 4, f = s & 7, w = (7 - r) * 8 + f, bl = r * 8 + f;
  PST[(p + 6) * 128 + s] = VAL[p] % 20000 + T[p][w]; PST[(6 - p) * 128 + s] = -(VAL[p] % 20000 + T[p][bl]);
  const e = p === K ? KE : T[p]; PSE[(p + 6) * 128 + s] = VAL[p] % 20000 + (p === P ? e[w] * 1.2 : e[w]); PSE[(6 - p) * 128 + s] = -(VAL[p] % 20000 + (p === P ? e[bl] * 1.2 : e[bl]));
}
const PASS = [0, 5, 12, 25, 45, 80, 130, 0], PH = [0, 0, 1, 1, 2, 4, 0];
const pw = new Int8Array(10), pbk = new Int8Array(10), pwm = new Int8Array(10), pbm = new Int8Array(10);
function evaluate(pos) {
  const b = pos.b; let mg = 0, eg = 0, ph = 0, wb = 0, bb = 0, mat = 0;
  pw.fill(0); pbk.fill(0); pwm.fill(9); pbm.fill(-1);
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s]; if (!p) continue;
    const i = (p + 6) * 128 + s; mg += PST[i]; eg += PSE[i];
    const a = p > 0 ? p : -p; ph += PH[a];
    if (a !== K) mat += p > 0 ? VAL[a] : -VAL[a];
    if (a === P) { const f = (s & 7) + 1, r = s >> 4; if (p > 0) { pw[f]++; if (r < pwm[f]) pwm[f] = r; } else { pbk[f]++; if (r > pbm[f]) pbm[f] = r; } }
    else if (a === B) { p > 0 ? wb++ : bb++; }
  }
  if (wb > 1) { mg += 30; eg += 45; } if (bb > 1) { mg -= 30; eg -= 45; }
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s]; if (!p) continue; const f = (s & 7) + 1, r = s >> 4;
    if (p === P) { if (pbm[f] <= r && pbm[f - 1] <= r && pbm[f + 1] <= r) { mg += PASS[r] >> 1; eg += PASS[r]; } if (!pw[f - 1] && !pw[f + 1]) { mg -= 12; eg -= 14; } }
    else if (p === -P) { if (pwm[f] >= r && pwm[f - 1] >= r && pwm[f + 1] >= r) { mg -= PASS[7 - r] >> 1; eg -= PASS[7 - r]; } if (!pbk[f - 1] && !pbk[f + 1]) { mg += 12; eg += 14; } }
    else if (p === R) { if (!pw[f]) { mg += pbk[f] ? 10 : 22; eg += 8; } }
    else if (p === -R) { if (!pbk[f]) { mg -= pw[f] ? 10 : 22; eg -= 8; } }
    else if (p === B || p === Q || p === -B || p === -Q) { let n = 0; for (let i = 0; i < 4; i++) for (let t = s + BDIR[i]; !(t & 0x88); t += BDIR[i]) { n++; if (b[t]) break; } mg += p > 0 ? 3 * n : -3 * n; eg += p > 0 ? 3 * n : -3 * n; }
  }
  for (let f = 1; f <= 8; f++) { if (pw[f] > 1) { mg -= 12 * (pw[f] - 1); eg -= 18 * (pw[f] - 1); } if (pbk[f] > 1) { mg += 12 * (pbk[f] - 1); eg += 18 * (pbk[f] - 1); } }
  // king shelter
  for (const s of [1, -1]) { const k = pos.king(s); let c = 0; for (const d of [15, 16, 17]) { const t = k + d * s; if (!(t & 0x88) && b[t] === s * P) c++; } mg += s * c * 11; }
  // drive a lone king to the edge when clearly ahead
  if (ph <= 8 && Math.abs(mat) > 350) {
    const w = mat > 0 ? 1 : -1, l = pos.king(-w), k = pos.king(w), lf = l & 7, lr = l >> 4;
    const edge = Math.max(3 - lf, lf - 4) + Math.max(3 - lr, lr - 4), d = Math.max(Math.abs(lf - (k & 7)), Math.abs(lr - (k >> 4)));
    eg += w * (edge * 14 + (8 - d) * 8);
  }
  if (ph > 24) ph = 24;
  return pos.side * ((mg * ph + eg * (24 - ph)) / 24 | 0) + 8;
}

/* ---------- search ---------- */
const MATE = 30000, SZ = 1 << 18;
const tk = new Int32Array(SZ), tm = new Int32Array(SZ), ts = new Int16Array(SZ), td = new Int8Array(SZ), tf = new Int8Array(SZ);
class Stop extends Error {}
class Search {
  constructor(pos) { this.p = pos; this.hist = new Int32Array(13 * 128); this.kil = Array.from({ length: 96 }, () => [0, 0]); this.nodes = 0; this.end = Infinity; this.max = Infinity; }
  tick() { if ((++this.nodes & 1023) === 0 && (Date.now() > this.end || this.nodes > this.max)) throw new Stop(); }
  order(ms, tt, ply) {
    const b = this.p.b, k = this.kil[ply] || [0, 0];
    const sc = m => { if (m === tt) return 1e9; const c = Math.abs(b[mTo(m)]) || (mFlag(m) === 1 ? 1 : 0); if (c || mPromo(m)) return 1e7 + (VAL[c] + VAL[mPromo(m)]) * 16 - VAL[Math.abs(b[mFrom(m)])] / 8; if (m === k[0]) return 9e6; if (m === k[1]) return 8e6; return this.hist[(b[mFrom(m)] + 6) * 128 + mTo(m)]; };
    const a = ms.map(m => [sc(m), m]); a.sort((x, y) => y[0] - x[0]); return a.map(x => x[1]);
  }
  q(al, be, ply) {
    this.tick(); const p = this.p, chk = p.inCheck();
    let best = chk && ply < 60 ? -MATE + ply : evaluate(p);
    if (!chk || ply >= 60) { if (best >= be) return best; if (best > al) al = best; }
    const stand = best;
    for (const m of this.order(p.gen(!chk), 0, 95)) {
      if (!chk) { const c = Math.abs(p.b[mTo(m)]); if (stand + VAL[c || 1] + (mPromo(m) ? 800 : 0) + 180 < al) continue; const a = Math.abs(p.b[mFrom(m)]); if (c && VAL[a] > VAL[c] + 50 && p.see(mTo(m), p.side) === 0) continue; }
      if (!p.make(m)) continue;
      const s = -this.q(-be, -al, ply + 1); p.undo();
      if (s > best) { best = s; if (s > al) { al = s; if (s >= be) break; } }
    }
    return best;
  }
  ab(d, al, be, ply, nul) {
    const p = this.p;
    if (ply && (p.half >= 100 || (p.half > 3 && p.reps() > 1) || (p.half > 0 && p.bare()))) return 0;
    const chk = p.inCheck(); if (chk) d++;
    if (d <= 0 || ply > 90) return this.q(al, be, ply);
    this.tick();
    const i = p.h1 & (SZ - 1); let tt = 0;
    if (tk[i] === p.h2) {
      tt = tm[i];
      if (ply && td[i] >= d) { let s = ts[i]; if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply; if (tf[i] === 0 || (tf[i] === 1 && s >= be) || (tf[i] === 2 && s <= al)) return s; }
    }
    const pv = be - al > 1;
    if (!pv && !chk && nul && d >= 3 && be < MATE - 200) {
      let big = false; for (let s = 0; s < 120 && !big; s++) if (!(s & 0x88)) { const a = p.b[s] * p.side; if (a > 1 && a < 6) big = true; }
      if (big && evaluate(p) >= be) { p.nullMove(); const s = -this.ab(d - 3, -be, -be + 1, ply + 1, false); p.undoNull(); if (s >= be) return be; }
    }
    let best = -Infinity, bm = 0, n = 0; const a0 = al;
    for (const m of this.order(p.gen(), tt, ply)) {
      const quiet = !p.b[mTo(m)] && !mPromo(m) && mFlag(m) !== 1;
      if (!p.make(m)) continue; n++;
      let s;
      if (n === 1) s = -this.ab(d - 1, -be, -al, ply + 1, true);
      else {
        let r = quiet && !chk && d >= 3 && n > 4 ? (n > 12 ? 2 : 1) : 0;
        s = -this.ab(d - 1 - r, -al - 1, -al, ply + 1, true);
        if (r && s > al) s = -this.ab(d - 1, -al - 1, -al, ply + 1, true);
        if (s > al && s < be) s = -this.ab(d - 1, -be, -al, ply + 1, true);
      }
      p.undo();
      if (s > best) { best = s; bm = m; }
      if (s > al) { al = s; }
      if (al >= be) { if (quiet) { const k = this.kil[ply]; if (k[0] !== m) { k[1] = k[0]; k[0] = m; } this.hist[(p.b[mFrom(m)] + 6) * 128 + mTo(m)] += d * d; } break; }
    }
    if (!n) return chk ? -MATE + ply : 0;
    tk[i] = p.h2; tm[i] = bm; td[i] = d; tf[i] = best >= be ? 1 : best <= a0 ? 2 : 0; ts[i] = best > MATE - 200 ? best + ply : best < -MATE + 200 ? best - ply : best;
    return best;
  }
  pv(m, n = 8) { const p = this.p, o = []; let c = 0; while (m && p.legal().includes(m) && c < n) { o.push(m); p.make(m); c++; const i = p.h1 & (SZ - 1); m = tk[i] === p.h2 ? tm[i] : 0; } while (c--) p.undo(); return o; }
}
// Scores the `multi` best root moves. Returns [{m, score, pv}] best first, score from the mover's side.
function think(pos, { depth = 5, time = 0, nodes = 0, multi = 1 } = {}) {
  const S = new Search(pos), len = pos.st.length, roots = pos.legal(); if (!roots.length) return [];
  let res = []; S.end = time ? Date.now() + time : Infinity; S.max = nodes || Infinity;
  let list = roots.map(m => ({ m, score: 0 }));
  try {
    for (let d = 1; d <= depth; d++) {
      S.depth = d; const out = [];
      for (const r of list) {
        const cut = out.length >= multi ? out[multi - 1].score : -Infinity;
        pos.make(r.m); let s;
        if (cut === -Infinity) s = -S.ab(d - 1, -40000, 40000, 1, true);
        else { s = -S.ab(d - 1, -cut - 1, -cut, 1, true); if (s > cut) s = -S.ab(d - 1, -40000, -cut, 1, true); }
        pos.undo();
        if (s > cut || out.length < multi) { out.push({ m: r.m, score: s }); out.sort((a, b) => b.score - a.score); if (out.length > multi) out.length = multi; }
      }
      const top = new Set(out.map(x => x.m)); list = [...out, ...list.filter(x => !top.has(x.m))]; res = out; res.depth = d;
      if (Math.abs(out[0].score) > MATE - 200 && MATE - Math.abs(out[0].score) <= d && multi === 1) break;
    }
  } catch (e) { if (!(e instanceof Stop)) throw e; while (pos.st.length > len) { const t = pos.st[pos.st.length - 1]; t[0] ? pos.undo() : pos.undoNull(); } }
  if (!res.length) res = [{ m: roots[0], score: 0 }];
  for (const r of res) r.pv = S.pv(r.m);
  res.nodes = S.nodes; return res;
}

/* ---------- human-like opponents ---------- */
// noise: how fuzzy their judgement is (centipawns). blind: chance per move of not checking the reply at all.
function gauss() { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * Math.random()); }
function botMove(pos, o) {
  const legal = pos.legal(); if (!legal.length) return 0; if (legal.length === 1) return legal[0];
  const blind = Math.random() < (o.blind || 0);
  if (!o.noise && !blind) return think(pos, { depth: o.depth, time: o.time || 800 })[0].m;
  let list;
  if (blind) { // sees its own move, not the answer
    list = legal.map(m => { pos.make(m); const s = pos.legal().length ? -evaluate(pos) : pos.inCheck() ? MATE : 0; pos.undo(); return { m, score: s }; });
  } else list = think(pos, { depth: o.depth, time: o.time || 700, multi: legal.length });
  const best = Math.max(...list.map(x => x.score));
  let pick = 0, top = -Infinity;
  for (const x of list) {
    let s = Math.max(x.score, best - 1500);
    const f = mFrom(x.m), t = mTo(x.m), a = Math.abs(pos.b[f]), cap = pos.b[t], st = o.style;
    if (st === 'grab' && cap) s += 90; if (st === 'pawns' && a === P) s += 45; if (st === 'knights' && a === N) s += 35; if (st === 'solid' && mFlag(x.m) === 2) s += 80;
    if (st === 'attack') { pos.make(x.m); if (pos.inCheck()) s += 60; pos.undo(); if (a === Q) s += 15; }
    s += gauss() * o.noise * (Math.abs(best) > 700 ? 0.6 : 1);
    if (x.score > MATE - 5 && Math.random() < (o.mate ?? 1)) s += 1e5;
    if (s > top) { top = s; pick = x.m; }
  }
  return pick;
}

root.Chess = { Pos, START, sq, name, uci, mFrom, mTo, mPromo, mFlag, think, botMove, evaluate, VAL, LET, MATE, P, N, B, R, Q, K };
})(typeof self !== 'undefined' ? self : globalThis);
