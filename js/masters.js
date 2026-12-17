// Famous games to study on the Masters page.
// keys: the moments to find. `at` is the move as "16.Qb8+" or "17...Be6", `moves` is how many of
// that player's moves the moment asks for (following the game), `note` explains it afterwards.
// stars: the players this game is filed under on the Masters page.
export const CLASSICS = [
  {
    "id": "opera",
    "title": "The Opera Game",
    "stars": [
      "Morphy"
    ],
    "story": "Morphy played this in a box at the Paris Opera against two noblemen consulting together. Fast development, open lines, and a queen sacrifice to finish.",
    "white": "Paul Morphy",
    "black": "Duke Karl & Count Isouard",
    "event": "Paris Opera",
    "year": 1858,
    "result": "1-0",
    "keys": [
      {
        "at": "10.Nxb5",
        "moves": 1,
        "note": "A knight sacrifice to open lines against the uncastled king."
      },
      {
        "at": "13.Rxd7",
        "moves": 2,
        "note": "Morphy gives up a rook to keep the pin and bring his last rook into the attack."
      },
      {
        "at": "16.Qb8+",
        "moves": 2,
        "note": "The queen sacrifice: the knight has to take, and the rook mates on d8."
      }
    ],
    "moves": "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0"
  },
  {
    "id": "immortal",
    "title": "The Immortal Game",
    "stars": [
      "Anderssen"
    ],
    "story": "A casual game played in London during the first international tournament. Anderssen gives away a bishop, both rooks and his queen, then mates with three minor pieces.",
    "white": "Adolf Anderssen",
    "black": "Lionel Kieseritzky",
    "event": "London",
    "year": 1851,
    "result": "1-0",
    "keys": [
      {
        "at": "18.Bd6",
        "moves": 1,
        "note": "Anderssen ignores his hanging rooks and builds a mating net instead."
      },
      {
        "at": "21.Nxg7+",
        "moves": 3,
        "note": "Knight check, queen sacrifice, and the bishop mates on e7."
      }
    ],
    "moves": "1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0"
  },
  {
    "id": "evergreen",
    "title": "The Evergreen Game",
    "stars": [
      "Anderssen"
    ],
    "story": "Anderssen's other masterpiece, played in Berlin. The finish, a queen sacrifice followed by a bishop mate, is one of the most admired combinations ever.",
    "white": "Adolf Anderssen",
    "black": "Jean Dufresne",
    "event": "Berlin",
    "year": 1852,
    "result": "1-0",
    "keys": [
      {
        "at": "19.Rad1",
        "moves": 1,
        "note": "A quiet rook move that lets Black take the knight on f3. Anderssen has seen that the d-file matters more."
      },
      {
        "at": "21.Qxd7+",
        "moves": 4,
        "note": "Queen sacrifice, then the two bishops chase the king into mate."
      }
    ],
    "moves": "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6 18. exf6 Rg8 19. Rad1 Qxf3 20. Rxe7+ Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7# 1-0"
  },
  {
    "id": "century",
    "title": "The Game of the Century",
    "stars": [
      "Fischer"
    ],
    "story": "Bobby Fischer, 13 years old, beats one of America's leading masters by giving up his queen for a crushing attack.",
    "white": "Donald Byrne",
    "black": "Robert Fischer",
    "event": "New York",
    "year": 1956,
    "result": "0-1",
    "keys": [
      {
        "at": "11...Na4",
        "moves": 1,
        "note": "A surprising knight move to the edge of the board that starts the fireworks."
      },
      {
        "at": "17...Be6",
        "moves": 1,
        "note": "Fischer leaves his queen to be taken. In return his pieces tear the white king apart."
      }
    ],
    "moves": "1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2# 0-1"
  },
  {
    "id": "byrne-fischer-1963",
    "title": "Fischer's brilliancy",
    "stars": [
      "Fischer"
    ],
    "story": "Fischer's combination was so deep that experts watching thought Byrne was winning when Byrne resigned.",
    "white": "Robert Byrne",
    "black": "Robert Fischer",
    "event": "US Championship, New York",
    "year": 1963,
    "result": "0-1",
    "keys": [
      {
        "at": "15...Nxf2",
        "moves": 1,
        "note": "The knight sacrifice that tears open the white king."
      },
      {
        "at": "17...Nxe3",
        "moves": 2,
        "note": "Another piece goes in, and the bishop on g2 falls."
      },
      {
        "at": "19...d4",
        "moves": 2,
        "note": "The pawn opens the long diagonal for the bishop."
      }
    ],
    "moves": "1. d4 Nf6 2. c4 g6 3. g3 c6 4. Bg2 d5 5. cxd5 cxd5 6. Nc3 Bg7 7. e3 O-O 8. Nge2 Nc6 9. O-O b6 10. b3 Ba6 11. Ba3 Re8 12. Qd2 e5 13. dxe5 Nxe5 14. Rfd1 Nd3 15. Qc2 Nxf2 16. Kxf2 Ng4+ 17. Kg1 Nxe3 18. Qd2 Nxg2 19. Kxg2 d4 20. Nxd4 Bb7+ 21. Kf1 Qd7 0-1"
  },
  {
    "id": "fischer-benko",
    "title": "Fischer: Rf6!",
    "stars": [
      "Fischer"
    ],
    "story": "Fischer's rook goes to f6, where Black's bishop can take it. Taking loses, and so does everything else.",
    "white": "Robert Fischer",
    "black": "Pal Benko",
    "event": "US Championship, New York",
    "year": 1963,
    "result": "1-0",
    "keys": [
      {
        "at": "18.Bxd4",
        "moves": 1,
        "note": "Fischer gets rid of the knight on d4 first."
      },
      {
        "at": "19.Rf6",
        "moves": 1,
        "note": "The famous rook move. It threatens mate on h7 and can't be taken safely."
      }
    ],
    "moves": "1. e4 g6 2. d4 Bg7 3. Nc3 d6 4. f4 Nf6 5. Nf3 O-O 6. Bd3 Bg4 7. h3 Bxf3 8. Qxf3 Nc6 9. Be3 e5 10. dxe5 dxe5 11. f5 gxf5 12. Qxf5 Nd4 13. Qf2 Ne8 14. O-O Nd6 15. Qg3 Kh8 16. Qg4 c6 17. Qh5 Qe8 18. Bxd4 exd4 19. Rf6 Kg8 20. e5 h6 21. Ne2 1-0"
  },
  {
    "id": "tal-smyslov",
    "title": "Tal attacks the champion",
    "stars": [
      "Tal"
    ],
    "story": "From the 1959 Candidates Tournament, which Tal won to earn his match with Botvinnik. Tal leaves his bishop hanging and throws everything at the black king.",
    "white": "Mikhail Tal",
    "black": "Vasily Smyslov",
    "event": "Candidates Tournament, Bled",
    "year": 1959,
    "result": "1-0",
    "keys": [
      {
        "at": "10.Nd6",
        "moves": 1,
        "note": "Tal plants a knight on d6, deep in Black's camp."
      },
      {
        "at": "19.Qxf7",
        "moves": 3,
        "note": "Queen for rook, then a knight check, and the white rook wins Black's queen."
      }
    ],
    "moves": "1. e4 c6 2. d3 d5 3. Nd2 e5 4. Ngf3 Nd7 5. d4 dxe4 6. Nxe4 exd4 7. Qxd4 Ngf6 8. Bg5 Be7 9. O-O-O O-O 10. Nd6 Qa5 11. Bc4 b5 12. Bd2 Qa6 13. Nf5 Bd8 14. Qh4 bxc4 15. Qg5 Nh5 16. Nh6+ Kh8 17. Qxh5 Qxa2 18. Bc3 Nf6 19. Qxf7 Qa1+ 20. Kd2 Rxf7 21. Nxf7+ Kg8 22. Rxa1 Kxf7 23. Ne5+ Ke6 24. Nxc6 Ne4+ 25. Ke3 Bb6+ 26. Bd4 1-0"
  },
  {
    "id": "tal-larsen",
    "title": "Tal's knight on d5",
    "stars": [
      "Tal"
    ],
    "story": "Game 10 of their Candidates match. Tal's knight sacrifice on d5 has been argued about for decades. At the board, it worked.",
    "white": "Mikhail Tal",
    "black": "Bent Larsen",
    "event": "Candidates Match, Bled",
    "year": 1965,
    "result": "1-0",
    "keys": [
      {
        "at": "16.Nd5",
        "moves": 1,
        "note": "The famous sacrifice: the knight opens the e-file towards the black king."
      },
      {
        "at": "20.Bxf5",
        "moves": 2,
        "note": "A second piece, so the rook can reach e7."
      },
      {
        "at": "35.Re8+",
        "moves": 2,
        "note": "The last blow: check, and the queen comes in."
      }
    ],
    "moves": "1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 e6 5. Nc3 d6 6. Be3 Nf6 7. f4 Be7 8. Qf3 O-O 9. O-O-O Qc7 10. Ndb5 Qb8 11. g4 a6 12. Nd4 Nxd4 13. Bxd4 b5 14. g5 Nd7 15. Bd3 b4 16. Nd5 exd5 17. exd5 f5 18. Rde1 Rf7 19. h4 Bb7 20. Bxf5 Rxf5 21. Rxe7 Ne5 22. Qe4 Qf8 23. fxe5 Rf4 24. Qe3 Rf3 25. Qe2 Qxe7 26. Qxf3 dxe5 27. Re1 Rd8 28. Rxe5 Qd6 29. Qf4 Rf8 30. Qe4 b3 31. axb3 Rf1+ 32. Kd2 Qb4+ 33. c3 Qd6 34. Bc5 Qxc5 35. Re8+ Rf8 36. Qe6+ Kh8 37. Qf7 1-0"
  },
  {
    "id": "polugaevsky-nezhmetdinov",
    "title": "Nezhmetdinov's queen sacrifice",
    "stars": [
      "Nezhmetdinov"
    ],
    "story": "Nezhmetdinov never became a grandmaster, but every grandmaster feared him. Here he gives his queen and hunts the white king into the middle of the board.",
    "white": "Lev Polugaevsky",
    "black": "Rashid Nezhmetdinov",
    "event": "RSFSR Championship, Sochi",
    "year": 1958,
    "result": "0-1",
    "keys": [
      {
        "at": "24...Rxf4",
        "moves": 2,
        "note": "Nezhmetdinov lets his queen go and keeps checking. The white king can't escape the net."
      },
      {
        "at": "27...c5+",
        "moves": 1,
        "note": "A pawn check that pulls the king further up the board."
      },
      {
        "at": "30...d5+",
        "moves": 2,
        "note": "More checks: the king is driven towards the queenside."
      },
      {
        "at": "32...Rb8+",
        "moves": 2,
        "note": "The rook joins in. The king is trapped on the edge."
      }
    ],
    "moves": "1. d4 Nf6 2. c4 d6 3. Nc3 e5 4. e4 exd4 5. Qxd4 Nc6 6. Qd2 g6 7. b3 Bg7 8. Bb2 O-O 9. Bd3 Ng4 10. Nge2 Qh4 11. Ng3 Nge5 12. O-O f5 13. f3 Bh6 14. Qd1 f4 15. Nge2 g5 16. Nd5 g4 17. g3 fxg3 18. hxg3 Qh3 19. f4 Be6 20. Bc2 Rf7 21. Kf2 Qh2+ 22. Ke3 Bxd5 23. cxd5 Nb4 24. Rh1 Rxf4 25. Rxh2 Rf3+ 26. Kd4 Bg7 27. a4 c5+ 28. dxc6 bxc6 29. Bd3 Nexd3+ 30. Kc4 d5+ 31. exd5 cxd5+ 32. Kb5 Rb8+ 33. Ka5 Nc6+ 0-1"
  },
  {
    "id": "nezhmetdinov-chernikov",
    "title": "The queen for two pieces",
    "stars": [
      "Nezhmetdinov"
    ],
    "story": "Nezhmetdinov gives his queen for two minor pieces on move 12, and still wins by attack twenty moves later.",
    "white": "Rashid Nezhmetdinov",
    "black": "Oleg Chernikov",
    "event": "Rostov-on-Don",
    "year": 1962,
    "result": "1-0",
    "keys": [
      {
        "at": "12.Qxf6",
        "moves": 1,
        "note": "Nezhmetdinov takes the bishop with his queen. After the knight check, he has two pieces for his queen and Black's king has lost its best defender."
      },
      {
        "at": "21.Nxf6",
        "moves": 1,
        "note": "The knight lands on f6, right next to the black king."
      },
      {
        "at": "28.Bxf7+",
        "moves": 3,
        "note": "Bishop check and rook check: the knight forks and wins Black's queen."
      }
    ],
    "moves": "1. e4 c5 2. Nf3 g6 3. d4 cxd4 4. Nxd4 Nc6 5. Be3 Nf6 6. Nc3 Bg7 7. Bc4 O-O 8. Bb3 Ng4 9. Qxg4 Nxd4 10. Qh4 Qa5 11. O-O Bf6 12. Qxf6 Ne2+ 13. Nxe2 exf6 14. Nc3 Re8 15. Nd5 Re6 16. Bd4 Kg7 17. Rad1 d6 18. Rd3 Bd7 19. Rf3 Bb5 20. Bc3 Qd8 21. Nxf6 Be2 22. Nxh7+ Kg8 23. Rh3 Re5 24. f4 Bxf1 25. Kxf1 Rc8 26. Bd4 b5 27. Ng5 Rc7 28. Bxf7+ Rxf7 29. Rh8+ Kxh8 30. Nxf7+ Kh7 31. Nxd8 Rxe4 32. Nc6 Rxf4+ 33. Ke2 1-0"
  },
  {
    "id": "karpov-korchnoi",
    "title": "Karpov's Dragon attack",
    "stars": [
      "Karpov"
    ],
    "story": "The classic attack on the Dragon, played in the 1974 Candidates final. Karpov opens the h-file and breaks through.",
    "white": "Anatoly Karpov",
    "black": "Viktor Korchnoi",
    "event": "Candidates Final, Moscow",
    "year": 1974,
    "result": "1-0",
    "keys": [
      {
        "at": "20.g5",
        "moves": 1,
        "note": "Karpov gives a pawn to drive the knight away from the defence."
      },
      {
        "at": "21.Rd5",
        "moves": 2,
        "note": "The rook offers itself so the knight can come to d5."
      },
      {
        "at": "26.Qxh7+",
        "moves": 2,
        "note": "The breakthrough: the queen goes into h7 and h8 with check."
      }
    ],
    "moves": "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7 7. f3 Nc6 8. Qd2 O-O 9. Bc4 Bd7 10. h4 Rc8 11. Bb3 Ne5 12. O-O-O Nc4 13. Bxc4 Rxc4 14. h5 Nxh5 15. g4 Nf6 16. Nde2 Qa5 17. Bh6 Bxh6 18. Qxh6 Rfc8 19. Rd3 R4c5 20. g5 Rxg5 21. Rd5 Rxd5 22. Nxd5 Re8 23. Nef4 Bc6 24. e5 Bxd5 25. exf6 exf6 26. Qxh7+ Kf8 27. Qh8+ 1-0"
  },
  {
    "id": "karpov-kasparov-16",
    "title": "The octopus knight",
    "stars": [
      "Kasparov",
      "Karpov"
    ],
    "story": "Game 16 of the 1985 world championship match, which Kasparov won to take the title. His knight on d3 paralyses White's whole army.",
    "white": "Anatoly Karpov",
    "black": "Garry Kasparov",
    "event": "World Championship, Moscow (game 16)",
    "year": 1985,
    "result": "0-1",
    "keys": [
      {
        "at": "16...Nd3",
        "moves": 1,
        "note": "The octopus knight lands on d3 and stays there for twenty moves."
      },
      {
        "at": "33...Ne4",
        "moves": 1,
        "note": "The second knight joins in."
      },
      {
        "at": "34...Nf2+",
        "moves": 2,
        "note": "A knight check that also hits the queen. After Rxf2, the bishop takes it."
      }
    ],
    "moves": "1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 Nc6 5. Nb5 d6 6. c4 Nf6 7. N1c3 a6 8. Na3 d5 9. cxd5 exd5 10. exd5 Nb4 11. Be2 Bc5 12. O-O O-O 13. Bf3 Bf5 14. Bg5 Re8 15. Qd2 b5 16. Rad1 Nd3 17. Nab1 h6 18. Bh4 b4 19. Na4 Bd6 20. Bg3 Rc8 21. b3 g5 22. Bxd6 Qxd6 23. g3 Nd7 24. Bg2 Qf6 25. a3 a5 26. axb4 axb4 27. Qa2 Bg6 28. d6 g4 29. Qd2 Kg7 30. f3 Qxd6 31. fxg4 Qd4+ 32. Kh1 Nf6 33. Rf4 Ne4 34. Qxd3 Nf2+ 35. Rxf2 Bxd3 36. Rfd2 Qe3 37. Rxd3 Rc1 38. Nb2 Qf2 39. Nd2 Rxd1+ 40. Nxd1 Re1+ 0-1"
  },
  {
    "id": "kasparov-topalov",
    "title": "Kasparov's Immortal",
    "stars": [
      "Kasparov"
    ],
    "story": "Kasparov's rook sacrifice on d4 starts a king hunt that runs across the whole board.",
    "white": "Garry Kasparov",
    "black": "Veselin Topalov",
    "event": "Wijk aan Zee",
    "year": 1999,
    "result": "1-0",
    "keys": [
      {
        "at": "24.Rxd4",
        "moves": 1,
        "note": "The famous rook sacrifice. The black king is dragged out into the open."
      },
      {
        "at": "37.Rd7",
        "moves": 1,
        "note": "A rook offer that drags Black's rook away from d2."
      }
    ],
    "moves": "1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0"
  },
  {
    "id": "reti",
    "title": "Réti's queen sacrifice",
    "stars": [
      "Others"
    ],
    "story": "A short, sharp game: a queen sacrifice, a double check, and mate.",
    "white": "Richard Réti",
    "black": "Savielly Tartakower",
    "event": "Vienna",
    "year": 1910,
    "result": "1-0",
    "keys": [
      {
        "at": "9.Qd8+",
        "moves": 3,
        "note": "The queen sacrifice drags the king to d8, then a double check leaves it no escape."
      }
    ],
    "moves": "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 5. Qd3 e5 6. dxe5 Qa5+ 7. Bd2 Qxe5 8. O-O-O Nxe4 9. Qd8+ Kxd8 10. Bg5+ Kc7 11. Bd8# 1-0"
  },
  {
    "id": "lasker-hunt",
    "title": "The king hunt",
    "stars": [
      "Others"
    ],
    "story": "Edward Lasker sacrifices his queen and chases the black king from g8 all the way to g1.",
    "white": "Edward Lasker",
    "black": "George Thomas",
    "event": "London",
    "year": 1912,
    "result": "1-0",
    "keys": [
      {
        "at": "11.Qxh7+",
        "moves": 1,
        "note": "The queen sacrifice that starts the hunt: the king has to take."
      },
      {
        "at": "14.h4+",
        "moves": 5,
        "note": "Keep checking. The king walks all the way down the board to its death."
      }
    ],
    "moves": "1. d4 e6 2. Nf3 f5 3. Nc3 Nf6 4. Bg5 Be7 5. Bxf6 Bxf6 6. e4 fxe4 7. Nxe4 b6 8. Ne5 O-O 9. Bd3 Bb7 10. Qh5 Qe7 11. Qxh7+ Kxh7 12. Nxf6+ Kh6 13. Neg4+ Kg5 14. h4+ Kf4 15. g3+ Kf3 16. Be2+ Kg2 17. Rh2+ Kg1 18. Kd2# 1-0"
  },
  {
    "id": "gold-coins",
    "title": "The gold coins game",
    "stars": [
      "Others"
    ],
    "story": "Legend has it that spectators showered the board with gold coins after Marshall's last move.",
    "white": "Stefan Levitsky",
    "black": "Frank Marshall",
    "event": "Breslau",
    "year": 1912,
    "result": "0-1",
    "keys": [
      {
        "at": "23...Qg3",
        "moves": 1,
        "note": "The queen goes where three white pieces can take it, and every capture loses."
      }
    ],
    "moves": "1. d4 e6 2. e4 d5 3. Nc3 c5 4. Nf3 Nc6 5. exd5 exd5 6. Be2 Nf6 7. O-O Be7 8. Bg5 O-O 9. dxc5 Be6 10. Nd4 Bxc5 11. Nxe6 fxe6 12. Bg4 Qd6 13. Bh3 Rae8 14. Qd2 Bb4 15. Bxf6 Rxf6 16. Rad1 Qc5 17. Qe2 Bxc3 18. bxc3 Qxc3 19. Rxd5 Nd4 20. Qh5 Ref8 21. Re5 Rh6 22. Qg5 Rxh3 23. Rc5 Qg3 0-1"
  },
  {
    "id": "rubinstein",
    "title": "Rubinstein's Immortal",
    "stars": [
      "Others"
    ],
    "story": "Rubinstein sacrifices a rook and his queen in a combination that ends in unstoppable mate.",
    "white": "Georg Rotlewi",
    "black": "Akiba Rubinstein",
    "event": "Lodz",
    "year": 1907,
    "result": "0-1",
    "keys": [
      {
        "at": "22...Rxc3",
        "moves": 4,
        "note": "The rook takes on c3 and leaves the queen to be taken. Then the other rook and the bishops finish it."
      }
    ],
    "moves": "1. d4 d5 2. Nf3 e6 3. e3 c5 4. c4 Nc6 5. Nc3 Nf6 6. dxc5 Bxc5 7. a3 a6 8. b4 Bd6 9. Bb2 O-O 10. Qd2 Qe7 11. Bd3 dxc4 12. Bxc4 b5 13. Bd3 Rd8 14. Qe2 Bb7 15. O-O Ne5 16. Nxe5 Bxe5 17. f4 Bc7 18. e4 Rac8 19. e5 Bb6+ 20. Kh1 Ng4 21. Be4 Qh4 22. g3 Rxc3 23. gxh4 Rd2 24. Qxd2 Bxe4+ 25. Qg2 Rh3 0-1"
  },
  {
    "id": "short-timman",
    "title": "The king walk",
    "stars": [
      "Others"
    ],
    "story": "With queens on the board, Short marches his king up the board to help mate.",
    "white": "Nigel Short",
    "black": "Jan Timman",
    "event": "Tilburg",
    "year": 1991,
    "result": "1-0",
    "keys": [
      {
        "at": "31.Kh2",
        "moves": 1,
        "note": "The king walk begins: the white king heads for the dark squares around the black king."
      },
      {
        "at": "34.Kg5",
        "moves": 1,
        "note": "The last step. The king is coming to h6 and Black can't stop the mate."
      }
    ],
    "moves": "1. e4 Nf6 2. e5 Nd5 3. d4 d6 4. Nf3 g6 5. Bc4 Nb6 6. Bb3 Bg7 7. Qe2 Nc6 8. O-O O-O 9. h3 a5 10. a4 dxe5 11. dxe5 Nd4 12. Nxd4 Qxd4 13. Re1 e6 14. Nd2 Nd5 15. Nf3 Qc5 16. Qe4 Qb4 17. Bc4 Nb6 18. b3 Nxc4 19. bxc4 Re8 20. Rd1 Qc5 21. Qh4 b6 22. Be3 Qc6 23. Bh6 Bh8 24. Rd8 Bb7 25. Rad1 Bg7 26. R8d7 Rf8 27. Bxg7 Kxg7 28. R1d4 Rae8 29. Qf6+ Kg8 30. h4 h5 31. Kh2 Rc8 32. Kg3 Rce8 33. Kf4 Bc8 34. Kg5 1-0"
  },
  {
    "id": "adams-torre",
    "title": "The queen dance",
    "stars": [
      "Others"
    ],
    "story": "White's queen keeps offering itself because Black's queen has to guard e8. Some historians think it was composed, but the back-rank idea is real.",
    "white": "Edwin Adams",
    "black": "Carlos Torre",
    "event": "New Orleans",
    "year": 1920,
    "result": "1-0",
    "keys": [
      {
        "at": "18.Qg4",
        "moves": 3,
        "note": "The queen offers itself again and again: Black's queen can never leave e8 alone."
      },
      {
        "at": "22.Re4",
        "moves": 2,
        "note": "The last offer. Black's queen can't keep guarding everything."
      }
    ],
    "moves": "1. e4 e5 2. Nf3 d6 3. d4 exd4 4. Qxd4 Nc6 5. Bb5 Bd7 6. Bxc6 Bxc6 7. Nc3 Nf6 8. O-O Be7 9. Nd5 Bxd5 10. exd5 O-O 11. Bg5 c6 12. c4 cxd5 13. cxd5 Re8 14. Rfe1 a5 15. Re2 Rc8 16. Rae1 Qd7 17. Bxf6 Bxf6 18. Qg4 Qb5 19. Qc4 Qd7 20. Qc7 Qb5 21. a4 Qxa4 22. Re4 Qb5 23. Qxb7 1-0"
  }
];

export function classicPgn(g) {
  return `[Event "${g.event}"]\n[Date "${g.year}.??.??"]\n[White "${g.white}"]\n[Black "${g.black}"]\n[Result "${g.result}"]\n\n${g.moves}`;
}

// Strong players whose public games can be downloaded. Suggestions only: any username works.
export const TOP_PLAYERS = [
  { site: 'chesscom', user: 'MagnusCarlsen', name: 'Magnus Carlsen' },
  { site: 'chesscom', user: 'Hikaru', name: 'Hikaru Nakamura' },
  { site: 'chesscom', user: 'FabianoCaruana', name: 'Fabiano Caruana' },
  { site: 'lichess', user: 'DrNykterstein', name: 'Magnus Carlsen (Lichess)' },
  { site: 'lichess', user: 'penguingim1', name: 'Andrew Tang (Lichess)' },
];
