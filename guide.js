// The piece guide: a quick reference that opens over any screen without losing your place.
(function (root) {
const dot = (x, y) => `<circle cx="${x * 20 + 10}" cy="${y * 20 + 10}" r="4.200" class="gd"/>`, cap = (x, y) => `<circle cx="${x * 20 + 10}" cy="${y * 20 + 10}" r="8.800" class="gc"/>`;
const pc = (l, x, y, c = 'w') => `<svg x="${x * 20 + 1}" y="${y * 20 + 1}" width="18" height="18" viewBox="0 0 100 100"><g class="pc ${c}">${pieceG[l]}</g></svg>`;
const mini = inner => { let h = ''; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) h += `<rect x="${x * 20}" y="${y * 20}" width="20.300" height="20.300" class="${(x + y) & 1 ? 'gs' : 'gl'}"/>`; return `<svg class="mini" viewBox="0 0 100 100" aria-hidden="true">${h}${inner}</svg>`; };
const at = (l, f) => { let h = ''; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x !== 2 || y !== 2) && f(Math.abs(x - 2), Math.abs(y - 2))) h += dot(x, y); return mini(h + pc(l, 2, 2)); };
const line = (a, b) => !a || !b, diag = (a, b) => a === b;
const LIST = [
  ['Pawn', '1', 'One square forward, or two on its first move. It captures one square diagonally forward.', 'It never goes back, so think before you push.', mini(dot(2, 2) + dot(2, 1) + cap(1, 2) + cap(3, 2) + pc('P', 1, 2, 'b') + pc('P', 3, 2, 'b') + pc('P', 2, 3))],
  ['Knight', '3', 'An L: two squares one way, then one to the side. The only piece that jumps.', 'Strong in the middle, weak on the edge.', at('N', (a, b) => a * b === 2)],
  ['Bishop', '3', 'Any distance diagonally. It stays on one color all game.', 'Give it a long, open diagonal.', at('B', diag)],
  ['Rook', '5', 'Any distance in a straight line, up, down or sideways.', 'Put it on a column with no pawns.', at('R', line)],
  ['Queen', '9', 'Any distance, straight or diagonal.', 'Bring her out late, or she gets chased.', at('Q', (a, b) => line(a, b) || diag(a, b))],
  ['King', 'the game', 'One square in any direction, never onto an attacked square.', 'Castle early to keep him safe.', at('K', (a, b) => a < 2 && b < 2)],
];
const MORE = [
  ['Castling', 'The king moves two squares toward a rook, and the rook hops over. Neither may have moved, the squares between must be empty, and the king may not start in, cross or land in check.', mini(pc('K', 0, 4) + pc('R', 3, 4) + dot(2, 4) + `<path class="gp" d="M12 78Q30 58 48 76"/><path class="gp r" d="M68 78Q50 40 32 76"/>`)],
  ['Promotion', 'A pawn that reaches the far side turns into any piece you choose, almost always a queen.', mini(dot(2, 0) + pc('P', 2, 1))],
  ['En passant', 'If an enemy pawn jumps two squares and lands beside yours, you may take it as if it had moved one. Only on the very next move.', mini(cap(3, 2) + pc('P', 2, 2) + pc('P', 3, 2, 'b') + dot(3, 1))],
];
const CODE = [['K', 'King'], ['Q', 'Queen'], ['R', 'Rook'], ['B', 'Bishop'], ['N', 'Knight, since K is the king'], ['e4', 'No capital letter means a pawn'], ['x', 'Takes'], ['+', 'Check'], ['#', 'Checkmate'], ['O-O', 'Castles']];
root.openGuide = () => {
  let d = document.getElementById('guide'); if (!d) { d = document.createElement('dialog'); d.id = 'guide'; d.setAttribute('aria-labelledby', 'gt'); document.body.append(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }); }
  d.innerHTML = `<div class="gin"><header><h2 id="gt">The pieces</h2><button type="button" class="btn sm" data-close>Close</button></header>
<p class="dim">Dots are moves, rings are captures. In a game, tap any piece to see its own, even your opponent’s.</p>
${LIST.map(([n, v, how, tip, b]) => `<section>${b}<div><h3>${n} <small>worth ${v}</small></h3><p>${how}</p><p class="dim">${tip}</p></div></section>`).join('')}
<h2 class="gh">Special moves</h2>${MORE.map(([n, how, b]) => `<section>${b}<div><h3>${n}</h3><p>${how}</p></div></section>`).join('')}
<h2 class="gh">Chess shorthand</h2><p>This app says moves in words. Books and other apps use a short code, such as <b>Kxe8</b>: the <b>K</b>ing takes (<b>x</b>) what is on <b>e8</b>.</p>
<dl class="sh">${CODE.map(([c, w]) => `<div><dt>${c}</dt><dd>${w}</dd></div>`).join('')}</dl></div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0; d.querySelector('.gin').scrollTop = 0;
};
})(self);
