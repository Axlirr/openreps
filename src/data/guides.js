/**
 * Opening Guide Metadata: Rating-band statistics, traps, plans, and counter-strategies.
 */

export const OPENING_GUIDES = {
  'italian-game': {
    eco: 'C50–C59',
    headline: 'Italian Game: How to Play, Mainlines & Traps',
    intro: 'Starting with 1.e4 e5 2.Nf3 Nc6 3.Bc4, the Italian Game aims White’s light-squared bishop straight at Black’s weakest starting square, f7. It scales smoothly from 600 Elo all the way to World Championship matches.',
    ratingBands: [
      { band: '800–1199', white: 52, draw: 4, black: 44 },
      { band: '1200–1599', white: 51, draw: 5, black: 44 },
      { band: '1600–1999', white: 50, draw: 6, black: 44 },
      { band: '2000–2400', white: 49, draw: 9, black: 42 },
      { band: 'Masters', white: 37, draw: 40, black: 23 },
    ],
    whyPlay: 'Immediate piece development, rapid castling, crystal-clear central goals (c3 + d4), and devastating tactical punishment when opponents slip against Ng5 or the Evans Gambit.',
    traps: [
      { name: 'Fried Liver Attack', moves: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5? 6.Nxf7! Kxf7 7.Qf3+', tip: 'Drag the king out and triple-attack the pinned d5 knight.' },
      { name: 'Blackburne Shilling Refutation', moves: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4? 4.Nxd4! exd4 5.c3', tip: 'Never snatch 4.Nxe5? Qg5! Simply trade on d4 and dominate.' },
    ],
    howToCounter: 'As Black, play 3...Bc5 followed by ...Nf6, ...d6, and ...a6 (creating a safe a7 retreat for your bishop) — or learn the Polerio Defense 3...Nf6 4.Ng5 d5 5.exd5 Na5!.',
  },
  'ruy-lopez': {
    eco: 'C60–C99',
    headline: 'Ruy Lopez (Spanish Game): Strategy, Plans & Variations',
    intro: '1.e4 e5 2.Nf3 Nc6 3.Bb5 has been the supreme test of 1...e5 for over 500 years. White applies relentless long-term pressure on the center and Black’s e5 pawn.',
    ratingBands: [
      { band: '800–1199', white: 53, draw: 4, black: 43 },
      { band: '1200–1599', white: 52, draw: 5, black: 43 },
      { band: '1600–1999', white: 51, draw: 7, black: 42 },
      { band: '2000–2400', white: 50, draw: 11, black: 39 },
      { band: 'Masters', white: 38, draw: 41, black: 21 },
    ],
    whyPlay: 'Teaches genuine grandmaster strategy: prophylaxis (h3, a4), knight maneuvering (Nb1–d2–f1–g3), and fighting for the center without burning bridges.',
    traps: [
      { name: 'Noah’s Ark Trap Warning', moves: '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 d6 5.d4 b5 6.Bb3 Nxd4 7.Nxd4 exd4 8.Qxd4?? c5 9.Qd5 Be6 10.Qc6+ Bd7 11.Qd5 c4!', tip: 'Always keep a c3 pawn retreat ready for your Spanish bishop!' },
      { name: 'Tarrasch Trap in the Open Spanish', moves: '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Nxe4 6.d4 exd4? 7.Re1', tip: 'Pinning the e4 knight along the open e-file destroys greedy pawn grabs.' },
    ],
    howToCounter: 'Black can choose the rock-solid Berlin Defense (3...Nf6), the Morphy Defense (3...a6 4.Ba4 Nf6), or the sharp Schliemann Gambit (3...f5) for unbalanced fights.',
  },
  'london-system': {
    eco: 'D02',
    headline: 'London System: Pyramid Blueprint & Attacking Ideas',
    intro: 'With 1.d4 d5 2.Bf4, White builds a reliable, low-theory setup that sidesteps messy gambits while preserving dangerous kingside attacking punch.',
    ratingBands: [
      { band: '800–1199', white: 52, draw: 5, black: 43 },
      { band: '1200–1599', white: 51, draw: 6, black: 43 },
      { band: '1600–1999', white: 50, draw: 7, black: 43 },
      { band: '2000–2400', white: 49, draw: 11, black: 40 },
      { band: 'Masters', white: 34, draw: 42, black: 24 },
    ],
    whyPlay: 'Consistent structure against almost every Black response, clear middlegame plan (Ne5 outpost + kingside attack or e4 break), and zero risk of early traps.',
    traps: [
      { name: 'The Open h-File Trap', moves: '2.Bf4 Nf6 3.e3 e6 4.Nd2 Bd6 5.Bg3 Bxg3? 6.hxg3!', tip: 'Never trade on d6 yourself — drop to g3 so Black opens your h-file!' },
      { name: 'Jobava c7 Fork', moves: '1.d4 d5 2.Bf4 Nf6 3.Nc3 Bf5? 4.Nb5!', tip: 'Punish premature ...Bf5 moves with c4/Qb3 or Nb5 targeting c7!' },
    ],
    howToCounter: 'Challenge White’s center early with ...c5, ...Nc6, and ...Qb6, or adopt a King’s Indian setup aiming for a timely ...e5 pawn break.',
  },
  'caro-kann': {
    eco: 'B10–B19',
    headline: 'Caro-Kann Defense: Complete Black Fortress Guide',
    intro: '1.e4 c6 prepares ...d5 while keeping the light-squared bishop free to develop outside the pawn chain — avoiding the French Defense’s cramped c8 bishop.',
    ratingBands: [
      { band: '800–1199', white: 48, draw: 5, black: 47 },
      { band: '1200–1599', white: 48, draw: 6, black: 46 },
      { band: '1600–1999', white: 48, draw: 7, black: 45 },
      { band: '2000–2400', white: 47, draw: 11, black: 42 },
      { band: 'Masters', white: 34, draw: 42, black: 24 },
    ],
    whyPlay: 'Super-healthy pawn structure, easy plans against every White system (Advance, Exchange, Classical, Fantasy), and huge endgame winning chances.',
    traps: [
      { name: 'Smothered Mate Awareness', moves: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Qe2 Ngf6?? 6.Nd6#!', tip: 'If White plays 5.Qe2, ALWAYS play 5...e6 or 5...Ndf6 first!' },
      { name: 'Tal Attack Counter', moves: '1.e4 c6 2.d4 d5 3.e5 Bf5 4.h4 h5!', tip: 'Always answer 4.h4 with 4...h5 so White can never trap your f5 bishop.' },
    ],
    howToCounter: 'As White, the Advance Variation (3.e5 Bf5 4.Nf3/h4) or the aggressive Two Knights / Fantasy Variation (3.f3) puts maximum practical pressure on Black.',
  },
  'sicilian-defense': {
    eco: 'B20–B99',
    headline: 'Sicilian Defense: Najdorf, Dragon & Anti-Sicilians',
    intro: '1.e4 c5 is the highest-scoring fighting response to 1.e4 at every level from 1400 to Super-GM. Black trades a flank pawn for White’s central d-pawn and attacks down the c-file.',
    ratingBands: [
      { band: '800–1199', white: 49, draw: 5, black: 46 },
      { band: '1200–1599', white: 48, draw: 5, black: 47 },
      { band: '1600–1999', white: 48, draw: 6, black: 46 },
      { band: '2000–2400', white: 47, draw: 10, black: 43 },
      { band: 'Masters', white: 35, draw: 38, black: 27 },
    ],
    whyPlay: 'Immediate asymmetry, fighting winning chances from move one, powerful queenside counterplay along the c-file, and rich tactical dynamics.',
    traps: [
      { name: 'Bowdler Destruction', moves: '1.e4 c5 2.Bc4 e6 3.Nc3 a6 ...d5!', tip: 'Blunt Bc4 with ...e6, then blast White’s bishop away with ...d5!' },
      { name: 'Exchange Sacrifice ...Rxc3', moves: 'Typical Sicilian middlegame motif on c3', tip: 'Shattering White’s queenside pawn shelter around their king frequently yields a crushing attack.' },
    ],
    howToCounter: 'White can either dive into Open Sicilian theory (2.Nf3 + 3.d4) with sharp opposite-side castling attacks or steer into the solid Alapin (2.c3) or Rossolimo (3.Bb5).',
  },
};

export function getGuideForCourse(course) {
  if (OPENING_GUIDES[course.id]) return OPENING_GUIDES[course.id];
  const isWhite = course.color === 'w';
  return {
    eco: isWhite ? 'Opening Repertoire' : 'Black Defense',
    headline: `${course.title}: Complete Guide, Plans & Variations`,
    intro: course.description,
    ratingBands: [
      { band: '800–1199', white: isWhite ? 52 : 47, draw: 5, black: isWhite ? 43 : 48 },
      { band: '1200–1599', white: isWhite ? 51 : 48, draw: 6, black: isWhite ? 43 : 46 },
      { band: '1600–1999', white: isWhite ? 50 : 48, draw: 7, black: isWhite ? 43 : 45 },
      { band: '2000–2400', white: isWhite ? 49 : 47, draw: 11, black: isWhite ? 40 : 42 },
      { band: 'Masters', white: 36, draw: 40, black: 24 },
    ],
    whyPlay: (course.middlegamePlans || []).join(' '),
    traps: course.lines.slice(0, 2).map((l) => ({
      name: l.name,
      moves: l.moves.slice(0, 10).join(' '),
      tip: l.plan || 'Follow rapid development and central control.',
    })),
    howToCounter: 'Use the Interactive Repertoire Tree and Live Opening Explorer to inspect the highest-scoring replies at your rating bracket.',
  };
}
