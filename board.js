// The board: tap or drag to move, arrow keys and Enter also work.
(function (root) {
const { sq, name, uci, mFrom, mTo, mPromo } = Chess;
class Board {
  constructor(el) {
    this.el = el; el.tabIndex = 0; el.setAttribute('role', 'application'); el.setAttribute('aria-label', 'Chess board. Use arrow keys and Enter to move.');
    el.innerHTML = '<div class="sqs"></div><div class="marks"></div><div class="pcs"></div><svg class="arr" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="over"></div>';
    [this.sqs, this.marks, this.pcs, this.arr, this.over] = el.children;
    this.items = []; this.o = {}; this.flip = false; this.sel = -1; this.cur = -1; this.pk = -1;
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.drag(e));
    el.addEventListener('pointerup', e => this.up(e)); el.addEventListener('pointercancel', () => this.cancel()); el.addEventListener('keydown', e => this.key(e));
    this.grid();
  }
  grid() {
    let h = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const f = this.flip ? 7 - x : x, r = this.flip ? y : 7 - y;
      h += `<i class="${(f + r) & 1 ? 'l' : 'd'}">${x === 0 ? `<b class="r">${r + 1}</b>` : ''}${y === 7 ? `<b class="f">${'abcdefgh'[f]}</b>` : ''}</i>`;
    } this.sqs.innerHTML = h;
  }
  xy(s) { const f = s & 7, r = s >> 4; return this.flip ? [7 - f, r] : [f, 7 - r]; }
  at(e) { const b = this.el.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / b.width * 8), y = Math.floor((e.clientY - b.top) / b.height * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return -1; return this.flip ? y * 16 + 7 - x : (7 - y) * 16 + x; }
  place(n, s) { const [x, y] = this.xy(s); n.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  // o: flip, last (uci), hl [names], good/bad [names], stars [names], arrows [uci | {m, c}], ring {name: class}, move(side), legal, onMove, onTap
  set(pos, o = {}) {
    this.closePromo(); if (!!o.flip !== this.flip) { this.flip = !!o.flip; this.grid(); this.items.forEach(i => { i.n.classList.add('still'); this.place(i.n, i.s); requestAnimationFrame(() => i.n.classList.remove('still')); }); }
    this.pos = pos; this.o = o; this.sel = -1; this.pk = -1; const want = [];
    for (let s = 0; s < 120; s++) if (!(s & 0x88) && pos.b[s]) want.push({ s, p: pos.b[s] });
    const old = this.items; this.items = []; const free = new Set(old);
    for (const w of want) { const m = old.find(i => free.has(i) && i.s === w.s && i.p === w.p); if (m) { free.delete(m); w.i = m; } }
    for (const w of want) if (!w.i) { let b = null, bd = 99; for (const i of free) if (i.p === w.p) { const d = Math.abs((i.s & 7) - (w.s & 7)) + Math.abs((i.s >> 4) - (w.s >> 4)); if (d < bd) { bd = d; b = i; } } if (b) { free.delete(b); w.i = b; b.s = w.s; this.place(b.n, w.s); b.n.classList.add('mv'); setTimeout(() => b.n.classList.remove('mv'), 260); } }
    for (const w of want) { if (!w.i) { const n = document.createElement('div'); n.className = 'p'; n.innerHTML = pieceSvg(w.p); this.place(n, w.s); this.pcs.append(n); w.i = { n, s: w.s, p: w.p }; } this.items.push(w.i); }
    for (const i of free) { i.n.classList.add('gone'); setTimeout(() => i.n.remove(), 180); }
    this.paint();
  }
  opts(o) { Object.assign(this.o, o); this.paint(); }
  moves() { return this.o.move ? (this.o.legal || (this._l && this._lp === this.pos && this._lh === this.pos.h1 ? this._l : (this._lp = this.pos, this._lh = this.pos.h1, this._l = this.pos.legal()))) : []; }
  paint() {
    const o = this.o, m = []; const add = (s, c) => { const [x, y] = this.xy(typeof s === 'string' ? sq(s) : s); m.push(`<i class="${c}" style="left:${x * 12.5}%;top:${y * 12.5}%"></i>`); };
    if (o.last) { add(o.last.slice(0, 2), 'last'); add(o.last.slice(2, 4), 'last'); }
    (o.hl || []).forEach(s => add(s, 'hl')); (o.good || []).forEach(s => add(s, 'good')); (o.bad || []).forEach(s => add(s, 'bad')); (o.wall || []).forEach(s => add(s, 'wall')); (o.stars || []).forEach(s => add(s, 'star'));
    for (const s in o.ring || {}) add(s, 'ring ' + o.ring[s]);
    if (this.pos && this.pos.inCheck()) add(this.pos.king(this.pos.side), 'chk');
    if (this.pk >= 0) { const k = Coach.peek(this.pos, this.pk); add(this.pk, 'pks'); k.to.forEach(x => add(x, this.pos.b[x] ? 'dot opp cap' : 'dot opp')); }
    if (this.sel >= 0) { add(this.sel, 'sel'); for (const x of new Set(this.moves().filter(x => mFrom(x) === this.sel).map(mTo))) add(x, this.pos.b[x] ? 'dot cap' : 'dot'); }
    if (this.cur >= 0 && this.el.matches(':focus-visible')) add(this.cur, 'cur');
    this.marks.innerHTML = m.join('');
    this.arr.innerHTML = (o.arrows || []).map(a => {
      const u = a.m || a, [x1, y1] = this.xy(sq(u.slice(0, 2))), [x2, y2] = this.xy(sq(u.slice(2, 4))), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const ex = x2 + .5 - ux * .12, ey = y2 + .5 - uy * .12, bx = ex - ux * .36, by = ey - uy * .36;
      return `<g class="${a.c || ''}"><path class="s" d="M${x1 + .5 + ux * .32} ${y1 + .5 + uy * .32}L${bx} ${by}"/><path class="h" d="M${ex} ${ey}L${bx - uy * .23} ${by + ux * .23}L${bx + uy * .23} ${by - ux * .23}z"/></g>`;
    }).join('');
  }
  mine(s) { return s >= 0 && this.o.move && this.pos.b[s] * this.pos.side > 0; }
  down(e) {
    if (e.button || this.promo) return; const s = this.at(e); if (s < 0) return;
    if (this.o.onTap) { this.o.onTap(name(s)); return; }
    if (this.mine(s)) { this.look(-1); this.wasSel = this.sel === s; this.sel = s; const it = this.items.find(i => i.s === s); this.d = { s, it, x: e.clientX, y: e.clientY, on: false }; try { this.el.setPointerCapture(e.pointerId); } catch (_) {} this.paint(); }
    else this.tap(s);
  }
  // an empty square or an enemy piece: finish a move if one is chosen, otherwise look at that piece
  tap(s) {
    if (this.sel >= 0 && this.moves().some(m => mFrom(m) === this.sel && mTo(m) === s)) return this.go(this.sel, s);
    this.sel = -1; this.look(this.pos.b[s] * (this.o.peek || 0) < 0 && this.pk !== s ? s : -1); this.paint();
  }
  look(s) { if (s === this.pk) return; this.pk = s; this.o.onPeek?.(s); }
  drag(e) {
    const d = this.d; if (!d || !d.it) return; if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    d.on = true; const b = this.el.getBoundingClientRect(), z = b.width / 8; d.it.n.classList.add('drag'); d.it.n.style.transform = `translate(${e.clientX - b.left - z / 2}px,${e.clientY - b.top - z * (e.pointerType === 'touch' ? .95 : .5)}px) scale(1.18)`;
  }
  up(e) {
    const d = this.d; this.d = null; if (!d) return;
    if (d.on) { d.it.n.classList.remove('drag'); d.it.n.classList.add('still'); this.place(d.it.n, d.s); requestAnimationFrame(() => d.it.n.classList.remove('still')); const t = this.at(e); if (t >= 0 && t !== d.s) this.go(d.s, t, true); }
    else if (this.wasSel) { this.sel = -1; this.paint(); }
  }
  cancel() { const d = this.d; this.d = null; if (d?.on) { d.it.n.classList.remove('drag'); this.place(d.it.n, d.s); } }
  go(f, t, dragged) {
    const ms = this.moves().filter(m => mFrom(m) === f && mTo(m) === t); this.sel = -1;
    if (!ms.length) { this.paint(); return; }
    if (dragged) { const it = this.items.find(i => i.s === f); it.n.classList.add('still'); setTimeout(() => it.n.classList.remove('still'), 60); }
    if (mPromo(ms[0])) return this.askPromo(ms);
    this.paint(); this.o.onMove?.(uci(ms[0]), ms[0]);
  }
  askPromo(ms) {
    this.promo = true; const [x] = this.xy(mTo(ms[0])), top = this.xy(mTo(ms[0]))[1] === 0;
    this.over.innerHTML = `<div class="promo" style="left:${x * 12.5}%;${top ? 'top:0' : 'bottom:0'}">${[5, 2, 4, 3].map(p => `<button type="button" data-p="${p}" aria-label="${Coach.NM[p]}">${pieceSvg(p * this.pos.side)}</button>`).join('')}</div>`;
    this.over.onpointerdown = e => { e.stopPropagation(); }; this.over.onclick = e => { const b = e.target.closest('button'); this.closePromo(); this.paint(); if (b) { const m = ms.find(m => mPromo(m) === +b.dataset.p); this.o.onMove?.(uci(m), m); } };
    this.over.querySelector('button').focus();
  }
  closePromo() { this.promo = false; this.over.innerHTML = ''; }
  key(e) {
    if (this.promo) return; const k = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (k && (this.o.move || this.o.onTap || this.o.peek)) { e.preventDefault(); e.stopPropagation(); if (this.cur < 0) this.cur = this.flip ? 0x64 : 0x14; const z = this.flip ? -1 : 1, f = Math.min(7, Math.max(0, (this.cur & 7) + k[0] * z)), r = Math.min(7, Math.max(0, (this.cur >> 4) + k[1] * z)); this.cur = r * 16 + f; this.paint(); const p = this.pos.b[this.cur]; say(name(this.cur) + (p ? `, ${p > 0 ? 'white' : 'black'} ${Coach.NM[Math.abs(p)]}` : '')); }
    else if ((e.key === 'Enter' || e.key === ' ') && this.cur >= 0) { e.preventDefault(); if (this.o.onTap) this.o.onTap(name(this.cur)); else if (this.mine(this.cur)) { this.sel = this.cur; this.paint(); } else this.tap(this.cur); }
    else if (e.key === 'Escape') { this.sel = -1; this.look(-1); this.paint(); }
  }
}
root.Board = Board;
root.say = t => { const l = document.getElementById('live'); if (l) l.textContent = t; };
})(self);
