// What to play for in each opening, and the mistakes people make in it again and again.
// Learned from Lichess studies by titled players (titles checked on their Lichess profiles) and put
// in our own words. Every entry names the studies it rests on, and the Openings page links to them.
// Every mistake is checked with Stockfish by test/opening-theory.test.mjs.
import { Chess } from './vendor/chess.js';
import { openingKey, usualName } from './opening-ideas.js';

// Lichess study id: [title, Lichess username, what the study is about]
export const STUDIES = {
  w8FPB8TI: ['GM', 'craze', '1. e4 openings for White'],
  '47gAGm9l': ['GM', 'craze', 'opening principles'],
  x75NW8ek: ['GM', 'craze', 'the Catalan setup'],
  '0Ue8aUb0': ['GM', 'craze', 'the Catalan'],
  PivSzZCh: ['GM', 'craze', 'beating the Berlin'],
  b9PURAHh: ['GM', 'JThybo', 'attacking the Berlin'],
  S0dA6tbO: ['GM', 'JThybo', 'the Exchange Ruy Lopez'],
  lhXXWY59: ['GM', 'JThybo', 'sidelines of the Ruy Lopez'],
  y3pA7acH: ['GM', 'JThybo', 'the Four Knights Scotch'],
  iO8MI04A: ['GM', 'JThybo', 'the Exchange Caro-Kann'],
  IJgECEGB: ['GM', 'JThybo', 'the Sicilian with Bb5+'],
  uE08LkiK: ['GM', 'JThybo', 'the Najdorf with Rg1'],
  FjGlBS9A: ['GM', 'JThybo', 'the Albin Countergambit'],
  '9pFR5c3R': ['GM', 'JThybo', 'playing against the London'],
  '4FloY5LS': ['GM', 'JThybo', 'playing against the Jobava London'],
  LY48Yrmr: ['GM', 'NoelStuder', 'openings for beginners'],
  zr14u6ns: ['GM', 'NoelStuder', 'playing against the Ponziani'],
  qQURNhd0: ['GM', 'cutemouse83', 'trends in the Nimzo-Indian'],
  SVJcbuiV: ['GM', 'cutemouse83', 'the Slav against e3'],
  soAEz0lH: ['GM', 'cutemouse83', 'trends in the Trompowsky'],
  mr9g4cVe: ['IM', 'EricRosen', 'the French for Black'],
  RyMmCrx8: ['IM', 'EricRosen', 'the Dutch for Black'],
  QrlaRm8M: ['IM', 'EricRosen', 'openings explained'],
  nshKPDBU: ['IM', 'Banzeus', 'Caro-Kann fundamentals'],
  '0XgCr0Wp': ['IM', 'Banzeus', 'the Caro-Kann made simple'],
  IHQetmyD: ['IM', 'Banzeus', 'the Scotch Gambit'],
  '9AyUNWpk': ['IM', 'Banzeus', "Queen's Gambit traps"],
  A1odpWyJ: ['FM', 'Mr_Penings', 'the Najdorf'],
  VV8eF6Ge: ['FM', 'Mr_Penings', 'the Accelerated Dragon'],
  '1D1HCJEb': ['FM', 'Mr_Penings', 'the Sicilian Kan'],
  A4EBp7Ds: ['FM', 'Mr_Penings', 'the French Defense'],
  PDVt7Kbh: ['FM', 'Mr_Penings', 'the Caro-Kann'],
  sJVldGJL: ['FM', 'Mr_Penings', "the King's Indian"],
  ZWHbJIPd: ['FM', 'Mr_Penings', 'the Nimzo-Indian and Bogo-Indian'],
  h4GuSZh3: ['FM', 'Mr_Penings', 'the English Opening'],
  bvxaQdfE: ['FM', 'Zig_Zag_Zug_Zwang', 'seven opening traps'],
  dDKjJtui: ['FM', 'Zig_Zag_Zug_Zwang', 'the Closed Sicilian'],
  rxrdqKAi: ['FM', 'CheckRaiseMate', 'a knight attack against the London'],
  '62yz2HlO': ['FM', 'CheckRaiseMate', 'the Jobava London'],
  CBPdpV4t: ['FM', 'CheckRaiseMate', 'the Semi-Slav'],
  hhX0BeP5: ['FM', 'Ust_B', 'the Nimzo-Indian and Grünfeld'],
  '3lYjnHeQ': ['FM', 'White_Phoenix', 'a simple opening for White'],
  S2cvWN8J: ['CM', 'Kingscrusher-YouTube', 'a tour of the Slav'],
};

// Lichess's name of the opening: [White's plan, Black's plan, the studies]. Either plan may be ''.
const PLANS = {
  // 1. e4 e5
  'Ruy Lopez': ['Castle early, put a rook on e1, and build up with c3 and d4. Keep the bishop: from a4 or b3 it still bears down on Black.', 'Ask the bishop to move with a6 and b5, castle, and hold e5. Taking space on the queenside is your play later on.', '47gAGm9l lhXXWY59'],
  'Ruy Lopez: Berlin Defense': ['After Nxe4, Re1 wins the pawn back with easy development. Or play d3 and trade on c6, to leave Black with doubled pawns.', 'Take on e4, bring the knight back to d6 and offer trades. You are solid, but don\'t leave the bishop on c8 asleep.', 'b9PURAHh PivSzZCh'],
  'Ruy Lopez: Exchange Variation': ['Play d4 and be glad to trade queens. In the endgame, f3, Be3 and h4 make use of your extra pawn on the kingside.', 'You have the two bishops, but White has the better pawns. Keep pieces on the board, because the plain endgames suit White.', 'S0dA6tbO'],
  'Italian Game': ['Castle, then play for d4 with c3, or play d3 and pin the knight with Bg5, aiming for Nd5. h3 stops the same pin against you.', 'Develop the same way: castle, play d6, and use h6 or Be7 against the pin on your knight.', 'LY48Yrmr 47gAGm9l'],
  'Italian Game: Two Knights Defense': ['Ng5 goes after f7, which only the king guards. Be ready for a sharp game.', 'Answer Ng5 with d5, and after exd5 chase the bishop with Na5. Taking back on d5 at once opens the bishop\'s line to f7 again.', '47gAGm9l'],
  'Scotch Game': ['Develop fast into the open center. When a knight comes to f6, look at trading on c6 and pushing e5 to move it.', 'Hit the center at once with Nf6 or Bc5, and free yourself with d5.', '3lYjnHeQ y3pA7acH'],
  'Scotch Game: Scotch Gambit': ['Don\'t hurry to win the pawn back. Quick development, open lines and the bishop aimed at f7 are what you paid for.', 'Develop, and meet e5 with d5. Grabbing more pawns only helps White\'s attack.', 'IHQetmyD'],
  'Four Knights Game: Scotch Variation': ['Trade on c6, play Bd3 and castle. Then h3 and Qf3 is a good setup against almost everything.', 'Pin the knight with Bb4, castle, and play d5, backed up by c6.', 'y3pA7acH'],
  "Petrov's Defense": ['After d6 and Nxe4, d4 takes the center, while Qe2 keeps things simple.', 'Chase the knight away with d6 before you take on e4. Copying White at once runs into Qe2.', '47gAGm9l'],
  'Ponziani Opening': ['Play d4 next. If Black takes on e4, d5 pushes the knight on c6 away.', 'Hit back at once with d5 or Nf6. After d5 and Qa4, f6 is a good way to hold e5.', 'zr14u6ns bvxaQdfE'],
  "King's Gambit": ['Get the f4-pawn back with d4 and Bxf4, and you own the center. If Black guards it with g5, break it up at once with h4.', 'Hold the pawn with g5, or give it back with d5 for quick development. Slow moves let White have the center for free.', 'w8FPB8TI'],
  // Sicilian
  'Sicilian Defense: Najdorf Variation': ['Be3, f3, Qd2 and castling queenside is the classic attack, with g4 next. An early push of the g-pawn asks Black the same question.', 'Play b5 and Bb7, and bring a knight to c4. With e6 you leave no weak squares; with e5 you must watch d5. h5 slows down White\'s g4.', 'A1odpWyJ uE08LkiK'],
  'Sicilian Defense: Accelerated Dragon': ['c4 before Nc3 takes space and stops d5 for good. With Nc3 instead, play Bc4 before f3, because an early f3 lets Black play d5.', 'Aim for d5 in one move. If White puts pawns on c4 and e4, trade a pair of knights and play against the dark squares.', 'VV8eF6Ge'],
  'Sicilian Defense: Hyperaccelerated Dragon': ['c4 takes space and stops d5 for good. If you play Nc3, follow with Bc4 before f3.', 'Aim for d5 in one move. This move order also avoids Bb5 against a knight on c6.', 'VV8eF6Ge'],
  'Sicilian Defense: Alapin Variation': ['Get both pawns to d4 and e4, then use the space. If a knight sits on c6, look for d5 to chase it.', 'Hit e4 at once with d5 or Nf6. Slow moves such as d6 give White the center for nothing.', 'w8FPB8TI'],
  'Sicilian Defense: Closed': ['Build up on the kingside in your own time, with f4 or g3. Watch d5: if Black plays e5, a knight belongs there.', 'Your play is on the queenside, with b5 and b4 to chase the knight. Think twice about e5, which leaves a hole on d5.', 'dDKjJtui 1D1HCJEb'],
  'Sicilian Defense: Kan Variation': ['Play Bd3 and castle. Stop Ng4 with h3 before you push f4.', 'Play Qc7, Nf6, b5 and Bb7, and decide last where the other bishop goes. h5 with Ng4 is a real attacking idea here.', '1D1HCJEb'],
  'Sicilian Defense: Smith-Morra Gambit': ['Put the queen on e2 and a rook on d1, across from Black\'s queen, and push e5 when it opens lines.', 'Pushing the pawn on to d3 turns the gambit down and leaves White in a quieter game than they wanted.', 'VV8eF6Ge'],
  'Sicilian Defense: Moscow Variation': ['Trade the bishop, then play c4 and d4. Those pawns take space and make d5 and b5 hard for Black.', 'White has more space, so trade pieces, and prepare b5 or d5. Leave the c4-pawn alone unless you have checked Qa4+.', 'IJgECEGB'],
  'Sicilian Defense': ['Play Nf3 and d4 to open the game and develop quickly, or c3 first so that a pawn can take back on d4.', 'Use the half-open c-file and push b5 on the queenside. A well-timed d5 usually solves your problems.', 'w8FPB8TI 1D1HCJEb'],
  // French
  'French Defense: Advance Variation': ['Everything depends on d4. Support it with c3 and Nf3, and don\'t let it fall.', 'Aim everything at d4, the pawn that holds the chain: c5, Nc6, Qb6 and a knight to f5. Bd7 with a6 and Bb5 trades off your bad bishop.', 'A4EBp7Ds mr9g4cVe'],
  'French Defense: Exchange Variation': ['c4 livens things up: you may get a lone d-pawn, but your pieces come out fast. Keep pieces on the board if you do.', 'Avoid copying White. Nc6, Bg4, Qd7 and castling queenside gives you a real fight.', 'mr9g4cVe A4EBp7Ds'],
  'French Defense: Tarrasch Variation': ['The knight on d2 avoids the pin with Bb4. If Black goes for a closed game, c3, Bd3 and Ne2 keep d4 firmly guarded.', 'Play c5 at once, while the knight on d2 blocks the queen\'s view of d4. In closed positions, f6 is your other break.', 'w8FPB8TI A4EBp7Ds'],
  'French Defense': ['Guard d4 well, because that is where Black will press.', 'Attack White\'s center with c5, and with f6 when it is closed. Find a job for the bishop on c8.', 'A4EBp7Ds mr9g4cVe'],
  // Caro-Kann
  'Caro-Kann Defense: Advance Variation': ['Use your space to chase the bishop on f5: h4 with g4 to come, or quiet play with Nf3 and Be2.', 'Bring the bishop to f5, then play e6 and c5. If White plays h4, make room for the bishop with h5 or h6 first.', 'PDVt7Kbh nshKPDBU'],
  'Caro-Kann Defense: Exchange Variation': ['Play Bd3 and c3, and stop Bg4 with h3 or Bf4 and Qb3. A knight on e5 is your best piece. On c3 a knight only gets in the way of the c-pawn.', 'Get the bishop out to g4, then play e6. Trading it on g6 is a good, solid plan.', 'iO8MI04A PDVt7Kbh'],
  'Caro-Kann Defense': ['Take space with e5, or keep the center with Nc3 or f3. Make it hard for Black to get the bishop out for free.', 'Bring the bishop on c8 out before you play e6. Your pawns are sound, so you can be happy to trade into an endgame.', 'PDVt7Kbh w8FPB8TI'],
  // Other answers to 1. e4
  'Scandinavian Defense': ['Take on d5, and win time by attacking the queen with Nc3. Then play d4 and Nf3 and use your lead in development.', 'Get the bishop on c8 out before you play e6. Taking the queen all the way back to d8 is safe but passive.', 'w8FPB8TI'],
  'Alekhine Defense': ['Support your center pawns with pieces, starting with Nf3. There is no need to push every pawn after the knight.', 'Challenge the center with d6 right away. With e6 instead, White keeps all that space for free.', 'w8FPB8TI'],
  'Pirc Defense': ['Be3, Qd2 and castling queenside, then Bh6 and h4, is a simple and strong attack.', 'Castling early is what White hopes for, because the attack comes there. Look for play in the center first.', 'w8FPB8TI'],
  'Modern Defense': ['Take the center with d4 and guard e4 with Nc3. Be3, Qd2 and castling queenside sets up an attack.', 'Don\'t hurry to castle into White\'s attack. b6 and Bb7 with a later d5 hits the center, and h5 stops White\'s h-pawn.', 'w8FPB8TI'],
  'Owen Defense': ['Guard e4 with Bd3 instead of a knight that can be pinned. Nf3, castling, c3 and Qe2 follow by themselves.', 'Press on e4: if White plays Nc3, pin the knight with e6 and Bb4.', 'w8FPB8TI'],
  // 1. d4
  "Queen's Gambit Declined": ['Trading on d5, then Bg5, e3 and f3, prepares the push e4.', 'Take back on d5 with the e-pawn, so White can\'t get e4 in. Castle, and give the bishop on c8 a view with b6 and Bb7.', 'LY48Yrmr 47gAGm9l qQURNhd0'],
  "Queen's Gambit Declined: Albin Countergambit": ['Develop calmly with Nbd2, g3 and Bg2. You are a pawn up, and the bishop on g2 looks straight at Black\'s queenside.', 'The pawn on d4 cramps White. Develop quickly and castle queenside behind it.', 'FjGlBS9A'],
  "Queen's Gambit Accepted": ['Play e3 and take the pawn back with the bishop. A slow g3 gives Black time to hit the center.', 'Let the extra pawn go, and strike at d4 with c5.', 'x75NW8ek'],
  'Slav Defense': ['If the bishop leaves c8 early, trade on d5 and play Qb3: the pawn on b7 has lost its guard.', 'Play Nf6 before you bring the bishop out to f5, and always check that b7 is safe. Trade off a white knight that lands on e5.', 'S2cvWN8J SVJcbuiV'],
  'London System': ['h3 gives the bishop a hiding place on h2. Play c3, Nbd2 and Bd3, and look for a knight on e5.', 'Play c5 and Qb6 early, to press on b2 and d4. The push e5 frees your game, and a knight on h5 goes after the bishop.', '9pFR5c3R rxrdqKAi'],
  'Rapport-Jobava System': ['Watch for Nb5, which hits c7 together with the bishop. Otherwise play e3 and Bd3, and keep Black out of e4.', 'a6 takes b5 away from the knight, and b5, Bb7 and c5 follow. Or play e6 and pin the knight with Bb4.', '4FloY5LS 62yz2HlO'],
  'Trompowsky Attack': ['After Ne4, move the bishop to f4, not h4, and chase the knight away with f3.', 'Ne4 asks the bishop where it is going; then c5 and Qb6 go after b2. Or play e6 and be glad of the two bishops.', 'soAEz0lH ZWHbJIPd'],
  'Torre Attack': ['Build a center with e4 and c3, or stay solid with e3 and c4.', 'Set up with g6 and Bg7. Once the bishop has gone to h4, hit the dark squares with c5.', 'sJVldGJL'],
  "King's Indian Defense": ['Your play is on the queenside: b4 and c5, before Black\'s attack arrives.', 'Play e5, then f5 and a pawn storm on the kingside. A pawn on c5 slows White down on the other side.', 'sJVldGJL'],
  'Grünfeld Defense': ['Keep the pawns on d4 and e4 side by side, and hold d4 with Be3 and a knight on e2, where Bg4 can\'t pin it.', 'Everything aims at d4: c5, Nc6 and the bishop on g7.', 'hhX0BeP5'],
  'Nimzo-Indian Defense': ['Play e3 and Ne2 to take back on c3 with a knight, or go for the big center with f3 and e4.', 'The fight is about e4. b6 and Bb7 with a knight on e4 and f5 hold it, and doubled pawns on c3 and c4 are a target.', 'ZWHbJIPd qQURNhd0'],
  "Queen's Indian Defense": ['Look for d5, which shuts out the bishop on b7.', 'Keep the bishop\'s line from b7 open. Check that White can\'t answer c5 with d5, and use a knight on e4 with f5.', 'ZWHbJIPd'],
  'Bogo-Indian Defense': ['When Black has pawns on a5 and d6, see whether the bishop on b4 can be trapped by moving yours away.', 'Hold the bishop with a5, then play d6 and e5. Do that before you castle, so that the bishop always has a way back.', 'ZWHbJIPd'],
  'Catalan Opening': ['If Black takes on c4, don\'t rush: castle first, then win the pawn back with Qc2 or Ne5. In closed positions, prepare e4.', 'If you take on c4, give the pawn back for quick play with c5. In closed positions, b6, Bb7 and c5 free you.', '0Ue8aUb0 x75NW8ek'],
  'Dutch Defense': ['Put the bishop on g2, and trade the dark-squared bishops if Black builds a wall of pawns on f5, e6 and d5.', 'Pin a knight on c3 with Bb4. Against g3, build the wall with d5 and c6. Either way, a knight belongs on e4.', 'RyMmCrx8 x75NW8ek'],
  'Indian Defense: Budapest Gambit': ['', 'Go after e5 with Ng4. Bc5 makes White play e3, which shuts in the bishop on c1.', 'QrlaRm8M'],
  // 1. c4
  'English Opening': ['Put the bishop on g2 and hold d5 with pieces. Then take space on the queenside with b4.', 'After e5, play d5 while White is still slow, or build up on the kingside. Watch for d4 and d5 forking your bishops.', 'h4GuSZh3'],
};

// The mistakes: [the opening | moves from the start, the last one being the mistake | the better move | what goes wrong | study].
const SLIPS = `
King's Pawn Game: Wayward Queen Attack | e4 e5 Qh5 Nc6 Bc4 Nf6 | g6 | It attacks the queen but leaves f7 alone, and Qxf7 is checkmate. | LY48Yrmr
Ruy Lopez: Berlin Defense, Anti-Berlin Variation | e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Bc5 Bxc6 dxc6 Nxe5 | O-O | Qd4 attacks the knight and f2 at the same time. | PivSzZCh
Ruy Lopez: Berlin Defense, Rio Gambit Accepted | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6 Nc3 Nxb5 Nxe5 Nxc3 | Be7 | Black takes a second knight, but Nxc6+ uncovers check from the rook and wins the queen. | bvxaQdfE
Ruy Lopez: Berlin Defense, Rio Gambit Accepted | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 d5 | Nd6 | It guards the knight, but d3 attacks it again, and with the king still on e8 the e5-pawn falls. | b9PURAHh
Ruy Lopez: Schliemann Defense | e4 e5 Nf3 Nc6 Bb5 f5 d3 fxe4 dxe4 Nf6 O-O d6 Bc4 Nxe4 | Bg4 | Qd5 attacks the knight and threatens mate on f7. | lhXXWY59
Italian Game: Two Knights Defense, Max Lange Attack | e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 O-O Nf6 e5 Ne4 | d5 | Re1 attacks the knight, and it has no good way out. | IHQetmyD
Scotch Game: Scotch Gambit, London Defense | e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bb4+ c3 dxc3 bxc3 Be7 | Ba5 | Qd5 threatens mate on f7, and stopping it costs a piece. | IHQetmyD
Scotch Game: Scotch Gambit, Sarratt Variation | e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 Ng5 Ne5 | Nh6 | It guards f7, but Nxf7 comes anyway. If Black takes everything back, Qh5+ picks up the bishop on c5. | IHQetmyD
Scotch Game: Scotch Gambit, Göring Gambit Declined | e4 e5 Nf3 Nc6 d4 exd4 c3 d5 exd5 Qxd5 cxd4 Bg4 Be2 Bxf3 Bxf3 Qxd4 | Qc4 | Bxc6+ takes the queen's only guard with check, and then the queen falls. | 47gAGm9l
Ponziani Opening | e4 e5 Nf3 Nc6 c3 d5 Qa4 Bd6 | Qd6 | exd5 wins the knight on c6, which is pinned to the king. | zr14u6ns
Ponziani Opening: Jaenisch Counterattack | e4 e5 Nf3 Nc6 c3 Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 | Ng6 | Bb5+ is very strong. After c6 and dxc6 the check opens up into a winning attack. | bvxaQdfE
King's Gambit | e4 e5 f4 d6 fxe5 | Nf3 | Qh4+ comes at once, and after g3 the queen takes on e4 with check and goes for the rook on h1. | w8FPB8TI
King's Gambit Declined: Falkbeer Countergambit | e4 e5 f4 d5 fxe5 | exd5 | Qh4+ comes at once, and after g3 the queen takes on e4 with check and goes for the rook on h1. | w8FPB8TI
Sicilian Defense: Alapin Variation | e4 c5 c3 Nc6 d4 cxd4 cxd4 e6 d5 exd5 exd5 Nce7 | Bb4+ | d6 chases the knight again, and Black's bishop and queenside stay locked in. | w8FPB8TI
Sicilian Defense: Alapin Variation | e4 c5 c3 Nc6 d4 cxd4 cxd4 e6 d5 exd5 exd5 Ne5 Qe2 d6 | Bb4+ | f4 wins the knight, which is pinned to the king. | w8FPB8TI
Sicilian Defense: Alapin Variation, Smith-Morra Declined | e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 dxc3 | Nc6 | The knight on d5 has no guard, and Qxd5 simply takes it. | w8FPB8TI
Sicilian Defense: Alapin Variation, Barmen Defense, Central Exchange | e4 c5 c3 Nc6 d4 cxd4 cxd4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Bxf3 Bxf3 Qxd4 | Qc4 | Bxc6+ takes the queen's only guard with check, and then the queen falls. | w8FPB8TI
Sicilian Defense: Kan Variation, Knight Variation | e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Nc3 Qc7 Bd3 Nf6 O-O Nc6 Be3 h5 f4 | h3 | Ng4 attacks the bishop on e3 and joins the queen and knight against White's king. | 1D1HCJEb
Sicilian Defense: Moscow Variation, Main Line | e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Nxd7 c4 Ne5 Nc3 Nxc4 | Nf6 | Qa4+ attacks the king and the knight together. | IJgECEGB
Sicilian Defense: Moscow Variation | e4 c5 Nf3 d6 Bb5+ Nc6 O-O Bg4 h3 Bh5 c3 Nf6 d4 cxd4 cxd4 Nxe4 | a6 | d5 attacks the pinned knight on c6. | IJgECEGB
Sicilian Defense: Najdorf Variation, Petronić Attack | e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Rg1 e5 Nb3 b5 g4 b4 Nd5 Nxe4 | Nxd5 | The pawn costs too much time. Bg2 attacks the knight, and White's pieces pour in. | uE08LkiK
French Defense: Rubinstein Variation | e4 e6 d4 d5 Nd2 dxe4 Nxe4 Nf6 Nxf6+ Qxf6 Nf3 Nc6 Bd3 Bd6 | h6 | Bg5 traps the queen in the middle of the board. | w8FPB8TI
French Defense: Rubinstein Variation | e4 e6 d4 d5 Nd2 dxe4 Nxe4 Nf6 Nxf6+ Qxf6 Nf3 Bd6 Bd3 O-O | h6 | Bg5 traps the queen in the middle of the board. | w8FPB8TI
Caro-Kann Defense: Advance Variation, Tal Variation | e4 c6 d4 d5 e5 Bf5 h4 e6 | h5 | The bishop has lost its way home, and g4 followed by f3 or h5 traps it. | PDVt7Kbh
Caro-Kann Defense: Exchange Variation | e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bb5 Bg4 O-O e6 Bg5 | h3 | Black takes on f3 first and then wins the loose bishop on g5. | 0XgCr0Wp
Caro-Kann Defense: von Hennig Gambit | e4 c6 d4 d5 Nc3 dxe4 Bc4 Nf6 f3 exf3 Nxf3 Bf5 O-O e6 Ne5 Nbd7 | Bg6 | White takes the bishop with the rook. If Black takes back, Bxf7+ drags the king into the open. | PDVt7Kbh
Alekhine Defense: Modern Variation, Larsen Variation | e4 Nf6 e5 Nd5 d4 d6 Nf3 dxe5 Nxe5 f6 | g6 | Qh5+ comes at once, and after g6 the knight takes the pawn and wins the rook on h8. | w8FPB8TI
Alekhine Defense: Modern Variation, Larsen-Haakert Variation | e4 Nf6 e5 Nd5 d4 d6 Nf3 Nc6 c4 Nb6 e6 Bxe6 | fxe6 | d5 forks the bishop and the knight. | w8FPB8TI
Scandinavian Defense: Marshall Variation | e4 d5 exd5 Nf6 d4 Nxd5 Nf3 Nc6 c4 Nf6 Nc3 Bg4 d5 Ne5 Be2 Bxf3 Bxf3 Nxc4 | e6 | Qa4+ attacks the king and the knight together. | w8FPB8TI
Queen's Gambit Declined: Modern Variation, Knight Defense | d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 | e3 | The knight on f6 isn't really pinned. Black takes on d5, lets the queen go, and wins it back with Bb4+, a piece up. | 9AyUNWpk
Queen's Gambit Declined: Cambridge Springs Defense | d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 c6 Nf3 Qa5 Bd3 dxc4 Bxc4 Ne4 Qc2 | Bh4 | The bishop on g5 is attacked twice, by the knight and the queen, and it falls. | 9AyUNWpk
Semi-Slav Defense: Botvinnik Variation | d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 dxc4 e4 b5 e5 h6 exf6 | Bh4 | Black takes the bishop on g5 and stays ahead. Move the bishop first: the knight on f6 is still pinned. | CBPdpV4t
Queen's Pawn Game: London System | d4 Nf6 Nf3 d5 Bf4 c5 e3 Nc6 c3 Qb6 Qb3 c4 Qc2 Bf5 Qxf5 | Qc1 | Qxb2 attacks the rook on a1 and the pawn on c3, and the queen on f5 is too far away to help. | 9pFR5c3R
Queen's Pawn Game: Accelerated London System | d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 Bf5 Ngf3 e6 Qa4 Bd6 | Nd7 | Ba6 hits b7 and c6 at the same time, and taking the bishop loses the knight on c6. | bvxaQdfE
Catalan Opening: Open Defense | d4 Nf6 c4 e6 g3 d5 Bg2 Bb4+ Nd2 dxc4 | O-O | Qa4+ attacks the king and the bishop on b4. | x75NW8ek
Nimzo-Indian Defense: Classical Variation, Noa Variation | d4 Nf6 c4 e6 Nc3 Bb4 Qc2 d5 a3 Bxc3+ Qxc3 b6 cxd5 Ne4 Qc2 exd5 f3 | Bf4 | Qh4+ comes in time. After g3, the knight takes on g3 and the rook on h1 falls. | qQURNhd0
English Opening: King's English Variation | c4 e5 g3 Nf6 Bg2 Nc6 Nc3 Bc5 e3 d6 Nge2 O-O O-O Be6 | a6 | d4 drives one bishop back, and then d5 forks the other bishop and the knight. | h4GuSZh3
`.trim().split('\n').map((row) => {
  const [opening, moves, better, why, study] = row.split(' | ');
  return { opening, moves: moves.split(' '), better, why, study };
});

export const planKeys = Object.keys(PLANS);

// What to play for in an opening, by name: { key, w, b, studies } or null.
export function openingPlan(name) {
  const key = openingKey(name, planKeys);
  if (!key) return null;
  const [w, b, studies] = PLANS[key];
  return { key, w, b, studies: studies.split(' ') };
}

// The plan that fits a group of games: the variation most of them were, else the opening itself.
export function planFor(name, played = []) {
  const n = new Map();
  for (const x of played) { const p = openingPlan(x); if (p) n.set(p.key, (n.get(p.key) || 0) + 1); }
  const [key, count] = [...n].sort((a, b) => b[1] - a[1])[0] || [];
  return key && count * 2 > played.length ? openingPlan(key) : openingPlan(name);
}

// Each mistake with its position worked out once: { fen, after, uci, san, color, moves, better, why, study }.
let slips = null;
export function allSlips() {
  slips ||= SLIPS.map((s) => {
    const c = new Chess();
    for (const m of s.moves) c.move(m);
    const { before, after, lan, san, color } = c.history({ verbose: true }).at(-1);
    return { ...s, fen: before, after, uci: lan, san, color };
  });
  return slips;
}

const place = (fen) => fen.split(' ').slice(0, 3).join(' ');
// The well-known mistake a move makes, whatever order the moves came in, or null.
export const slipAt = (fen, uci) => allSlips().find((s) => s.uci === uci && place(s.fen) === place(fen)) || null;
export const slipText = (s) => `This is a well-known mistake. ${s.why} ${s.better} is better.`;

// The well-known mistakes in an opening, by its name. "Sicilian Defense" has those of every Sicilian.
export function slipsIn(name) {
  const key = openingKey(name, [...new Set(SLIPS.map((s) => usualName(s.opening)))]) || usualName(name);
  return key ? allSlips().filter((s) => { const o = usualName(s.opening); return o === key || (o.startsWith(key) && /^[:,]/.test(o.slice(key.length))); }) : [];
}

// The few to show beside your games: the ones closest to the moves you usually play first, and
// between equals your own side's before the opponent's. `asked` holds the positions of puzzles you
// haven't solved: a mistake whose explanation would answer one is left out.
export function slipsFor(name, color, line = [], { max = 4, asked = [] } = {}) {
  const open = new Set(asked.map(place));
  const near = (s) => { const i = s.moves.findIndex((m, k) => m !== line[k]); return i < 0 ? s.moves.length : i; };
  return slipsIn(name).filter((s) => !open.has(place(s.fen)) && !open.has(place(s.after))).sort((a, b) => near(b) - near(a) || (b.color === color) - (a.color === color)).slice(0, max);
}

export const studyUrl = (id) => `https://lichess.org/study/${id}`;
export function studyCredit(id) {
  const [title, by, about] = STUDIES[id];
  return { title, by, about, url: studyUrl(id) };
}
