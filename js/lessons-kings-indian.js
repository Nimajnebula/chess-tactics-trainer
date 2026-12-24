// The King's Indian Defense for Black, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'd4 Nf6 c4 g6';
const E4 = 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6';
const E5 = `${E4} Nf3 O-O Be2 e5`;
export default { id: 'kings-indian',
  setups: [{ id: 'nbd7', look: 3, others: [] }, { id: 'main', look: 5, others: [] }, { id: 'exd4', look: 4, others: [] }, { id: 'na6', look: 3, others: [] }],
  always: ['fianchetto', 'samisch', 'h3', 'd5', 'dxe5', 'four-pawns'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'Give White the center, then hit it', from: '', intro: 'White starts with the d-pawn.',
    steps: `
d4 Nf6 | > Stop e4 for a moment, and develop a piece. | You don't put a pawn in the center yet. | e2e4 / f6e4
c4 g6 | White takes space. > Make room for the bishop on f8 to look down the long diagonal. | From g7 it will look at d4. | / f8g7
Nc3 Bg7 | White gets e4 ready. > Put your bishop on its diagonal. | You are nearly ready to castle. | c3e4 / g7d4
e4 d6 | White has a huge center. > Keep it from rolling on, with a small pawn move. | White can't push e5 without a trade. | e4e5 / d6e5
Nf3 O-O | White develops. > Get your king safe before you hit back. | Next you push e5. | / e7e5
Be2 e5 | White gets ready to castle. > Now hit the center with a pawn. | You don't lose it: if White takes twice on e5, you take on e4 with the knight. | d4e5 / e5d4`,
    end: 'This is the King\'s Indian. When White castles, you choose your setup. Most of them lead to the same picture: White plays on the queenside, and you attack the king.', studies: '' },

  { group: 'main', id: 'main', name: 'Main Line', line: 'The famous race: your attack against White\'s queenside', from: `${E5} O-O`, intro: 'White has castled. You press on d4.', rare: 24,
    steps: `
Nc6 | > Bring out the other knight, and press on d4. | White has to decide what to do in the center. | / c6d4
d5 Ne7 | White pushes and hits your knight. > Take it to the side where you will attack. | The center is closed, so both sides play on the wings. | d5c6 / e7g6
Ne1 Nd7 | White gets out of the way of the f-pawn and heads for d3. > Do the same: free your f-pawn. | The knight also slows White down on c5. | e1d3 / f7f5
Nd3 f5 | White backs up the push c5. > Start your attack. | The pawn hits e4. | c4c5 / f5e4
f3 f4 | White holds e4. > Don't trade. Push past, and lock the center. | White's bishops are shut out of the kingside. | f3e4 / g6g5`,
    end: 'Now your whole kingside runs: g5, h5, Nf6 and g4, with a rook on f7 to g7. White comes with c5 on the other side. Your attack is at the king, so every move counts.',
    sides: [
      { id: 'b4', at: 'Ne1', name: '9. b4', line: 'White races at once', steps: `
b4 Nh5 | White starts on the queenside right away. > Send your knight towards f4, and free the f-pawn. | White has to watch that square. | c4c5 / h5f4
Re1 f5 | White gives the bishop on e2 a way back. > Start your play. | The pawn hits e4. | e2f1 / f5e4`, end: 'The knight can jump to f4, and f5 opens lines. If White plays Ng5 to go for e6, bring your knight back to f6.' },
    ], studies: 'sJVldGJL' },

  { group: 'main', id: 'exd4', name: 'Open Center', line: 'Take on d4 and use your bishop', from: `${E5} O-O`, intro: 'White has castled. You open the long diagonal.',
    steps: `
exd4 | > Take in the center. | Your bishop on g7 sees all the way to b2 as soon as the knight moves. | / g7d4
Nxd4 Re8 | White takes back. > Attack e4 with your rook. | White has to guard it. | / e8e4
f3 c6 | White holds e4 with a pawn. > Get ready to push your d-pawn two squares. | Your queen gets a way out too. | / d6d5
Kh1 d5 | White steps off the diagonal to be safe. > Break in the center. | White's big center falls apart. | / d5e4
cxd5 cxd5 | White takes. > Take back. | The center opens, and your pieces are ready for it. | / d5e4
Bg5 Nc6 | White pins your knight. > Develop, and hit d4. | You are fully in the game. | g5f6 / c6d4`,
    end: 'The center is open and your pieces are active. Trade on d4 or e4 when it helps you, and get the bishop on c8 out.', studies: '' },

  { group: 'main', id: 'na6', rare: 18, name: 'Knight to a6', line: 'Flexible: the knight heads for c5', from: `${E5} O-O`, intro: 'White has castled. You keep c6 free.',
    steps: `
Na6 | > Develop your last knight to the edge, on the way to c5. | It isn't in the way of your c-pawn or your bishop. | / a6c5
Be3 Ng4 | White guards d4. > Hit that bishop with your knight. | The bishop has to move. | e3d4 / g4e3
Bg5 Qe8 | White hits your queen. > Step out of the line, and stay near the kingside. | Your knight on g4 is safe for now. | g5d8 / e8e5`,
    end: 'If White takes on e5, take back with the pawn and play h6. If the center closes with d5, go for f5 as always, with a knight on c5.',
    sides: [
      { id: 're1', rare: 17, at: 'Be3', name: '8. Re1', line: 'White looks at e5', steps: `
Re1 c6 | White puts a rook behind e4. > Take d5 and b5 away from White's pieces. | Your queen can come to c7 or b6. | / c6d5
Bf1 exd4 | White clears the e-file for the rook. > Open the center. | Your bishop on g7 gets its diagonal, and your knight gets c5. | / g7d4`, end: 'When White takes back, play Re8 and Nc5. Both hit e4.' },
    ], studies: '' },

  { group: 'main', id: 'nbd7', name: 'Knight to d7', line: 'Solid: hold e5 and wait', from: `${E5} O-O`, intro: 'White has castled. You hold e5 with a piece.',
    steps: `
Nbd7 | > Back up the pawn on e5 with your knight. | The knight can go on to c5. | / d7e5 d7c5
Be3 Qe7 | White guards d4. > Back up e5 again, and look at e4. | White has to think about e4 now. | e3d4 / e7e4
Qc2 c6 | White guards e4. > Take b5 and d5 away from White's knight. | Your setup has no weak points. | c3d5 / c6d5`,
    end: 'If White closes the center with d5, play c5 to close the queenside as well. Then Ne8 and f5 start your attack, as in all King\'s Indians.', studies: '' },

  { group: 'side', id: 'fianchetto', name: 'White plays g3', line: 'The Fianchetto: White guards the king well', met: 7, from: START, intro: 'White doesn\'t have to grab the whole center.',
    steps: `
Nf3 Bg7 | White develops. > Put your bishop on its diagonal. | It works the same way as always. | / g7d4
g3 O-O | White wants a bishop on the long diagonal too. > Get your king safe. | A direct attack is hard against this setup, so be patient. | f1g2 /
Bg2 d6 | The bishop looks at b7. > Get your e-pawn ready, with a small pawn move. | It holds e5 for you. | g2b7 / e7e5
O-O Nbd7 | White castles. > Back up the push to e5 with a knight. | The knight can go on to c5. | / d7e5
Nc3 e5 | White develops. > Hit the center. | White has to choose between closing it and keeping it. | / e5d4
e4 exd4 | White builds the big center. > Trade, and open your bishop's diagonal. | White's e-pawn needs guarding now. |
Nxd4 Re8 | White takes back. > Attack e4 with your rook. | White has to spend a move on it. | / e8e4
h3 Nc5 | White keeps your knight off g4. > Attack e4 once more. | Three of your pieces look at it. | / c5e4 f6e4
Re1 h6 | White guards it. > Take g5 away, and wait. | You are ready to bring out your last bishop. | c1g5 / c8d7`,
    end: 'Push a5 to keep your knight on c5, then c6 and pressure on d3 and e4. White\'s center needs constant guarding.', studies: 'sJVldGJL x75NW8ek' },

  { group: 'side', id: 'samisch', rare: 22, name: '5. f3', line: 'The Sämisch: White builds a fortress', from: E4, intro: 'White can hold e4 with a pawn.',
    steps: `
f3 O-O | White wants Be3, Qd2 and an attack with the h-pawn. > Get your king safe anyway. | You will hit the center before the attack comes. | / c7c5
Be3 c5 | White guards d4. > Hit it from the side, even if it costs a pawn. | If White takes twice, your knight comes to c6 with good play on the dark squares. | / c5d4
Nge2 Nc6 | White guards d4 again. > Add another attacker. | White has to push or trade. | / c6d4
d5 Ne5 | White pushes and hits your knight. > Put it in the middle. | It looks at c4 and f3. | d5c6 / e5c4 e5f3
Ng3 e6 | White gets ready for f4. > Break up the center. | Lines open for your rook. | f3f4 / e6d5
Be2 exd5 | White develops. > Trade. | White takes back with the c-pawn. |
cxd5 a6 | White takes back. > Get your queenside pawns moving. | You have more pawns there. | / b7b5`,
    end: 'Play b5 and use your extra pawn on the queenside. Your bishop on g7 is a monster, because White\'s dark squares are weak.',
    sides: [
      { id: 'dxc5', at: 'Nge2', name: '7. dxc5', line: 'White takes the pawn', steps: `
dxc5 dxc5 | White takes. > Take back and allow the queen trade. | Your bishop's diagonal is open. | / g7c3
Qxd8 Rxd8 | White trades queens. > Take back with the rook. | You own the d-file. | / d8d1
Bxc5 Nc6 | White takes a pawn. > Don't chase it. Develop, and look at d4. | White's king is in the middle, and the dark squares are full of holes. | c5e7 / c6d4`, end: 'You have open files and strong squares on d4 and b4 for the pawn. Play b6 to chase the bishop, and bring everything out fast.' },
    ], studies: '' },

  { group: 'side', id: 'h3', name: '5. h3', line: 'The Makogonov: White keeps you off g4', from: E4, intro: 'White can start with a quiet pawn move.',
    steps: `
h3 O-O | White takes g4 away from your pieces, and may push the g-pawn. > Get your king safe. | Your plan doesn't change. | / e7e5
Be3 e5 | White develops. > Hit the center. | White nearly always closes it. | / e5d4
d5 Na6 | White closes the center. > Bring your knight to the edge, on the way to c5. | It will hit e4 from there. | / a6c5
g4 Nc5 | White stops your f5. > Put the knight on its square. | White has to guard e4. | / c5e4
f3 a5 | White guards it. > Make sure your knight can stay. | White can't push b4 now. | b2b4 / a5b4`,
    end: 'Play c6 and open the queenside, because White\'s king often ends up there. On the kingside, h5 slows White\'s pawns down.', studies: '' },

  { group: 'side', id: 'd5', name: '7. d5', line: 'The Petrosian: White closes the center first', from: E5, intro: 'White can push before castling.',
    steps: `
d5 a5 | White closes the center early and wants to pin your knight with Bg5. > Hold c5 for your knight first. | White can't push b4 so easily. | b2b4 / a5b4
h3 Na6 | White keeps your pieces off g4. > Bring your knight to the edge, on the way to c5. | The pawn on a5 will keep it there. | / a6c5
Bg5 Qe8 | White pins your knight. > Get your queen out of the pin. | The knight is free to move again. | g5f6 / f6d7`,
    end: 'Play Nd7 and f5, and put the other knight on c5. If White pushes g4, look for play on the queenside with c6.', studies: '' },

  { group: 'side', id: 'dxe5', name: '7. dxe5', line: 'The Exchange: White wants an early endgame', from: E5, intro: 'White can trade everything in the center.',
    steps: `
dxe5 dxe5 | White trades. > Take back with the pawn. | White will trade queens next. | d1d8 / d8d1
Qxd8 Rxd8 | White trades queens. > Take back with the rook. | The endgame is even, and you have a target on d4. | / d8d1
Bg5 Re8 | White pins your knight and wants to jump to d5. > Step out of the pin, and guard e5. | The rook looks at e5 from behind. | c3d5 / e8e5
Nd5 Nxd5 | White jumps in. > Trade it off. | White takes back with a pawn. | d5c7 /
cxd5 c6 | White wants the c-file, and your pawn on c7. > Trade that pawn before it gets weak. | White's strong pawn has to go too. | a1c1 / c6d5
Bc4 cxd5 | White holds d5. > Trade. | Your bishop comes out next. | c4d5 /
Bxd5 Nd7 | White takes back. > Develop, and look at c5 and f6. | Everything is guarded, and you are fine. | d5b7 / d7c5`,
    end: 'Bring the knight to c5 or f6 and the bishop on c8 out. The game is even, and White has nothing to attack.', studies: '' },

  { group: 'side', id: 'four-pawns', name: '5. f4', line: 'The Four Pawns Attack', from: E4, intro: 'White can take the whole board.',
    steps: `
f4 O-O | White has four pawns in a row. > Don't panic. Get your king safe. | A big center has to be guarded, and White is behind in development. | / f8e8
Nf3 c5 | White develops. > Hit the center from the side. | White has to push or lose control. | / c5d4
d5 e6 | White pushes past. > Hit the front pawn from the other side. | The e-file is about to open, right at White's king. | / e6d5
Be2 exd5 | White develops. > Trade. | White has to choose how to take back. |
cxd5 Bg4 | White takes back. > Bring your last bishop out, and pin the knight. | Trading it takes a guard away from e5. | e4e5 / g4f3`,
    end: 'Put a rook on e8 and a knight on d7. Your plan is a6 and b5. Watch for White\'s push e5, and answer it with trades.', studies: '' },
  ] };
