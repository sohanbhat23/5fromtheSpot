"""Fit and validate pre-shot geometry from observed StatsBomb free kicks.
Aggregates only. No raw event rows are shipped. Run after fetch-statsbomb-shots.py.
"""
import json,sys,math,re,unicodedata,collections,subprocess
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss,brier_score_loss
root=Path(sys.argv[1]);jobs=json.loads((root/'manifest.json').read_text())
rows=[];coverage=collections.Counter();expected=collections.Counter(j[2] for j in jobs)
for mid,date,comp in jobs:
 p=root/f'{mid}.json'
 if p.exists():
  coverage[comp]+=1;rows.extend(json.loads(p.read_text()))
assert len({r['id'] for r in rows})==len(rows)
def norm(s):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
def geom(r):
 x,y=r['location']; sx=(120-x)*105/120;sy=(y-40)*68/80
 dist=math.hypot(sx,sy);angle=math.atan2(abs(sy),max(.01,sx))
 if not r['frame'] or dist<10:return None
 keeper=[f for f in r['frame'] if not f['teammate'] and f['keeper'] and f['loc']]
 if len(keeper)!=1:return None
 # Defender position in shooter-to-goal coordinate system. Physical distances in metres.
 count=0;central=0
 ux=sx/dist;uy=-sy/dist
 for f in r['frame']:
  if f['teammate'] or f['keeper'] or not f['loc']:continue
  px,py=f['loc'];dx=(px-x)*105/120;dy=(py-y)*68/80
  along=dx*ux+dy*uy;side=abs(-dx*uy+dy*ux)
  if 7<=along<=11.5 and side<=3.5:
   count+=1;central+=max(0,1-side/1.75)
 kx,ky=keeper[0]['loc'];ko=abs(ky-40)*68/80;kd=(120-kx)*105/120
 return [(dist-20)/10,angle,count/4,central/3,ko/3.66,kd/3]
fks=[r for r in rows if r['type']=='Free Kick']
usable=[(r,geom(r)) for r in fks];usable=[(r,x) for r,x in usable if x is not None]
hold=lambda r:r['competition'] in ('Euro 2024','Copa America 2024')
X=np.array([x for r,x in usable]);test=np.array([hold(r) for r,x in usable]);train=~test
assert train.sum()>100 and test.sum()>30
models={}
for name,condition in [('goal',lambda r:r['outcome']=='Goal'),('blocked',lambda r:r['outcome']=='Blocked')]:
 y=np.array([int(condition(r)) for r,x in usable]);assert len(set(y[train]))==2
 # Pre-registered validation: distance/angle baseline vs all geometry, same regularization.
 fits=[]
 for k in (2,6):
  m=LogisticRegression(C=.5,max_iter=1000).fit(X[train,:k],y[train])
  pred=m.predict_proba(X[test,:k])[:,1]
  fits.append({'coef':m.coef_[0].tolist(),'intercept':float(m.intercept_[0]),'logLoss':float(log_loss(y[test],pred,labels=[0,1])),'brier':float(brier_score_loss(y[test],pred))})
 accepted=fits[1]['logLoss']<fits[0]['logLoss'] and fits[1]['brier']<fits[0]['brier']
 models[name]={'baseline':fits[0],'geometry':fits[1],'accepted':bool(accepted),'trainPositive':int(y[train].sum()),'testPositive':int(y[test].sum())}
roster=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import fs from 'node:fs';import vm from 'node:vm';let c=vm.createContext({});vm.runInContext(fs.readFileSync('web/roster.js','utf8')+';this.s=SQUADS',c);console.log(JSON.stringify(c.s))"]))
alias={'Bruno Miguel Borges Fernandes':'Bruno Fernandes','Bernardo Mota Veiga de Carvalho e Silva':'Bernardo Silva','Enzo Fernandez':'Enzo Fernández','Fabian Lukas Schär':'Fabian Schär','Manuel Obafemi Akanji':'Manuel Akanji','Carlos Henrique Casimiro':'Casemiro','Marcos Aoás Corrêa':'Marquinhos','João Félix Sequeira':'João Félix','Mohamed Zeki Amdouni':'Zeki Amdouni','Pedro Guilherme Abreu dos Santos':'Pedro','Ferrán Torres García':'Ferran Torres','Rodrigo Hernández Cascante':'Rodri','João Pedro Junqueira de Jesus':'João Pedro','Gabriel Fernando de Jesus':'Gabriel Jesus','Gabriel Teodoro Martinelli Silva':'Gabriel Martinelli','Raphinha':'Raphinha','Mohamed Salah Hamed Mahrous Ghaly':'Mohamed Salah','Virgil van Dijk':'Virgil van Dijk','Bryan Mbeumo':'Bryan Mbeumo','Dominik Szoboszlai':'Dominik Szoboszlai','Bukayo Saka':'Bukayo Saka'}
alias.update({'Exequiel Alejandro Palacios':'Exequiel Palacios','Rodrigo Bentancur Colmán':'Rodrigo Bentancur','Julio César Enciso Espínola':'Julio Enciso','Moisés Isaac Caicedo Corozo':'Moisés Caicedo','Manuel Ugarte Ribeiro':'Manuel Ugarte','Marcelino Ignacio Nuñez Espinoza':'Marcelino Núñez','Dango Aboubacar Faissal Ouattara':'Dango Ouattara','Jordan Brian Henderson':'Jordan Henderson','Temitayo Olufisayo Olaoluwa Aina':'Ola Aina'})
by=collections.defaultdict(set);byid=collections.defaultdict(list)
for r in rows:
 by[norm(alias.get(r['player'],r['player']))].add(r['pid']);byid[r['pid']].append(r)
roster_names=collections.Counter(norm(p['name']) for ps in roster.values() for p in ps)
def blank():return {'n':0,'g':0,'frame':0,'line':0,'zones':[0]*9,'left':0,'center':0,'right':0}
def agg(rs):
 d=blank()
 for r in rs:
  d['n']+=1;d['g']+=int(r['outcome']=='Goal');d['frame']+=int(bool(r['frame']));end=r['end']
  # Only actual goal-line endpoint observations; a blocked or saved ball may end before the line.
  if not end or len(end)<2 or end[0]<119.5:continue
  d['line']+=1;side=0 if end[1]<38.67 else 2 if end[1]>41.33 else 1
  d[['left','center','right'][side]]+=1
  if len(end)>=3:
   h=0 if end[2]>=1.78 else 2 if end[2]<.89 else 1
   d['zones'][3*h+side]+=1
 return d
players={}
for club,ps in roster.items():
 for p in ps:
  n=norm(p['name']);ids=by[n]
  if len(ids)!=1 or roster_names[n]!=1:continue
  rs=byid[next(iter(ids))]
  fk=agg([r for r in rs if r['type']=='Free Kick'])
  pk=agg([r for r in rs if r['type']=='Penalty' and r['period']!=5])
  shootout=agg([r for r in rs if r['type']=='Penalty' and r['period']==5])
  players[club+'|'+p['name']]={'fk':fk,'pk':pk,'shootout':shootout,'last':max(r['date'] for r in rs)}
out={'source':'https://github.com/hudl/open-data','competitions':[{'name':k,'matches':v,'available':expected[k]} for k,v in coverage.items()],'matches':sum(coverage.values()),'expectedMatches':len(jobs),'fks':len(fks),'goals':sum(r['outcome']=='Goal' for r in fks),'penalties':sum(r['type']=='Penalty' for r in rows),'geometryRows':len(usable),'train':int(train.sum()),'test':int(test.sum()),'models':models,'trainNonBlockOutcomes':dict(collections.Counter(r['outcome'] for r,x in usable if not hold(r) and r['outcome'] not in ('Goal','Blocked'))),'reference':np.mean(X[train],axis=0).tolist(),'players':players}
Path('web/statsbomb-free-kicks.js').write_text('const STATSBOMB_FK='+json.dumps(out,separators=(',',':'),ensure_ascii=False)+';\n')
print({k:v for k,v in out.items() if k!='players'},'matched',len(players),'matched FK',sum(v['fk']['n'] for v in players.values()))
