// Positive direct free-kick goal counts, by PL season, verified against the
// three StatMuse season-specific leaderboards on 2026-12-24. Current season
// is partial. The leaderboards supply goals, NOT free-kick attempt counts.
// Match players by unique full name so transfers do not duplicate the record.
const RECENT_FREE_KICKS={
  asOf:'2026-12-24',
  seasons:['2024/25','2025/26','2026/27'],
  source:'https://www.statmuse.com/fc/ask/most-free-kick-goals-in-the-premier-league-last-three-seasons',
  sources:[
    'https://www.statmuse.com/fc/ask?q=most+freekick+goals+in+the+premier+league+2024%2F2025+season',
    'https://www.statmuse.com/fc/ask?q=most+free+kick+goals+2025-2026+premier+league',
    'https://www.statmuse.com/fc/ask/most-free-kick-goals-premier-league-this-season'
  ],
  goals:{
    'Dominik Szoboszlai':[0,4,1],
    'Anton Stach':[0,3,1],
    'Bruno Fernandes':[2,1,0],
    'Enzo Fernández':[0,1,1],
    'Reece James':[1,1,0],
    'Danny Welbeck':[1,1,0],
    'Cole Palmer':[1,0,0],
    'Harry Wilson':[0,1,0],
    'Harvey Barnes':[0,0,1],
    'Jordan Henderson':[0,0,1],
    'Oliver McBurnie':[0,0,1],
    'Nilson Angulo':[0,0,1],
    'Emiliano Buendía':[0,1,0],
    'James Maddison':[1,0,0],
    'Ben Chilwell':[1,0,0],
    'Enes Ünal':[1,0,0],
    'Ashley Young':[1,0,0],
    'Morgan Gibbs-White':[0,1,0],
    'Morgan Rogers':[0,1,0],
    'Pedro Neto':[0,1,0],
    'Marcus Tavernier':[0,1,0],
    'Antoine Semenyo':[0,1,0],
    'Emerson Palmieri':[1,0,0],
    'Kevin De Bruyne':[1,0,0],
    'Pervis Estupiñán':[1,0,0],
    'Pablo Sarabia':[1,0,0]
  }
};
