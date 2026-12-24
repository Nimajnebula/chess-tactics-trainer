// The French Defense for Black, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'e4 e6';
const NC3 = 'e4 e6 d4 d5 Nc3';
export default { id: 'french',
  setups: [{ id: 'rubinstein', look: 4, others: [] }, { id: 'classical', look: 4, others: [] }, { id: 'winawer', look: 3, others: [] }],
  always: ['advance', 'tarrasch', 'exchange', 'kia'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'What e6 is for', from: '', intro: 'White starts with a center pawn.',
    steps: `
e4 e6 | > Get ready to challenge that pawn from d5, with a small pawn move. | It also opens a line for the bishop on f8. The bishop on c8 has to wait. | / d7d5 f8b4
d4 d5 | White takes the whole center. > Hit e4 with your d-pawn. | White has to choose: push on, trade, or guard the pawn. | e4e5 / d5e4`,
    end: 'If White guards with Nc3, you choose your setup: Bb4, Nf6 or taking on e4. If White pushes or trades, there is a lesson for that. Whatever happens, c5 is your main weapon.', studies: '' },

  { group: 'main', id: 'winawer', name: 'Winawer', line: 'Sharp: your bishop for White\'s pawns', from: NC3, intro: 'White has guarded e4 with a knight.',
    steps: `
Bb4 | > Pin the knight that guards e4. | This is the Winawer. White's pawn is in danger again. | / b4c3 d5e4
e5 c5 | White pushes past you. > Attack the pawn chain where it starts. | The pawn on d4 holds everything together. | / c5d4
a3 Bxc3+ | White asks your bishop to decide. > Take, and break up White's pawns. | You give up a good bishop, and White gets doubled pawns. | a3b4 /
bxc3 Ne7 | White takes back. > Develop your knight, but leave the f-pawn free. | From here it can go to f5 or c6. | / e7f5
Qg4 Qc7 | White's queen goes after g7, which your bishop has left. > Don't guard it. Aim your queen at e5, and at c3 once your c-pawn trades. | You give the kingside pawns for the center. | g4g7 / c7e5
Qxg7 Rg8 | White takes. > Hit the queen with your rook. | You own the open g-file. | g7h8 / g8g7
Qxh7 cxd4 | White takes another one. > Open the center. | Now c3 and e5 are both hanging. | h7g8 / d4c3
Ne2 Nbc6 | White guards c3. > Develop, and go for e5. | All your pieces come out with a threat. | e2c3 / c6e5`,
    end: 'White\'s king has no safe place. Play Bd7 and castle queenside, and push d4 or take on c3 to open lines. The h-pawn is White\'s trump, so don\'t be slow.',
    sides: [
      { id: 'h4', rare: 15, at: 'Qg4', name: '7. h4', line: 'White pushes the h-pawn', steps: `
h4 Qc7 | White wants to push the pawn all the way. > Put your queen where it looks at the front pawn of the chain. | It will look at c3 too, once your c-pawn trades. | h4h5 / c7e5
Nf3 b6 | White develops. > Get your bad bishop out another way. | From a6 it can trade off White's best bishop. | / c8a6`, end: 'Play Ba6 to trade the bishops. After that you play on the queenside with Nbc6 and Na5, where White\'s pawns are weak.' },
      { id: 'exd5', at: 'e5', name: '4. exd5', line: 'White takes the sting out', steps: `
exd5 exd5 | White trades. > Take back, and free the bishop on c8. | Your problem bishop is a good one now. | / c8g4
Bd3 Nc6 | White develops. > Do the same, and look at d4. | You are ready for Nge7. | / c6d4
a3 Bxc3+ | White asks your bishop to decide. > Take and break up the pawns. | White has the two bishops, and you have the better pawns. | a3b4 /
bxc3 Nge7 | White takes back. > Bring out your last knight without blocking the f-pawn. | You can castle next, and your bishop goes to f5 to trade White's best piece. | / c8f5`, end: 'Play Bf5 and castle. Your knights have good squares on a5 and c4, because White\'s doubled pawns can\'t chase them.' },
    ], studies: '' },

  { group: 'main', id: 'classical', name: 'Classical', line: 'Hit the center from both sides', from: NC3, intro: 'White has guarded e4 with a knight.',
    steps: `
Nf6 | > Attack e4 with a knight of your own. | White has to push, pin or trade. | / f6e4
e5 Nfd7 | White pushes and hits your knight. > Step back, where it helps the c-pawn. | It also looks at e5. | e5f6 / d7e5 c7c5
f4 c5 | White holds e5 with another pawn. > Attack the chain where it starts. | White's center has to be guarded from now on. | / c5d4
Nf3 Nc6 | White guards d4. > Add another attacker. | Two of your pieces look at d4. | / c6d4
Be3 a6 | White guards d4 again. > Get your queenside pawns ready to roll. | You want to push b5 and chase the knight on c3. | / b7b5
Qd2 b5 | White wants to castle queenside. > Start your play on that side. | Next comes b4, or your bishop goes to b7. | / b5b4`,
    end: 'Your play is on the queenside and against d4. Trade on d4 at a good moment and put a bishop on c5. When White\'s f-pawn runs, hit back with f6.',
    sides: [
      { id: 'bg5', at: 'e5', name: '4. Bg5', line: 'White pins your knight', steps: `
Bg5 dxe4 | White pins the knight. > Take the pawn, and make the game simple. | This is the Burn. It is solid and easy to learn. | g5f6 /
Nxe4 Be7 | White takes back and looks at f6. > Break the pin. | Your knight can take on e4 now. | e4f6 / f6e4
Bxf6 gxf6 | White trades. > Take back with the pawn, to keep White's pieces out of e5 and g5. | You have both bishops, and the g-file is yours. | / f6e5
Nf3 f5 | White develops. > Chase the knight from the center. | It has to go, and your bishop on e7 gets a long diagonal. | / f5e4
Nc3 a6 | The knight steps back. > Get your queenside pawns ready. | You want your other bishop on the long diagonal. | / b7b5
g3 b5 | White wants to fight for that diagonal. > Be first: gain space. | Your bishop is ready to come out. | f1g2 / c8b7
Bg2 Bb7 | White's bishop takes the diagonal. > Put yours against it. | A trade of these bishops is fine for you. | g2b7 / b7g2`, end: 'Play c5 when you can, and put a bishop on f6. Your king often stays in the middle or goes queenside.' },
    ], studies: 'A4EBp7Ds' },

  { group: 'main', id: 'rubinstein', name: 'Rubinstein', line: 'Take on e4: solid and quick to learn', from: NC3, intro: 'White has guarded e4 with a knight. You can take and simplify.',
    steps: `
dxe4 | > Take the pawn. | White has to take back with the knight. |
Nxe4 Nd7 | White's knight stands strong in the middle. > Get ready to trade it off with help from your other knight. | If White takes on f6, your second knight takes back. | / d7f6
Nf3 Ngf6 | White develops. > Now offer the trade. | Every trade makes your game easier. | / f6e4
Nxf6+ Nxf6 | White takes. > Take back with a piece. | You are ready to develop the rest. | / f6d5
Be3 Bd6 | White stops you from pushing the c-pawn. > Develop and get ready to castle. | Your bishop looks at h2. | / d6h2
Bd3 O-O | White looks at your kingside. > Get your king safe. | You are close to c5 or e5. | d3h7 /`,
    end: 'Free yourself with c5 or e5. The bishop on c8 comes out through b7 after b6, or through d7.',
    sides: [
      { id: 'c3', at: 'Be3', name: '7. c3', line: 'White backs up d4', steps: `
c3 c5 | White holds d4. > Hit it anyway: this is the push you always want. | Your bishop on f8 gets a line too. | / c5d4
Ne5 a6 | White jumps to the middle, and may check on b5. > Take that square away. | Your queen can come to c7 next, to hit the knight. | f1b5 / a6b5`, end: 'Play Qc7 and trade on d4. Then develop with Be7 or Bd6 and castle.' },
    ], studies: '' },

  { group: 'side', id: 'advance', name: '3. e5', line: 'The Advance: White takes space', from: 'e4 e6 d4 d5', intro: 'White doesn\'t have to guard e4.',
    steps: `
e5 c5 | White pushes past you. > Attack the chain where it starts. | The pawn on d4 is White's weak point all game. | / c5d4
c3 Nc6 | White backs up d4. > Add a second attacker. | Knight and pawn both hit it. | / c6d4
Nf3 Qb6 | White guards it again. > Add a third one with the queen. | It looks at b2 as well. | / b6d4 b6b2
a3 Nh6 | White wants to push b4. > Bring your last knight round to join in. | It goes to f5, and hits d4 from there. | b2b4 / h6f5
b4 cxd4 | White takes space and hits your pawn. > Trade it for the center pawn. | The c-file is open. | b4c5 /
cxd4 Nf5 | White takes back. > Put your knight on its square. | Now d4 is attacked three times. | / f5d4 c6d4 b6d4`,
    end: 'Keep d4 under fire: Bd7, Be7 and a rook on c8. If White\'s pawns on the queenside go too far, a5 breaks them up.',
    sides: [
      { id: 'be2', at: 'a3', name: '6. Be2', line: 'White just develops', steps: `
Be2 cxd4 | White gets ready to castle. > Trade in the center first. | White has to take back with the pawn. |
cxd4 Nh6 | White takes back. > Bring your last knight round to join in. | It goes to f5 next. If White takes it, your g-file opens. | c1h6 / h6f5`, end: 'Play Nf5 and Bd7, and keep hitting d4. If White takes the knight on h6, you can take on b2 or take back.' },
      { id: 'bd3', at: 'a3', name: '6. Bd3', line: 'White offers the d-pawn', rare: 13, steps: `
Bd3 cxd4 | White looks at your kingside and leaves d4 hanging. > Trade in the center. | White has to take back. | d3h7 /
cxd4 Bd7 | White takes back. If you grab the d-pawn now, a check on b5 wins your queen. > Shut that diagonal first. | Now the threat to take on d4 is real. | d3b5 / c6d4
O-O Nxd4 | White lets it go. > Take the pawn. | White has some play for it, but a pawn is a pawn. | / d4f3
Nxd4 Qxd4 | White trades. > Take back. | You are a pawn up. Get your pieces out before you take more. | d3b5 / d4e5`, end: 'Don\'t be greedy: a6 and Ne7 come first, and the queen goes back to b6 or a7. Then the extra pawn counts.' },
    ], studies: 'A4EBp7Ds' },

  { group: 'side', id: 'tarrasch', name: '3. Nd2', line: 'The Tarrasch: White avoids the pin', from: 'e4 e6 d4 d5', intro: 'White can guard e4 with the knight on the other square.',
    steps: `
Nd2 c5 | The knight guards e4, but stands in the way of the queen and the bishop on c1. > Hit d4 while nothing looks at it. | White's queen can't see the pawn. | / c5d4
exd5 Qxd5 | White trades. > Take back with the queen, to keep your pawns healthy. | No white knight can come to c3 at once to chase it. | / d5d4
Ngf3 cxd4 | White guards d4. > Take it. | White will need time to win it back. |
Bc4 Qd6 | The bishop hits your queen. > Step back, but keep an eye on d4. | The queen is safe here. | c4d5 / d6d4
O-O Nf6 | White castles. > Develop, and get ready to castle. | Your pieces come out easily now.
Nb3 Nc6 | White goes after the pawn on d4. > Guard it once more. | White has to use both knights to win it back. | b3d4 / c6d4
Nbxd4 Nxd4 | White takes the pawn back. > Trade a pair of knights. | Trades suit you: you have no weak pawns. | / d4f3
Nxd4 Be7 | White takes back. > Get ready to castle. | Now a6 and Bd7 finish your development. | d4b5 /`,
    end: 'Castle, play a6 and Bd7, and put the queen on c7. You are solid, with an extra pawn in the center.',
    sides: [
      { id: 'ngf3', at: 'exd5', name: '4. Ngf3', line: 'White keeps the tension', steps: `
Ngf3 cxd4 | White develops first. > Trade in the center. | White takes back with a knight. |
Nxd4 Nc6 | White takes back. > Develop, and hit that knight. | You get lines for your pieces. | / c6d4
Bb5 Bd7 | White pins your knight. > Break the pin. | You are ready to take on d4. | b5c6 / c6d4
Nxc6 bxc6 | White trades. > Take back with a pawn, to make your center bigger. | Your pawns hold the middle. | / c6d5
Bd3 Bd6 | The bishop steps back. > Develop, and look at e5 and h2. | You want to push e5 next. | d3h7 / d6h2 e6e5`, end: 'Push e5 when it works, and your center gives you a good game. Bring the knight to f6 or e7 and castle.' },
    ], studies: 'A4EBp7Ds' },

  { group: 'side', id: 'exchange', name: '3. exd5', line: 'The Exchange: White wants it quiet', from: 'e4 e6 d4 d5', intro: 'White can trade the center pawns.',
    steps: `
exd5 exd5 | White trades, and frees your bishop on c8. > Take back. | Your one problem in the French is gone. | / c8g4
Nf3 Nf6 | White develops. > Do the same. | The position is even, so quick development counts. | f3e5 / f6e4
Bd3 Bd6 | White looks at your kingside. > Put your bishop on the same good diagonal. | You are ready to castle. | d3h7 / d6h2
O-O O-O | White castles. > Do the same. | Now it is about who uses the open e-file better.
Bg5 Bg4 | White pins your knight. > Pin White's. | You are as active as White is. | g5f6 / g4f3
Nbd2 Nbd7 | White backs up the knight. > Do that too. | Both pins are under control. | / d7f6
c3 c6 | White guards d4. > Guard d5 the same way. | Your queen can go to c7 now. | / c6d5`,
    end: 'Play Qc7 and a rook to e8, and send the bishop to h5 and g6 to trade White\'s best one. If you want to win, break the symmetry with c5 or by castling on the other side.', studies: 'LY48Yrmr' },

  { group: 'side', id: 'kia', name: '2. d3', line: 'White builds up slowly', from: START, intro: 'White can leave your plan alone and set up behind the pawns.',
    steps: `
d3 d5 | White holds back. > Take your share of the center. | The pawn on e4 is attacked. | / d5e4
Nd2 Nf6 | White guards it. > Attack it again. | You develop with a threat. | / f6e4
Ngf3 Nc6 | White wants g3, Bg2 and then e5. > Bring out your other knight, and look at e5. | You are ready to push the e-pawn yourself. | e4e5 / c6e5`,
    end: 'Take space with e5 when White lets you. Otherwise play Be7, castle, and push your queenside pawns with a5 and b5.', studies: 'A4EBp7Ds' },
  ] };
