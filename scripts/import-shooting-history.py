"""Build from user-supplied FBref text exports, not a live scrape."""
import csv,json,re,sys,unicodedata
from pathlib import Path
from collections import defaultdict,Counter
root=Path(sys.argv[1])
files={2026:'Pasted text(3).txt',2025:'Pasted text (3)(1).txt',2024:'Pasted text (2)(1).txt',2023:'Pasted text (4).txt',2022:'Pasted text (5).txt',2021:'Pasted text (6).txt'}
def norm(s):return ''.join(c for c in unicodedata.normalize('NFKD',s.lower()) if c.isascii() and c.isalnum())
def tokens(s):return set(norm(t) for t in s.split())
def parse(f,year):
 rows=[]; clubs=[]
 for r in csv.reader((root/f).read_text(encoding='utf-8-sig').splitlines(),delimiter='\t'):
  if len(r)>=19 and r[0].isdigit() and r[18]=='Matches':rows.append(r[:19])
  if len(r)==13 and r[1].isdigit() and r[2]==('16.0' if year==2026 else '38.0'):clubs.append(r)
 assert len(clubs)==20 and len(rows)>400,(f,len(clubs),len(rows))
 return rows,clubs
allraw={y:parse(f,y) for y,f in files.items()}
assert allraw[2025]==parse('Pasted text(4).txt',2025),'duplicate source differs'
def readjs(file,prefix):return json.loads(Path(file).read_text().split(prefix,1)[1].strip().rstrip(';'))
roster=json.JSONDecoder().raw_decode(Path('web/roster.js').read_text().split('const SQUADS=',1)[1])[0]
current=readjs('web/shooting-data.js','const SHOOTING_DATA=')['players']
club_alias={'Tottenham Hotspur':'Tottenham','Nottingham Forest':'Nott\'ham Forest','Manchester United':'Manchester Utd','Newcastle United':'Newcastle Utd','Brighton & Hove Albion':'Brighton','AFC Bournemouth':'Bournemouth','Leeds United':'Leeds United'}
def clubmatch(a,b):return norm(a)==norm(b) or norm(club_alias.get(a,a))==norm(b) or (norm(a).replace('united','utd')==norm(b).replace('united','utd')) or (a=='Nottingham Forest' and b.startswith('Nott'))
byyear={}; league=[]
for y,(rows,clubs) in allraw.items():
 groups=defaultdict(list)
 for r in rows:groups[(norm(r[1]),r[6])].append(r)
 byyear[y]=groups
 s={'year':y,'season':f'{y}/{str(y+1)[2:]}','matches':16 if y==2026 else 38,'rows':len(rows),'sh':sum(int(r[4]) for r in clubs),'sot':sum(int(r[5]) for r in clubs),'goals':sum(int(r[3]) for r in clubs),'pk':sum(int(r[11]) for r in clubs)}
 assert 0<s['goals']-s['pk']<=s['sot']<=s['sh'],s
 league.append(s)
def matching(y,name,club=None):
 matches=[]
 for k,rr in byyear[y].items():
  for r in rr:
   if club and not clubmatch(club,r[4]):continue
   if norm(name)==k[0]:matches.append((0,k));break
   if len(tokens(name))>1 and (tokens(name)<=tokens(r[1]) or tokens(r[1])<=tokens(name)) and len(tokens(r[1]))>1:matches.append((1,k));break
 if not matches:return None
 m=min(x[0] for x in matches); ks={k for i,k in matches if i==m}
 return next(iter(ks)) if len(ks)==1 else None
def aggregate(rr,y):
 assert len({norm(r[4]) for r in rr})==len(rr)
 out={'year':y,'clubs':[r[4] for r in rr],'n90':round(sum(float(r[7]) for r in rr),1)}
 for k,idx in [('goals',8),('sh',9),('sot',10),('pk',16),('pkatt',17)]:out[k]=sum(int(r[idx] or 0) for r in rr)
 assert 0<=out['sot']<=out['sh'] and 0<=out['pk']<=out['pkatt']
 return out
entries={}; claimed=defaultdict(list)
for club,players in roster.items():
 for p in players:
  id=club+'|'+p['name']; name=p['name']
  # Existing current match is a verified name + club anchor.
  d=current.get(id); anchor=matching(2026,d['name'],d['club']) if d else matching(2026,name,club)
  method='current name and club'
  if not anchor:
   # Exact full name across all supplied seasons, unique birth year. No fuzzy cross-club guesses.
   keys={k for groups in byyear.values() for k in groups if k[0]==norm(name)}
   if len(keys)==1 and (len(tokens(name))>1 or any(matching(y,name,club) for y in byyear)):anchor=next(iter(keys));method='unique historical name and birth year'
  if not anchor:continue
  seasons=[]
  for y,groups in byyear.items():
   if anchor in groups:seasons.append(aggregate(groups[anchor],y))
  if not seasons:continue
  entries[id]={'match':method,'seasons':seasons};claimed[anchor].append(id)
for ids in claimed.values():
 if len(ids)>1:
  for id in ids:entries.pop(id,None)
for s in league:s['matched']=sum(any(r['year']==s['year'] for r in e['seasons']) for e in entries.values())
out={'date':'2026-12-23','seasons':league,'matched':len(entries),'historicalMatched':sum(any(r['year']<2026 for r in e['seasons']) for e in entries.values()),'players':entries}
Path('web/shooting-history.js').write_text('// FBref supplied 2021/22–2026/27 snapshots. Duplicate 2025/26 export verified identical and excluded.\nconst SHOOTING_HISTORY='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n')
print(json.dumps({k:v for k,v in out.items() if k!='players'},indent=2))
for name in ['Virgil van Dijk','Bruno Fernandes','Erling Haaland','Bryan Mbeumo']:
 print(name,[(id,e) for id,e in entries.items() if id.endswith('|'+name)])
