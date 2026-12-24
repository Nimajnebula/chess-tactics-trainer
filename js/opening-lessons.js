// Opening lessons: the theory of an opening, one move at a time. The Sicilian comes first.
// The words are our own. They rest on Lichess studies by titled players (read in December 2026) and,
// for a few setups the studies hardly explain, on Wikipedia; every lesson names what it rests on.
// test/opening-lessons.test.mjs replays every line: the moves are legal, masters play them, Stockfish
// sees nothing wrong with yours, and each piece and square the words name is where they say it is.
import { Chess } from './vendor/chess.js';

// Studies only the lessons use. The others are in js/opening-theory.js.
export const LESSON_STUDIES = {
  UYLsUjvy: ['FM', 'Mr_Penings', 'the Sicilian when White avoids the main lines'],
  qmD0Zm8V: ['FM', 'CheckRaiseMate', 'Sicilians with e6'],
  eg3Y97cJ: ['FM', 'CheckRaiseMate', 'the Four Knights Sicilian'],
  VyWxCYPe: ['FM', 'White_Phoenix', 'the Sicilian for Black'],
};
const wiki = (page, about) => ({ url: `https://en.wikipedia.org/wiki/${page}`, about });
const WIKI = {
  dragon: wiki('Sicilian_Defence,_Dragon_Variation,_Yugoslav_Attack', 'the Yugoslav Attack'),
  svesh: wiki('Sicilian_Defence,_Sveshnikov_Variation', 'the Sveshnikov'),
};

const D6 = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3';
const NC6 = 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3';
const E6 = 'e4 c5 Nf3 e6 d4 cxd4 Nxd4';

// A lesson: from (moves already on the board, with the words for them), then a step on each line:
//   moves | what they are for | arrows
// end: what to play for once the moves run out. sides: other tries for White, each leaving the main
// line just before the step that starts with White's move `at`. rare: masters hardly ever get there.
const SICILIAN = [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'What c5 is for, and where every setup begins', from: '', intro: 'White starts with a center pawn. In the Sicilian you don\'t copy it.',
    steps: `
e4 c5 | You answer from the side. Your c-pawn guards d4, so White can't put a second pawn there without a trade. | c5d4
Nf3 | White's usual second move. It gets ready for d4.
d6 | Your most popular reply. It takes e5 away from White, so your knight can come to f6 safely. Nc6 and e6 are just as good, and lead to setups of their own. | d6e5
d4 cxd4 | White opens the center, and you take. You gave a side pawn for a center pawn, which is what c5 was for.
Nxd4 | This is the Open Sicilian. White's pieces come out faster. You have two center pawns against one, and the half-open c-file for your heavy pieces.
Nf6 | Attack the pawn on e4 at once, so White has to guard it. | f6e4
Nc3 | White guards the pawn with the knight. Now it is time to choose your setup. | c3e4`,
    end: 'From here a6 is the Najdorf, Nc6 the Classical and g6 the Dragon. The Sveshnikov starts with Nc6 on move two, and the Taimanov, the Kan and the Four Knights with e6.', studies: 'A1odpWyJ' },

  { group: 'main', id: 'najdorf', name: 'Najdorf', line: 'The most played. Flexible, with a lot to learn', from: D6, intro: 'You have played d6 and Nf6. One small pawn move makes it a Najdorf.',
    steps: `
a6 | It keeps White's knights and bishop off b5, and gets b5 ready for you. You also keep the choice of e5 or e6 open. | a6b5
Be3 | The English Attack. White wants f3, Qd2 and to castle queenside, then g4 with a pawn storm. | g2g4
e5 | Take space and make the knight move. The price is the d5-square: no pawn of yours can guard it now, so your pieces must. | e5d4
Nb3 Be6 | The bishop guards d5 and looks at the knight on b3. | e6d5 e6b3
f3 Be7 | White holds e4 and gets ready for g4. You get ready to castle. Many masters play h5 first, to hold g4 back.
Qd2 O-O | You castle on the kingside. White is about to go the other way.
O-O-O Nbd7 | Kings on opposite sides, so both of you attack. The knight goes to d7 to leave the c-file free for a rook. | a8c8
g4 b5 | The race is on. White's pawns run at your king, and yours run at White's. | g4g5 b5b4
g5 b4 | Don't run with the knight, hit back. If White takes on f6, you take on c3. Moving the knight to h5 is the calmer choice, and the one masters make more often. | b4c3 g5f6`,
    end: 'Push the a-pawn at the knight on b3, and put a rook on c8. When White is busy on the kingside, look for d5: it opens the center and frees your bishops.',
    sides: [
      { id: 'bg5', at: 'Be3', name: '6. Bg5', line: 'The sharpest try', steps: `
Bg5 | White leans on the knight that guards d5. | g5f6
e6 | Now a piece on d5 can be taken by a pawn. Your knight is pinned to the queen for the moment. | e6d5
f4 Be7 | White threatens to push e5. The bishop breaks the pin.
Qf3 Qc7 | The queen backs up d6, which makes e5 harder for White, and stands on the half-open file. | c7d6
O-O-O Nbd7 | One more guard for e5, and b5 comes next. | b7b5`, end: 'Play b5 and Bb7 against the pawn on e4. Look twice at every e5 by White before you grab a pawn.' },
      { id: 'be2', at: 'Be3', name: '6. Be2', line: 'The quiet one', steps: `
Be2 | White just develops and will castle kingside. | e1g1
e5 | The same idea: take space and make the knight move. | e5d4
Nb3 Be7 | Get ready to castle. With kings on the same side, nobody can storm so easily.
O-O O-O | Both kings are safe. The fight is about d5.
Be3 Be6 | Your bishop guards d5 again. | e6d5`, end: 'Bring the knight to d7 and rooks to c8 and e8. If you get d5 in safely, you have solved your problems.' },
    ], studies: 'A1odpWyJ VyWxCYPe' },

  { group: 'main', id: 'taimanov', name: 'Taimanov', line: 'A flexible setup with the queen on c7', from: E6, intro: 'You played e6 on move two. It opens a line for the bishop on f8 and guards d5.',
    steps: `
Nc6 | Develop, and attack the knight on d4. | c6d4
Nc3 Qc7 | The queen guards e5 and looks down the half-open c-file. | c7e5
Be3 a6 | Nothing white may land on b5, where it would hit your queen. | a6b5
Qf3 Nf6 | White clears the way to castle queenside fast. You develop and look at e4. | f6e4
O-O-O Ne5 | The knight hits the queen and has its eye on c4. | e5f3 e5c4
Qg3 b5 | You take space. The bishop can come to b7, and b4 will chase the knight on c3. | b5b4
f4 Neg4 | Don't retreat. The knight goes after the bishop on e3, White's best defender of the dark squares. | g4e3`,
    end: 'Play Bb7 against e4, and b4 to chase the knight. Trade a knight for White\'s dark-squared bishop if you can. Watch d6, the weak square in every setup with e6.',
    sides: [
      { id: 'be2', at: 'Be3', name: '6. Be2', line: 'White castles kingside', steps: `
Be2 a6 | A quiet developing move. You still want nothing on b5. | a6b5
O-O Nf6 | Develop and look at e4. | f6e4
Be3 Be7 | Get ready to castle.
f4 d6 | White gains space, and you stop e5. Pawns on d6 and e6 side by side keep White's pieces out. | d6e5`, end: 'Castle, put the bishop on d7 or b7, and use the half-open c-file. Play b5 when it doesn\'t drop anything.' },
    ], studies: 'qmD0Zm8V 1D1HCJEb' },

  { group: 'main', id: 'classical', name: 'Classical', line: 'Both knights out first', from: D6, intro: 'You have played d6 and Nf6. Now the other knight comes out.',
    steps: `
Nc6 | Natural development. Both knights press on the center. | c6d4 f6e4
Bg5 | The Richter-Rauzer, White's main try. The bishop is ready to take on f6, and White wants to castle queenside. | g5f6
e6 | Open the way for the bishop on f8, and guard d5. | e6d5
Qd2 a6 | Keep the knights off b5, where they would hit your pawn on d6. | a6b5
O-O-O Bd7 | The bishop backs up the knight on c6 and helps b5 along.
f4 Be7 | White takes space in the center. You break the pin.
Nf3 b5 | The knight steps back, so White's queen looks at d6. You start on the queenside. | d2d6 b5b4
Bxf6 gxf6 | Take with the pawn: if the bishop takes, the queen picks up d6. Your pawns look broken, but they guard e5 and g5, and you have both bishops.`,
    end: 'Use the bishops and the b-pawn. The queen often goes to b6, and your king is usually better in the middle or on the queenside than behind the open g-file.',
    sides: [
      { id: 'bc4', at: 'Bg5', name: '6. Bc4', line: 'White aims at f7', steps: `
Bc4 | The bishop looks at f7 through e6. | c4f7
Qb6 | Ask the knight on d4 a question right away. The queen looks at b2 too. | b6d4
Nb3 e6 | The knight stepped back, and you blunt the bishop on c4. | e6d5`, end: 'Finish with Be7, castle, and play a6. The queen can go back to c7 when Be3 comes.' },
    ], studies: '' },

  { group: 'main', id: 'sveshnikov', name: 'Sveshnikov', line: 'A weak square for active pieces', from: NC6, intro: 'You played Nc6 on move two, and kept the d-pawn at home.',
    steps: `
e5 | Hit the knight at once. You leave a hole on d5 and a weak d-pawn, and get time and active pieces in return. | e5d4
Ndb5 d6 | White wants to check on d6. The pawn stops it. | b5d6
Bg5 a6 | White is after the knight that guards d5. You push the other knight to the edge. | a6b5
Na3 b5 | Now b4 would attack both knights at once. | b5b4
Nd5 Be7 | White's knight takes the great square and gets out of the fork. Your bishop breaks the pin.
Bxf6 Bxf6 | One guard of d5 is gone, but you have both bishops.
c3 O-O | White makes room for the knight on a3 to come back through c2.
Nc2 Bg5 | The bishop finds a better diagonal, and the f-pawn is free to move. | g5c1 f7f5`,
    end: 'Break with f5 to open the f-file and hit e4. Ne7 trades off the strong knight on d5. The pawn on d6 is weak, but hard to get at.',
    sides: [
      { id: 'nd5', at: 'Bg5', name: '7. Nd5', line: 'The modern way', steps: `
Nd5 Nxd5 | White jumps in at once, and you trade.
exd5 Nb8 | The knight goes home to come back through d7. Now a white pawn stands on d5, so the hole is filled. | b8d7
a4 Be7 | White wants to use the extra pawn on the queenside. You get castled.
Be2 O-O | Both sides have their plan: White on the queenside, you on the kingside. | f7f5`, end: 'Play Nd7 and f5. You have more pawns on the kingside, so that is where you push.' },
      { id: 'bxf6', at: 'Nd5', name: '9. Bxf6', line: 'Doubled pawns, open lines', steps: `
Bxf6 gxf6 | Take with the pawn. If the queen takes, Nd5 hits it and wins time.
Nd5 f5 | Hit the center straight away. The bishop can now come to g7. | f5e4 f8g7`, end: 'Get the bishop to g7 and castle. The doubled f-pawn is a tool: it breaks up White\'s center.' },
    ], studies: '', wiki: [WIKI.svesh] },

  { group: 'main', id: 'four-knights', name: 'Four Knights', line: 'The easiest to start with', from: E6, intro: 'You played e6 on move two. Here you simply bring both knights out.',
    steps: `
Nf6 | Attack e4 at once. | f6e4
Nc3 Nc6 | All four knights are out. Against most moves you want Bb4 and then d5. | f8b4 d7d5
Ndb5 Bb4 | White's knight heads for d6. Let it: you get the bishop out and lean on the knight on c3. | b5d6 b4c3
a3 Bxc3+ | Give the bishop for the knight, so that d5 comes next.
Nxc3 d5 | There it is. Your center opens and your pieces get free squares. | d5e4
exd5 exd5 | You have a lone d-pawn. In return, everything of yours comes out easily.
Bd3 O-O | Get the king safe before the lines open.
O-O Bg4 | Your last minor piece comes out, and hits the queen. | g4d1`,
    end: 'Keep the pieces on and play in the center: a rook to e8, and d4 to push White\'s knight away. Lone pawns get weak in endgames, so don\'t trade everything.',
    sides: [
      { id: 'nxc6', at: 'Ndb5', name: '6. Nxc6', line: 'The big test', steps: `
Nxc6 bxc6 | Take back with the b-pawn: it makes your center strong. | c6d5
e5 Nd5 | White pushes the knight, and it lands on a good square.
Ne4 Qc7 | White wants to reach d6. Your queen hits the pawn on e5. | e4d6 c7e5
f4 Qb6 | White guards the pawn, which opens the diagonal to g1. | b6g1
c4 Bb4+ | Your knight is attacked. Don't move it, check first. | b4e1
Ke2 f5 | White's king has lost the right to castle. Now you attack the knight. If White takes your pawn in passing, take back with the knight. | f5e4`, end: 'Play Ba6 to look at c4 and the king behind it. This is the one line here where knowing the moves matters.' },
      { id: 'be2', at: 'Ndb5', name: '6. Be2', line: 'It looks natural, and drops a pawn', steps: `
Be2 Bb4 | A normal move, but it does nothing for e4. You lean on its guard. | b4c3
O-O Bxc3 | Take the guard away.
bxc3 Nxe4 | And take the pawn. White has the two bishops for it, but a pawn is a pawn.`, end: 'Castle, then play d5 to hold your knight. White\'s doubled pawns on the c-file can\'t run away.' },
    ], studies: 'eg3Y97cJ qmD0Zm8V' },

  { group: 'main', id: 'kan', name: 'Kan', line: 'Little theory, mostly ideas', from: E6, intro: 'You played e6 on move two. The Kan waits to see where White goes.',
    steps: `
a6 | Take b5 away, and get your own b5 ready. Every piece of yours is still free to choose its square. | a6b5
Nc3 Qc7 | The queen is safe here. It guards e5, so your knight can come to f6. | c7e5
Bd3 Nf6 | Develop and look at e4. | f6e4
O-O Nc6 | Attack the knight on d4. Your pieces are close to the center, and your king can wait. | c6d4`,
    rare: 14, end: 'Play b5 and Bb7. After Be3, h5 with Ng4 is a real attacking idea here, because your king is not on the kingside yet.',
    sides: [
      { id: 'bd3', at: 'Nc3', name: '5. Bd3', line: 'What masters choose most', steps: `
Bd3 Bc5 | White keeps c4 possible. Your bishop hits the knight, which nothing guards: White's own bishop is in the queen's way. | c5d4
Nb3 Ba7 | The knight had to move away from the center. Your bishop stays on its long diagonal. | a7f2`, end: 'Bring the knights to c6 and e7 or f6, play d6 and castle. Your bishop on a7 makes f4 awkward for White.' },
      { id: 'c4', at: 'Nc3', name: '5. c4', line: 'White takes space', steps: `
c4 Nf6 | White wants pawns on c4 and e4, so that d5 is hard for you. Attack e4 at once. | f6e4
Nc3 Qc7 | The queen looks at c4. Bb4 is possible too. | c7c4
a3 b6 | White stops Bb4. Your bishop goes to b7, where it presses on e4. | c8b7
Be3 Bb7 | Your pawns stay back and keep pieces out, like the spines of a hedgehog. That is its name. | b7e4`, end: 'Set up with d6, Be7 and Nbd7, castle, and wait. Your two breaks are b5 and d5. When one of them works, White\'s space turns into weak squares.' },
    ], studies: '1D1HCJEb qmD0Zm8V' },

  { group: 'main', id: 'dragon', name: 'Dragon', line: 'A race: who gets to the king first?', from: D6, intro: 'You have played d6 and Nf6. In the Dragon your bishop goes to g7.',
    steps: `
g6 | Make room for the bishop. From g7 it will look all the way down to b2. | f8g7
Be3 Bg7 | Don't jump to g4 with the knight first: after Bb5+ and Bd7 your bishop is pinned, and White takes the knight.
f3 O-O | White keeps your knight out of g4 and holds e4.
Qd2 Nc6 | White's plan is simple: castle queenside, trade your bishop with Bh6 and open the h-file. | e3h6 h2h4
O-O-O d5 | Hit the center before the attack starts. It looks like it loses a pawn. | d5e4
exd5 Nxd5 | You take back, and your bishop looks at the knight on d4. | g7d4
Nxc6 bxc6 | Now the b-file is open too, and White's king lives there. | a8b8
Bd4 e5 | White wants to trade your best bishop. Push it away. | e5d4
Bc5 Re8 | Step out of the bishop's line. The rook stands behind the e-pawn. | e8e5`,
    end: 'Put a rook on b8 and the queen where it looks at a2 or b2. The bishop on g7 wakes up when the e-pawn moves on. White has the better pawns, so play for the king, not the endgame.',
    sides: [
      { id: 'bc4', at: 'O-O-O', name: '9. Bc4', line: 'White stops d5', steps: `
Bc4 | The bishop guards d5, so your break doesn't work now. Also, it looks at f7. | c4d5
Bd7 | Develop, and free c8 for the rook. | a8c8
O-O-O Rc8 | The rook stands behind your knight. When the knight moves, the bishop on c4 is hit. | c6e5`, end: 'Bring the knight to e5 and on to c4. Giving a rook for the knight on c3 is a well-known idea here: it breaks the pawns in front of White\'s king.' },
    ], studies: 'VyWxCYPe', wiki: [WIKI.dragon] },

  { group: 'side', id: 'rossolimo', name: 'Bb5 against Nc6', line: 'The Rossolimo, for when you play Nc6', from: 'e4 c5 Nf3 Nc6', intro: 'You played Nc6. White doesn\'t have to open the center with d4.',
    steps: `
Bb5 | White may take the knight and double your pawns. It is a slower game than the Open Sicilian. | b5c6
g6 | Your bishop goes to g7, where it fights for d4. | f8g7
O-O Bg7 | You develop, and White is castled already.
Re1 e5 | Take your share of the center and stop White from pushing e5. | e5d4
Bxc6 dxc6 | Take with the d-pawn. It opens lines for your queen and the bishop on c8.
d3 Qe7 | The queen guards e5, so the knight can come out to f6. | g8f6`,
    end: 'You have both bishops, so open lines help you later on. Bring the knight round to e6 by d7 and f8, where it looks at d4 and f4.',
    sides: [
      { id: 'bxc6', at: 'O-O', name: '4. Bxc6', line: 'White takes at once', steps: `
Bxc6 dxc6 | Take with the d-pawn, to free your queen and the bishop on c8.
d3 Bg7 | White keeps the center closed, because open lines suit your bishops.
h3 Nf6 | White stops Bg4. You develop.
Nc3 Nd7 | The knight is on its way to a better square. | d7f8
Be3 e5 | Hold the center. The knight goes to f8 and e6 next. | d7f8`, end: 'Don\'t hurry to castle: White\'s attack with Qd2 and Bh6 is easier when you have. Get the knight to e6 first.' },
    ], studies: 'UYLsUjvy' },

  { group: 'side', id: 'moscow', name: 'Bb5+ against d6', line: 'The Moscow, for when you play d6', from: 'e4 c5 Nf3 d6', intro: 'You played d6. White can give a check before you get anywhere.',
    steps: `
Bb5+ | White wants to trade the bishop and castle fast. | b5e8
Bd7 | The simple answer: offer the trade.
Bxd7+ Qxd7 | Take with the queen, so the knight can still go to c6. | b8c6
O-O Nc6 | You develop, and the knight guards d4. | c6d4
c3 Nf6 | White gets ready for d4. You hit e4. | f6e4
Re1 e6 | White guards the pawn. You open the way for your last bishop.
d4 cxd4 | Trade when White pushes, as in every Sicilian.`,
    end: 'After cxd4 play d5: it closes the center on your terms, and if White pushes e5 you know where to play, on the queenside.',
    sides: [
      { id: 'c4', at: 'O-O', name: '5. c4', line: 'White takes space first', steps: `
c4 Nf6 | White wants a grip on d5. You develop and attack e4. | f6e4
Nc3 g6 | The bishop goes to g7, to look at d4. | f8g7
d4 cxd4 | White opens the center, and you trade.
Nxd4 Bg7 | When the knight on f6 moves, your bishop looks at d4.
f3 O-O | White holds e4. Your king is safe.
Be3 Nc6 | Develop, and press on the knight on d4. | c6d4`, end: 'White has more space, so trade pieces. Prepare b5 with a6 and a rook on b8 or c8.' },
    ], studies: 'IJgECEGB' },

  { group: 'side', id: 'alapin', name: '2. c3', line: 'The Alapin: White wants a big center', from: 'e4 c5', intro: 'You have played your Sicilian. White has another idea.',
    steps: `
c3 | White wants d4, and to take back with a pawn. The catch: the knight can't use c3 now. | c3d4
d5 | Hit the center at once. | d5e4
exd5 Qxd5 | Your queen is safe in the middle, because no knight can come to c3 to chase it.
d4 Nf6 | White gets a pawn to d4. You develop.
Nf3 e6 | Open the way for the bishop on f8. Bg4 before this move is fine too.
Be2 Nc6 | More pressure on d4. | c6d4
O-O cxd4 | Trade now, and White is left with a lone d-pawn.
cxd4 Be7 | Get ready to castle.
Nc3 Qd6 | The c-pawn is gone, so the knight can chase the queen after all. It steps back and keeps an eye on d4.`,
    end: 'Castle and put a knight on d5, in front of the lone pawn. Trades help you: with fewer pieces, the pawn on d4 gets weaker.',
    sides: [
      { id: 'na3', at: 'Be2', name: '6. Na3', line: 'The knight goes round', steps: `
Na3 | The knight can't use c3, so it goes for b5 or c4. | a3b5 a3c4
Nc6 | Develop and press on d4. | c6d4
Nb5 Qd8 | White threatens to land on c7 with check. The queen goes home to guard it. | b5c7
dxc5 Bxc5 | You get the pawn back and your bishop out in one move.`, end: 'The position is about even. Castle, chase the knight with a6, and develop the bishop to b7 or d7.' },
    ], studies: 'VyWxCYPe 1D1HCJEb' },

  { group: 'side', id: 'closed', name: '2. Nc3', line: 'The Closed Sicilian: a slow build-up', from: 'e4 c5', intro: 'You have played your Sicilian. White develops the other knight first.',
    steps: `
Nc3 | White keeps d4 for later, or never plays it.
Nc6 | You look at d4, which White's c-pawn can't guard now. | c6d4
g3 g6 | White builds up slowly on the kingside. Your bishop goes to g7, to look at the queenside. | f8g7
Bg2 Bg7 | The bishops face different ways. Yours looks at the knight on c3 and the pawn behind it. | g7c3
d3 d6 | Both sides keep the center closed.
Be3 Rb8 | White wants Qd2 and Bh6. Your play is on the other side, so the rook gets behind the b-pawn. | b7b5
Qd2 b5 | Go. The pawn will hit the knight on c3. | b5b4`,
    end: 'Push b4, open the b-file and let your bishop work down the long diagonal. Hold off castling while White is set up for Bh6.', studies: 'VV8eF6Ge dDKjJtui' },

  { group: 'side', id: 'grand-prix', name: 'Grand Prix Attack', line: '2. Nc3 and f4: straight at your king', from: 'e4 c5 Nc3 Nc6', intro: 'White has kept the f-pawn free, and now uses it.',
    steps: `
f4 | White wants Nf3, Bc4 and then f5, or the queen to h4. | f4f5
g6 | Your bishop on g7 will hold the kingside together. | f8g7
Nf3 Bg7 | The bishop looks at d4 and c3. | g7c3
Bb5 Nd4 | Don't let White double your pawns. The knight jumps to the hole and hits the bishop. | d4b5
O-O Nxb5 | White left the bishop there, so take it.
Nxb5 d5 | Hit the center before White's attack gets going. This is your answer to almost every Grand Prix. | d5e4`,
    end: 'You have both bishops. After exd5, chase the knight with a6 and take the pawn back with Nf6. Open lines are good for you.', rare: 12,
    sides: [
      { id: 'bc4', at: 'Bb5', name: '5. Bc4', line: 'What you meet at the club', rare: 9, steps: `
Bc4 e6 | The bishop aims at f7. The pawn shuts it out. | c4e6
O-O Nge7 | The knight goes to e7, to leave the bishop's line open and to help with d5. | d7d5
d3 d5 | And there it is. The bishop on c4 is attacked, and its way to f7 stays shut. | d5c4`, end: 'Castle, and meet f5 with a capture. If you play d6 instead of d5 you give White all the time in the world.' },
    ], studies: 'VV8eF6Ge' },

  { group: 'side', id: 'smith-morra', name: '2. d4', line: 'The Smith-Morra Gambit: a pawn for speed', from: 'e4 c5', intro: 'You have played your Sicilian. White opens the center at once.',
    steps: `
d4 cxd4 | You take, of course.
c3 | The gambit. If you take on c3, White gets open files and quick development for the pawn. Taking is fine, but you would have to know a lot more. | b1c3
Nf6 | The simple answer: hit e4 while White's own pawn keeps the knight out of c3. | f6e4
e5 Nd5 | White pushes, and your knight sits well in the center. No knight can come to c3 yet.
Nf3 Nc6 | Both sides develop. You look at e5. | c6e5
cxd4 d6 | White has a center, so attack it. | d6e5
Bc4 Nb6 | The bishop hits your knight, and your knight hits back. | b6c4`,
    end: 'When White plays Bb5, take on e5, and answer Nxe5 with Bd7. The same position comes from 2. c3 too, so you learn two lines in one.', studies: '1D1HCJEb' },
];

const OPENINGS = [{ id: 'sicilian', name: 'Sicilian Defense', color: 'b', line: 'e4 c5'.split(' '),
  lede: 'You fight for the center from the side, and play for a win with Black. Start with the first moves, then pick one setup and stick with it for a while.',
  groups: [['start', 'Start here', 'Two minutes, and the rest makes sense.'], ['main', 'The setups', 'What you play after White opens the center with d4. You need one of them, not seven.'], ['side', 'When White avoids them', 'Almost half of master games never get to the main setups. A few moves are enough to be ready.']],
  lessons: SICILIAN }];

// One line of steps as moves on a board: [{ sans, ply, fen, last, text, arrows }]. The first one is the start.
function build(from, intro, steps) {
  const c = new Chess();
  for (const san of from) c.move(san);
  const out = [{ sans: [], ply: from.length, fen: c.fen(), last: c.history({ verbose: true }).at(-1)?.lan ?? null, text: intro, arrows: [] }];
  for (const row of steps.trim().split('\n')) {
    const [moves, text, arrows = ''] = row.split('|').map((x) => x.trim());
    let m;
    const sans = moves.split(' ').map((san) => (m = c.move(san)).san);
    out.push({ sans, ply: out.at(-1).ply + sans.length, fen: c.fen(), last: m.lan, text, arrows: arrows.split(' ').filter(Boolean).map((a) => [a.slice(0, 2), a.slice(2, 4)]) });
  }
  return out;
}
const made = new Map();
// A lesson, or one of its sidelines, ready to walk through.
// { key, opening, lesson, side, name, color, moves, steps, end, rare, forks: [{ step, side, key }], studies, wiki }
export function lessonAt(key) {
  if (made.has(key)) return made.get(key);
  const [o, l, x] = String(key || '').split('.');
  const opening = OPENINGS.find((y) => y.id === o), lesson = opening?.lessons.find((y) => y.id === l);
  const side = x ? lesson?.sides?.find((y) => y.id === x) : null;
  if (!lesson || (x && !side)) return null;
  const from = lesson.from.split(' ').filter(Boolean);
  const main = build(from, lesson.intro, lesson.steps);
  // The step before White's move `at`: that is where a sideline leaves the lesson.
  const forkOf = (sd) => main.findIndex((st) => st.sans[0] === sd.at) - 1;
  let steps = main;
  if (side) {
    const k = forkOf(side), before = main.slice(0, k + 1).flatMap((st) => st.sans);
    steps = build([...from, ...before], k ? `You are here in the ${lesson.name} lesson. This time White tries something else.` : lesson.intro, side.steps);
  }
  const moves = [...from];
  if (side) moves.push(...main.slice(0, forkOf(side) + 1).flatMap((st) => st.sans));
  for (const st of steps) moves.push(...st.sans);
  const it = { key, opening, lesson, side, color: opening.color, moves, steps, end: (side || lesson).end, rare: (side || lesson).rare ?? Infinity,
    name: side ? `${lesson.name}: ${side.name}` : lesson.name,
    forks: side ? [] : (lesson.sides || []).map((sd) => ({ step: forkOf(sd), side: sd, key: `${o}.${l}.${sd.id}` })),
    studies: lesson.studies.split(' ').filter(Boolean), wiki: lesson.wiki || [] };
  made.set(key, it);
  return it;
}
export const openings = OPENINGS;
export const openingAt = (id) => OPENINGS.find((o) => o.id === id) || null;
// Every lesson of an opening, in the order they are listed. withSides: the sidelines too.
export const lessonsOf = (o, { withSides = false } = {}) => o.lessons.flatMap((l) => [`${o.id}.${l.id}`, ...(withSides ? (l.sides || []).map((x) => `${o.id}.${l.id}.${x.id}`) : [])]);
export const nextLesson = (key) => { const [o, l] = key.split('.'); const all = lessonsOf(openingAt(o)); return all[all.indexOf(`${o}.${l}`) + 1] || null; };

/* ---------- Addresses ---------- */
// "#lines/learn/sicilian", "#lines/learn/sicilian.najdorf" and "#lines/learn/sicilian.najdorf.bg5~3" (its fourth step).
export const learnHref = (key, step = 0) => `#lines/learn/${key}${step ? `~${step}` : ''}`;
export function readLearn(arg, rest = '') {
  if (arg !== 'learn') return null;
  const [key, n] = rest.split('~');
  const lesson = lessonAt(key);
  if (lesson) return { lesson, step: Math.min(Math.max(0, Math.trunc(+n) || 0), lesson.steps.length) };
  return { opening: openingAt(key.split('.')[0]) || OPENINGS[0] };
}

/* ---------- Playing it from memory ---------- */
// The moves of a lesson that are yours to find: [{ ply, san, uci, fen }].
export function yourMoves({ moves, steps, color }) {
  const c = new Chess(), out = [];
  moves.forEach((san, ply) => {
    const fen = c.fen(), m = c.move(san);
    if (ply >= steps[0].ply && m.color === color) out.push({ ply, san: m.san, uci: m.lan, fen });
  });
  return out;
}

/* ---------- What is saved: which lessons you walked through, and your best try from memory ---------- */
export const LESSONS_KEY = 'tactics-trainer.openingLessons';
export const allDone = (storage = globalThis.localStorage) => { try { return JSON.parse(storage.getItem(LESSONS_KEY)) || {}; } catch { return {}; } };
export function saveLesson(key, { first = null, asked = null } = {}, storage = globalThis.localStorage) {
  const all = allDone(storage), had = all[key];
  const better = asked && (!had?.asked || first / asked > had.first / had.asked);
  all[key] = { ...had, read: 1, ...(better ? { first, asked } : {}) };
  try { storage.setItem(LESSONS_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  return all[key];
}
export const doneText = (r) => (!r ? '' : !r.asked ? 'Read' : r.first === r.asked ? 'Known by heart' : `${r.first} of ${r.asked} from memory`);
