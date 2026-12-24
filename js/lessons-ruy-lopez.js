// The Ruy Lopez for White, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'e4 e5 Nf3 Nc6 Bb5';
export default { id: 'ruy-lopez',
  setups: [{ id: 'quiet', look: 6, others: ['open', 'steinitz'] }, { id: 'exchange', look: 5, others: [] }, { id: 'closed', look: 7, others: ['open', 'steinitz'] }],
  always: ['berlin', 'schliemann', 'bc5'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'Why the bishop goes to b5', from: '', intro: 'You are White, and you move first.',
    steps: `
e4 | > Take space in the center, and open lines for your queen and a bishop. | The bishop on f1 can come out now. | / f1b5
e5 Nf3 | Black takes the same space. > Develop a knight, and attack that pawn. | Black has to guard e5. | / f3e5
Nc6 Bb5 | The knight guards the pawn. > Go after the guard with your bishop. | This is the Ruy Lopez. You don't win the pawn yet, but Black has to keep an eye on it from now on. | / b5c6`,
    end: 'After a6 you choose. Bringing the bishop back to a4 keeps the pressure and leads to the main lines. Taking the knight is the Exchange Variation, with an easier plan.', studies: '' },

  { group: 'main', id: 'closed', name: 'Main Line', line: 'Build the big center slowly', from: `${START} a6`, intro: 'Black asks your bishop where it is going.',
    steps: `
Ba4 | > Keep the bishop, and keep looking at the knight. | Taking the knight and then on e5 wins nothing: Black's queen comes to d4 and hits two things. | / a4c6
Nf6 O-O | Black attacks e4. > Don't guard it. Get your king safe first. | If Black takes, the e-file opens for your rook. | f6e4 / f1e1
Be7 Re1 | Black gets ready to castle. > Now guard e4 with your rook. | Now you really threaten to take on c6 and then on e5. | / e1e4
b5 Bb3 | Black chases the bishop. > Step back to the diagonal that looks at f7. | It stands well here, and Black's queenside pawns have moved. | / b3f7
d6 c3 | Black guards e5. > Get ready for d4, and give your bishop a way back. | If the knight comes to a5, the bishop can go to c2. | c6a5 / d2d4
O-O h3 | Black castles. > Keep Black's bishop from pinning your knight before you push d4. | It is a slow move, but masters play it nearly every time. | c8g4 / h3g4
Nb8 d4 | The Breyer: the knight goes home to come out on d7. > Push in the center. | This is what c3 and h3 were for. | b8d7 / d4e5
Nbd7 Nbd2 | Black holds e5. > Bring out your last knight. | It is on its way to f1 and g3. | / d2f1
Bb7 Bc2 | The bishop looks at e4. > Guard the pawn once more, and look towards the king. | The bishop on c2 has h7 at the end of its line. | b7e4 / c2e4
Re8 Nf1 | Black puts a rook on the e-file. > Start your knight on its way to the kingside. | From g3 it will look at f5. | / f1g3`,
    end: 'Bring the knight to g3, and develop the bishop on c1. You have more space, so take your time: keep e4 and d4 standing, and play on the kingside.',
    sides: [
      { id: 'marshall', at: 'd6', name: '7... O-O', line: 'Black gets the Marshall ready', steps: `
O-O a4 | Black castles first, and wants to give a pawn with d5. > Turn that down: attack the pawn on b5. | Black has to deal with the queenside now. | d7d5 / a4b5
Bb7 d3 | Black guards the rook on a8. > Guard e4 and keep the center closed. | The gambit makes no sense now. | b7e4 / d3e4`, end: 'Play Nbd2 or Nc3 and c3 when it fits. The game is slow, and the pawn on b5 needs watching.' },
      { id: 'na5', at: 'Nb8', name: '9... Na5', line: 'The Chigorin', steps: `
Na5 Bc2 | The knight hits your bishop. > Keep the bishop, and stay close to e4. | The knight on a5 will have to come back some day. | a5b3 /
c5 d4 | Black takes space. > Push in the center. | Two pawns side by side again. | / d4e5
Qc7 Nbd2 | The queen guards e5. > Bring out your last knight. | It goes to f1 next. | / d2f1`, end: 'Bring the knight to f1, then g3 or e3. If Black opens the c-file, a rook on c1 meets it.' },
    ], studies: '3lYjnHeQ LY48Yrmr' },

  { group: 'main', id: 'quiet', name: 'Quiet Line with d3', line: 'Less theory, the same good bishop', from: `${START} a6`, intro: 'Black asks your bishop where it is going.',
    steps: `
Ba4 | > Keep the bishop, and keep looking at the knight. | You can always take on c6 later. | / a4c6
Nf6 O-O | Black attacks e4. > Get your king safe first. | If Black takes the pawn, you open the e-file. | f6e4 / f1e1
Be7 d3 | Black gets ready to castle. > Guard e4 the simple way. | The center stays closed, so nobody has to know twenty moves by heart. | / d3e4
b5 Bb3 | Black chases the bishop. > Step back to the diagonal that looks at f7. | The bishop is safe, as long as it has a square to run to. | / b3f7
d6 c3 | Black guards e5. > Give your bishop a way back, and get ready for d4. | If the knight comes to a5, you go to c2. | c6a5 / d3d4
O-O h3 | Black castles. > Keep Black's bishop off g4. | Your knight won't be pinned. | c8g4 / h3g4
Na5 Bc2 | The knight hits your bishop. > Keep it: step back behind your pawns. | It guards the pawn on d3 for now. | a5b3 /
c5 d4 | Black takes space. > Now push. Your pieces are ready. | You got the big center after all, one move later. | / d4e5`,
    end: 'Develop with Nbd2 and Re1, and bring the knight to f1 and g3. Your center gives you more space.',
    sides: [
      { id: 'bc5', at: 'Be7', name: '5... Bc5', line: 'An active bishop', steps: `
Bc5 c3 | The bishop looks at f2. > Get ready to push d4 against it. | The push will win time by hitting the bishop on c5. | c5f2 / d2d4
b5 Bb3 | Black chases your bishop. > Step back to the diagonal that looks at f7. | Your bishop is safe, with c2 behind it. | / b3f7
d6 a4 | Black guards e5. > Attack the queenside pawns before they are settled. | The rook on a1 joins in without moving. | / a4b5`, end: 'Push d4 when it is guarded well enough. The bishop then has to leave the diagonal to f2.' },
    ], studies: '' },

  { group: 'main', id: 'exchange', name: 'Exchange Variation', line: 'Take the knight and play the endgame', from: `${START} a6`, intro: 'Black asks your bishop where it is going. This time you answer by taking.',
    steps: `
Bxc6 | > Take the knight. | Black gets the two bishops, but has to double a pair of pawns. | / f3e5
dxc6 O-O | Black takes back and opens lines. > Get your king safe. The pawn on e5 can wait. | Now you really threaten the pawn on e5. | / f3e5
Qf6 d4 | The queen guards e5. > Open the center. | Trades in the center are what you want. | / d4e5
exd4 Bg5 | Black takes. > Don't take back yet. Hit the queen first. | The queen has to move again. | / g5f6
Qd6 Nxd4 | The queen steps away. > Take back now. | You have four pawns against three on the kingside. That is your plan for the whole game. | / d4f5
Be7 Be3 | Black offers to trade bishops. > Step back, and back up your knight. | The knight stands firm, and the queens may come off soon. | e7g5 / e3d4
Nf6 f3 | Black attacks e4. > Hold it with a pawn. | The pawn on e4 is rock solid, and the other kingside pawns can follow. | f6e4 / f3e4`,
    end: 'Trade pieces, queens first. In the endgame your four kingside pawns make a passed pawn, and Black\'s doubled pawns can\'t.',
    sides: [
      { id: 'bg4', rare: 15, at: 'Qf6', name: '5... Bg4', line: 'Black pins your knight', steps: `
Bg4 h3 | The bishop pins your knight, so e5 is safe for now. > Ask the bishop to decide. | It has to take, step back, or offer itself. | g4f3 / h3g4
h5 d3 | Black offers the bishop to open the h-file. > Leave it alone. Open a line for your own bishop. | If you take it, the h-file opens against your king. | h5g4 h8h1 / d3e4
Qf6 Be3 | Black adds more pressure on f3. > Develop, and keep calm. | You are ready to play Nbd2 next. | f6f3 / b1d2`, end: 'Play Nbd2 to guard f3, and then Re1. When the bishop really has to go, you have the better pawns.' },
      { id: 'f6', at: 'Qf6', name: '5... f6', line: 'Black guards with a pawn', steps: `
f6 d4 | Black guards e5 with a pawn. > Open the center. | The more trades, the better your pawns get. | / d4e5
exd4 Nxd4 | Black takes. > Take back with the knight. | You are ready to trade queens. | / d4f5
c5 Nb3 | Black chases the knight. > Step back where it looks at that pawn. | The pawn on c5 is a target. | / b3c5
Qxd1 Rxd1 | Black trades queens. > Take back with the rook. | You own the open d-file. | / d1d8`, end: 'You are in the endgame you wanted. Play f3, Nc3 and Be3, press on c5, and get the kingside pawns going.' },
    ], studies: '' },

  { group: 'side', id: 'open', name: '5... Nxe4', line: 'The Open Ruy Lopez: Black takes the pawn', from: `${START} a6 Ba4 Nf6 O-O`, intro: 'You left the pawn on e4 to castle. Black can take it.',
    steps: `
Nxe4 d4 | Black takes your pawn. > Open the center while Black's king is still in it. | Black is not really a pawn up, because you get it back. | / d4e5
b5 Bb3 | Black chases the bishop. > Step back to the long diagonal. | It looks at d5 and f7. | / b3f7
d5 dxe5 | Black holds the knight with a pawn. > Take your pawn back. | Your pawn on e5 keeps Black's pieces off f6. | / e5f6
Be6 c3 | Black guards d5. > Make a way back for your bishop. | You also take d4 away from Black's pieces. | c6a5 / b3c2
Be7 Nbd2 | Black gets ready to castle. > Go after the knight on e4. | Black has to trade it, move it or back it up. | / d2e4
Nc5 Bc2 | The knight steps back and hits your bishop. > Keep the bishop, on a line to h7. | The bishop looks at Black's kingside now. | c5b3 / c2h7`,
    end: 'Your pawn on e5 and the bishop on c2 point at Black\'s king. Bring a knight to d4 and play for f4 and f5.', studies: '' },

  { group: 'side', id: 'steinitz', name: '4... d6', line: 'Black guards e5 with a pawn', from: `${START} a6 Ba4`, intro: 'You kept the bishop. Black can hold e5 with a pawn.',
    steps: `
d6 O-O | Black guards e5, and leaves the knight pinned. > Get your king safe. | There is no hurry. | a4c6 / f1e1
Bd7 c3 | Black breaks the pin. > Get ready for d4. | You want two pawns in the center. | / d2d4
g6 d4 | Black wants a bishop on the long diagonal. > Take the center. | You have more space, and Black is a little cramped. | f8g7 / d4e5
Bg7 Re1 | Black adds a guard to e5. > Guard e4 with a rook. | If the center opens, your rook is already there. | g7e5 / e1e5`,
    end: 'Keep the center standing. Play h3, and Nbd2 with Nf1. If Black takes on d4, take back with the c-pawn.', studies: '' },

  { group: 'side', id: 'berlin', name: '3... Nf6', line: 'The Berlin: very solid', from: START, intro: 'Black can ignore the bishop and hit e4.',
    steps: `
Nf6 O-O | Black attacks e4. > Let it hang, and get your king safe. | If Black takes, the e-file opens. | f6e4 / f1e1
Nxe4 Re1 | Black takes the pawn. > Put your rook on the open file. | The knight has to go, and you get the pawn back. | / e1e4
Nd6 Nxe5 | The knight steps back and hits your bishop. > Take your pawn back. | Black's king is still in the middle, across from your rook. | d6b5 / e5c6
Be7 Bf1 | Black shuts the e-file. > Take your bishop home, where nothing can hit it. | It looks odd, but every white piece has a good square again. | d6b5 /
Nxe5 Rxe5 | Black trades knights. > Take back with the rook. | Your rook looks at the bishop on e7. | / e5e7
O-O d4 | Black castles. > Take space in the center. | You have a pawn in the center, and Black's knight on d6 is in the way of the d-pawn. | / c1f4
Bf6 Re1 | The bishop hits your rook. > Bring the rook back home. | You keep the open file. | f6e5 / e1e8`,
    end: 'The position is calm, and you have a little more space. Play c3, Bf4 and Nd2, and trade when it makes the knight on d6 look silly.',
    sides: [
      { id: 'nd6', rare: 15, at: 'Be7', name: '6... Nxe5', line: 'Black takes at once', steps: `
Nxe5 Rxe5+ | Black trades knights right away. > Take back with check. | The king is still on e8, so Black has to block. | / e5e8
Be7 Nc3 | Black blocks. > Develop, and leave the bishop where it is. | If Black takes the bishop on b5, your knight jumps to d5 and hits the bishop on e7 again. | d6b5 / c3d5`, end: 'Leave the bishop on b5 for a move if Black takes too greedily. Otherwise tuck it away on d3 or f1, and play d4.' },
    ], studies: 'b9PURAHh 47gAGm9l' },

  { group: 'side', id: 'schliemann', name: '3... f5', line: 'The Schliemann: Black attacks at once', from: START, intro: 'Black can try to turn the game into a brawl.',
    steps: `
f5 d3 | Black hits e4 with a pawn, and opens the king's own side. > Hold e4 calmly. | You don't need to punish it on the spot. | f5e4 / d3e4
fxe4 dxe4 | Black takes. > Take back with the pawn. | The d-file is open for your queen. | / d1d8
Nf6 O-O | Black attacks e4 and develops. > Get your king safe. | Black's king will have more trouble than yours. | f6e4 /
d6 Nc3 | Black guards e5. > Develop, and guard e4. | Your pieces come out easily. | / c3e4`,
    end: 'Put the bishop on c4 if you can: with Black\'s f-pawn gone, castling kingside gets hard. Then Bg5 and Qd3 fit well.', studies: 'lhXXWY59' },

  { group: 'side', id: 'bc5', name: '3... Bc5', line: 'The Classical Defense', from: START, intro: 'Black can bring the bishop out at once.',
    steps: `
Bc5 c3 | The bishop takes the active square. > Get ready to push d4 against it. | You will gain time on the bishop. | / d2d4
Nf6 d4 | Black attacks e4. > Hit the bishop and the center. | Black has to take. | f6e4 / d4c5 d4e5
exd4 e5 | Black takes. > Push on, and hit the knight. | You take back on d4 next. | / e5f6
Nd5 O-O | The knight goes to the middle. > Get your king safe before you take back. | If Black takes on c3, your knight comes out for free.
Be7 cxd4 | The bishop steps back in time. > Take the pawn back. | You have a strong center and more space. | / d4d5`,
    end: 'Play Nc3 to trade or chase the knight on d5. Your pawn on e5 keeps Black tied up.', studies: 'lhXXWY59' },
  ] };
