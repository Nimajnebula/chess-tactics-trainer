// The Sicilian Defense for Black, as lessons. How a lesson is written: js/opening-lessons.js.
const wiki = (page, about) => ({ url: `https://en.wikipedia.org/wiki/${page}`, about });
const WIKI = {
  dragon: wiki('Sicilian_Defence,_Dragon_Variation,_Yugoslav_Attack', 'the Yugoslav Attack'),
  svesh: wiki('Sicilian_Defence,_Sveshnikov_Variation', 'the Sveshnikov'),
};

const D6 = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3';
const NC6 = 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3';
const E6 = 'e4 c5 Nf3 e6 d4 cxd4 Nxd4';

const SICILIAN = [
  { group: 'start', id: 'basics', name: 'The first moves', line: 'What c5 is for, and where every setup begins', from: '', intro: 'White starts with a center pawn. In the Sicilian you don\'t copy it.',
    steps: `
e4 c5 | > Don't copy it. Guard d4 from the side, with a pawn. | White can't push a second pawn to d4 now without a trade. | / c5d4
Nf3 d6 | White gets ready for d4. > Take e5 away from White with a pawn, so your knight can come to f6 safely. | This is the most popular reply. Nc6 and e6 are just as good, and lead to setups of their own. | f3d4 / d6e5
d4 cxd4 | White opens the center. > Take. | You gave a side pawn for a center pawn, which is what c5 was for.
Nxd4 Nf6 | This is the Open Sicilian. White's pieces come out faster. You have more center pawns and the half-open c-file. > Attack the pawn on e4 with a new piece. | White has to guard the pawn now, and doesn't get time for c4. | / f6e4
Nc3 | | White guards the pawn with the knight. Now it is time to choose your setup. | c3e4`,
    end: 'From here a6 is the Najdorf, Nc6 the Classical and g6 the Dragon. The Sveshnikov starts with Nc6 on move two, and the Taimanov, the Kan and the Four Knights with e6.', studies: 'A1odpWyJ' },

  { group: 'main', id: 'najdorf', name: 'Najdorf', line: 'The most played. Flexible, with a lot to learn', from: D6, intro: 'You have played d6 and Nf6. One small pawn move makes it a Najdorf.',
    steps: `
a6 | > Keep White's pieces off b5 with a small pawn move. | This is the Najdorf. It gets b5 ready for you too, and you still choose between e5 and e6. | / a6b5
Be3 e5 | The English Attack. White wants f3, Qd2 and to castle queenside, then g4 with a pawn storm. > Take space in the center, and make the knight on d4 move. | The price is the d5-square: no pawn of yours can guard it now, so your pieces must. | g2g4 / e5d4
Nb3 Be6 | The knight steps back. > Bring out a piece that guards d5. | The bishop also looks at the knight on b3. | / e6d5 e6b3
f3 Be7 | White holds e4 and gets ready for g4. > Get ready to castle. | Many masters play h5 first, to hold g4 back. | g2g4 /
Qd2 O-O | White is about to castle queenside. > Get your king safe. | Kings on opposite sides: from here it is a race.
O-O-O Nbd7 | Now both of you attack. > Develop your last knight, but leave the c-file free for a rook. | The rook can come to c8 now, on the same file as White's king. | / a8c8
g4 b5 | White's pawns run at your king. > Run with yours at White's king. | The race is on. The next step is b4. | g4g5 / b5b4
g5 b4 | White attacks the knight on f6. > Don't run with it. Hit White's knight with a pawn. | If White takes on f6, you take on c3. Moving the knight to h5 is the calmer choice, and the one masters make more often. | g5f6 / b4c3`,
    end: 'Push the a-pawn at the knight on b3, and put a rook on c8. When White is busy on the kingside, look for d5: it opens the center and frees your bishops.',
    sides: [
      { id: 'bg5', at: 'Be3', name: '6. Bg5', line: 'The sharpest try', steps: `
Bg5 e6 | White leans on the knight that guards d5. > Get a pawn to guard d5 as well. | Your knight is pinned to the queen for the moment. | g5f6 / e6d5
f4 Be7 | White wants to push e5 against the pinned knight. > Break the pin. | The knight can move again, and you are closer to castling. | f4e5 /
Qf3 Qc7 | White gets ready to castle queenside. > Put the queen on the half-open file, where it backs up d6. | That makes e5 harder for White. | / c7d6
O-O-O Nbd7 | White is castled. > Develop, and add one more guard for e5. | Your next move is b5. | / b7b5`, end: 'Play b5 and Bb7 against the pawn on e4. Look twice at every e5 by White before you grab a pawn.' },
      { id: 'be2', at: 'Be3', name: '6. Be2', line: 'The quiet one', steps: `
Be2 e5 | White just develops and will castle kingside. > The same idea as before: take space, and make the knight on d4 move. | The knight has to leave the center. | e1g1 / e5d4
Nb3 Be7 | The knight steps back. > Get ready to castle. | Kings on the same side make a calmer game: nobody can storm so easily.
O-O O-O | White's king is safe. > Get yours safe too. | Now the fight is about d5.
Be3 Be6 | White develops the last bishop. > Guard d5 with a bishop of your own. | When you can play d5 yourself, you have solved your problems. | / e6d5`, end: 'Bring the knight to d7 and rooks to c8 and e8. If you get d5 in safely, you have solved your problems.' },
    ], studies: 'A1odpWyJ VyWxCYPe' },

  { group: 'main', id: 'taimanov', name: 'Taimanov', line: 'A flexible setup with the queen on c7', from: E6, intro: 'You played e6 on move two. It opens a line for the bishop on f8 and guards d5.',
    steps: `
Nc6 | > Develop a piece, and attack the knight on d4. | This is the Taimanov. The other knight and the d-pawn wait. | / c6d4
Nc3 Qc7 | White guards e4. > Put the queen on the half-open c-file, where it also looks at e5. | It stands safely there for now, and makes e5 harder for White. | / c7e5
Be3 a6 | Only one thing bothers your queen: White's knight coming to b5. > Stop it with a pawn. | It gets b5 ready for you too. | d4b5 / a6b5
Qf3 Nf6 | White clears the way to castle queenside fast. > Develop your other knight, and look at e4. | Both knights are out, and the bishop on f8 is next. | / f6e4
O-O-O Ne5 | White is castled. > Hit the queen with a knight that also has its eye on c4. | White has to spend a move on the queen. | / e5f3 e5c4
Qg3 b5 | The queen steps aside and looks at your knight. > Take space on the side where White's king is. | The bishop can come to b7, and b4 will chase the knight on c3. | / b5b4
f4 Neg4 | White attacks your knight. > Don't retreat. Go after the bishop on e3. | That bishop is White's best defender of the dark squares. | f4e5 / g4e3`,
    end: 'Play Bb7 against e4, and b4 to chase the knight. Trade a knight for White\'s dark-squared bishop if you can. Watch d6, the weak square in every setup with e6.',
    sides: [
      { id: 'be2', at: 'Be3', name: '6. Be2', line: 'White castles kingside', steps: `
Be2 a6 | A quiet developing move. > You still want nothing white on b5. | The queen can stay where it is. | / a6b5
O-O Nf6 | White is castled. > Develop, and look at e4. | Next come your bishop and your king. | / f6e4
Be3 Be7 | White develops the last bishop. > Get ready to castle. | Bb4 is the other good square for the bishop.
f4 d6 | White gains space and would like to push e5. > Stop it with a pawn. | Pawns on d6 and e6 side by side keep White's pieces out. | f4e5 / d6e5`, end: 'Castle, put the bishop on d7 or b7, and use the half-open c-file. Play b5 when it doesn\'t drop anything.' },
    ], studies: 'qmD0Zm8V 1D1HCJEb' },

  { group: 'main', id: 'classical', name: 'Classical', line: 'Both knights out first', from: D6, intro: 'You have played d6 and Nf6. Now the other knight comes out.',
    steps: `
Nc6 | > Bring the other knight out too, and press on d4. | This is the Classical. Both knights press on the center. | / c6d4 f6e4
Bg5 e6 | The Richter-Rauzer, White's main try. The bishop is ready to take on f6, and White wants to castle queenside. > Open the way for the bishop on f8, and guard d5. | The pawn also keeps White's knights out of d5. | g5f6 / e6d5
Qd2 a6 | White is ready to castle queenside. > Keep White's knights off b5, where they would hit your pawn on d6. | It gets b5 ready for you as well. | d4b5 / a6b5
O-O-O Bd7 | White is castled, with a rook on your d-pawn's file. > Develop, and back up the knight on c6. | The bishop helps b5 along too.
f4 Be7 | White takes space in the center. > Break the pin on your knight. | You could castle now, but it often pays to wait. | / e7f6
Nf3 b5 | The knight steps back, so White's queen looks at d6. > Start on the queenside anyway. | Your pawn on d6 is guarded by the bishop, and b4 comes next. | d2d6 / b5b4
Bxf6 gxf6 | White takes the knight. > Take back, but keep the bishop where it guards d6. | Your pawns look broken, but they guard e5 and g5, and you have both bishops.`,
    end: 'Use the bishops and the b-pawn. The queen often goes to b6, and your king is usually better in the middle or on the queenside than behind the open g-file.',
    sides: [
      { id: 'bc4', at: 'Bg5', name: '6. Bc4', line: 'White aims at f7', steps: `
Bc4 Qb6 | The bishop looks at f7. > Ask the knight on d4 a question with your queen. | The queen looks at b2 too. | c4f7 / b6d4
Nb3 e6 | The knight steps back. > Shut the bishop on c4 out with a pawn. | The bishop looks at a wall now. | / e6d5`, end: 'Finish with Be7, castle, and play a6. The queen can go back to c7 when Be3 comes.' },
    ], studies: '' },

  { group: 'main', id: 'sveshnikov', name: 'Sveshnikov', line: 'A weak square for active pieces', from: NC6, intro: 'You played Nc6 on move two, and kept the d-pawn at home.',
    steps: `
e5 | > Hit the knight on d4 at once with a pawn. | This is the Sveshnikov. You leave a hole on d5 and a weak d-pawn, and get time and active pieces in return. | / e5d4
Ndb5 d6 | White wants to jump in with a check. > Take the square away with a pawn. | The bishop on c8 can come out too. | b5d6 /
Bg5 a6 | White is after the knight that guards d5. > Push the knight on b5 to the edge. | Its only good way back is a3. | g5f6 / a6b5
Na3 b5 | The knight is on the edge. > Get ready to attack both knights with one pawn. | The threat is b4, a fork. | / b5b4
Nd5 Be7 | White's knight takes the great square and gets out of the fork. > Break the pin. | Now your knight on f6 can move or take.
Bxf6 Bxf6 | One guard of d5 is gone. > Take back and keep your pawns whole. | You have both bishops, and White has the square on d5.
c3 O-O | White makes room for the knight on a3 to come back through c2. > Get your king safe. | Your rook is ready to help the f-pawn. | a3c2 /
Nc2 Bg5 | The knight comes back into the game. > Find your bishop a better diagonal, and free the f-pawn. | The next step is f5. | / g5c1 f7f5`,
    end: 'Break with f5 to open the f-file and hit e4. Ne7 trades off the strong knight on d5. The pawn on d6 is weak, but hard to get at.',
    sides: [
      { id: 'nd5', at: 'Bg5', name: '7. Nd5', line: 'The modern way', steps: `
Nd5 Nxd5 | White jumps in at once. > Trade the knight. | White takes back with a pawn, and that changes the game.
exd5 Nb8 | A white pawn stands on d5 now, so the hole is filled, and your knight is attacked. > Take it home, so it can come back through d7. | It looks slow, but d7 is a good square. Ne7 is played too. | d5c6 / b8d7
a4 Be7 | White wants to use the extra pawn on the queenside. > Get ready to castle. | Your play will be on the other side.
Be2 O-O | White gets ready to castle as well. > Get your king safe. | Both sides have their plan: White on the queenside, you on the kingside. | / f7f5`, end: 'Play Nd7 and f5. You have more pawns on the kingside, so that is where you push.' },
      { id: 'bxf6', at: 'Nd5', name: '9. Bxf6', line: 'Doubled pawns, open lines', steps: `
Bxf6 gxf6 | White takes the knight. > Take back with the pawn. | If the queen takes, Nd5 hits it and wins time.
Nd5 f5 | White's knight has its square. > Hit the pawn on e4 straight away. | The bishop can come to g7 now. | / f5e4 f8g7`, end: 'Get the bishop to g7 and castle. The doubled f-pawn is a tool: it breaks up White\'s center.' },
    ], studies: '', wiki: [WIKI.svesh] },

  { group: 'main', id: 'four-knights', name: 'Four Knights', line: 'The easiest to start with', from: E6, intro: 'You played e6 on move two. Here you simply bring both knights out.',
    steps: `
Nf6 | > Bring out a knight and attack e4. | White has to guard the pawn. | / f6e4
Nc3 Nc6 | White guards it. > Bring out the other knight. | All four knights are out. Against most moves you want Bb4 and then d5. | / f8b4 d7d5
Ndb5 Bb4 | White's knight heads for d6. > Let it. Get your bishop out, and lean on the knight on c3. | A check on d6 is nothing to fear: your king steps to e7 and hits the knight. | b5d6 / b4c3
a3 Bxc3+ | White asks your bishop to decide. > Give it for the knight. | White takes back with the other knight, which has to leave b5. | a3b4 /
Nxc3 d5 | Your pieces are ready. > Break in the center. | This is what the last moves were for: your pieces get free squares. | / d5e4
exd5 exd5 | White takes. > Take back with a pawn, to open the way for the bishop on c8. | You have a lone d-pawn. In return, everything of yours comes out easily.
Bd3 O-O | White develops. > Get the king safe before the lines open. | Your rook is close to the open e-file. | / f8e8
O-O Bg4 | Both kings are safe. > Bring out your last minor piece, and hit the queen. | White has to block or step away. | / g4d1`,
    end: 'Keep the pieces on and play in the center: a rook to e8, and d4 to push White\'s knight away. Lone pawns get weak in endgames, so don\'t trade everything.',
    sides: [
      { id: 'nxc6', at: 'Ndb5', name: '6. Nxc6', line: 'The big test', steps: `
Nxc6 bxc6 | White trades knights. > Take back towards the center. | Your pawns are strong there, and d5 is in the air. | / c6d5
e5 Nd5 | White attacks the knight on f6. > Put it in the middle. | It is a good square, and White has to spend time to move it on. | e5f6 /
Ne4 Qc7 | White wants to reach d6. > Hit the pawn on e5 with your queen. | White has to guard the pawn. | e4d6 / c7e5
f4 Qb6 | White guards the pawn, which opens the diagonal to g1. > Step onto that diagonal. | White can't castle kingside now. | / b6g1
c4 Bb4+ | Your knight is attacked. > Don't move it. Give a check first. | White's best answer is a move of the king. | c4d5 / b4e1
Ke2 f5 | White's king has lost the right to castle. > Attack the knight on e4. | If White takes your pawn in passing, take back with the knight. | / f5e4`, end: 'Play Ba6 to look at c4 and the king behind it. This is the one line here where knowing the moves matters.' },
      { id: 'be2', at: 'Ndb5', name: '6. Be2', line: 'It looks natural, and drops a pawn', steps: `
Be2 Bb4 | It looks normal, but it does nothing for e4. > Lean on the knight that guards the pawn. | The threat is to take on c3 and then on e4. | / b4c3
O-O Bxc3 | White castles and lets it happen. > Take the guard away. | Nothing guards e4 now.
bxc3 Nxe4 | White takes back. > Take the pawn. | White has the two bishops for it, but a pawn is a pawn.`, end: 'Castle, then play d5 to hold your knight. White\'s doubled pawns on the c-file can\'t run away.' },
    ], studies: 'eg3Y97cJ qmD0Zm8V' },

  { group: 'main', id: 'kan', name: 'Kan', line: 'Little theory, mostly ideas', from: E6, intro: 'You played e6 on move two. The Kan waits to see where White goes.',
    steps: `
a6 | > Take b5 away from White with a small pawn move. | This is the Kan. Every piece of yours is still free to choose its square. | / a6b5
Nc3 Qc7 | White develops. > Put the queen where it guards e5, so your knight can come out. | It is safe there, because your pawn guards b5. | / c7e5
Bd3 Nf6 | White guards e4. > Develop, and look at e4 anyway. | White can't push e5 without losing the pawn. | / f6e4
O-O Nc6 | White is castled. > Attack the knight on d4. | Your pieces are close to the center, and your king can wait. | / c6d4`,
    rare: 14, end: 'Play b5 and Bb7. After Be3, h5 with Ng4 is a real attacking idea here, because your king is not on the kingside yet.',
    sides: [
      { id: 'bd3', at: 'Nc3', name: '5. Bd3', line: 'What masters choose most', steps: `
Bd3 Bc5 | White keeps c4 possible, but the bishop is in the way of its own queen. > Hit the knight on d4, which nothing guards now. | White has to move it or guard it. | / c5d4
Nb3 Ba7 | The knight leaves the center and attacks your bishop. > Step back, but stay on the long diagonal. | From here it looks at f2. | b3c5 / a7f2`, end: 'Bring the knights to c6 and e7 or f6, play d6 and castle. Your bishop on a7 makes f4 awkward for White.' },
      { id: 'c4', at: 'Nc3', name: '5. c4', line: 'White takes space', steps: `
c4 Nf6 | White wants pawns on c4 and e4, so that d5 is hard for you. > Attack e4 at once. | White has to guard the pawn. | / f6e4
Nc3 Qc7 | White guards it. > Put the queen where it looks at c4. | Bb4 is possible too. | / c7c4
a3 b6 | White stops Bb4. > Make room for the bishop on c8. | From b7 it will press on e4. | / c8b7
Be3 Bb7 | White develops. > Put the bishop on the long diagonal. | Your pawns stay back and keep pieces out, like the spines of a hedgehog. That is its name. | / b7e4`, end: 'Set up with d6, Be7 and Nbd7, castle, and wait. Your two breaks are b5 and d5. When one of them works, White\'s space turns into weak squares.' },
    ], studies: '1D1HCJEb qmD0Zm8V' },

  { group: 'main', id: 'dragon', name: 'Dragon', line: 'A race: who gets to the king first?', from: D6, intro: 'You have played d6 and Nf6. In the Dragon your bishop goes to g7.',
    steps: `
g6 | > Make room for the bishop on f8 to look down the long diagonal. | This is the Dragon. From g7 the bishop will look all the way down to b2. | / f8g7
Be3 Bg7 | White develops. > Put your bishop on the long diagonal. | Don't jump to g4 with the knight first: after Bb5+ and Bd7 your bishop is pinned, and White takes the knight.
f3 O-O | White keeps your knight out of g4 and holds e4. > Get your king safe. | The king is safe for now, but White will come for it.
Qd2 Nc6 | White's plan is simple: castle queenside, trade your bishop with Bh6 and open the h-file. > Develop, and press on the knight on d4. | You are ready to hit the center. | e3h6 h2h4 / c6d4
O-O-O d5 | White is ready to attack. > Hit the center first, even if it looks like it loses a pawn. | An attack on the side is answered in the center. | / d5e4
exd5 Nxd5 | White takes. > Take back, and open the line of your bishop. | Your bishop looks at the knight on d4. | / g7d4
Nxc6 bxc6 | White trades knights. > Take back and open a file at White's king. | Your rook can come to b8. | / a8b8
Bd4 e5 | White wants to trade your best bishop. > Push White's bishop away. | It has to leave the long diagonal. | / e5d4
Bc5 Re8 | White's bishop hits your rook. > Step out of its line, behind the e-pawn. | The e-pawn wants to run, and the rook helps it. | c5f8 / e8e5`,
    end: 'Put a rook on b8 and the queen where it looks at a2 or b2. The bishop on g7 wakes up when the e-pawn moves on. White has the better pawns, so play for the king, not the endgame.',
    sides: [
      { id: 'bc4', at: 'O-O-O', name: '9. Bc4', line: 'White stops d5', steps: `
Bc4 Bd7 | The bishop guards d5, so your break doesn't work now. Also, it looks at f7. > Develop, and free c8 for a rook. | Your play is on the c-file instead. | c4d5 / a8c8
O-O-O Rc8 | White is castled. > Put a rook on the half-open file. | When the knight on c6 moves, the bishop on c4 is hit. | / c6e5`, end: 'Bring the knight to e5 and on to c4. Giving a rook for the knight on c3 is a well-known idea here: it breaks the pawns in front of White\'s king.' },
    ], studies: 'VyWxCYPe', wiki: [WIKI.dragon] },

  { group: 'side', id: 'rossolimo', name: 'Bb5 against Nc6', line: 'The Rossolimo, for when you play Nc6', from: 'e4 c5 Nf3 Nc6', intro: 'You played Nc6. White doesn\'t have to open the center with d4.',
    steps: `
Bb5 g6 | White may take the knight and double your pawns. It is a slower game than the Open Sicilian. > Make room for the bishop on f8, to fight for d4. | From g7 it will look at d4 and beyond. | b5c6 / f8g7
O-O Bg7 | White is castled already. > Put the bishop on its long diagonal. | Your bishop looks at d4. | / g7d4
Re1 e5 | White gets ready to push the e-pawn. > Stop it: put your own pawn in front of it. | You have your share of the center, and a grip on d4. | e4e5 / e5d4
Bxc6 dxc6 | White takes the knight. > Take back and open lines for your queen and the bishop on c8. | You have both bishops.
d3 Qe7 | White keeps the center closed. > Guard e5 with the queen, so your knight can come out. | The knight goes to f6 next. | / g8f6`,
    end: 'You have both bishops, so open lines help you later on. Bring the knight round to e6 by d7 and f8, where it looks at d4 and f4.',
    sides: [
      { id: 'bxc6', at: 'O-O', name: '4. Bxc6', line: 'White takes at once', steps: `
Bxc6 dxc6 | White takes at once. > Take back and free your queen and the bishop on c8. | You have both bishops.
d3 Bg7 | White keeps the center closed, because open lines suit your bishops. > Put your bishop on the long diagonal. | It looks at d4 and b2. | / g7b2
h3 Nf6 | White stops Bg4. > Develop. | The knight won't stay here for long.
Nc3 Nd7 | White develops. > Start your knight on the way to a better square. | It goes to f8 and e6, where it looks at d4. | / d7f8
Be3 e5 | White looks at c5. > Hold the center with a pawn. | The knight goes to f8 and e6 next. | e3c5 / d7f8`, end: 'Don\'t hurry to castle: White\'s attack with Qd2 and Bh6 is easier when you have. Get the knight to e6 first.' },
    ], studies: 'UYLsUjvy' },

  { group: 'side', id: 'moscow', name: 'Bb5+ against d6', line: 'The Moscow, for when you play d6', from: 'e4 c5 Nf3 d6', intro: 'You played d6. White can give a check before you get anywhere.',
    steps: `
Bb5+ Bd7 | White wants to trade the bishop and castle fast. > Block the check, and offer the trade. | It is the simple answer. Nd7 and Nc6 are good too. | b5e8 /
Bxd7+ Qxd7 | White takes. > Take back, and keep c6 free for your knight. | The queen is fine here. | / b8c6
O-O Nc6 | White is castled. > Develop, and guard d4. | White will want to push there. | / c6d4
c3 Nf6 | White gets ready for d4. > Develop, and hit e4. | White has to guard the pawn first. | c3d4 / f6e4
Re1 e6 | White guards the pawn. > Open the way for your last bishop. | It also gets d5 ready. | / e6d5
d4 cxd4 | White pushes. > Trade, as in every Sicilian. | When White takes back, the c-file is open. Then comes d5.`,
    end: 'After cxd4 play d5: it closes the center on your terms, and if White pushes e5 you know where to play, on the queenside.',
    sides: [
      { id: 'c4', at: 'O-O', name: '5. c4', line: 'White takes space first', steps: `
c4 Nf6 | White wants a grip on d5. > Develop, and attack e4. | White has to guard it. | / f6e4
Nc3 g6 | White guards it. > Make room for the bishop on f8, to look at d4. | The square d4 is the hole in White's pawns. | / f8g7
d4 cxd4 | White opens the center. > Trade. | White has more space, so trades suit you.
Nxd4 Bg7 | White takes back. > Put your bishop on the long diagonal. | When the knight on f6 moves, your bishop looks at d4.
f3 O-O | White holds e4. > Get your king safe. | Your pieces are nearly all out.
Be3 Nc6 | White guards the knight. > Develop, and press on the knight on d4. | Every trade makes White's extra space matter less. | / c6d4`, end: 'White has more space, so trade pieces. Prepare b5 with a6 and a rook on b8 or c8.' },
    ], studies: 'IJgECEGB' },

  { group: 'side', id: 'alapin', name: '2. c3', line: 'The Alapin: White wants a big center', from: 'e4 c5', intro: 'You have played your Sicilian. White has another idea.',
    steps: `
c3 d5 | White wants d4, and to take back with a pawn. The catch: the knight can't use c3 now. > Hit the center at once. | White can't guard e4 with the knight, so something has to give. | c3d4 / d5e4
exd5 Qxd5 | White takes. > Take back with the queen. | It is safe in the middle, because no knight can come to c3 to chase it.
d4 Nf6 | White gets a pawn to d4. > Develop a knight. | It guards your queen and gets you closer to castling.
Nf3 e6 | White develops. > Open the way for the bishop on f8. | Bg4 before this move is fine too.
Be2 Nc6 | White gets ready to castle. > Put more pressure on d4. | Your queen and your knight both look at the pawn. | / c6d4
O-O cxd4 | White is castled. > Trade pawns now. | White is left with a lone d-pawn.
cxd4 Be7 | White has a lone d-pawn. > Get ready to castle. | There is no hurry: the pawn won't run away.
Nc3 Qd6 | The c-pawn is gone, so the knight can chase the queen after all. > Step back, but keep an eye on d4. | The knight on f6 can go to d5 next, in front of the pawn. | c3d5 / f6d5`,
    end: 'Castle and put a knight on d5, in front of the lone pawn. Trades help you: with fewer pieces, the pawn on d4 gets weaker.',
    sides: [
      { id: 'na3', at: 'Be2', name: '6. Na3', line: 'The knight goes round', steps: `
Na3 Nc6 | The knight can't use c3, so it goes for b5 or c4. > Develop, and press on d4. | Your queen and your knight both look at it. | a3b5 a3c4 / c6d4
Nb5 Qd8 | White threatens to land on c7 with check. > Bring the queen home to guard it. | The check is off, and a6 will chase the knight on b5. | b5c7 / a7a6
dxc5 Bxc5 | White takes a pawn. > Take it back with a new piece. | You get the pawn back and your bishop out in one move.`, end: 'The position is about even. Castle, chase the knight with a6, and develop the bishop to b7 or d7.' },
    ], studies: 'VyWxCYPe 1D1HCJEb' },

  { group: 'side', id: 'closed', name: '2. Nc3', line: 'The Closed Sicilian: a slow build-up', from: 'e4 c5', intro: 'You have played your Sicilian. White develops the other knight first.',
    steps: `
Nc3 Nc6 | White keeps d4 for later, or never plays it. > Develop a knight that looks at d4. | White's c-pawn can't guard d4 now, so it is a good square for you. | / c6d4
g3 g6 | White builds up slowly on the kingside. > Do the same: make room for the bishop on f8. | Your bishop will look at the queenside. | / f8g7
Bg2 Bg7 | The bishop is on its diagonal. > Put yours on the other one. | It looks at the knight on c3 and the pawn behind it. | / g7c3
d3 d6 | White keeps the center closed. > Do the same. | Your bishop on c8 can come out too.
Be3 Rb8 | White wants Qd2 and Bh6. Your play is on the other side. > Get a rook behind the b-pawn. | Now the pawn can run. | / b7b5
Qd2 b5 | White is ready for Bh6. > Go. Start your pawn. | The pawn will hit the knight on c3. | e3h6 / b5b4`,
    end: 'Push b4, open the b-file and let your bishop work down the long diagonal. Hold off castling while White is set up for Bh6.', studies: 'VV8eF6Ge dDKjJtui' },

  { group: 'side', id: 'grand-prix', name: 'Grand Prix Attack', line: '2. Nc3 and f4: straight at your king', from: 'e4 c5 Nc3 Nc6', intro: 'White has kept the f-pawn free, and now uses it.',
    steps: `
f4 g6 | White wants Nf3, Bc4 and then f5, or the queen to h4. > Make room for the bishop that will hold your kingside together. | From g7 it guards your king and looks at d4. | f4f5 / f8g7
Nf3 Bg7 | White develops. > Put your bishop on the long diagonal. | The bishop looks at d4 and c3. | / g7c3
Bb5 Nd4 | White wants to take the knight and double your pawns. > Jump to the hole in the center, and hit the bishop. | Your bishop and your c-pawn both guard the knight. | b5c6 / d4b5
O-O Nxb5 | White leaves the bishop there. > Take it. | You have both bishops.
Nxb5 d5 | White takes back. > Hit the center before White's attack gets going. | This is your answer to almost every Grand Prix. | / d5e4`,
    end: 'You have both bishops. After exd5, chase the knight with a6 and take the pawn back with Nf6. Open lines are good for you.', rare: 12,
    sides: [
      { id: 'bc4', at: 'Bb5', name: '5. Bc4', line: 'What you meet at the club', rare: 9, steps: `
Bc4 e6 | The bishop aims at f7. > Shut it out with a pawn. | It gets d5 ready too. | c4f7 / d7d5
O-O Nge7 | White is castled. > Develop your other knight, but leave the bishop's line open. | The knight helps with d5. | / d7d5
d3 d5 | White guards e4. > Break in the center, and hit the bishop on c4. | The way to f7 stays shut. | / d5c4`, end: 'Castle, and meet f5 with a capture. If you play d6 instead of d5 you give White all the time in the world.' },
    ], studies: 'VV8eF6Ge' },

  { group: 'side', id: 'smith-morra', name: '2. d4', line: 'The Smith-Morra Gambit: a pawn for speed', from: 'e4 c5', intro: 'You have played your Sicilian. White opens the center at once.',
    steps: `
d4 cxd4 | White opens the center at once. > Take, of course. | White doesn't mean to take it back at once.
c3 Nf6 | The gambit. If you take on c3, White gets open files and quick development. Taking is fine, but you would have to know a lot more. > Hit e4 while the knight can't use c3. | White has to push or guard the pawn. | b1c3 / f6e4
e5 Nd5 | White attacks your knight. > Put it in the middle. | It sits well here: no knight can come to c3 yet. | e5f6 /
Nf3 Nc6 | White develops. > Develop too, and look at e5. | You keep the extra pawn for one more move. | / c6e5
cxd4 d6 | White has a center. > Attack it with a pawn. | The pawn on e5 is hit twice. | / d6e5
Bc4 Nb6 | The bishop hits your knight. > Step away, and hit it back. | White has to move the bishop again. | c4d5 / b6c4`,
    end: 'When White plays Bb5, take on e5, and answer Nxe5 with Bd7. The same position comes from 2. c3 too, so you learn two lines in one.', studies: '1D1HCJEb' },
];

export default { id: 'sicilian', met: 5,
  setups: [
    { id: 'four-knights', look: 3, others: [] }, { id: 'najdorf', look: 2, others: ['moscow'] }, { id: 'dragon', look: 3, others: ['moscow'] }, { id: 'sveshnikov', look: 3, others: ['rossolimo'] }, { id: 'taimanov', look: 3, others: [] }, { id: 'classical', look: 2, others: ['moscow'] }, { id: 'kan', look: 2, others: [] },
  ],
  always: ['alapin', 'closed', 'grand-prix', 'smith-morra'],
  lessons: SICILIAN };
