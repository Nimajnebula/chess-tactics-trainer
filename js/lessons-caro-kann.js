// The Caro-Kann Defense for Black, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'e4 c6';
const NC3 = 'e4 c6 d4 d5 Nc3';
export default { id: 'caro-kann',
  setups: [{ id: 'classical', look: 4, others: [] }, { id: 'tartakower', look: 5, others: [] }, { id: 'smyslov', look: 4, others: [] }],
  always: ['advance', 'exchange', 'two-knights', 'fantasy'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'What c6 is for', from: '', intro: 'White starts with a center pawn.',
    steps: `
e4 c6 | > Get ready to challenge that pawn from d5, without shutting in the bishop on c8. | That is the difference with the French: your bishop stays free. | / d7d5
d4 d5 | White takes the whole center. > Hit e4 with your d-pawn. | If White takes, you take back with the c-pawn. | e4d5 / d5e4 c6d5`,
    end: 'If White guards with Nc3, you take on e4 and choose your setup. If White pushes e5, your bishop comes out to f5 first. That is the idea of the whole opening.', studies: '' },

  { group: 'main', id: 'classical', name: 'Classical', line: 'The bishop comes out to f5', from: NC3, intro: 'White has guarded e4 with a knight.',
    steps: `
dxe4 | > Take the pawn. | White has to take back with the knight. |
Nxe4 Bf5 | White's knight stands in the middle. > Hit it with your bishop. | This is what c6 was for: the bishop is out before you play e6. | / f5e4
Ng3 Bg6 | The knight hits your bishop. > Step back on the same diagonal. | The bishop is safe for now. | g3f5 / g6c2
h4 h6 | White wants to trap your bishop. > Make a hiding place for it. | The bishop can go to h7. | h4h5 / g6h7
Nf3 Nd7 | White wants to jump to e5 and hit the bishop. > Guard that square with a knight. | White's knight has no good jump now. | f3e5 / d7e5
h5 Bh7 | White gains space. > Step into the hiding place. | White's pawn on h5 is strong now, but can be weak in the endgame. | h5g6 / h7c2
Bd3 Bxd3 | White offers a trade. > Take it. | You traded the bishop that is a problem in so many other openings. | d3h7 /
Qxd3 e6 | White takes back. > Now you can shut that diagonal, because no bishop is behind it. | Your setup is very solid. | / f8d6
Bd2 Ngf6 | White wants to castle queenside. > Develop your last knight. | It looks at h5 and e4. | / f6h5
O-O-O Be7 | White castles. > Get ready to castle. | You can go kingside, and c5 comes next.`,
    end: 'Castle kingside and hit the center with c5. Your position has no weak points, so you can wait for White to overreach.', studies: 'PDVt7Kbh' },

  { group: 'main', id: 'tartakower', name: 'Tartakower', line: 'What masters choose now: a wall in front of your king', from: NC3, intro: 'White has guarded e4 with a knight.',
    steps: `
dxe4 | > Take the pawn. | White has to take back with the knight. |
Nxe4 Nf6 | White's knight stands in the middle. > Ask it to trade. | If White takes, you will have a choice of two pawns to take back with. | / f6e4
Nxf6+ exf6 | White takes. > Take back with the e-pawn, and open lines for your pieces. | Your king gets an extra pawn in front of it. | / f8d6
c3 Bd6 | White holds d4. > Develop your bishop to its best diagonal. | You are ready to castle. | / d6h2
Bd3 O-O | White looks at your kingside. > Get your king safe. | Your rook can come to the open file. | d3h7 / f8e8
Qc2 Re8+ | White hits h7. > Don't worry. Use the open file first. | White usually blocks with the knight. | d3h7 / e8e1
Ne2 h5 | White blocks. > Push the pawn that was attacked, and take space. | The pawn wants to go on and bother White's king. | / h5h4
O-O h4 | White castles. > Push on. | The threat is to go one further and open White's king. | / h4h3
h3 Nd7 | White stops the pawn. > Bring out your last knight. | It goes to f8 and helps your king, or to b6. | / d7f8`,
    end: 'Bring the knight to f8 and the bishop on c8 to e6. You press on the e-file and the dark squares. In the endgame White has an extra pawn on the queenside, so keep some pieces on.', studies: '' },

  { group: 'main', id: 'smyslov', rare: 15, name: 'Smyslov', line: 'First the knight, then a clean trade', from: NC3, intro: 'White has guarded e4 with a knight.',
    steps: `
dxe4 | > Take the pawn. | White has to take back with the knight. |
Nxe4 Nd7 | White's knight stands in the middle. > Get a trade on f6 ready, with help from your other knight. | When White takes on f6, you take back with a knight. | / d7f6
Nf3 Ngf6 | White develops. > Now offer the trade. | Your pawns stay in one piece. | / f6e4
Nxf6+ Nxf6 | White takes. > Take back with the knight. | Your bishop on c8 is free to come out. | / c8g4
c3 Bg4 | White holds d4. > Pin the last knight. | Your bishop is out before you play e6. | / g4f3
h3 Bxf3 | White asks your bishop to decide. > Take, and keep the game simple. | You have no weak pawns, and White's bishops need time. | h3g4 /`,
    end: 'After Qxf3 play e6, Be7 and castle. Then hit the center with c5. It is a quiet, sound position.',
    sides: [
      { id: 'ng5', at: 'Nf3', name: '5. Ng5', line: 'White aims at f7 and e6', steps: `
Ng5 Ngf6 | White looks at f7. > Just develop. | Don't play h6 now: the knight would jump to e6 and give you a nasty surprise. | g5f7 g5e6 / f6d5
Bd3 e6 | White develops. > Shut the door on f7, and open your bishop's line. | White's knight looks at a wall. | d3h7 / f8d6
N1f3 Bd6 | White brings up the other knight. > Develop, and look at the kingside. | Leave h6 for a moment longer. | g5f7 / d6h2
Qe2 h6 | White adds pressure on e6. > Now chase the knight. | It has to go back. | g5e6 / h6g5
Ne4 Nxe4 | The knight steps back to the middle. > Trade it. | One attacker less. |
Qxe4 Qc7 | White takes back with the queen. > Put your queen where it backs up the bishop on d6. | Don't castle yet: the queen looks at h7. | e4h7 / c7d6`, end: 'Play b6 and Bb7, then c5. Castle queenside if White keeps looking at h7.' },
    ], studies: '' },

  { group: 'side', id: 'advance', name: '3. e5', line: 'The Advance: White takes space', from: 'e4 c6 d4 d5', intro: 'White doesn\'t have to guard e4.',
    steps: `
e5 Bf5 | White pushes past you. > Bring your bishop out before you play e6. | In the French this bishop is stuck. Here it is your best piece. | / f5c2
Nf3 e6 | White develops. > Now build your wall. | Your bishop is already outside. | / f8b4
Be2 c5 | White plays it simple. > Hit the pawn chain where it starts. | It takes two moves to get there, but the push is worth it. | / c5d4
Be3 cxd4 | White guards d4. > Trade, to open the c-file. | White takes back with a piece. |
Nxd4 Ne7 | White hits your bishop. > Let White have it if they want, and develop. | If White takes on f5, your knight takes back on a good square. | d4f5 / e7f5
O-O Nbc6 | White castles. > Bring out the other knight, and look at d4 and e5. | You are ready to win time against the knight. | / c6d4 c6e5
Bb5 a6 | White pins your knight. > Ask the bishop what it wants. | White usually takes. | b5c6 / a6b5
Bxc6+ bxc6 | White trades. > Take back with the pawn, and make your center bigger. | You get the b-file and the push c5. | / c6d5`,
    end: 'You have the two bishops if you want them, and c5 comes with force. Castle, and use the open b-file.',
    sides: [
      { id: 'h4', at: 'Nf3', name: '4. h4', line: 'White wants to trap your bishop', steps: `
h4 h5 | White wants to chase your bishop down with pawns. > Stop White's pawns with one of yours. | The bishop keeps its squares. | g2g4 / h5g4
Bd3 Bxd3 | White offers a trade. > Take it. | Your light-squared bishop has done its job. | d3f5 /
Qxd3 Qa5+ | White takes back. > Give a check that wins time to trade queens. | From a6 the queen offers a trade. | / a5e1
Nd2 e6 | White blocks. > Build your wall. | It frees the bishop on f8. | / f8b4
Nf3 Nh6 | White develops. > Bring your knight round to a square where it can't be chased. | It goes to f5. | / h6f5
O-O Nf5 | White castles. > Put the knight there. | The pawn on h5 keeps g4 away. | g2g4 / f5d4`, end: 'Play Nd7 and c5. Offer to trade queens on a6: your pawns are better in the endgame.' },
      { id: 'nc3', at: 'Nf3', name: '4. Nc3', line: 'White goes for your bishop with g4', steps: `
Nc3 e6 | White is about to push g4. > Build your wall anyway. | Your bishop has g6 to go to. | g2g4 / f8b4
g4 Bg6 | White hits your bishop. > Step back. | White's kingside is wide open now. | g4f5 / g6c2
Nge2 c5 | White wants to bring the knight to f4. > Hit the center at once. | An attack on the side is answered in the center. | e2f4 / c5d4
h4 h5 | White threatens to trap the bishop. > Stop it. | White's pawns can't move on without a trade. | h4h5 / h5g4
Nf4 Bh7 | White hits the bishop and h5. > Keep the bishop. | It is safe there, and you get play in the center. | f4g6 f4h5 / h7c2
Nxh5 Nc6 | White takes a pawn. > Don't look at it. Hit d4. | Your pieces come out faster than White's. | h5g7 / c6d4`, end: 'White\'s king has no safe home. Take on d4 or c5, castle queenside, and win the kingside pawns back later.' },
    ], studies: 'nshKPDBU PDVt7Kbh' },

  { group: 'side', id: 'exchange', name: '3. exd5', line: 'The Exchange: simple development', from: 'e4 c6 d4 d5', intro: 'White can trade the center pawns.',
    steps: `
exd5 cxd5 | White trades. > Take back towards the center. | You have a half-open c-file. | / c8g4
Bd3 Nc6 | White stops your bishop from going to f5. > Develop, and hit d4. | White has to guard it. | d3f5 / c6d4
c3 Nf6 | White guards it. > Develop the other knight, and look at g4. | You want your bishop there. | / c8g4
Bf4 Bg4 | White's bishop takes the best diagonal. > Bring yours out before you play e6. | It hits the queen. | f4b8 / g4d1
Qb3 Qd7 | White hits b7, which your bishop has left. > Guard it with your queen. | The queen also backs up the bishop on g4. | b3b7 / d7b7
Nd2 e6 | White guards f3. > Now shut the diagonal behind your bishop. | You are ready to develop the last bishop. | / f8d6
Ngf3 Bd6 | White develops. > Offer to trade White's good bishop. | Once it is gone, you have no problems at all. | f3e5 / d6f4`,
    end: 'Castle, and push b5 with a rook on b8. The plan is b4, to give White a weak pawn on the c-file.',
    sides: [
      { id: 'panov', at: 'Bd3', name: '4. c4', line: 'The Panov: White wants an open game', steps: `
c4 Nf6 | White attacks d5. > Guard it by developing. | It is a different kind of game now, with open lines. | c4d5 / f6d5
Nc3 Nc6 | White adds pressure. > Develop, and hit d4. | You answer pressure with pressure. | c3d5 / c6d4
Nf3 Bg4 | White guards d4. > Pin that knight. | Your bishop is out before you play e6. | / g4f3
cxd5 Nxd5 | White takes. > Take back with the knight. | It blocks White's lone d-pawn. | c3d5 / d5c3
Qb3 Bxf3 | White hits d5 and b7. > Take the knight first. | White's pawns get broken. | b3b7 b3d5 /
gxf3 e6 | White takes back. > Guard your knight. | Your king will be a little loose, but so will White's. | b3b7 / e6d5`, end: 'White usually takes on b7 and you answer with Nxd4. It leads to an endgame where your better pawns make up for White\'s activity.' },
    ], studies: 'iO8MI04A' },

  { group: 'side', id: 'two-knights', name: '2. Nc3 and Nf3', line: 'White develops before the center opens', met: 5, from: START, intro: 'White can bring out both knights first.',
    steps: `
Nc3 d5 | White develops. > Take your share of the center. | The pawn on e4 is attacked. | / d5e4
Nf3 Bg4 | White guards nothing yet, but wants to jump to e5 if your bishop goes to f5. > Pin the knight. | That is the right square for the bishop here. | f3e5 / g4f3
h3 Bxf3 | White asks your bishop to decide. > Take the knight. | You give up the bishop, and your pawns stand perfectly. | h3g4 /
Qxf3 e6 | White takes back. > Make a solid wall on the light squares. | Your last bishop is free. | / f8b4
Be2 Nf6 | White gets ready to castle. > Develop, and hit e4. | White has to decide about the center. | / f6e4`,
    end: 'Your pawns are on light squares and your bishop on dark ones, so everything fits. Play Nbd7 and Be7 or Bc5, and castle.', studies: 'PDVt7Kbh' },

  { group: 'side', id: 'fantasy', name: '3. f3', line: 'The Fantasy: White holds e4 with a pawn', from: 'e4 c6 d4 d5', intro: 'White can guard e4 in an odd way.',
    steps: `
f3 e6 | White wants a big center. > Don't open it for White. Stay solid. | The pawn on f3 is in the way of White's knight. | / f8b4
Nc3 Bb4 | White backs up the center. > Pin the knight. | It is a good French for you now, because f3 weakens White. | / b4c3
Bd2 Ne7 | White breaks the pin. > Develop, and keep d5 guarded. | Your f-pawn stays free. | d2b4 / e7d5
a3 Ba5 | White asks the bishop to decide. > Keep the pin going a little longer. | You can still take on c3 later, or go to c7. | a3b4 / a5c3`,
    end: 'Castle, and hit the center with c5. White\'s king is not safe for a while, because f3 opened the diagonal to g1.', studies: '' },
  ] };
