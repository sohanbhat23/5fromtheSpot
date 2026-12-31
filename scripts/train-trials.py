"""Train only on voluntary, genuine study CSV exports. No synthetic results.
Usage: python scripts/train-trials.py trial.csv [trial2.csv ...]
Requires >=40 distinct adults and >=10 each with amateur/pro experience.
Group-based train/test split; writes an evaluation JSON, never overwrites game
weights automatically. Collect more trials and independently review calibration.
"""
import sys,csv,json,collections
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder,StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.model_selection import GroupShuffleSplit
from sklearn.metrics import log_loss,brier_score_loss
sessions=collections.defaultdict(dict); profiles={}; seen=set()
for file in sys.argv[1:]:
 for r in csv.DictReader(open(file)):
  assert r['source']=='real_trial' and float(r['age'])>=18
  assert (r['distance_yd'],r['wall_size'],r['angle'],r['keeper'])==('22','4','0','yes')
  assert r['outcome'] in {'goal','save','block','miss'} and r['foot'] in {'right','left'}
  key=(r['participant_id'],r['session_id']);idx=int(r['attempt']);assert 1<=idx<=20
  assert idx not in sessions[key],'Duplicate session or kick'
  sessions[key][idx]=r
rows=[]
for key,kicks in sessions.items():
 assert set(kicks)==set(range(1,21)),'Incomplete session'
 r=kicks[1];profile=tuple(r[k] for k in ['age','height_cm','weight_kg','level','practice','technique','strength','dominance'])
 assert all(tuple(v[k] for k in ['age','height_cm','weight_kg','level','practice','technique','strength','dominance'])==profile for v in kicks.values())
 rows.extend(kicks.values())
 profiles[key[0]]=int(r['level'])
if len(profiles)<40 or sum(x<=4 for x in profiles.values())<10 or sum(x in [5,6] for x in profiles.values())<10:
 raise SystemExit('Insufficient genuine participants: need at least 40 distinct adults, including 10 amateur/academy and 10 semi-pro/pro players. No model trained.')
cols=['age','height_cm','weight_kg','level','practice','technique','strength','dominance','foot','target']
X=np.array([[r[k] for k in cols] for r in rows],dtype=object);Y=np.array([int(r['outcome']=='goal') for r in rows]);G=np.array([r['participant_id'] for r in rows])
train,test=next(GroupShuffleSplit(n_splits=1,test_size=.25,random_state=2026).split(X,Y,G))
assert len(set(G[train])&set(G[test]))==0 and len(set(Y[train]))==2 and len(set(Y[test]))==2
transform=ColumnTransformer([('numeric',StandardScaler(),list(range(7))),('categorical',OneHotEncoder(handle_unknown='ignore'),list(range(7,10)))])
model=Pipeline([('features',transform),('logistic',LogisticRegression(C=.2,max_iter=1000))]);model.fit(X[train],Y[train]);p=model.predict_proba(X[test])[:,1];base=np.repeat(Y[train].mean(),len(test))
result={'participants':len(profiles),'attempts':len(rows),'train_participants':len(set(G[train])),'test_participants':len(set(G[test])),'test_attempts':len(test),'model':{'logLoss':log_loss(Y[test],p),'brier':brier_score_loss(Y[test],p)},'baseline':{'logLoss':log_loss(Y[test],base),'brier':brier_score_loss(Y[test],base)},'features':cols,'note':'Evaluation only; no automatic deployment.'}
open('trial-evaluation.json','w').write(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
