// The Queen's Gambit for White, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'd4 d5 c4';
export default { id: 'queens-gambit',
  setups: [{ id: 'exchange', look: 5, others: ['tarrasch'] }, { id: 'bf4', look: 4, others: ['tarrasch'] }, { id: 'catalan', look: 4, others: [] }],
  always: ['slav', 'accepted', 'albin'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'Why White offers the c-pawn', from: '', intro: 'You are White, and you move first.',
    steps: `
d4 | > Take space in the center with the pawn your queen already guards. | The bishop on c1 can come out too. | / d1d4
d5 c4 | Black stops you from playing e4. > Attack that pawn from the side. | This is the Queen's Gambit. You offer a side pawn to get rid of Black's center pawn. | d5e4 / c4d5`,
    end: 'It isn\'t a real gambit: if Black takes on c4 and tries to keep the pawn, you win it back. Against e6 you choose between trading on d5, the bishop on f4, and the Catalan with g3.', studies: '' },

  { group: 'main', id: 'exchange', name: 'Exchange Variation', line: 'Trade on d5, then push e4', from: `${START} e6`, intro: 'Black holds d5 with the e-pawn.',
    steps: `
Nc3 | > Develop, and put more pressure on d5. | The knight looks at e4 as well. | / c3d5 c3e4
Nf6 cxd5 | Black guards d5 again. > Trade the pawns now. | You give up the tension, and get a clear plan in return. | f6d5 /
exd5 Bg5 | Black takes back, and the bishop on c8 is free. > Pin the knight that guards d5. | If the knight moves, your bishop hits the queen. | / g5f6
Be7 e3 | Black breaks the pin. > Make a way out for your other bishop. | Your center stands firm. | e7f6 / f1d3
O-O Bd3 | Black castles. > Put the bishop where it looks at the king. | It takes f5 away from the bishop on c8 as well. | / d3h7
Re8 Nge2 | Black puts a rook on the open file. > Develop, but leave the f-pawn free to move. | That is the point of this setup: f3 and e4 can follow. | e8e3 / f2f3 e3e4
c6 O-O | Black backs up d5. > Get your king safe. | Your rooks can come to the middle. | c6d5 /
Nbd7 Qc2 | Black develops. > Line up your queen with the bishop. | Together they look at h7 and hold e4. | / c2h7
Nf8 f3 | The knight comes to guard the kingside. > Get ready for the big push. | The next step is e4. | f8h7 / e3e4`,
    end: 'Put rooks on d1 and e1 and push e4 when it is guarded well enough. Then your center rolls. A quieter plan is b4 and b5, to break up Black\'s queenside.',
    sides: [
      { id: 'c6', at: 'Be7', name: '5... c6', line: 'Black backs up d5 first', steps: `
c6 e3 | Black guards d5 with a pawn. > Make a way out for your other bishop. | It is ready to come to d3. | c6d5 / f1d3
Bf5 Qf3 | The bishop gets out before you can stop it. > Hit it with your queen. | If Black isn't careful, you break up the pawns on f6. | / f3f5
Bg6 Bxf6 | The bishop steps back. > Take the knight. | Black usually takes back with the queen. Taking with the pawn breaks up the kingside at once. | / f6d8
Qxf6 Qxf6 | The queen takes back. > Trade the queens and spoil Black's pawns. | Black gets doubled pawns on the f-file. | / f6g7
gxf6 Nf3 | Black's pawns are broken. > Develop and head for the endgame. | You have a small, lasting plus. | / f3h4`, end: 'You play this endgame without risk. Bring the king to d2, and look for h4 and h5 or a knight on h4 and f5.' },
    ], studies: '47gAGm9l' },

  { group: 'main', id: 'bf4', name: 'Bishop to f4', line: 'Develop simply and take space', from: `${START} e6`, intro: 'Black holds d5 with the e-pawn.',
    steps: `
Nc3 | > Develop, and put more pressure on d5. | The knight looks at e4 as well. | / c3d5 c3e4
Nf6 Nf3 | Black guards d5 again. > Bring out the other knight, and look at e5. | Both knights hold the center. | f6d5 / f3e5
Be7 Bf4 | Black gets ready to castle. > Bring your bishop out before you play e3. | It looks at c7, and it isn't shut in behind your pawns. | / f4c7
O-O e3 | Black castles. > Guard d4, and free your other bishop. | Your center is firm. | / f1d3
c5 dxc5 | Black hits your center. > Take the pawn. | Black gets a lone d-pawn, or has to spend time. | c5d4 / c5d6
Bxc5 a3 | The bishop takes back. > Take b4 away from Black's pieces. | You can play b4 next and win time. | c5b4 / b2b4
Nc6 Qc2 | Black develops. > Clear d1 for your rook. | The rook will look at d5. | / a1d1
Qa5 Rd1 | The queen pins the knight on c3. > Put the rook opposite the pawn on d5. | Black has to watch d5 all the time. | a5c3 / d1d5`,
    end: 'Keep the pressure on d5. Play Be2 and castle, and if Black takes on c4, enjoy the open d-file.',
    sides: [
      { id: 'nbd7', at: 'c5', name: '6... Nbd7', line: 'The solid way', steps: `
Nbd7 c5 | Black gets ready to push the c-pawn. > Be faster: take that space for yourself. | Black is cramped on the queenside now. | c7c5 / c5b6
c6 Bd3 | Black holds d5. > Develop, and look at the king. | Your bishop is on its best diagonal. | / d3h7
b6 b4 | Black attacks your front pawn. > Back it up. | The pawns hold each other. | b6c5 / b4c5
a5 a3 | Black attacks the second pawn. > Back that one up too. | The whole chain stands. | a5b4 / a3b4
Ba6 O-O | Black wants to trade the bishop. > Get your king safe. | Your space on the queenside is there to stay. | a6d3 /`, end: 'You have more space on the queenside. Don\'t let Black open it at a good moment, and look at e5 for a knight.' },
      { id: 'bb4', at: 'Be7', name: '4... Bb4', line: 'The Ragozin: Black pins your knight', steps: `
Bb4 Bg5 | Black pins your knight. > Do the same to Black's. | Now both knights are tied down. | b4c3 / g5f6
h6 Bxf6 | Black asks your bishop to decide. > Take the knight. | Black's queen has to come out. | h6g5 / f6d8
Qxf6 e3 | The queen takes back. > Guard d4, and free your other bishop. | You are ready to finish your development. | f6f3 / f1d3
O-O Rc1 | Black castles. > Back up the pinned knight with a rook. | If Black takes the knight, your rook is on the c-file. | b4c3 / c1c3`, end: 'Bring the bishop to d3 or c4 and castle. Black has the two bishops, and you have quicker development and more space.' },
    ], studies: '' },

  { group: 'main', id: 'catalan', name: 'Catalan', line: 'A bishop on g2 that looks all the way to b7', from: `${START} e6`, intro: 'Black holds d5 with the e-pawn.',
    steps: `
Nf3 | > Develop the kingside knight first. | It looks at e5, and leaves you free to choose. | / f3e5
Nf6 g3 | Black develops the same way. > Make room for your bishop on the long diagonal. | This is the Catalan. | / f1g2
Be7 Bg2 | Black gets ready to castle. > Put the bishop on its diagonal. | It looks at d5, and at b7 behind it. | / g2d5
O-O O-O | Black castles. > Do the same. | Your king is very safe behind that bishop.
dxc4 Qc2 | Black takes the pawn, which opens your bishop's line. > Go after the pawn with your queen. | You get it back, one way or another. | c4c3 / c2c4
a6 a4 | Black wants to hold the pawn with b5. > Stop that. | The pawn on c4 has no friends now. | b7b5 / a4b5
Bd7 Qxc4 | Black heads for the long diagonal. > Take your pawn back. | You are level in pawns, and have more space. | d7c6 / c4c7
Bc6 Bg5 | The bishop stands against yours. > Bring out your other bishop and lean on the knight. | Black finds it hard to push c5 now. | c6f3 / g5f6`,
    end: 'Black\'s whole problem is freeing the queenside with c5. Make it hard: a knight to c3, rooks to the c- and d-files, and patience.',
    sides: [
      { id: 'dxc4', at: 'Be7', name: '4... dxc4', line: 'Black takes early', steps: `
dxc4 Bg2 | Black takes before you are ready. > Don't chase the pawn. Finish your plan. | Your bishop's line is wide open now. | / g2b7
a6 O-O | Black gets ready to hold the pawn. > Get your king safe, and let Black spend time. | You are well ahead in development. | b7b5 /
Nc6 e3 | Black hits d4. > Guard it, and open your queen's way to the pawn on c4. | The queen can come to e2. | c6d4 / d1e2`, end: 'Win the pawn back with Qe2 or Nfd2. If Black holds on to it with b5, open the queenside with a4, where your bishop is waiting.' },
    ], studies: '0Ue8aUb0 x75NW8ek' },

  { group: 'side', id: 'slav', name: '2... c6', line: 'The Slav: d5 stays guarded, the bishop stays free', from: START, intro: 'Black can hold d5 with the other pawn.',
    steps: `
c6 Nf3 | Black guards d5 and keeps the bishop on c8 free. > Develop a knight, and look at e5. | You keep every choice open. | c6d5 / f3e5
Nf6 Nc3 | Black develops. > Bring out the other knight. | Both your knights look at the center. | f6d5 / c3d5
dxc4 a4 | Black takes the pawn and wants to keep it with b5. > Stop that first. | The pawn on c4 can't be held for long. | b7b5 / a4b5
Bf5 e3 | Black's bishop takes the good square and stops e4. > Open the way to the pawn on c4. | Your bishop on f1 looks straight at it. | f5e4 / f1c4
e6 Bxc4 | Black frees the other bishop. > Take your pawn back. | You are level in pawns, and nearly ready to castle. | f8b4 / c4e6
Bb4 O-O | Black pins your knight. > Get your king safe. | The pin is nothing to fear now. | b4c3 /
O-O Qe2 | Black castles. > Back up the push you want most. | The next step is e4. | f5e4 / e3e4`,
    end: 'Everything is about e4. When you get it in, your center chases Black\'s bishop and you have more space.',
    sides: [
      { id: 'e6', at: 'dxc4', name: '4... e6', line: 'The Semi-Slav', steps: `
e6 e3 | Black builds a wall and really threatens to take on c4 now. > Guard the c-pawn with your bishop. | Your center is firm. | d5c4 / f1c4
Nbd7 Qc2 | Black develops. > Back up e4 with your queen. | You can castle on either side. | / c2e4
Bd6 Bd3 | Black gets ready for e5. > Develop, and look at the king. | You are ready to castle. | d6h2 / d3h7
O-O O-O | Black castles. > Do the same. | Both sides now get ready for the center to open.
dxc4 Bxc4 | Black takes to win time. > Take back. | Black will push b5 next, to hit the bishop. | b7b5 / c4e6`, end: 'Step back with the bishop when b5 comes, and play e4 as soon as you can. Black wants c5 or e5, so keep your pieces near the center.' },
    ], studies: '0Ue8aUb0' },

  { group: 'side', id: 'accepted', name: '2... dxc4', line: 'Black takes the pawn', from: START, intro: 'Black can take the pawn you offered.',
    steps: `
dxc4 e3 | Black takes the pawn. > Open your bishop's way to it. | If Black tries to hold it with b5, a4 breaks it up. | b7b5 / f1c4
Nf6 Bxc4 | Black develops instead. > Take your pawn back. | You have a center pawn more than Black. | / c4f7
e6 Nf3 | Black shuts your bishop's line. > Develop, and get ready to castle. | You are a move or two ahead. | e6c4 / f3e5
c5 O-O | Black hits your center. > Get your king safe. | You can meet a trade on d4 with a pawn. | c5d4 /
a6 b3 | Black wants to push b5 and win time on your bishop. > Give your other bishop a diagonal. | It goes to b2, behind your d-pawn. | b7b5 / c1b2`,
    end: 'Bishop to b2, knight to d2, rooks to the c- and d-files. If you get a lone d-pawn, play for quick piece play and the push d5.',
    sides: [
      { id: 'e5', rare: 11, at: 'Nf6', name: '3... e5', line: 'Black hits back at once', steps: `
e5 Bxc4 | Black opens the center. > Take your pawn back, and look at f7. | You are ahead in development. | e5d4 / c4f7
exd4 exd4 | Black takes. > Take back, and open your other bishop's line. | You have a lone d-pawn and free play. | / d4d5
Nf6 Nf3 | Black develops. > Do the same, and get ready to castle. | Your pieces come out easily. | / f3e5`, end: 'Castle, play Nc3 and put a rook on e1. Your pieces are quicker, so look for d5 or an attack on f7.' },
    ], studies: '' },

  { group: 'side', id: 'tarrasch', name: '3... c5', line: 'The Tarrasch: Black takes a lone pawn on purpose', from: `${START} e6 Nc3`, intro: 'Black can hit your center at once.',
    steps: `
c5 cxd5 | Black attacks d4. > Trade on d5 to give Black a lone pawn. | Black has to take back with the e-pawn. | c5d4 / d5e6
exd5 Nf3 | Black takes back. > Develop, and look at d4 and e5. | The pawn on d5 has no pawn next to it to guard it soon. | c5d4 / f3d4
Nc6 dxc5 | Black develops. > Take, and make the d-pawn a lone one. | Black has to spend time to win the pawn back. | c6d4 / c5d6
d4 Na4 | Black pushes the pawn and hits your knight. > Go to the edge, and hold on to c5. | The knight guards your extra pawn. | d4c3 / a4c5
Bxc5 Nxc5 | Black takes the pawn back. > Trade your knight for the bishop. | You have the two bishops now. | / c5b7
Qa5+ Bd2 | Black wins the knight back with a check. > Block it with a piece that hits the queen. | The queen has to take on c5 now. | a5e1 / d2a5
Qxc5 Rc1 | Black takes. > Put a rook on the open file, with the queen in front of it. | You win time again. | c5c1 / c1c5`,
    end: 'You have two bishops against a lone pawn on d4. Play e3 at a good moment to open the center for them.', studies: '' },

  { group: 'side', id: 'albin', rare: 11, name: '2... e5', line: 'The Albin: a counter-gambit with a trap', from: START, intro: 'Black can offer a pawn back.',
    steps: `
e5 dxe5 | Black gives a pawn to get a wedge on d4. > Take it. | You are a pawn up. | e5d4 / e5d6
d4 Nf3 | The pawn cramps you. > Go after it with a knight. Don't play e3 yet. | Playing e3 at once falls for Bb4+ and a well-known trap. | d4d3 / f3d4
Nc6 a3 | Black guards the wedge. > Take b4 away from the bishop. | You get b4 ready as well. | f8b4 / b2b4
Nge7 b4 | The knight is on its way to g6, to hit e5. > Take space on the queenside. | Your pawns come with threats, and your bishop goes to b2 to hit d4. | e7g6 / b4b5`,
    end: 'Play Bb2 and b5 to chase the knight and go after d4. If you want it calmer, give the extra pawn back and keep the better position.', studies: 'FjGlBS9A' },
  ] };
