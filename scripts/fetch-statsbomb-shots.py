"""Fetch public StatsBomb shot event fields for reproducible research; raw data stays local.
Usage: python scripts/fetch-statsbomb-shots.py /tmp/statsbomb-shots
Selected modern men's international tournaments and the published 2023/24 Bundesliga subset.
"""
import json,sys,urllib.request,time,gzip,concurrent.futures,pathlib
base='https://raw.githubusercontent.com/hudl/open-data/master/data/'
out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
comps=[(43,3,'World Cup 2018'),(55,43,'Euro 2020'),(43,106,'World Cup 2022'),(1267,107,'AFCON 2023'),(55,282,'Euro 2024'),(223,282,'Copa America 2024'),(9,281,'Bundesliga 2023/24')]
def get(path):
 for i in range(3):
  try:
   req=urllib.request.Request(base+path,headers={'Accept-Encoding':'gzip','User-Agent':'FiveFromTheSpot research'})
   with urllib.request.urlopen(req,timeout=25) as f:
    data=f.read()
    if f.headers.get('Content-Encoding')=='gzip':data=gzip.decompress(data)
    return json.loads(data)
  except Exception as e:
   if i==2:raise
   time.sleep(.6*(i+1))
jobs=[]
for comp,season,label in comps:
 matches=get(f'matches/{comp}/{season}.json')
 print(label,len(matches),flush=True)
 for m in matches:jobs.append((m['match_id'],m['match_date'],label))
(out/'manifest.json').write_text(json.dumps(jobs))
def match(job):
 mid,date,label=job;file=out/f'{mid}.json'
 if file.exists():return 1
 try:
  events=get(f'events/{mid}.json')
  rows=[]
  for e in events:
   if e.get('type',{}).get('name')!='Shot':continue
   shot=e['shot'];typ=shot.get('type',{}).get('name')
   if typ not in ('Free Kick','Penalty'):continue
   rows.append({'id':e['id'],'match':mid,'date':date,'competition':label,'player':e['player']['name'],'pid':e['player']['id'],'location':e['location'],'type':typ,'outcome':shot.get('outcome',{}).get('name'),'end':shot.get('end_location'),'foot':shot.get('body_part',{}).get('name'),'frame':[{'loc':f.get('location'),'keeper':f.get('position',{}).get('name')=='Goalkeeper','teammate':f.get('teammate')} for f in shot.get('freeze_frame',[])],'period':e['period']})
  file.write_text(json.dumps(rows));return 1
 except Exception as e:
  print('FAIL',mid,str(e),flush=True);return 0
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
 good=0
 for i,n in enumerate(pool.map(match,jobs),1):
  good+=n
  if i%40==0:print('progress',i,'/',len(jobs),'good',good,flush=True)
 print('complete',good,'/',len(jobs),flush=True)
