// The Italian Game for White, as lessons. How a lesson is written: js/opening-lessons.js.
const START = 'e4 e5 Nf3 Nc6 Bc4';
export default { id: 'italian',
  setups: [{ id: 'quiet', look: 5, others: ['two-knights'] }, { id: 'center', look: 6, others: ['ng5'] }, { id: 'evans', look: 4, others: ['ng5'] }],
  always: ['d6'],
  lessons: [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'Why the bishop goes to c4', from: '', intro: 'You are White, and you move first.',
    steps: `
e4 | > Take space in the center, and open lines for your queen and a bishop. | Two pieces can come out now, and the pawn holds d5 and f5. | / f1c4
e5 Nf3 | Black takes the same space. > Develop a knight, and attack that pawn. | Black has to do something about e5. | / f3e5
Nc6 Bc4 | Black guards the pawn. > Put your bishop where it looks at the pawn that only the king guards. | This is the Italian Game. The bishop looks at f7, and you are ready to castle. | / c4f7`,
    end: 'If Black answers Bc5, you choose: build up slowly, open the center at once, or give a pawn with the Evans Gambit. If Black plays Nf6, there is a lesson for that too.', studies: '' },

  { group: 'main', id: 'quiet', name: 'Quiet Italian', line: 'What masters play most: build up, then push d4', from: `${START} Bc5`, intro: 'Black has put the bishop on c5. You have time.',
    steps: `
c3 | > Get a pawn ready to back up a push to d4. | The pawn also gives your bishop a way back to c2. | / d2d4
Nf6 d3 | Black attacks e4. > Guard the pawn, and keep the center closed for now. | You can still push on to d4 later, when your pieces are ready. | f6e4 / d3e4
d6 O-O | Black guards e5 and frees the bishop on c8. > Get your king safe. | Your rook is ready to come to e1.
a5 Re1 | Black takes space, and makes room for the bishop to step back to a7. > Put the rook behind your e-pawn. | It holds e4 and leaves f1 free for a knight. | / e1e4
O-O h3 | Both kings are castled. > Keep Black's bishop from pinning your knight. | No piece of Black's can use g4 now. | c8g4 / h3g4
h6 Nbd2 | Black keeps your bishop off g5 in the same way. > Bring out your last knight. | It is on its way to f1 and g3. | / d2f1
Be6 Bb5 | Black offers to trade your best bishop. > Don't trade it. Go and bother the knight that guards e5. | The bishop now looks at the knight on c6. | e6c4 / b5c6`,
    end: 'Bring the knight from d2 to f1 and g3. When everything is in place, push d4. Your bishop can always go back to c2 or a4.',
    sides: [
      { id: 'a6', at: 'a5', name: '6... a6', line: 'Room for the bishop on a7', steps: `
a6 a4 | Black makes a safe corner for the bishop. > Take space on the queenside, and stop b5. | Black can't chase your bishop with the b-pawn now. | b7b5 / a4b5
Ba7 Re1 | The bishop steps back before anyone attacks it. > Put the rook behind your e-pawn. | The rook holds e4 for you. | / e1e4
O-O h3 | Black castles. > Keep Black's bishop off g4. | Your knight won't be pinned. | c8g4 / h3g4`, end: 'The plan stays the same: Nbd2, Nf1 and Ng3, and then d4 at the right moment.' },
    ], studies: '' },

  { group: 'main', id: 'center', name: 'Center Attack', line: 'Push d4 at once and open the game', from: `${START} Bc5`, intro: 'Black has put the bishop on c5. You go for the center right away.',
    steps: `
c3 | > Get a pawn ready to back up a push to d4. | Next you want two pawns in the center. | / d2d4
Nf6 d4 | Black attacks e4. > Don't guard it. Hit back in the center. | Your pawn attacks the bishop on c5 and the pawn on e5. | f6e4 / d4c5 d4e5
exd4 e5 | Black takes. > Push, and attack the knight. | You will take back on d4 later. | / e5f6
d5 Bb5 | Black doesn't move the knight, but hits your bishop. > Move the bishop where it pins the other knight. | The knight on c6 can't move now. | d5c4 / b5c6
Ne4 cxd4 | The knight jumps into the middle. > Take your pawn back. | You have two center pawns side by side, and the bishop on c5 has to move. | / d4c5
Bb6 Nc3 | The bishop steps back, and looks at d4. > Develop, and ask the knight on e4 a question. | Your knight also looks at d5. | b6d4 / c3e4 c3d5
O-O Be3 | Black castles. > Develop your other bishop, and hold d4. | Your center stands firm. | / e3d4
Bg4 h3 | The bishop pins your knight, which guards d4. > Ask it to decide. | It has to take or step back. | g4f3 / h3g4
Bh5 Qc2 | The pin stays on. > Step out of it with your queen, and look at e4. | The knight on e4 is attacked twice. | h5f3 / c2e4`,
    end: 'Your pawn on e5 cramps Black. Castle, trade on c6 to spoil the pawns, and use the c-file. Black will try to break your center with f6.',
    sides: [
      { id: 'bb4', rare: 18, at: 'Bb6', name: '8... Bb4+', line: 'A check instead of a retreat', steps: `
Bb4+ Bd2 | Black gives a check. > Block it, and offer a trade. | Trades help you here, because your center stays. | b4e1 / d2b4
Nxd2 Nbxd2 | Black takes the bishop. > Take back with the knight that hasn't moved. | Your king can castle next.`, end: 'Castle, and use your space. The pawn on e5 keeps a black knight off f6.' },
    ], studies: '' },

  { group: 'main', id: 'evans', name: 'Evans Gambit', line: 'A pawn for time and an open board', from: `${START} Bc5`, intro: 'Black has put the bishop on c5. You can give a pawn to win time.',
    steps: `
b4 | > Offer a side pawn to pull the bishop away. | This is the Evans Gambit. If Black takes, you win time for your center. | / b4c5
Bxb4 c3 | Black takes the pawn. > Hit the bishop, and get ready for d4. | The bishop has to move again. | / c3b4 d2d4
Ba5 d4 | The bishop pins your c-pawn, more or less. > Take the center anyway. | The lines for your bishops are open. | a5c3 / d4e5
d6 Qb3 | Black holds on to e5. > Bring your queen out to join the bishop against f7. | Now f7 is attacked twice. | / b3f7
Qd7 O-O | The queen guards f7, but stands in the way of the bishop on c8. > Get your king safe. | Your rooks can come to the center.
Bb6 Nbd2 | Black takes the bishop out of trouble and looks at d4. > Develop your last knight. | You are a pawn down, but Black still has to find a home for the king. | b6d4 /`,
    end: 'Keep lines open and don\'t hurry to win the pawn back. Put rooks on the center files, and keep pressing f7.',
    sides: [
      { id: 'be7', rare: 13, at: 'Ba5', name: '5... Be7', line: 'The careful retreat', steps: `
Be7 d4 | The bishop goes home to guard the king. > Take the center. | Black's pawn on e5 is attacked. | / d4e5
Na5 Be2 | The knight hits your bishop. > Step back and keep the bishop. | Black's knight stands at the edge. | a5c4 /
exd4 Qxd4 | Black takes. > Take back with the queen. It hits something on g7 as well. | The pawn on g7 is attacked. | / d4g7`, end: 'You have the center and quick development for the pawn. Take back on d4 with the c-pawn if Black lets you, and castle.' },
    ], studies: '' },

  { group: 'side', id: 'two-knights', name: '3... Nf6, quietly', line: 'The Two Knights, answered with d3', from: START, intro: 'Black can bring out the other knight instead of the bishop.',
    steps: `
Nf6 d3 | Black attacks e4 at once. > Guard it with a pawn. | Your bishop on c4 is guarded too, and you keep the game quiet. | f6e4 / d3e4
Be7 O-O | Black gets ready to castle. > Do it first. | Your king is safe.
O-O Re1 | Black castles too. > Back up the e-pawn with a rook. | The knight can come round through d2 and f1. | / e1e4
d6 a4 | Black's setup is solid. > Take space on the queenside, and give your bishop a way out on a2. | If the knight on c6 goes to a5, your bishop has a safe square. | c6a5 /`,
    end: 'Play c3 and Nbd2, and bring the knight to f1 and g3. Push d4 when your pieces stand ready.',
    sides: [
      { id: 'bc5', at: 'Be7', name: '4... Bc5', line: 'Back to the Quiet Italian', steps: `
Bc5 c3 | The bishop goes to the active square after all. > Get a pawn ready to back up d4. | You are in the Quiet Italian, by another road. |
d6 O-O | Black guards e5. > Get your king safe. | From here it is the same plan as in that lesson.`, end: 'Go on as in the Quiet Italian: Re1, h3 and Nbd2, then the knight to g3.' },
      { id: 'h6', at: 'Be7', name: '4... h6', line: 'Black stops Ng5', steps: `
h6 O-O | Black spends a move to keep your knight off g5. > Use the time to castle. | Your king is safe before anything opens.
d6 c3 | Black guards e5. > Get a pawn ready to back up d4. | Your bishop gets a way back to c2 too. |
g6 d4 | Black wants to put a bishop on the long diagonal. > Now push in the center. | You strike before Black has castled. | f8g7 / d4e5`, end: 'You have more space in the center. Keep e4 guarded with Re1, and develop with Nbd2.' },
    ], studies: '3lYjnHeQ' },

  { group: 'side', id: 'ng5', name: '3... Nf6, sharply', line: 'The Two Knights, answered with Ng5', from: START, intro: 'Black can bring out the other knight. It leaves f7 to the king alone.',
    steps: `
Nf6 Ng5 | Black attacks e4 and leaves f7 alone. > Go straight for f7 with a second piece. | Bishop and knight both hit f7. | f6e4 / g5f7 c4f7
d5 exd5 | Black shuts your bishop's line with a pawn. > Take it. | Black can't keep the line shut for free. | d5c4 / d5c6
Na5 Bb5+ | The best answer: the knight hits your bishop. > Save the bishop with a check. | Black has to block. | a5c4 / b5e8
c6 dxc6 | Black blocks with a pawn and gives it up. > Take it. | You are two pawns up for the moment. | / c6b7
bxc6 Bd3 | Black takes back and hits your bishop. > Step back so that it looks at h7 and guards e4. | You stay a pawn ahead. Black has quick development for it. | c6b5 / d3h7
Nd5 Nf3 | Black opens the queen's line to your knight on g5. > Bring the knight home. | Now e5 is attacked. | d8g5 / f3e5
Bd6 O-O | Black guards the pawn. > Get your king safe. | You are a pawn up, and Black must show something for it.`,
    end: 'Finish your development with Nc3 and Re1. The extra pawn counts later on, so there is no need to hurry.',
    sides: [
      { id: 'nxd5', at: 'Na5', name: '5... Nxd5', line: 'The natural mistake: the Fried Liver', rare: 10, steps: `
Nxd5 Nxf7 | It looks normal to take back, but it is what you hoped for. > Give the knight to drag the king out. | The king has to take, because your knight attacks queen and rook. | / f7d8 f7h8
Kxf7 Qf3+ | The king steps out. > Give a check that also hits the knight on d5. | Your queen and your bishop both attack that knight. | / f3f7 f3d5
Ke6 Nc3 | The king has to come forward to hold the knight. > Attack the knight once more. | It is pinned, and three of your pieces look at it. | / c3d5`, end: 'You gave a knight for a king in the open. Castle, open the center with d4, and keep adding pieces to the attack.' },
      { id: 'bc5', at: 'd5', name: '4... Bc5', line: 'The Traxler: Black attacks back', rare: 8, steps: `
Bc5 Bxf7+ | Black lets you have f7 and wants your f2 in return. > Take with the bishop, not the knight. | Taking with the knight walks into a wild attack. | c5f2 / f7e8
Ke7 Bb3 | The king can't castle any more. > Bring the bishop back to safety on the same diagonal. | You are a pawn up, and the king on e7 is in the way of Black's pieces. | / b3g8`, end: 'Castle quickly and play d3 and Nc3. Watch f2, and you are simply better.' },
    ], studies: '3lYjnHeQ 47gAGm9l' },

  { group: 'side', id: 'd6', name: '3... d6', line: 'Black stays solid', from: START, intro: 'Some players just guard e5 and wait.',
    steps: `
d6 d4 | Black guards e5, but shuts in the bishop on f8. > Take the whole center. | Black has to choose: take, or hold e5. | / d4e5
exd4 Nxd4 | Black gives up the center. > Take back with the knight. | Your pieces have more room than Black's. | / d4c6
Nf6 Nc3 | Black attacks e4. > Guard it, and develop. | You have two knights and a bishop out already. | f6e4 / c3e4`,
    end: 'Castle, and put a rook on e1. You have more space, so keep the pieces on and push forward only when everything is guarded.',
    sides: [
      { id: 'be7', rare: 9, at: 'd6', name: '3... Be7', line: 'The Hungarian Defense', steps: `
Be7 d4 | Black avoids every sharp line. > Take the center. | The pawn on e5 is under pressure. | / d4e5
d6 dxe5 | Black holds e5. > Open the center a little, while Black is still behind. | Black has to take back. | / e5d6`, end: 'After dxe5 you can trade queens and play against the king in the middle, or simply castle and enjoy your extra space.' },
    ], studies: '' },
  ] };
