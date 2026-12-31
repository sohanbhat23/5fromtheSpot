// Venue references: Premier League 2026/27 stadium guide and Football Ground Guide photo galleries.
// [stadium, primary, secondary, stand geometry, seat tiers]
const STADIUMS={
'Arsenal':['Emirates Stadium','#d71920','#ffffff','bowl',3],
'Aston Villa':['Villa Park','#7b183a','#95bfe5','brick',2],
'AFC Bournemouth':['Vitality Stadium','#d71920','#101014','compact',1],
'Brentford':['Gtech Community Stadium','#e21a23','#ffffff','compact',1],
'Brighton & Hove Albion':['American Express Stadium','#0057b8','#ffffff','arch',2],
'Chelsea':['Stamford Bridge','#003399','#ffffff','box',2],
'Coventry City':['Coventry Building Society Arena','#72c6e8','#ffffff','bowl',2],
'Crystal Palace':['Selhurst Park','#1b458f','#c41230','brick',1],
'Everton':['Hill Dickinson Stadium','#003399','#ffffff','arch',3],
'Fulham':['Craven Cottage','#ffffff','#1a1a1a','brick',1],
'Hull City':['MKM Stadium','#f5a800','#161616','bowl',2],
'Ipswich Town':['Portman Road','#215ba7','#ffffff','brick',2],
'Leeds United':['Elland Road','#ffffff','#eac72e','box',2],
'Liverpool':['Anfield','#c8102e','#ffffff','brick',3],
'Manchester City':['Etihad Stadium','#6cabdd','#ffffff','arch',3],
'Manchester United':['Old Trafford','#da291c','#ffffff','box',3],
'Newcastle United':["St James’ Park",'#161616','#ffffff','asymmetric',3],
'Nottingham Forest':['City Ground','#dd0000','#ffffff','brick',2],
'Sunderland':['Stadium of Light','#eb172b','#ffffff','box',2],
'Tottenham Hotspur':['Tottenham Hotspur Stadium','#132257','#ffffff','bowl',3]
};
const STADIUM_SOURCE='https://footballgroundguide.com/leagues/england/premier-league.html';
const STADIUM_PHOTOS={"Arsenal":"https://footballgroundguide.com/leagues/england/premier-league/emirates-stadium-arsenal.html","Aston Villa":"https://footballgroundguide.com/leagues/england/premier-league/villa-park-aston-villa.html","AFC Bournemouth":"https://footballgroundguide.com/leagues/england/championship/dean-court-vitality-stadium-bournemouth.html","Brentford":"https://footballgroundguide.com/leagues/england/championship/lionel-road-brentford.html","Brighton & Hove Albion":"https://footballgroundguide.com/leagues/england/premier-league/amex-stadium-brighton-and-hove-albion.html","Chelsea":"https://footballgroundguide.com/leagues/england/premier-league/stamford-bridge-chelsea.html","Coventry City":"https://footballgroundguide.com/leagues/england/championship/coventry-city.html","Crystal Palace":"https://footballgroundguide.com/leagues/england/premier-league/selhurst-park-crystal-palace.html","Everton":"https://footballgroundguide.com/leagues/england/premier-league/hill-dickinson-everton.html","Fulham":"https://footballgroundguide.com/leagues/england/premier-league/craven-cottage-fulham.html","Hull City":"https://footballgroundguide.com/leagues/england/league-one/kc-stadium-hull-city.html","Ipswich Town":"https://footballgroundguide.com/leagues/england/league-one/portman-road-ipswich-town.html","Leeds United":"https://footballgroundguide.com/leagues/england/premier-league/elland-road-leeds-united.html","Liverpool":"https://footballgroundguide.com/leagues/england/premier-league/anfield-liverpool.html","Manchester City":"https://footballgroundguide.com/leagues/england/premier-league/etihad-stadium-manchester-city.html","Manchester United":"https://footballgroundguide.com/leagues/england/premier-league/old-trafford-manchester-united.html","Newcastle United":"https://footballgroundguide.com/leagues/england/premier-league/st-james-park-newcastle-united.html","Nottingham Forest":"https://footballgroundguide.com/leagues/england/championship/city-ground-nottingham-forest.html","Sunderland":"https://footballgroundguide.com/leagues/england/league-one/stadium-of-light-sunderland.html","Tottenham Hotspur":"https://footballgroundguide.com/leagues/england/premier-league/tottenham-hotspur-stadium.html"};
