// The course. Each step has t (text) and f (position), plus one task:
//  line: moves alternate you/opponent   ok: any of these moves   any: 'mate' | 'safe'   tap: squares to find
//  stars: squares to visit   ask + ans: a question   beat: 'mate' | 'promote' play it out against the engine
// a: arrows, h: highlighted squares, done: what to say afterwards.
(function (root) {
const S = Chess.START;
root.STAGES = [
{ id: 'basics', name: 'First steps', why: 'One piece at a time, then how a game is won. Nothing else matters yet.', lessons: [
  { id: 'board', name: 'Meet the board', steps: [
    { f: S, t: 'Two armies, 64 squares, one goal: trap the enemy king. White always moves first, then you take turns.' },
    { f: S, t: 'Every square has a name: a letter for the column, then a number for the row. Tap **e4**.', tap: ['e4'], done: 'Yes. Column e, row 4. It sits in the center, the most valuable land on the board.' },
    { f: S, t: 'Now tap **g7**.', tap: ['g7'], done: 'That is one of the pawns guarding Black’s king side.' },
    { f: S, t: 'The queen starts on her own color: white queen on a light square, black queen on a dark one. Tap the white queen.', tap: ['d1'], done: 'Right. The king stands beside her on e1.' } ] },
  { id: 'rook', name: 'The rook', steps: [
    { f: '8/8/8/8/8/8/8/R7 w - - 0 1', t: 'A rook slides in straight lines, as far as it likes. Collect the marks.', stars: ['a6', 'f6', 'f2'], done: 'Smooth. A rook can reach any square on an empty board in two moves.' },
    { f: '8/8/3p4/8/8/8/3R4/5p2 w - - 0 1', t: 'You capture by landing on an enemy piece. It leaves the board and you take its square. Take both pawns.', stars: ['d6', 'f1'], done: 'Pieces never jump over others, except one. You will meet it soon.' } ] },
  { id: 'bishop', name: 'The bishop', steps: [
    { f: '8/8/8/8/8/8/8/2B5 w - - 0 1', t: 'A bishop slides diagonally, so it stays on one color for the whole game. Collect the marks.', stars: ['h6', 'f8', 'b4'], done: 'You start with two bishops, one for each color. Together they cover everything.' },
    { f: '8/8/1p6/8/5p2/8/8/2B5 w - - 0 1', t: 'Take both pawns.', stars: ['f4', 'b6'], done: 'Well steered.' } ] },
  { id: 'queen', name: 'The queen', steps: [
    { f: '8/8/8/8/8/8/8/3Q4 w - - 0 1', t: 'The queen moves like a rook and a bishop combined. She is your strongest piece. Collect the marks.', stars: ['d7', 'h3', 'a3'], done: 'Powerful, and precious. Losing her usually loses the game.' },
    { f: '8/1p4p1/8/8/3Q4/8/1p6/8 w - - 0 1', t: 'Take all three pawns.', stars: ['g7', 'b7', 'b2'], done: 'Straight lines and diagonals, whichever you need.' } ] },
  { id: 'king', name: 'The king', steps: [
    { f: '8/8/8/8/8/8/8/4K3 w - - 0 1', t: 'The king moves one square in any direction. Walk to the marks.', stars: ['e3', 'g4'], done: 'Slow, but the whole game depends on this piece.' },
    { f: '8/8/8/3r4/8/8/4K3/8 w - - 0 1', t: 'A king may never step onto an attacked square. The rook controls the whole d-column. Tap the three squares beside your king that are off limits.', tap: ['d1', 'd2', 'd3'], done: 'Exactly. Seeing attacked squares is the most useful habit in chess.' } ] },
  { id: 'knight', name: 'The knight', steps: [
    { f: '8/8/8/8/8/8/8/6N1 w - - 0 1', t: 'The knight moves in an L: two squares one way, then one to the side. Collect the marks.', stars: ['f3', 'e5', 'g6'], done: 'Notice that it lands on the other color every time.' },
    { f: S, t: 'The knight is the only piece that jumps. Bring the g1 knight out over the pawns, toward the center.', line: ['g1f3'], done: 'A fine move in almost any game.' },
    { f: '8/8/8/8/8/8/8/1N6 w - - 0 1', t: 'One longer trip. Collect the marks.', stars: ['c3', 'd5', 'f6', 'g8'], done: 'Knights look odd at first. A little practice makes them natural.' } ] },
  { id: 'pawn', name: 'The pawn', steps: [
    { f: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', t: 'A pawn walks forward one square. From its starting square it may take two. Move the pawn.', ok: ['e2e3', 'e2e4'], done: 'Pawns never go backward, so each push is a promise.' },
    { f: '4k3/8/8/3p1p2/4P3/8/8/4K3 w - - 0 1', t: 'Pawns capture differently: one square diagonally forward. Take a pawn.', ok: ['e4d5', 'e4f5'], done: 'Walk straight, capture on the diagonal.' },
    { f: '4k3/8/8/4p3/4P3/8/P7/4K3 w - - 0 1', t: 'One of your pawns is stuck, because a piece stands right in front of it. Tap it.', tap: ['e4'], done: 'Head to head, neither pawn can move.' },
    { f: '8/3P2k1/8/8/8/8/6K1/8 w - - 0 1', t: 'A pawn that reaches the far side becomes any piece you like, almost always a queen. Promote it.', ok: ['d7d8q'], done: 'One small pawn, now a queen. This decides many endings.' } ] },
  { id: 'check', name: 'Check', steps: [
    { f: '4r1k1/8/8/8/8/8/3P4/3RK3 w - - 0 1', t: 'Your king is attacked. That is **check**, and you must deal with it at once. Way one: step out of the line.', ok: ['e1f1', 'e1f2'], done: 'Safe.' },
    { f: '4r1k1/8/8/8/8/8/3P1P2/3RKB1R w - - 0 1', t: 'Way two: put something in between. Block the check.', ok: ['f1e2'], done: 'The bishop shields the king.' },
    { f: '4r1k1/8/8/1B6/8/8/3P1P2/3RKR2 w - - 0 1', t: 'Way three, often the best: capture the attacker.', ok: ['b5e8'], done: 'Move, block or capture. If none of the three is possible, it is checkmate.' } ] },
  { id: 'pawnwar', name: 'Pawn battle', steps: [
    { f: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1', t: 'Your first small game: only pawns and kings. Whoever gets a pawn to the far side first wins. Capture when it is free, and look before you push.', beat: 'queen', done: 'You won the race. Clearing a path for one pawn is how many real games are won.' } ] },
  { id: 'mate', name: 'Checkmate', steps: [
    { f: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', t: 'Checkmate is a check with no way out. This king is boxed in by its own pawns. Finish the game.', any: 'mate', done: 'Checkmate. This is the back-rank mate, and it happens in real games every day.' },
    { f: '6k1/8/6K1/8/8/8/8/3Q4 w - - 0 1', t: 'Your king helps by guarding the squares around the enemy king. Find mate in one.', any: 'mate', done: 'King and queen work as a team.' },
    { f: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', t: 'Now put your queen right next to the king, protected by yours. Find mate.', any: 'mate', done: 'The black king cannot take a protected queen.' } ] },
  { id: 'stalemate', name: 'Stalemate', steps: [
    { f: '7k/5Q2/8/8/8/8/8/K7 b - - 0 1', t: 'Black to move, but the king is **not** in check and has no legal move. That is stalemate, and the game is a draw. All that extra material, wasted.', h: ['g8', 'g7', 'h7'] },
    { f: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', t: 'Moving the queen to c7 here would be stalemate. Find the move that is checkmate instead.', any: 'mate', done: 'When you are far ahead, always ask: does my opponent still have a move?' } ] },
  { id: 'castle', name: 'Castling', steps: [
    { f: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', t: 'Once per game, the king and a rook may move together. The king goes two squares and the rook hops over. Castle on the short side: move the king from e1 to g1.', line: ['e1g1'], done: 'Your king is tucked away and your rook has joined the game.' },
    { f: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', t: 'You can also castle on the long side. Move the king to c1.', line: ['e1c1'], done: 'It only works if neither piece has moved and nothing stands between them.' },
    { f: '4k3/8/8/8/2b5/8/PPP2PPP/4K2R w K - 0 1', t: 'You may not castle out of check, through check, or into check. Here Black’s bishop guards one square the king must cross. Tap it.', tap: ['f1'], done: 'Right, so castling is not allowed until that bishop is blocked or gone.' } ] },
  { id: 'enpassant', name: 'En passant', steps: [
    { f: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', t: 'The strangest rule. Black’s pawn just jumped two squares to land beside yours. For one move only, you may capture it as if it had moved one. Take it by moving to d6.', a: ['d7d5'], ok: ['e5d6'], done: 'That is every rule in chess. You can now play a full game.' } ] },
] },
{ id: 'safety', name: 'Stop losing pieces', why: 'New players mostly lose by giving pieces away. So before anything clever, you learn to see what is attacked, and to finish a game you are winning.', lessons: [
  { id: 'values', name: 'What pieces are worth', steps: [
    { f: S, t: 'Count in pawns. Pawn 1, knight 3, bishop 3, rook 5, queen 9. The king is priceless. Most games between newer players are decided by who gives away less.' },
    { f: '6k1/5ppp/8/2q1b3/8/3N4/5PPP/6K1 w - - 0 1', t: 'Your knight can take two different pieces. Take the one worth more.', ok: ['d3c5'], done: 'Nine points for free.' },
    { f: '6k1/5ppp/8/3p4/4r3/2N5/5PPP/6K1 w - - 0 1', t: 'The rook on e4 is protected by a pawn. Is it still worth taking with your knight?', ask: ['Yes, 5 is more than 3', 'No, I lose my knight'], ans: 0, done: 'You give 3 and get 5. Winning a rook for a knight or bishop is called winning the exchange.' } ] },
  { id: 'hanging', name: 'Loose pieces', steps: [
    { f: '6k1/pp3ppp/2p5/3n4/8/1b6/P4PPP/3R2K1 w - - 0 1', t: 'A piece with no protector is **loose**. One of these two black pieces is loose: the knight on d5 or the bishop on b3. Tap it.', tap: ['b3'], done: 'The c6 pawn protects the knight. Nothing protects the bishop.' },
    { f: '6k1/pp3ppp/2p5/3n4/8/1b6/P4PPP/3R2K1 w - - 0 1', t: 'So take it.', ok: ['a2b3'], done: 'Loose pieces fall off. Look for them on every single move.' },
    { f: '6k1/5ppp/2p2n2/8/4N3/8/5PPP/3R2K1 w - - 0 1', t: 'Now look at your own side. Which of your pieces can Black take for free?', tap: ['e4'], done: 'Your knight is attacked by theirs and nothing protects it.' },
    { f: '6k1/5ppp/2p2n2/8/4N3/8/5PPP/3R2K1 w - - 0 1', t: 'Fix it. Move it, protect it or trade it. Any safe answer works.', any: 'safe', done: 'Nothing is hanging now. That one habit is worth hundreds of rating points.' } ] },
  { id: 'count', name: 'Counting attackers', steps: [
    { f: '3r2k1/3r1ppp/8/3p4/8/3R4/3R1PPP/6K1 w - - 0 1', t: 'Two of your rooks aim at the d5 pawn. Two black rooks protect it. Is it safe to take?', ask: ['Yes, take it', 'No, it is protected enough'], ans: 1, h: ['d5'], done: 'To win a protected piece you need **more** attackers than it has defenders.' },
    { f: '3r2k1/3r1ppp/8/3p4/8/1B1R4/3R1PPP/6K1 w - - 0 1', t: 'Now you have three attackers against two defenders. Capture, and start with your least valuable piece.', ok: ['b3d5'], done: 'Three against two, cheapest piece first.' } ] },
  { id: 'principles', name: 'Three opening rules', steps: [
    { f: S, t: 'You do not need to memorize much. Rule one: take space in the center. Push a center pawn two squares.', ok: ['e2e4', 'd2d4'], done: 'It opens paths for your bishop and queen as well.' },
    { f: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', t: 'Rule two: bring out a new piece with each move, knights and bishops first.', ok: ['g1f3', 'b1c3', 'f1c4'], done: 'Good. Knight to f3 is the most popular choice, since it also attacks e5.' },
    { f: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5', t: 'Rule three: get your king safe early. Castle.', ok: ['e1g1'], done: 'Center, pieces, king. Follow these and you will rarely be in trouble by move ten.' },
    { f: S, t: 'Should you bring your queen out in the first few moves?', ask: ['Yes, she is the strongest', 'Usually no'], ans: 1, done: 'She gets chased around while your opponent develops for free.' } ] },
  { id: 'cct', name: 'Checks, captures, threats', steps: [
    { f: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4', t: 'Before each move, ask what your opponent wants. White’s bishop and knight both point at one weak black square. Tap it.', tap: ['f7'], done: 'f7 is guarded only by the king, which makes it the softest spot in the opening.' },
    { f: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4', t: 'You are Black. Block the bishop’s path with a pawn.', ok: ['d7d5'], done: 'You spotted the threat before it landed. Look at checks first, then captures, then threats, for both sides.' },
    { f: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4', t: 'Make it a habit. Before **every** move, ask: What does their last move attack? What can I check or take? Is my move safe? In a game you can tap an enemy piece to see everything it could do. Try to guess first, then tap.' } ] },
  { id: 'scholar', name: 'Beat the four-move mate', steps: [
    { f: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', t: 'Everyone meets this trick. White threatens the queen to f7, checkmate. Push a pawn to block and hit the queen.', a: ['h5f7', 'c4f7'], line: ['g7g6', 'h5f3', 'g8f6'], done: 'Both threats stopped, and White’s queen has wasted time. You already stand better.' },
    { f: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', t: 'The fastest mate of all. White opened the king’s diagonal. Punish it.', any: 'mate', done: 'Two moves. Never push the f and g pawns early for no reason.' } ] },
  { id: 'ladder', name: 'Two-rook ladder', steps: [
    { f: '7k/R7/8/8/8/8/8/1R4K1 w - - 0 1', t: 'One rook walls off a row, the other gives check on the next. Finish it.', any: 'mate', done: 'Step by step, like climbing a ladder.' },
    { f: '8/8/3k4/8/8/8/8/RR4K1 w - - 0 1', t: 'Now do it all yourself against the engine. If the king attacks a rook, slide that rook to the far side of the same row.', beat: 'mate', done: 'You can now finish any game when you are two rooks up.' } ] },
  { id: 'kq', name: 'King and queen', steps: [
    { f: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', t: 'Place your queen a knight’s move from the enemy king and follow it to the edge. Then bring your own king to help. Watch out for stalemate.', beat: 'mate', done: 'This ending comes up all the time, because a queened pawn leads right to it.' } ] },
] },
{ id: 'tactics', name: 'See the tactics', why: 'Your pieces are safe now, so it is time to win theirs. A few patterns decide most games, and you learn them by repetition.', lessons: [
  { id: 'fork', name: 'Forks', steps: [
    { f: 'r3k3/pp3ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1', t: 'A **fork** attacks two things at once, and your opponent can save only one. Find the knight move that hits king and rook.', line: ['d5c7', 'e8d7', 'c7a8'], done: 'The king had to move, so the rook fell.' },
    { f: '4k3/pp3ppp/8/8/7b/8/PP3PPP/3QK3 w - - 0 1', t: 'Queens fork too. Give a check that also attacks the bishop.', line: ['d1a4', 'e8f8', 'a4h4'], done: 'A check plus a loose piece often makes a fork.' },
    { f: '6k1/5ppp/8/2n1b3/8/2PP4/5PPP/6K1 w - - 0 1', t: 'Even a pawn can do it. Attack both pieces.', line: ['d3d4', 'e5d6', 'd4c5', 'd6c5'], done: 'A knight for a pawn. Two enemy pieces standing side by side should always make you look.' } ] },
  { id: 'pin', name: 'Pins', steps: [
    { f: '4k3/ppp2ppp/2n5/8/8/8/PPP2PPP/4KB2 w - - 0 1', t: 'A **pin** freezes a piece because something more valuable stands behind it. Pin the knight to its king.', ok: ['f1b5'], done: 'The knight cannot legally move now.' },
    { f: '4k3/pp3ppp/2n5/1B6/3P4/8/P4PPP/4K3 w - - 0 1', t: 'Once a piece is pinned, attack it again with something cheap.', ok: ['d4d5'], done: 'It cannot run away. Pin it, then win it.' } ] },
  { id: 'skewer', name: 'Skewers', steps: [
    { f: '3q4/8/8/3k4/8/8/5PK1/R7 w - - 0 1', t: 'A **skewer** is a pin in reverse. The valuable piece is in front, and when it moves you take what is behind. Find it.', line: ['a1d1', 'd5e6', 'd1d8'], done: 'King and queen on one line is always worth a second look.' } ] },
  { id: 'discover', name: 'Discovered attacks', steps: [
    { f: 'r3k3/pp3ppp/1q6/4N3/8/8/PP3PPP/4R1K1 w - - 0 1', t: 'Your knight blocks your own rook. Move it, and the rook gives check. So let the knight attack something big at the same time.', line: ['e5c4', 'e8f8', 'c4b6'], done: 'One move, two attacks. Your opponent had to answer the check.' } ] },
  { id: 'backrank', name: 'The back rank', steps: [
    { f: 'r5k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', t: 'The black king has no air. Only one rook guards the back row. Give up your queen to drag it away.', line: ['e2e8', 'a8e8', 'e1e8'], done: 'Material does not matter when it is checkmate.' },
    { f: '2r3k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1', t: 'Your own king could suffer the same way. Give it an escape square with a pawn move.', ok: ['h2h3', 'h2h4', 'g2g3', 'g2g4', 'f2f3', 'f2f4'], done: 'One quiet pawn move now saves many lost games later.' } ] },
  { id: 'defender', name: 'Remove the defender', steps: [
    { f: 'r4rk1/ppp2ppp/5n2/6B1/8/3Q4/PPB2PPP/6K1 w - - 0 1', t: 'Your queen and bishop aim at h7. Only the f6 knight protects it. Remove the guard first.', line: ['g5f6', 'g7f6', 'd3h7'], done: 'Ask what holds the position together, then take it away.' } ] },
  { id: 'smother', name: 'The smothered mate', steps: [
    { f: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', t: 'A king surrounded by its own pieces can be mated by a lone knight. Find it.', any: 'mate', done: 'Now the full version.' },
    { f: '5r1k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1', t: 'Offer your queen so that the rook has to box in its own king.', line: ['b3g8', 'f8g8', 'h6f7'], done: 'One of the most beautiful patterns in chess, and now it is yours.' } ] },
] },
{ id: 'endings', name: 'Finish the game', why: 'Strong teachers put endings before openings. With few pieces left, you see exactly what each one can do.', lessons: [
  { id: 'kr', name: 'King and rook', steps: [
    { f: '3k4/8/3K4/8/8/8/8/7R w - - 0 1', t: 'With the kings face to face, a rook check along the back row is mate.', any: 'mate', done: 'That is the picture to aim for.' },
    { f: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', t: 'Now from the start. Use the rook to fence the king in, bring your king up, and check when the kings face each other.', beat: 'mate', done: 'A real milestone. Many club players find this one hard.' } ] },
  { id: 'opposition', name: 'King and pawn', steps: [
    { f: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', t: 'Lead with your king, not your pawn. Step up so that the kings face each other with one square between them. That is the **opposition**.', ok: ['e5e6'], done: 'Black has to give way, and your king escorts the pawn.' },
    { f: '4k3/8/4K3/8/4P3/8/8/8 b - - 0 1', t: 'It is Black’s move now, and every move gives ground.', h: ['d7', 'e7', 'f7'] },
    { f: '3k4/8/4K3/8/4P3/8/8/8 w - - 0 1', t: 'Your turn. Promote the pawn against the engine.', beat: 'promote', done: 'This one idea decides thousands of games.' } ] },
  { id: 'race', name: 'Pawn races', steps: [
    { f: '8/8/8/8/P6k/8/8/7K w - - 0 1', t: 'Picture a square from the pawn to its last row: a4, a8, e8, e4. If the enemy king cannot step inside it, the pawn gets there first. White moves. Can the king catch it?', h: ['a4', 'a8', 'e8', 'e4'], ask: ['Yes', 'No, it queens'], ans: 1, done: 'No need to count move by move.' },
    { f: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', t: 'Three pawns against three, and a famous trick. Give up two pawns so the third runs free. Start in the middle.', line: ['b5b6', 'a7b6', 'c5c6', 'b7c6', 'a5a6'], done: 'Nothing can stop the a-pawn now.' } ] },
  { id: 'rookend', name: 'Active rooks', steps: [
    { f: '1r4k1/5pp1/7p/P7/8/8/5PPP/3R2K1 w - - 0 1', t: 'Rooks belong **behind** passed pawns. As the pawn advances, the rook gets stronger. Put yours behind the a-pawn.', ok: ['d1a1'], done: 'It pushes from behind without getting in the way.' } ] },
] },
{ id: 'openings', name: 'Start well', why: 'Only now do set openings help, because you know what the moves are for. Two for White, two for Black, no more.', lessons: [
  { id: 'italian', name: 'The Italian Game (White)', steps: [
    { f: S, t: 'A clear, classical opening, and a great first choice as White. Start with the king pawn, then follow the hints.', line: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3', 'd7d6', 'e1g1'], notes: { 2: 'Develop the knight and attack e5.', 4: 'Bishop to c4, pointing at f7.', 6: 'A small pawn step to c3 prepares to push d4 later.', 8: 'Support your center with the d-pawn, one square.', 10: 'Castle.' }, done: 'Your pieces are active and your king is safe. From here, aim for a later push to d4.' } ] },
  { id: 'e5', name: 'Answering the king pawn (Black)', steps: [
    { f: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', t: 'White opened with e4. Claim your share of the center with the same move.', line: ['e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6', 'e1g1', 'd7d6'], notes: { 2: 'Protect e5 with a knight.', 4: 'Match White’s bishop.', 6: 'Bring the other knight out. It attacks e4.', 8: 'Support the center and free your other bishop.' }, done: 'Sound and simple. You are ready to castle next.' } ] },
  { id: 'london', name: 'The London System (White)', steps: [
    { f: S, t: 'Prefer a setup you can play almost every time? This is it. Begin with the queen pawn.', line: ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'c7c5', 'c2c3'], notes: { 2: 'Bring the dark bishop to f4, before you lock it in.', 4: 'Now e3, a solid pawn chain.', 6: 'Knight to f3.', 8: 'Back up d4 with c3.' }, done: 'The pawns on c3, d4 and e3 are hard to break. Next: bishop to d3, knight to d2, castle.' } ] },
  { id: 'qgd', name: 'Answering the queen pawn (Black)', steps: [
    { f: 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1', t: 'White opened with d4. Meet it in the center.', line: ['d7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3', 'e8g8'], notes: { 2: 'White offers a pawn: the Queen’s Gambit. Hold d5 with e6.', 4: 'Develop a knight.', 6: 'White pins your knight. Break the pin with your bishop.', 8: 'Castle.' }, done: 'World champions have trusted this defense for over a century.' } ] },
] },
{ id: 'mind', name: 'Think like a strong player', why: 'You see the tactics. Now you learn what to do when there are none.', lessons: [
  { id: 'files', name: 'Open files and outposts', steps: [
    { f: 'r4rk1/pp3ppp/2p2n2/8/8/2N5/PP3PPP/R4RK1 w - - 0 1', t: 'An **open file** is a column with no pawns, a road for your rooks. Put a rook on one.', ok: ['f1d1', 'a1d1', 'f1e1', 'a1e1'], done: 'Next you could double your rooks, or reach the seventh row.' },
    { f: '3r1rk1/pp3ppp/3p4/2p1p3/4P3/2N5/PPP2PPP/R4RK1 w - - 0 1', t: 'An **outpost** is a square no enemy pawn can ever attack. Find a home for your knight.', ok: ['c3d5'], done: 'No pawn can chase it away. A knight there can be worth as much as a rook.' } ] },
  { id: 'structure', name: 'Reading the pawns', steps: [
    { f: '6k1/pp3ppp/8/3p4/8/8/PP3PPP/6K1 w - - 0 1', t: 'Pawns show you where to play. An **isolated** pawn has no friends on the columns beside it, so only pieces can protect it. Tap Black’s.', tap: ['d5'], done: 'Block it, then attack it.' },
    { f: '6k1/pp3ppp/8/8/3P4/8/PP3PPP/6K1 w - - 0 1', t: 'A **passed** pawn has no enemy pawn ahead of it, in its column or beside it. Tap yours.', tap: ['d4'], done: 'Passed pawns want to run. Push them with support.' } ] },
  { id: 'ahead', name: 'Winning when ahead', steps: [
    { f: '3r2k1/5pp1/7p/8/8/8/3R1PPP/2B3K1 w - - 0 1', t: 'You are a bishop up. Trade pieces when you are ahead, and your extra one grows in value. Offer Black no counterplay.', ok: ['d2d8'], done: 'Fewer pieces, fewer surprises.' },
    { f: S, t: 'And when you are behind?', ask: ['Trade everything', 'Keep pieces on and set problems'], ans: 1, done: 'Complications give your opponent chances to go wrong.' } ] },
  { id: 'calc', name: 'How to calculate', steps: [
    { f: '5r1k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1', t: 'List two or three candidate moves, forcing ones first. For each, picture the reply, then your next move, then stop and judge. Try it here, all the way to mate.', line: ['b3g8', 'f8g8', 'h6f7'], done: 'Forcing moves leave few replies, so you can see further.' },
    { f: S, t: 'A routine for every move: What did that move threaten? What are the checks, captures and threats? If there is nothing forcing, improve your worst piece. Then one last look: is my move safe?' } ] },
  { id: 'improve', name: 'How to keep improving', steps: [
    { f: S, t: 'What builds strength fastest below master level?', ask: ['Memorizing openings', 'Tactics, slower games, and reviewing losses'], ans: 1, done: 'That is what Today sets up for you: a few puzzles, a lesson or a game, then a look back at what went wrong.' },
    { f: S, t: 'Play coached games to learn and test games to measure. Review each one. Your own mistakes come back later as puzzles, until they stop being mistakes.' } ] },
] },
];
// Practice that follows a lesson. k: which kind of exercise, th: puzzle themes, n: how many, need: how many right first time to move on
root.DRILLS = {
  knight: { name: 'Practice: where can it go?', k: 'moves', n: 4, need: 3 },
  mate: { name: 'Practice: checkmate in one', k: 'puz', th: /mate1/, n: 5, need: 3 },
  hanging: { name: 'Practice: spot the loose piece', k: 'loose', n: 5, need: 4 },
  count: { name: 'Practice: what is in danger?', k: 'danger', n: 5, need: 4 },
  cct: { name: 'Practice: take what is free', k: 'puz', th: /hanging/, n: 5, need: 4 },
  fork: { name: 'Practice: forks', k: 'puz', th: /fork/, n: 6, need: 4 },
  skewer: { name: 'Practice: pins and skewers', k: 'puz', th: /pin|skewer/, n: 6, need: 4 },
  discover: { name: 'Practice: discovered attacks', k: 'puz', th: /discovered/, n: 5, need: 3 },
  backrank: { name: 'Practice: the back rank', k: 'puz', th: /backrank/, n: 5, need: 3 },
  smother: { name: 'Practice: checkmate in two', k: 'puz', th: /mate2/, n: 4, need: 2 },
  race: { name: 'Practice: promoting a pawn', k: 'puz', th: /promotion/, n: 3, need: 1 },
  calc: { name: 'Practice: look further ahead', k: 'puz', th: /mate3|material/, n: 4, need: 2 },
};
// Games on the path. They come after the lesson named here
root.MATCHES = {
  enpassant: { bot: 'pip', mode: 'coach', name: 'Your first full game', s: 'Against Pip, with the coach beside you' },
  principles: { bot: 'pip', mode: 'coach', win: 1, name: 'Beat Pip with the coach', s: 'Center, pieces, king. Ask what each move attacks' },
  kq: { bot: 'pip', mode: 'test', win: 1, name: 'Beat Pip on your own', s: 'A test game, no hints' },
  smother: { bot: 'wren', mode: 'test', win: 1, name: 'Beat Wren on your own', s: 'Look for forks and loose pieces' },
  rookend: { bot: 'moss', mode: 'test', win: 1, name: 'Beat Moss on your own', s: 'Trade down when you are ahead' },
  qgd: { bot: 'juniper', mode: 'test', win: 1, name: 'Beat Juniper on your own', s: 'Use an opening you just learned' },
  improve: { bot: 'otter', mode: 'test', win: 1, name: 'Beat Otter on your own', s: 'Play with a plan' },
};
// openings: used by opponents for variety and by the review to name what you played
root.BOOK = `Italian Game|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O
Two Knights Defense|e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O
Ruy Lopez|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6
Scotch Game|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6
Four Knights Game|e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O
Petrov Defense|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5
Vienna Game|e4 e5 Nc3 Nf6 Bc4 Nc6 d3 Bc5
Sicilian Defense|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
Sicilian Defense|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6
French Defense|e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7
French Defense|e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6
Caro-Kann Defense|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6
Scandinavian Defense|e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6
Pirc Defense|e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O
Queen’s Gambit Declined|d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3
Queen’s Gambit Accepted|d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5
Slav Defense|d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5
London System|d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6
London System|d4 Nf6 Bf4 e6 e3 d5 Nf3 Bd6
King’s Indian Defense|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5
Nimzo-Indian Defense|d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5
English Opening|c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5
Réti Opening|Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7`.split('\n').map(l => { const [n, m] = l.split('|'); return { name: n, moves: m.split(' ') }; });
})(typeof self !== 'undefined' ? self : globalThis);
