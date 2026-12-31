"""Fit an in-match free-kick model from five Understat season exports (xGTables).
Run: python scripts/train-free-kicks.py /path/to/csv-directory
The final season is held out; history is built only from earlier seasons.
"""
import csv,sys,math,json,re,unicodedata,collections
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss,brier_score_loss
root=Path(sys.argv[1]); data=[]
for year in range(2021,2026):
 rows=list(csv.DictReader((root/f'{year}.csv').open()))
 dates={r['fixture_id']:r['date'] for r in csv.DictReader((root/f'fixtures-{year}.csv').open())}
 assert len({r['fixture_id'] for r in rows})==380
 for r in rows:
  r['year']=year;r['date']=dates[r['fixture_id']];r['goal']=int(r['result']=='Goal');r['dist']=math.hypot((1-float(r['x']))*105,(float(r['y'])-.5)*68);r['angle']=math.atan2(abs(float(r['y'])-.5)*68,max(.1,(1-float(r['x']))*105))
 data.extend(rows)
def norm(s):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
def counts():return [0,0,0,0,0,0]
hist=collections.defaultdict(counts)
def features(d,a,h):
 fk,fg,lg,ln,pg,pn=h
 return [ (d-20)/10, a, (fg+2)/(fk+30), (lg+2)/(ln+40), (pg+6)/(pn+8), math.log1p(fk)/3 ]
X=[];Y=[];years=[]
for year in range(2021,2026):
 rows=[r for r in data if r['year']==year]
 for r in rows:
  if r['situation']=='DirectFreekick':
   X.append(features(r['dist'],r['angle'],hist[r['player_id']]));Y.append(r['goal']);years.append(year)
 for r in rows:
  h=hist[r['player_id']]
  if r['situation']=='DirectFreekick':h[0]+=1;h[1]+=r['goal']
  elif r['situation']=='Penalty':h[4]+=r['goal'];h[5]+=1
  elif r['dist']>=18 and r['shot_type'] in ('RightFoot','LeftFoot'):h[2]+=r['goal'];h[3]+=1
X=np.array(X);Y=np.array(Y);years=np.array(years);train=years<2025;test=~train
m=LogisticRegression(C=2,max_iter=1000);m.fit(X[train],Y[train]);pred=m.predict_proba(X[test])[:,1];base=np.repeat(Y[train].mean(),test.sum())
# Use the actual fitted holdout model unchanged, with latest observed history for inference.
ref=features(20.1168,0,counts());refp=float(m.predict_proba([ref])[0,1]);raw=Path('web/roster.js').read_text();import subprocess
roster=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import fs from 'node:fs';import vm from 'node:vm';let c=vm.createContext({});vm.runInContext(fs.readFileSync('web/roster.js','utf8')+';this.s=SQUADS',c);console.log(JSON.stringify(c.s))"]))
byname=collections.defaultdict(set)
for r in data:byname[norm(r['player'])].add(r['player_id'])
allrows=collections.defaultdict(list)
for r in data:allrows[r['player_id']].append(r)
players={}
for club,ps in roster.items():
 for p in ps:
  ids=byname[norm(p['name'])]
  if len(ids)!=1:continue
  pid=next(iter(ids));h=hist[pid];rs=allrows[pid]; fx=features(20.1168,0,h)
  # Aggregate pitch origins by 5% x/y cells (no inferred goalmouth endpoints).
  cells=collections.defaultdict(lambda:[0,0,0])
  for r in rs:
   if r['situation']=='Penalty':continue
   cell=(min(19,int(float(r['x'])*20)),min(19,int(float(r['y'])*20)))
   cells[cell][0]+=1;cells[cell][1]+=r['goal'];cells[cell][2]+=int(r['situation']=='DirectFreekick')
  foot=collections.Counter(r['shot_type'] for r in rs if r['shot_type'] in ('RightFoot','LeftFoot'))
  players[club+'|'+p['name']]={'fk':h[0],'fg':h[1],'lg':h[2],'ln':h[3],'pg':h[4],'pn':h[5],'p':round(float(m.predict_proba([fx])[0,1]),6),'shots':len(rs),'lastFK':max((r['date'] for r in rs if r['situation']=='DirectFreekick'),default=None),'foot':dict(foot),'cells':[[*k,*v] for k,v in sorted(cells.items())]}
out={'source':'https://www.xgtables.io/understat-data/','seasons':list(range(2021,2026)),'shots':len(data),'matches':1900,'fk':len(Y),'goals':int(Y.sum()),'train':int(train.sum()),'trainGoals':int(Y[train].sum()),'test':int(test.sum()),'testGoals':int(Y[test].sum()),'testLogLoss':float(log_loss(Y[test],pred)),'baselineLogLoss':float(log_loss(Y[test],base)),'testBrier':float(brier_score_loss(Y[test],pred)),'baselineBrier':float(brier_score_loss(Y[test],base)),'intercept':float(m.intercept_[0]),'coef':m.coef_[0].tolist(),'ref':refp,'players':players}
Path('web/free-kick-data.js').write_text('const FREE_KICK_DATA='+json.dumps(out,separators=(',',':'),ensure_ascii=False)+';\n')
print({k:v for k,v in out.items() if k!='players'},'matched',len(players))
