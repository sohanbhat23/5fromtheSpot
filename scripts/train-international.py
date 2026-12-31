"""Understat direct free kicks from all 45 xGTables historical shot CSVs.
Fit penalized logistic player random intercepts; precision chosen on 2024/25,
test untouched 2025/26; refit on all seasons for deployment. No current-season
attempt counts are inferred. Run python scripts/train-international.py DIR.
"""
import csv,sys,math,json,re,unicodedata,collections,subprocess
from pathlib import Path
import numpy as np
from scipy.special import expit
from scipy.optimize import minimize
from sklearn.metrics import log_loss,brier_score_loss
root=Path(sys.argv[1]); leagues=['epl','la-liga','serie-a','bundesliga','ligue-1']
rows=[]; shot_count=0; matches=set(); ids=collections.defaultdict(set); counts=collections.defaultdict(lambda:[0,0,0.]); coverage=[]
def norm(s):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
for year in range(2017,2026):
 for li,league in enumerate(leagues):
  f=root/f'{league}-{year}.csv'; season_shots=season_fk=0
  for r in csv.DictReader(f.open()):
   assert r['provider']=='Understat'
   shot_count+=1;season_shots+=1;matches.add((league,year,r['fixture_id']))
   pid=r['player_id'];ids[norm(r['player'])].add(pid)
   if r['situation']!='DirectFreekick':continue
   d=math.hypot((1-float(r['x']))*105,(float(r['y'])-.5)*68);a=math.atan2(abs(float(r['y'])-.5)*68,max(.1,(1-float(r['x']))*105))
   goal=int(r['result']=='Goal'); rows.append((year,li,pid,d,a,goal,float(r['understat_xg'])));season_fk+=1
   counts[pid][0]+=1;counts[pid][1]+=goal;counts[pid][2]+=float(r['understat_xg'])
  assert season_shots>1000;coverage.append([league,year,season_shots,season_fk])
players=sorted(counts); index={p:i for i,p in enumerate(players)}
X=np.array([[1,(d-20.1168)/10,a,*[int(li==j) for j in range(1,5)]] for y,li,p,d,a,g,xg in rows])
Y=np.array([r[5] for r in rows]);P=np.array([index[r[2]] for r in rows]);years=np.array([r[0] for r in rows]);k=X.shape[1];N=len(players)
def fit(mask,precision=None):
 x=X[mask]; y=Y[mask]; p=P[mask]; size=k+(N if precision else 0)
 def objective(v):
  z=x@v[:k]+(v[k:][p] if precision else 0);e=expit(z)-y
  loss=np.logaddexp(0,z).sum()-y@z
  prior=.5*np.dot(v[1:k],v[1:k]); grad=x.T@e;grad[1:]+=v[1:k]
  if precision:
   prior+=.5*precision*np.dot(v[k:],v[k:]);grad=np.r_[grad,np.bincount(p,weights=e,minlength=N)+precision*v[k:]]
  return loss+prior,grad
 initial=np.zeros(size);initial[0]=-2.9
 result=minimize(objective,initial,jac=True,method='L-BFGS-B',options={'maxiter':500,'ftol':1e-10})
 assert result.success,result.message
 return result.x
def pred(v,mask):return expit(X[mask]@v[:k]+(v[k:][P[mask]] if len(v)>k else 0))
def metrics(observed,p):return {'logLoss':float(log_loss(observed,p)),'brier':float(brier_score_loss(observed,p))}
tr=years<2024; val=years==2024; te=years==2025; before=years<2025
candidates=[]
for precision in [0.5,1,2,4,8,16,32,64]:
 v=fit(tr,precision); candidates.append((metrics(Y[val],pred(v,val))['logLoss'],precision))
_,precision=min(candidates)
fixed=fit(before); mixed=fit(before,precision); mf=metrics(Y[te],pred(fixed,te));mm=metrics(Y[te],pred(mixed,te));baseline=metrics(Y[te],np.repeat(Y[before].mean(),te.sum()))
# Use validation-selected hierarchy; holdout reported transparently. Guard transfer
# if both heldout metrics fail baseline geometry, retain trained component as evidence only.
accepted=mm['logLoss']<mf['logLoss'] or mm['brier']<mf['brier']
full=fit(np.ones(len(rows),dtype=bool),precision)
ref=float(expit(full[0]));raw=Path('web/roster.js').read_text()
roster=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import fs from 'node:fs';import vm from 'node:vm';let c=vm.createContext({});vm.runInContext(fs.readFileSync('web/roster.js','utf8')+';this.s=SQUADS',c);console.log(JSON.stringify(c.s))"]))
out={}
for club,ps in roster.items():
 for p in ps:
  matches_id=ids[norm(p['name'])]
  if len(matches_id)!=1:continue
  pid=next(iter(matches_id))
  if pid not in index:continue
  n,g,xg=counts[pid];offset=float(full[k+index[pid]])
  # Posterior curvature approximation; conditional on fixed coefficients.
  mask=P==index[pid];pr=pred(full,mask);sd=float(1/math.sqrt(precision+np.sum(pr*(1-pr))))
  out[club+'|'+p['name']]={'n':n,'g':g,'xg':round(xg,4),'offset':round(offset,6),'sd':round(sd,6),'p':round(float(expit(full[0]+offset)),6)}
result={'source':'https://www.xgtables.io/understat-data/','leagues':leagues,'seasons':list(range(2017,2026)),'coverage':coverage,'shots':shot_count,'matches':len(matches),'fk':len(rows),'goals':int(Y.sum()),'train':int(before.sum()),'validation':int(val.sum()),'test':int(te.sum()),'testGoals':int(Y[te].sum()),'precision':precision,'validationGrid':candidates,'geometry':mf,'hierarchical':mm,'baseline':baseline,'accepted':accepted,'reference':ref,'coef':full[:k].tolist(),'players':out}
Path('web/international-free-kicks.js').write_text('const INTERNATIONAL_FK='+json.dumps(result,separators=(',',':'),ensure_ascii=False)+';\n')
print({k:v for k,v in result.items() if k not in ['players','coverage','validationGrid']},'matched',len(out))
for k,v in out.items():
 if any(s in k for s in ['Szoboszlai','Wirtz','Stach','Bruno Fernandes']): print(k,v)
