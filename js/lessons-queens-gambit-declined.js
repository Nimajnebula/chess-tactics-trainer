// The Queen's Gambit Declined for Black, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'd4 d5 c4 e6';
const NC3 = `${START} Nc3 Nf6`;
export default { id: 'queens-gambit-declined',
  setups: [{ id: 'tartakower', look: 5, others: ['exchange', 'bf4'] }, { id: 'lasker', look: 5, others: ['exchange', 'bf4'] }, { id: 'ragozin', look: 3, others: ['exchange'] }, { id: 'semi-tarrasch', look: 3, others: ['exchange'] }],
  always: ['catalan', 'e3'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'Hold d5 and give nothing away', from: '', intro: 'White starts with the d-pawn.',
    steps: `
d4 d5 | > Stop e4, and take the same space. | White can't have both center pawns now. | e2e4 / d5e4
c4 e6 | White attacks d5 from the side. > Hold it with a pawn, and free the bishop on f8. | The price is that your bishop on c8 has to wait. | c4d5 / e6d5
Nc3 Nf6 | White adds pressure. > Develop, and guard d5 again. | You also keep an eye on e4. | c3d5 / f6d5 f6e4`,
    end: 'You have a very solid position. The two questions in every game are when to push c5, and how to get the bishop on c8 out.', studies: '' },

  { group: 'main', id: 'tartakower', name: 'Tartakower', line: 'The bishop goes to b7', from: `${NC3} Bg5`, intro: 'White has pinned your knight.',
    steps: `
Be7 | > Break the pin, and get ready to castle. | Your knight can move again. | g5f6 / e7g5
e3 O-O | White frees the bishop on f1. > Get your king safe. | Now you can think about the center.
Nf3 h6 | White develops. > Ask the bishop a question. | This small move often helps you later on: the pawn is off h7, where White likes to aim. | / h6g5
Bh4 b6 | White keeps the pin. > Make room for your problem bishop. | This is the Tartakower. The bishop comes to b7. | h4f6 / c8b7
Be2 Bb7 | White gets ready to castle. > Put the bishop there. | It looks through d5 to e4. | / b7d5
Bxf6 Bxf6 | White gives up a bishop to win time for d5. > Take back with the bishop. | You have the two bishops. | / f6d4
cxd5 exd5 | White closes your bishop's line. > Take back with the pawn. | Your pawns on c7 and b6 are ready to push c5. | / c7c5`,
    end: 'Play c5 or c6 first, a rook to e8, and a knight to d7. Your two bishops like it when the center opens later.',
    sides: [
      { id: 'cxd5', at: 'Be2', name: '8. cxd5', line: 'White trades before Bb7', steps: `
cxd5 Nxd5 | White takes at once. > Take back with the knight, and offer trades. | Trades free your position. | / d5c3 e7h4
Bxe7 Qxe7 | White trades bishops. > Take back with the queen. | Your queen holds everything together. | / e7b4
Nxd5 exd5 | White trades knights too. > Take back with the pawn. | Now the bishop on c8 is free. | / c8e6
Rc1 Be6 | White looks down the c-file at c7. > Put the bishop where it backs up d5. | You are ready for c5. | c1c7 / e6d5`, end: 'Push c5. Your two pawns on c5 and d5 can become weak, but they are also strong, and your rooks have open files.' },
    ], studies: '' },

  { group: 'main', id: 'lasker', name: 'Lasker', line: 'Trade two pairs of pieces and be safe', from: `${NC3} Bg5`, intro: 'White has pinned your knight.', rare: 25,
    steps: `
Be7 | > Break the pin, and get ready to castle. | Your knight can move again. | g5f6 / e7g5
e3 O-O | White frees the bishop on f1. > Get your king safe. | Now you can think about the center.
Nf3 h6 | White develops. > Ask the bishop a question. | It has to go back or take. | / h6g5
Bh4 Ne4 | White keeps looking at your knight. > Jump into the middle, and offer trades. | This is Lasker's idea: fewer pieces, fewer problems. | h4e7 / e4c3 e7h4
Bxe7 Qxe7 | White trades bishops. > Take back with the queen. | Your queen is out, and your rooks see each other sooner. | / e7b4
Rc1 c6 | White backs up the knight. > Hold d5. | Your center is rock solid. | c1c3 / c6d5
Bd3 Nxc3 | White hits your knight. > Trade it. | The second pair is gone. | d3e4 /
Rxc3 dxc4 | White takes back. > Now give up the center to free your game. | White's bishop has to move a second time. |
Bxc4 Nd7 | White takes back. > Develop, and get e5 ready. | You want to push e5 or c5 to free your bishop. | / e6e5`,
    end: 'Free yourself with e5 or with b6 and c5. After that you are equal, and hard to beat.', studies: '' },

  { group: 'main', id: 'ragozin', name: 'Ragozin', line: 'Active: the bishop comes out to b4', from: `${NC3} Nf3`, intro: 'White has developed the kingside knight. You don\'t have to sit still.',
    steps: `
Bb4 | > Pin the knight on c3. | This is the Ragozin. You hold d5 and attack at the same time. | / b4c3
Bg5 h6 | White pins your knight too. > Ask the bishop to decide. | White usually takes. | g5f6 / h6g5
Bxf6 Qxf6 | White takes. > Take back with the queen. | You have the two bishops, and your queen is active. | / f6f3
e3 O-O | White backs up d4. > Get your king safe. | You are ready to open the game.
Rc1 dxc4 | White backs up the pinned knight. > Take, and make White's bishop move. | You get time to hit the center. |
Bxc4 c5 | White takes back. > Hit d4. | Open lines are good for your two bishops. | / c5d4
O-O cxd4 | White castles. > Trade. | White gets a lone pawn, or has to trade more pieces. |`,
    end: 'Develop with Nc6 or Nd7 and Bd7, and use your two bishops. The bishop on b4 can go back to e7 when it is hit.',
    sides: [
      { id: 'qa4', at: 'Bg5', name: '5. Qa4+', line: 'White checks to hit your bishop', steps: `
Qa4+ Nc6 | White gives a check and attacks b4. > Block it with the piece that guards your bishop. | Your c-pawn is stuck for now, but you develop fast. | a4b4 / c6b4
e3 O-O | White frees the bishop on f1. > Get your king safe. | Your rook goes to e8 next, to help the e-pawn. | / f8e8`, end: 'Play Re8, step back to f8 with the bishop, and take on c4 at a good moment to push e5. Your quick pieces make up for the blocked c-pawn.' },
      { id: 'cxd5', at: 'Bg5', name: '5. cxd5', line: 'White fixes the center', steps: `
cxd5 exd5 | White trades. > Take back, and free the bishop on c8. | Your problem bishop has a way out. | / c8f5
Bg5 h6 | White pins your knight. > Ask the bishop to decide. | You find out what White wants. | g5f6 / h6g5
Bh4 O-O | White keeps the pin. > Get your king safe. | Your rook can come to e8. | h4f6 / f8e8
e3 Bf5 | White frees the bishop on f1. > Bring yours out to its best square. | White's queen can't use c2 now. | / f5c2`, end: 'Play Nbd7 and c5, or trade on c3 and put a knight on e4. Your pieces are as active as White\'s.' },
    ], studies: '' },

  { group: 'main', id: 'semi-tarrasch', name: 'Semi-Tarrasch', line: 'Trade a lot, then play against the center', from: `${NC3} Nf3`, intro: 'White has developed the kingside knight. You can hit d4 at once.',
    steps: `
c5 | > Hit the center with a second pawn. | You don't wait for White to build. | / c5d4
cxd5 Nxd5 | White trades. > Take back with the knight, so that you don't get a lone pawn. | White will chase it with e4. | e2e4 / d5c3
e4 Nxc3 | White hits your knight. > Trade it. | White gets a big center, and you get trades. | e4d5 /
bxc3 cxd4 | White takes back. > Trade a pair of pawns. | White's center gets a little easier to attack. |
cxd4 Bb4+ | White has two center pawns. > Give a check to trade bishops. | Fewer pieces make White's attack weaker. | / b4e1
Bd2 Bxd2+ | White blocks. > Trade. | That is what the check was for. | d2b4 /
Qxd2 O-O | White takes back. > Get your king safe. | You are solid, with a clear plan on the queenside.
Bc4 Nd7 | White develops. > Bring your knight out so that it can come to f6. | It guards your king and hits e4. | c4e6 / d7f6
O-O b6 | White castles. > Get your bishop ready for the long diagonal. | From b7 it will press on e4. | / c8b7`,
    end: 'Play Bb7, a rook to c8 and the knight to f6. White wants to push d5 or attack your king. In the endgame, your two queenside pawns against one are an asset.',
    sides: [
      { id: 'e3', at: 'e4', name: '6. e3', line: 'White plays it quiet', steps: `
e3 Nc6 | White keeps the center small. > Develop, and hit d4. | You have no problems to solve. | / c6d4
Bd3 Be7 | White looks at your kingside. > Get ready to castle. | Your king is safe next move. | d3h7 /`, end: 'Castle, and trade on d4 when it suits you. White often gets a lone pawn on d4: put a knight in front of it on d5.' },
    ], studies: '' },

  { group: 'side', id: 'exchange', name: '4. cxd5', line: 'The Exchange Variation', from: NC3, intro: 'White can trade before anything else.',
    steps: `
cxd5 exd5 | White trades on d5. > Take back with the pawn, and free the bishop on c8. | The center is fixed now. | c3d5 / c8f5
Bg5 Be7 | White pins your knight. > Break the pin. | It is the simple, solid way. | g5f6 / e7g5
e3 O-O | White frees the bishop on f1. > Get your king safe. | Your rook can come to the half-open file. | / f8e8
Bd3 Re8 | White stops your bishop from going to f5. > Use the half-open file. | The rook looks at e3 and e4. | d3h7 d3f5 / e8e3
Nge2 c6 | White wants f3 and e4. > Hold d5 for good. | The pawn chain is firm. | e3e4 / c6d5
O-O Nbd7 | White castles. > Develop, and make room for the knight to go round. | It goes to f8 next. | / d7f8
Qc2 Nf8 | White looks at h7. > Guard it from behind. | Your knight can go to g6 or e6 later. | d3h7 / f8h7`,
    end: 'When White plays f3 for e4, hit back with c5. Trade the dark-squared bishops with Nh5 or Nd7 when you can: it makes your game easier.', studies: '' },

  { group: 'side', id: 'bf4', name: '5. Bf4', line: 'White\'s bishop goes to f4', met: 9, from: NC3, intro: 'White can put the bishop on another square.',
    steps: `
Nf3 Be7 | White develops. > Get ready to castle. | You keep the simple setup. | / e8g8
Bf4 O-O | The bishop looks at c7. > Get your king safe. | There is no pin to worry about here. | f4c7 / c7c5
e3 c5 | White frees the bishop on f1. > Hit the center right away. | Without a pin you can do this at once. | / c5d4
dxc5 Bxc5 | White takes. > Take back with the bishop. | Your pieces come out easily. | c5d6 / c5e3
Qc2 Nc6 | White clears d1 for a rook. > Develop, and look at b4. | You could win time on the queen. | a1d1 / c6b4
a3 Qa5 | White stops that. > Put your queen where it pins the knight on c3. | White can't push b4 yet. | b2b4 / a5c3
Rd1 Be7 | White presses on d5. > Take your bishop out of danger before White plays b4 or Nd2. | It stands ready to go to f6. | d1d5 f3d2 / e7f6`,
    end: 'Play Ne4 or take on c4 to free yourself, and bring the bishop on c8 out through d7. Your activity makes up for the pressure on d5.', studies: '' },

  { group: 'side', id: 'catalan', name: 'White plays g3', line: 'The Catalan: pressure on the long diagonal', met: 7, from: START, intro: 'White can put the other knight out first and aim a bishop at your queenside.',
    steps: `
Nf3 Nf6 | White develops. > Do the same. | You guard d5 again. | / f6d5
g3 Be7 | White wants a bishop on the long diagonal. > Get ready to castle. | You stay solid. | f1g2 / e8g8
Bg2 O-O | The bishop looks at d5. > Get your king safe. | Now you can open the center. | g2d5 / d5c4
O-O dxc4 | White castles. > Take the pawn: it costs White time to win it back. | The bishop on g2 gets a line, but you get moves. |
Qc2 a6 | White goes after the pawn. > Threaten to hold it with b5. | White has to react. | c2c4 / b7b5
a4 Bd7 | White stops b5. > Bring your problem bishop to the long diagonal. | It goes to c6. | a4b5 / d7c6
Qxc4 Bc6 | White takes the pawn back. > Put the bishop against White's best piece. | Your hardest problem is solved. | c4c7 / c6f3
Bg5 Nbd7 | White wants to trade your knight and keep you from c5. > Back it up. | You are ready to push c5 soon. | g5f6 / d7f6`,
    end: 'Play h6 and a5, and look for c5. Your bishop on c6 holds the long diagonal.', studies: '0Ue8aUb0 x75NW8ek' },

  { group: 'side', id: 'e3', name: 'White plays e3', line: 'The quiet way', met: 7, from: START, intro: 'White can keep everything simple.',
    steps: `
Nf3 Nf6 | White develops. > Do the same. | You guard d5 again. | / f6d5
e3 Be7 | White shuts in the bishop on c1. > Get ready to castle. | Without pins or pressure you can take your time. | / e8g8
b3 O-O | White gets ready to put a bishop on the long diagonal. > Get your king safe. | Now you are ready for the center. | c1b2 / c7c5
Bb2 c5 | The bishop looks at e5. > Hit the center. | You have as much space as White has. | b2e5 / c5d4`,
    end: 'Develop with b6, Bb7 and Nc6 or Nbd7. Watch for a white knight on e5, and trade on d4 when it gives White a weak pawn.', studies: '' },
  ] };
