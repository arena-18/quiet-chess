importScripts('chess.js');
onmessage = e => {
  const { id, fen, moves, kind, opt } = e.data, C = Chess, p = new C.Pos(fen);
  for (const u of moves || []) p.make(p.find(u));
  if (kind === 'bot') postMessage({ id, move: C.uci(C.botMove(p, opt)) });
  else postMessage({ id, lines: C.think(p, opt).map(l => ({ move: C.uci(l.m), score: l.score, pv: l.pv.map(C.uci) })) });
};
