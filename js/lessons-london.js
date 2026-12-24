// The London System for White, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'd4 d5 Bf4';
export default { id: 'london',
  setups: [{ id: 'classic', look: 5, others: ['c5'] }, { id: 'jobava', look: 4, others: [] }],
  always: ['bf5', 'g6'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'The bishop comes out before the pawns', from: '', intro: 'You are White, and you move first.',
    steps: `
d4 | > Take space in the center with the pawn your queen already guards. | The bishop on c1 can come out now. | / c1f4
d5 Bf4 | Black takes the same space. > Bring your bishop out before you shut it in with e3. | This is the London. The bishop looks at c7. | / f4c7
Nf6 e3 | Black develops. > Guard d4, and free your other bishop. | You have the start of the pyramid: d4 and e3, with c3 to come. | / f1d3`,
    end: 'The classic setup is always the same: pawns on c3, d4 and e3, knights on d2 and f3, bishops on g3 and d3. The Jobava London puts the knight on c3 instead and is much sharper.', studies: '' },

  { group: 'main', id: 'classic', name: 'Classic London', line: 'The same solid setup every time', from: `${START} Nf6 e3 e6`, intro: 'Black has shut in the bishop on c8. You develop as you always do.',
    steps: `
Nf3 | > Develop, and look at e5. | The knight belongs there in this opening. | / f3e5
Bd6 Bg3 | Black offers to trade your best bishop. > Step back and let Black take, if at all. | If Black takes on g3, you take back with the h-pawn, and your rook gets an open file. | d6f4 / h2g3
O-O Nbd2 | Black castles. > Bring out the other knight, and leave the c-pawn free. | The knights work together: one of them will go to e5. | / d2f3
c5 c3 | Black hits your center. > Back up d4 with a pawn. | The pyramid is complete. | c5d4 / c3d4
Qc7 Bd3 | Black gets the queen behind the bishop on d6. > Put your other bishop on the line to the king. | Your bishop looks at h7. | d6g3 / d3h7`,
    end: 'Now play for Ne5, then f4 to hold it there, and bring the queen to f3 or h5. If Black takes the knight, the pawn on e5 chases the knight on f6.',
    sides: [
      { id: 'b6', at: 'Qc7', name: '7... b6', line: 'Black wants a bishop on b7 or a6', steps: `
b6 Ne5 | Black gets the last bishop ready. > Jump to your favorite square. | The knight is hard to chase away there. | c8a6 / e5f7
Bb7 Bd3 | Black's bishop looks down the long diagonal. > Put yours on the line to the king. | Both your bishops look at Black's side of the board. | b7e4 / d3h7`, rare: 13, end: 'Hold the knight with f4, and bring the queen to f3. That is the attack every London player hopes for.' },
    ], studies: '' },

  { group: 'main', id: 'jobava', name: 'Jobava London', line: 'The knight on c3 makes threats at once', from: `${START} Nf6`, intro: 'Black has developed a knight. You play it sharper than the classic London.',
    steps: `
Nc3 | > Bring your queenside knight out in front of the pawn. | Together with the bishop it looks at c7, by way of b5. | / c3b5 f4c7
c5 e3 | Black hits your center. > Guard d4, and free your other bishop. | You are ready to jump to b5. | c5d4 / c3b5
cxd4 exd4 | Black trades. > Take back with the pawn. | The e-file is half open for you, and e5 is a fine square. | / d4e5
a6 Nf3 | Black keeps your knight off b5. > Bring out the other knight. | It heads for e5. | a6b5 / f3e5
Nc6 Ne5 | Black develops. > Jump into the center. | Black has to think about a trade on every move. | c6d4 / e5c6`,
    end: 'Play Bd3 or Be2 and castle, or push the g-pawn if you like it wild. The knight on e5 is the heart of your position.',
    sides: [
      { id: 'e6', at: 'c5', name: '3... e6', line: 'Black shuts in the bishop', steps: `
e6 Nb5 | Black gets ready to develop. > Go straight for c7. | The bishop and the knight both hit it. | f8b4 / b5c7 f4c7
Na6 e3 | The knight has to go to the edge to guard c7. > Back up your center and free the other bishop. | Black's knight stands badly there. | a6b4 / f1d3
Be7 Nf3 | Black gets ready to castle. > Develop your other knight. | It looks at e5. | / f3e5
O-O h4 | Black castles. > Start your attack: push the pawn on the edge. | Your king can stay in the middle or go queenside. | / h4h5`, end: 'You attack on the kingside with h5 and Ne5 or Bd3. When Black plays c6, go back to c3 with the knight, and nothing is lost.' },
      { id: 'a6', at: 'c5', name: '3... a6', line: 'Black stops Nb5 first', steps: `
a6 e3 | Black spends a move to keep your knight off b5. > Guard d4, and free your other bishop. | You keep your normal setup. | a6b5 / f1d3
e6 g4 | Black shuts in the bishop on c8. > Take space on the kingside with a bold pawn move. | If Black takes it, you get an open file and quick play. | f6g4 / g4g5`, end: 'Push g5 to chase the knight, and bring the queen to f3. If you don\'t like this much fire, play Nf3 and Bd3 instead.' },
    ], studies: '' },

  { group: 'side', id: 'c5', name: 'Black plays c5', line: 'The best answer to the London', from: `${START} Nf6 e3`, intro: 'Black\'s most common plan is to hit your center straight away.',
    steps: `
c5 Nf3 | Black attacks d4. > Develop, and guard it again. | There is no need to take on c5. | c5d4 / f3d4
Nc6 Nbd2 | Black adds pressure on d4. > Bring out the other knight, and leave the c-pawn free. | The knight on d2 backs up the one on f3. | c6d4 / d2f3
e6 c3 | Black shuts in the bishop on c8. > Complete the pyramid. | Your center is solid. | / c3d4
Bd6 Bg3 | Black offers to trade your bishop. > Step back and let Black take, if at all. | If Black takes, the h-file opens for your rook. | d6f4 / h2g3
O-O Bd3 | Black castles. > Put the other bishop on the line to the king. | Everything stands where it belongs. | / d3h7
b6 e4 | Black wants to put the last bishop on the long diagonal. > Open the center while it is still on its way. | The next step is e5, with a fork. | c8b7 / e4e5`,
    end: 'After e5 your pawn hits the bishop on d6 and the knight on f6. If Black takes on e4 first, take back with the knight.',
    sides: [
      { id: 'cxd4', at: 'e6', name: '5... cxd4', line: 'Black trades in the center', steps: `
cxd4 exd4 | Black trades. > Take back with the e-pawn. | The e-file is half open for your rook. | / d4e5
Bf5 Bb5 | Black's bishop gets out and takes your bishop's best diagonal. > Pin the knight on c6. | You are ready to castle and jump to e5. | f5c2 / b5c6
e6 Ne5 | Black gets ready to castle. > Pile up on the pinned knight. | Two of your pieces look at c6. | / e5c6 b5c6`, end: 'Castle, and keep the knight on e5. A trade on c6 leaves Black with a weak pawn on the open file.' },
      { id: 'qb6', at: 'e6', name: '5... Qb6', line: 'The queen goes after b2', steps: `
Qb6 dxc5 | The queen attacks b2. > Take the pawn, because it hits the queen. | The queen has to move again. | b6b2 / c5b6
Qxb2 Rb1 | The queen takes your pawn. > Chase it with a rook. | The queen is far from home, and your pawn on c5 is a thorn. | b2a2 / b1b2
Qc3 Bb5 | The queen steps away. > Develop, and pin the knight on c6. | You can castle next, and Black's king is still in the middle. | / b5c6`, end: 'Castle, and open the center with e4 while Black\'s queen is away. Your pawn on c5 keeps Black tied up.' },
    ], studies: '9pFR5c3R' },

  { group: 'side', id: 'bf5', name: 'Black plays Bf5', line: 'Black copies you', from: `${START} Nf6 e3`, intro: 'Black can bring out the bishop the way you did.',
    steps: `
Bf5 c4 | Black's bishop has left the queenside. > Hit the center, and look at b7. | Your queen can go to b3 and attack two pawns. | / c4d5 d1b3
e6 Nc3 | Black guards d5. > Add more pressure on it. | This is a good Queen's Gambit for you, with your bishop already outside. | f8b4 / c3d5`,
    end: 'Play Qb3 to hit b7 and d5 together. Nf3 and a trade on d5 follow.', studies: '' },

  { group: 'side', id: 'g6', rare: 11, name: 'Black plays g6', line: 'Black puts a bishop on g7', from: `${START} Nf6 e3`, intro: 'Black can set up on the long diagonal.',
    steps: `
g6 Nf3 | Black makes room for the bishop. > Develop as always. | Your setup doesn't change. | f8g7 / f3e5
Bg7 h3 | The bishop looks at d4 and b2. > Make a hiding place for your bishop. | If a knight comes to h5, your bishop goes to h2. | f6h5 / f4h2
O-O Be2 | Black castles. > Develop, and get ready to castle. | Your king is safe next move. |`,
    end: 'Castle, play c4 or c3, and be ready for Black\'s push c5 or e5. Your d4-pawn keeps the bishop on g7 quiet.', studies: '' },
  ] };
