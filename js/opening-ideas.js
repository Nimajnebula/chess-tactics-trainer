// What each common opening is about, in a sentence or two, for the coach. Keys are Lichess's names;
// the longest key that a name starts with wins, so a variation can have its own words.
const IDEAS = {
  // 1. e4 e5
  "King's Pawn Game": 'White takes a share of the center and opens lines for the queen and a bishop.',
  "King's Knight Opening": 'White develops a knight and attacks the pawn on e5 at once.',
  'Ruy Lopez': 'White\'s bishop leans on the knight that guards e5. White usually castles early and builds up with c3 and d4.',
  'Ruy Lopez: Berlin Defense': 'Black attacks e4 at once instead of asking the bishop to move. It is known as very solid, often leading to an early queen trade.',
  'Ruy Lopez: Exchange Variation': 'White gives up the bishop to double Black\'s pawns, hoping for the better endgame. Black gets the bishop pair in return.',
  'Ruy Lopez: Marshall Attack': 'Black gives up a pawn for quick development and an attack on White\'s king.',
  'Italian Game': 'The bishop on c4 aims at f7, the weakest point next to Black\'s king. White plans to castle and prepare d4 with c3, or play slowly with d3.',
  'Italian Game: Evans Gambit': 'White gives up the b-pawn to win time for c3 and d4, with a big center and a fast attack.',
  'Italian Game: Two Knights Defense': 'Black attacks e4 instead of copying White\'s bishop. Ng5, going after f7, is the sharp test.',
  'Scotch Game': 'White opens the center right away with d4 and gets free play for the pieces.',
  'Four Knights Game': 'Both sides develop their knights first. It is solid and even, and the fight for the center comes later.',
  'Three Knights Opening': 'White develops both knights before choosing a plan in the center.',
  'Ponziani Opening': 'White prepares d4 with c3. The price is that the knight can\'t use c3, so Black should hit back in the center quickly.',
  "Petrov's Defense": 'Black answers the attack on e5 by attacking e4. It usually leads to an open, balanced game.',
  'Philidor Defense': 'Black guards e5 with a pawn. It is solid, but it shuts in the bishop on f8.',
  'Latvian Gambit': 'Black attacks the center at once with the f-pawn. It is risky, because it weakens the black king.',
  'Elephant Gambit': 'Black gives up a central pawn for quick development. It is risky if White answers calmly.',
  "King's Gambit": 'White offers the f-pawn to pull Black\'s e-pawn away, then wants d4 and an attack down the f-file. White\'s own king gets less safe too.',
  'Vienna Game': 'White guards e4 with the knight first, keeping f4 in reserve as an attacking plan.',
  "Bishop's Opening": 'White aims the bishop at f7 before developing the knight, which keeps f4 possible.',
  'Center Game': 'White opens the center at once. The queen comes out early, so Black gains time by attacking it.',
  'Danish Gambit': 'White gives up pawns to get both bishops onto open diagonals aimed at Black\'s king.',
  // 1. e4, other replies
  'Sicilian Defense': 'Black fights for d4 with a side pawn, so the position is unbalanced from the start. White often attacks the king, and Black plays down the half-open c-file.',
  'Sicilian Defense: Najdorf Variation': 'The move a6 keeps White\'s pieces off b5 and prepares b5. Black stays flexible about where the e-pawn goes.',
  'Sicilian Defense: Dragon Variation': 'Black\'s bishop on g7 looks down the long diagonal at White\'s queenside. White often castles that way, and both sides race to attack.',
  'Sicilian Defense: Accelerated Dragon': 'Black puts the bishop on g7 early, hoping to play d5 in one move.',
  'Sicilian Defense: Hyperaccelerated Dragon': 'Black puts the bishop on g7 as early as possible, hoping to play d5 in one move.',
  'Sicilian Defense: Kan Variation': 'The move a6 keeps pieces off b5 and prepares b5. Black keeps the bishops at home until it is clear where they belong.',
  'Sicilian Defense: Moscow Variation': 'White checks on b5 to trade bishops and castle quickly, instead of opening the center at once.',
  'Sicilian Defense: Alapin Variation': 'White prepares d4 with c3, to take back with a pawn and own the center. Black should hit it at once with d5 or Nf6.',
  'Sicilian Defense: Closed': 'White keeps the center closed and builds up slowly, often with g3 and a kingside attack.',
  'Sicilian Defense: Smith-Morra Gambit': 'White gives up a pawn for fast development and open c- and d-files.',
  'French Defense': 'Black prepares d5 on a firm pawn chain. The bishop on c8 is often shut in, and Black hits back at White\'s center with c5.',
  'French Defense: Advance Variation': 'White takes space with e5. Black attacks the base of the pawn chain with c5.',
  'French Defense: Exchange Variation': 'The center pawns come off, the position is even, and Black\'s bishop on c8 is free.',
  'French Defense: Winawer Variation': 'Black pins the knight on c3 and is ready to give up the bishop to break White\'s pawns.',
  'Caro-Kann Defense': 'Black backs up d5 with the c-pawn, so the bishop on c8 can still come out. It is solid and hard to break down.',
  'Caro-Kann Defense: Advance Variation': 'White takes space with e5. Black usually brings the bishop to f5 and then attacks the center with c5.',
  'Caro-Kann Defense: Exchange Variation': 'White trades in the center for a simple position, and both sides know where their pieces go.',
  'Scandinavian Defense': 'Black attacks e4 on move one. If the queen takes back, White gains time by attacking it with Nc3.',
  'Alekhine Defense': 'Black invites White\'s pawns to chase the knight, then plans to attack the center they leave behind.',
  'Pirc Defense': 'Black lets White have the center, puts the bishop on g7 and strikes back later with e5 or c5.',
  'Modern Defense': 'Black puts the bishop on g7 first and lets White build a center, to attack it later.',
  'Nimzowitsch Defense': 'Black develops a knight first and invites White to take the center.',
  'Owen Defense': 'Black aims a bishop at e4 from b7 and gives White the center for now.',
  // 1. d4
  "Queen's Pawn Game": 'White takes the center with a pawn the queen already guards. These games often open up more slowly than after e4.',
  "Queen's Gambit": 'White offers the c-pawn to pull Black\'s d-pawn away from the center. Black can\'t easily hold on to the extra pawn.',
  "Queen's Gambit Declined": 'Black holds d5 with e6. It is solid, and the usual task is to free the bishop on c8.',
  "Queen's Gambit Declined: Albin Countergambit": 'Black gives up a pawn to plant one on d4, where it cramps White.',
  "Queen's Gambit Accepted": 'Black takes the pawn, gives White the center and hits back with c5. Trying to keep the pawn usually goes wrong.',
  'Slav Defense': 'Black holds d5 with the c-pawn, which keeps the way open for the bishop on c8.',
  'Semi-Slav Defense': 'Black holds d5 with both the c- and e-pawns. It is very solid, and Black breaks out later with dxc4 and b5, or with c5 or e5.',
  'Tarrasch Defense': 'Black claims the center with c5 and accepts a lone d-pawn in return for active pieces.',
  'London System': 'White brings the bishop to f4 before playing e3, and sets up the same solid way against almost anything.',
  'Colle System': 'White builds a small, solid center and prepares the push to e4.',
  'Rapport-Jobava System': 'White puts a knight on c3 and the bishop on f4, looking at Nb5 and c7. It is sharper than the London.',
  'Torre Attack': 'White pins or bothers the knight on f6 with the bishop, and keeps a solid center.',
  'Trompowsky Attack': 'White goes after the knight on f6 at once, ready to trade the bishop for it and double Black\'s pawns.',
  'Richter-Veresov Attack': 'White develops quickly with Nc3 and Bg5 and hopes to push e4.',
  'Blackmar-Diemer Gambit': 'White gives up a pawn for open lines and a fast attack.',
  'Indian Defense': 'Black stops e4 with the knight and waits before placing the center pawns.',
  "King's Indian Defense": 'Black lets White build a big center, castles early, and strikes back with e5 or c5. Kingside attacks for Black are common.',
  'Grünfeld Defense': 'Black gives White a big center on purpose, then attacks it with c5 and the bishop on g7.',
  'Nimzo-Indian Defense': 'Black pins the knight on c3 to stop e4, and may trade the bishop for it to double White\'s pawns.',
  "Queen's Indian Defense": 'Black uses the bishop on b7 or a6 to fight for the light squares, especially e4.',
  'Bogo-Indian Defense': 'Black gives an early check to trade a bishop or slow White down, then castles.',
  'Catalan Opening': 'White\'s bishop on g2 presses down the long diagonal against d5 and Black\'s queenside.',
  'Benoni Defense': 'Black attacks d4 from the side with c5. If White pushes to d5, Black gets the long diagonal and play on the queenside.',
  'Benko Gambit': 'Black gives up a queenside pawn for lasting pressure on the a- and b-files.',
  'Dutch Defense': 'Black controls e4 with the f-pawn and often attacks on the kingside. The black king is a little more open for it.',
  'Old Indian Defense': 'Black prepares e5 and keeps the bishop on e7. It is solid but a bit cramped.',
  'Indian Defense: Budapest Gambit': 'Black gives up the e-pawn for a moment to get the pieces out quickly, and usually wins it back.',
  'Englund Gambit': 'Black gives up a pawn for tricks. If White develops calmly, White is simply better.',
  // Flank openings
  'English Opening': 'White fights for d5 from the side with the c-pawn, often with a bishop on g2.',
  'Zukertort Opening': 'White develops the knight and stops e5, and keeps every plan open.',
  'Réti Opening': 'White attacks Black\'s center from the sides, with c4 and often a bishop on g2.',
  "King's Indian Attack": 'White sets up with Nf3, g3 and Bg2, castles, and then pushes e4.',
  'Bird Opening': 'White controls e5 with the f-pawn, much like a Dutch Defense with an extra move.',
  'Nimzo-Larsen Attack': 'White\'s bishop goes to b2 to press on the long diagonal, especially on e5.',
  'Hungarian Opening': 'White starts with g3, puts the bishop on g2 and keeps the center flexible.',
  'Polish Opening': 'White takes space on the queenside and puts the bishop on b2.',
  'Van Geet Opening': 'White develops a knight first and keeps both center pawns free to move.',
  'Grob Opening': 'White pushes the g-pawn at once. It weakens the kingside, so it is mostly a surprise.',
};
const KEYS = Object.keys(IDEAS).sort((a, b) => b.length - a.length);
export const ideaKeys = KEYS;

// Chess.com's names, and openings Lichess files under a wider one ("Queen's Pawn Game: London System").
export const usualName = (name) => String(name || '').replace(/^(Queen's Pawn (Game|Opening)|Indian (Defense|Game)): (?:Accelerated )?(?=(London|Colle) System|Torre Attack)/, '')
  .replace(/^Alekhine's Defense/, 'Alekhine Defense').replace(/^Owen's Defense/, 'Owen Defense').replace(/^Bird's Opening/, 'Bird Opening')
  .replace(/^Grunfeld/, 'Grünfeld').replace(/^Reti/, 'Réti').replace(/^Indian Game/, 'Indian Defense').replace(/^(King|Queen)'s Pawn Opening/, "$1's Pawn Game");
// The longest of `keys` that an opening's name starts with, or ''.
// "Italian Game: Evans Gambit, Main Line" finds the Evans Gambit.
export function openingKey(name, keys) {
  const n = usualName(name);
  return keys.filter((x) => n === x || n.startsWith(x) && /^(:|,| Accepted| Declined)/.test(n.slice(x.length))).sort((a, b) => b.length - a.length)[0] || '';
}
// The idea of an opening by name, or ''.
export const openingIdea = (name) => IDEAS[openingKey(name, KEYS)] || '';
