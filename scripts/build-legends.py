"""Summarize uniquely matched historical Understat shot rows for the Legends roster.
Career FK goals from Opta's published top scorers list are separate from sampled attempts.
"""
import csv,json,glob,math,sys,collections
from pathlib import Path
# name, club, role, positions, shirt, foot, verified career PL FK goals (null = unavailable)
roster=[
('Alan Shearer','Newcastle United','FWD','ST',9,'right',7),
('Thierry Henry','Arsenal','FWD','ST,LW',14,'right',12),
('Eric Cantona','Manchester United','FWD','CF,ST',7,'right',None),
('Wayne Rooney','Manchester United','FWD','ST,CF,CAM',10,'right',7),
('Sergio Agüero','Manchester City','FWD','ST',10,'right',None),
('Didier Drogba','Chelsea','FWD','ST',11,'right',7),
('Ian Wright','Arsenal','FWD','ST',8,'right',None),
('Andrew Cole','Manchester United','FWD','ST',9,'right',None),
('Steven Gerrard','Liverpool','MID','CM,CAM,CDM',8,'right',7),
('Frank Lampard','Chelsea','MID','CM,CAM',8,'right',9),
('Paul Scholes','Manchester United','MID','CM,CAM',18,'right',None),
('Roy Keane','Manchester United','MID','CDM,CM',16,'right',None),
('Patrick Vieira','Arsenal','MID','CM,CDM',4,'right',None),
('Dennis Bergkamp','Arsenal','FWD','CF,CAM',10,'right',None),
('David Beckham','Manchester United','MID','RM,CM',7,'right',18),
('Eden Hazard','Chelsea','MID','LW,CAM',10,'right',None),
('Cesc Fàbregas','Arsenal','MID','CM,CAM',4,'right',None),
('John Terry','Chelsea','DEF','CB',26,'right',None),
('Rio Ferdinand','Manchester United','DEF','CB',5,'right',None),
('Vincent Kompany','Manchester City','DEF','CB',4,'right',None),
('Ashley Cole','Chelsea','DEF','LB',3,'left',None),
('Tony Adams','Arsenal','DEF','CB',6,'right',None),
('Gary Neville','Manchester United','DEF','RB',2,'right',None),
('Sol Campbell','Arsenal','DEF','CB',23,'right',None),
('Peter Schmeichel','Manchester United','GK','GK',1,'right',None),
('Petr Čech','Chelsea','GK','GK',1,'left',None),
('Ryan Giggs','Manchester United','MID','LM,LW,CM',11,'left',7),
('Mohamed Salah','Liverpool','FWD','RW,ST',11,'left',None),
('Cristiano Ronaldo','Manchester United','FWD','LW,ST,RW',7,'right',12),
('Kevin De Bruyne','Manchester City','MID','CAM,CM',17,'right',None),
('Harry Kane','Tottenham Hotspur','FWD','ST,CF',10,'right',None),
("N'Golo Kanté",'Chelsea','MID','CDM,CM',7,'right',None),
('Jamie Vardy','Leicester City','FWD','ST',9,'right',None),
('David Silva','Manchester City','MID','CAM,CM',21,'left',None),
('Yaya Touré','Manchester City','MID','CM,CDM',42,'right',None),
('Nemanja Vidić','Manchester United','DEF','CB',15,'right',None),
]
# Official Premier League profiles / career features; these are contextual, not conversion denominators.
career_context={
'Dennis Bergkamp':[315,87,'https://www.premierleague.com/en/players/1608/dennis-bergkamp/stats'],
'David Beckham':[265,None,'https://theanalyst.com/articles/most-free-kick-goals-premier-league'],
'Petr Čech':[443,None,'https://www.premierleague.com/en/events/hall-of-fame/inductees/petr-cech'],
'Cristiano Ronaldo':[236,103,'https://www.premierleague.com/en/news/2915108'],

'Alan Shearer':[None,260,'https://www.premierleague.com/en/news/4282776'],
'Thierry Henry':[None,175,'https://www.premierleague.com/en/news/694184'],
'Eric Cantona':[156,70,'https://www.premierleague.com/en/news/2140246'],
'Wayne Rooney':[None,208,'https://www.premierleague.com/en/news/4372523/does-son-depart-with-best-ever-premier-league-goal-catalogue'],
'Sergio Agüero':[275,184,'https://www.premierleague.com/en/news/4282776'],
'Didier Drogba':[254,104,'https://www.premierleague.com/en/news/916862'],
'Ian Wright':[213,113,'https://www.premierleague.com/en/news/1653029'],
'Andrew Cole':[414,187,'https://www.premierleague.com/en/players/1820/andrew-cole/stats'],
'Steven Gerrard':[504,120,'https://www.premierleague.com/en/news/2147433'],
'Frank Lampard':[609,177,'https://www.premierleague.com/en/news/322693'],
'Paul Scholes':[499,107,'https://www.premierleague.com/en/events/hall-of-fame/inductees/paul-scholes'],
'Roy Keane':[366,39,'https://www.premierleague.com/en/players/361/roy-keane/stats'],
'Patrick Vieira':[307,31,'https://www.premierleague.com/en/news/1653674'],
'Eden Hazard':[245,85,'https://www.premierleague.com/en/news/3733199'],
'Cesc Fàbregas':[350,50,'https://www.premierleague.com/en/news/3563755'],
'John Terry':[492,41,'https://www.premierleague.com/en/news/1653693'],
'Rio Ferdinand':[504,11,'https://www.premierleague.com/en/news/3250261'],
'Vincent Kompany':[265,18,'https://www.premierleague.com/en/news/1754607'],
'Ashley Cole':[385,15,'https://www.premierleague.com/en/news/3936970'],
'Tony Adams':[255,12,'https://www.premierleague.com/en/news/3251327'],
'Gary Neville':[400,5,'https://www.premierleague.com/en/events/hall-of-fame/inductees/gary-neville'],
'Sol Campbell':[503,None,'https://www.premierleague.com/en/news/4777712/hall-of-fame-sc'],
'Ryan Giggs':[632,109,'https://www.premierleague.com/es/news/4282776/is-salah-the-greatest-player-in-the-premier-league-has-ever-seen'],
'Kevin De Bruyne':[288,72,'https://www.premierleague.com/en/news/4611391/rank-the-best-premier-league-attacking-midfielders-of-all-time'],
'Harry Kane':[320,213,'https://www.premierleague.com/en/news/3628922'],
'David Silva':[309,60,'https://www.premierleague.com/en/news/3934304'],
'Yaya Touré':[230,62,'https://www.premierleague.com/ar/news/2298315/black-history-month-heroes-yaya-toure'],
'Nemanja Vidić':[211,15,'https://www.premierleague.com/en/events/hall-of-fame/nominees/nemanja-vidic'],
}
records={r[0]:dict(ids=set(),seasons=set(),n=0,g=0,fk=0,fg=0,plfk=0,plfg=0,xg=0,pk=0,pg=0,lg=0,ln=0,foot=collections.Counter()) for r in roster}
for file in glob.glob(str(Path(sys.argv[1])/'*.csv')):
 for s in csv.DictReader(open(file)):
  if s['player'] not in records:continue
  d=records[s['player']];d['ids'].add(s['player_id']);d['seasons'].add(s['season']);goal=s['result']=='Goal';d['n']+=1;d['g']+=goal;d['foot'][s['shot_type']]+=1
  if s['situation']=='DirectFreekick':
   d['fk']+=1;d['fg']+=goal;d['xg']+=float(s['understat_xg'])
   if s['competition']=='epl':d['plfk']+=1;d['plfg']+=goal
  elif s['situation']=='Penalty':d['pk']+=1;d['pg']+=goal
  elif s['shot_type'] in ('LeftFoot','RightFoot') and math.hypot((1-float(s['x']))*105,(float(s['y'])-.5)*68)>=18:d['ln']+=1;d['lg']+=goal
out=[]
for name,club,role,positions,number,foot,career in roster:
 d=records[name];assert len(d['ids'])<=1
 d['ids']=list(d['ids']);d['seasons']=sorted(d['seasons']);d['xg']=round(d['xg'],3)
 out.append(dict(id='legend|'+name,name=name,club=club,role=role,positions=positions.split(','),number=number,foot=foot,careerFK=career,careerContext=career_context.get(name),knownFKMin=4 if name=='Yaya Touré' else None,knownFKSource='https://www.premierleague.com/ar/news/2298315/black-history-month-heroes-yaya-toure' if name=='Yaya Touré' else None,legend=True,record=d))
Path('web/legends.js').write_text('const LEGENDS='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n')
print([(p['name'],p['record']['fk'],p['record']['fg']) for p in out])
