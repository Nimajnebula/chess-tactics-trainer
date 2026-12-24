// The English Opening for White, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'c4';
export default { id: 'english',
  setups: [{ id: 'reversed', look: 5, others: [] }, { id: 'four-knights', look: 5, others: [] }, { id: 'botvinnik', look: 4, others: [] }],
  always: ['symmetrical', 'e6', 'c6', 'g6'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'The center from the side', from: '', intro: 'You are White, and you move first.',
    steps: `
c4 | > Take hold of d5 with a side pawn. | This is the English. You keep your center pawns back for now. | / c4d5
e5 g3 | Black takes the center, as White does against the Sicilian. > Make room for a bishop on the long diagonal. | It will look at d5 and beyond. | / f1g2
Nf6 Bg2 | Black gets ready for d5. > Put the bishop there. | Now d5 is attacked twice. | f6d5 / g2d5`,
    end: 'After e5 you play a Sicilian with colors reversed, and you are a move ahead. If Black sets up another way, the bishop on g2 and the pawn on c4 still fight for d5.', studies: '' },

  { group: 'main', id: 'reversed', name: 'Reversed Sicilian', line: 'A Sicilian with an extra move', from: `${START} e5`, intro: 'Black has taken the center. You are playing Black\'s Sicilian, with a move more.',
    steps: `
g3 | > Make room for a bishop on the long diagonal. | It will press on d5. | / f1g2
Nf6 Bg2 | Black gets ready for d5. > Put the bishop on its diagonal. | You hold d5 twice. | f6d5 / g2d5
d5 cxd5 | Black opens the center anyway. > Take: a side pawn for a center pawn. | It is the trade you play the English for. | d5c4 / d5e6
Nxd5 Nc3 | The knight takes back. > Hit it with one of your own. | Black has to move it, guard it or trade it. | / c3d5 g2d5
Nb6 Nf3 | The knight steps back. > Develop, and attack the pawn on e5. | Black has to guard it. | / f3e5
Nc6 O-O | Black guards it. > Get your king safe. | Your bishop looks down the open diagonal. | c6e5 / g2b7
Be7 b3 | Black gets ready to castle. > Give your other bishop a diagonal too. | It will look at e5 from b2. | / c1b2
O-O Bb2 | Black castles. > Put the bishop on it. | Both your bishops look at Black's side of the board. | / b2e5`,
    end: 'Put a rook on c1 and a knight on e4, where it looks at c5. Your play is on the c-file, as it is for Black in the Sicilian.',
    sides: [
      { id: 'c6', at: 'd5', name: '3... c6', line: 'Black wants a big center', steps: `
c6 Nf3 | Black gets ready to play d5 with a pawn behind it. > Attack e5 at once. | Black has to push it or guard it. | d7d5 / f3e5
e4 Nd4 | Black pushes and hits your knight. > Put it in the middle. | If c5 chases it, that pawn no longer backs up d5. | e4f3 /
d5 cxd5 | Black builds the center. > Trade a pair of pawns. | The c-file opens. | d5c4 / d5c6`, end: 'Break up the center with d3. The pawn on e4 is far forward, and your bishop on g2 looks at it.' },
      { id: 'bc5', at: 'd5', name: '3... Bc5', line: 'Black aims at f2', steps: `
Bc5 Nc3 | The bishop looks at f2. > Develop, and hold d5. | The knight also keeps an eye on e4. | c5f2 / c3d5 c3e4
c6 e3 | Black wants d5 with a pawn behind it. > Shut the bishop on c5 out. | It looks at a wall now, and you are ready for d4. | d7d5 / d2d4`, end: 'Play Nge2 and d4 to win time against the bishop. Then castle, and you have the center after all.' },
    ], studies: 'h4GuSZh3' },

  { group: 'main', id: 'four-knights', name: 'Four Knights', line: 'Knights first, then the bishop', from: `${START} e5`, intro: 'Black has taken the center. You bring your knights out first.',
    steps: `
Nc3 | > Develop a knight, and hold d5. | The knight looks at e4 too. | / c3d5 c3e4
Nf6 Nf3 | Black develops. > Bring out the other knight, and hit the pawn. | Black has to guard e5. | / f3e5
Nc6 g3 | Black guards it. > Make room for a bishop on the long diagonal. | From g2 it will press on d5. | c6e5 / f1g2
d5 cxd5 | Black opens the center. > Take: a side pawn for a center pawn. | You got the trade you wanted. | d5c4 / d5c6
Nxd5 Bg2 | The knight takes back. > Put your bishop on its diagonal. | It looks through d5 to c6 and b7. | / g2d5
Bc5 O-O | Black aims at f2. > Get your king safe. | Now f2 is guarded twice. | c5f2 / f1f2
O-O d3 | Black castles. > Open a line for your other bishop. | You keep the center flexible. | / c1g5
h6 Nxd5 | Black keeps your bishop off g5. > Trade knights to bring the queen out. | The queen has to take back, right in front of your bishop. | / g2d5`,
    end: 'When your knight on f3 moves, your bishop on g2 hits the queen or c6. Play Bd2 or a3 with b4, and use the open c-file.',
    sides: [
      { id: 'bb4', at: 'd5', name: '4... Bb4', line: 'Black wants to take your knight', steps: `
Bb4 Bg2 | Black may take the knight and then push e4. > Don't mind that. Develop. | If Black takes, you get the two bishops. | b4c3 / g2c6
O-O O-O | Black castles. > Do the same. | Both kings are safe.
e4 Ng5 | Black chases your knight. > Jump forward and hit the pawn. | Two knights and the bishop look at e4. | e4f3 / g5e4 c3e4
Bxc3 bxc3 | Black takes a guard away. > Take back with the b-pawn. | You have both bishops, and more pawns in the center. | c3b2 / c3d4
Re8 f3 | The rook guards e4. > Break up the pawn. | Lines open for your rook and your bishops. | e8e4 / f3e4`, end: 'Open the center for your two bishops. After exf3 take back with the knight, and play d3 or d4.' },
    ], studies: 'h4GuSZh3' },

  { group: 'main', id: 'botvinnik', name: 'Botvinnik Setup', line: 'Pawns on c4 and e4, a grip on d5', from: `${START} e5`, intro: 'Black has taken the center. You build a wall around d5.', rare: 9,
    steps: `
g3 | > Make room for a bishop on the long diagonal. | It will look at d5. | / f1g2
Nc6 Bg2 | Black develops. > Put the bishop there. | It looks at d5 and c6. | / g2d5
g6 Nc3 | Black does the same with the other bishop. > Develop, and hold d5 once more. | You own that square. | f8g7 / c3d5
Bg7 e4 | The bishop looks at the queenside. > Take d5 for good with a second pawn. | This is Botvinnik's setup. Black can hardly ever push d5 now. | / e4d5
d6 Nge2 | Black guards e5. > Develop, but keep the f-pawn free to move. | You leave the way open for f4. | / f2f4`,
    end: 'Castle, play d3, and choose: Rb1 and b4 on the queenside, or f4 on the kingside. The hole on d4 is the price, so guard it with Be3.', studies: '' },

  { group: 'side', id: 'symmetrical', name: '1... c5', line: 'Black copies you', from: START, intro: 'Black can answer with the same move.',
    steps: `
c5 Nf3 | Black copies you. > Develop, and look at d4. | You may push d4 soon. | c5d4 / d2d4
Nf6 Nc3 | Black develops. > Bring out the other knight, and hold d5. | You are a move ahead. | f6d5 / c3d5
Nc6 g3 | Black does it too. > Make room for a bishop on the long diagonal. | It will look at d5. | / f1g2
d5 cxd5 | Black breaks the copy. > Trade a side pawn for a center pawn. | The c-pawn has done its job. | d5c4 / d5c6
Nxd5 Bg2 | The knight takes back. > Put the bishop where it hits that knight. | Black has to do something about the knight. | / g2d5
Nc7 O-O | The knight steps back, and wants to build with e5. > Get your king safe. | You are well ahead in development. | e7e5 /
e5 d3 | Black takes the center. > Open a line for your other bishop. | You will attack this center from the side. | / c1e3`,
    end: 'Press on c5 and c6: a knight to d2 and c4, and the push b4. The bishop on g2 works for you all game.', studies: '' },

  { group: 'side', id: 'e6', name: '1... e6', line: 'Black sets up with e6 and d5', from: START, intro: 'Black can set up as in the Queen\'s Gambit.',
    steps: `
e6 Nf3 | Black gets d5 ready. > Develop, and don't commit your d-pawn yet. | You can still choose where the center goes. | d7d5 / f3e5
d5 g3 | Black takes the center. > Make room for a bishop on the long diagonal. | It will press on d5. | d5c4 / f1g2
Nf6 Bg2 | Black develops. > Put the bishop there. | The pawn on c4 can wait: you win it back if Black takes. | / g2d5
Be7 O-O | Black gets ready to castle. > Do it first. | Your king is safe.
O-O b3 | Black castles. > Guard c4, and open a diagonal for your other bishop. | Two bishops on two long diagonals. | d5c4 / c1b2
c5 Bb2 | Black takes space. > Put the second bishop on its diagonal. | It looks at f6 and g7. | c5d4 / b2f6
Nc6 e3 | Black develops. > Take d4 away from Black's pieces. | You are ready to push d4 yourself. | c6d4 / d2d4`,
    end: 'Trade on d5 and push d4 to leave Black with a lone or a pair of loose pawns. Then rooks go to the c- and d-files.', studies: '' },

  { group: 'side', id: 'c6', name: '1... c6', line: 'Black sets up with c6 and d5', from: START, intro: 'Black can set up as in the Slav.',
    steps: `
c6 Nf3 | Black gets d5 ready with a pawn behind it. > Develop a knight, and look at e5. | You keep the center open to choose. | d7d5 / f3e5
d5 e3 | Black takes the center. > Guard c4 with your bishop. | If Black takes, your bishop takes back in one move. | d5c4 / f1c4
Nf6 Nc3 | Black develops. > Do the same, and press on d5. | Everything stays guarded. | / c3d5
e6 b3 | Black shuts in the bishop on c8. > Get your own ready for the long diagonal. | Your bishop will have more to look at than Black's. | / c1b2
Bd6 Bb2 | Black looks at the kingside. > Put the bishop there. | It looks at e5, the square Black wants. | e6e5 / b2e5
O-O Be2 | Black castles. > Develop, and get ready to castle. | You are solid, and still have every plan open.`,
    end: 'Castle and play d4, or first Qc2 and g4 if you want to attack. Keep an eye on Black\'s push e5.', studies: '' },

  { group: 'side', id: 'g6', name: '1... Nf6 with g6', line: 'Black sets up like a King\'s Indian', met: 4, from: START, intro: 'Black can bring out the knight and choose later.',
    steps: `
Nf6 g3 | Black waits with the center. > Make room for a bishop on the long diagonal. | It works against every setup. | / f1g2
g6 Bg2 | Black does the same. > Put the bishop there. | It looks at d5 and b7. | f8g7 / g2b7
Bg7 Nc3 | The bishop looks at the queenside. > Develop, and hold d5. | You also watch e4. | g7c3 / c3d5
O-O Nf3 | Black castles. > Bring out the other knight. | You are ready to castle too. | / f3e5
d6 O-O | Black gets e5 or c5 ready. > Get your king safe. | You can still choose between a quiet game with d3 and the big center with d4.`,
    end: 'The simple plan is d3, Rb1 and b4: push the b-pawn, and open the queenside for the bishop on g2.', studies: '' },
  ] };
