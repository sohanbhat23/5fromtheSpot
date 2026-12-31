"""Aggregate StatsBomb World Cup 2022 and Euro 2024 penalty endpoints.
Input is per-match JSON extracted from public event files, including shootouts."""
import json,sys,re,unicodedata,subprocess,collections
from pathlib import Path
def norm(s):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
rows=sum([json.loads(p.read_text()) for p in Path(sys.argv[1]).glob('*.json')],[])
roster=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import fs from 'node:fs';import vm from 'node:vm';let c=vm.createContext({});vm.runInContext(fs.readFileSync('web/roster.js','utf8')+';this.s=SQUADS',c);console.log(JSON.stringify(c.s))"]))
alias={'Bruno Miguel Borges Fernandes':'Bruno Fernandes','Bernardo Mota Veiga de Carvalho e Silva':'Bernardo Silva','Enzo Fernandez':'Enzo Fernández','Fabian Lukas Schär':'Fabian Schär','Manuel Obafemi Akanji':'Manuel Akanji','Carlos Henrique Casimiro':'Casemiro','Marcos Aoás Corrêa':'Marquinhos','João Félix Sequeira':'João Félix','Mohamed Zeki Amdouni':'Zeki Amdouni','Pedro Guilherme Abreu dos Santos':'Pedro','Ferrán Torres García':'Ferran Torres'}
by=collections.defaultdict(list)
for r in rows:
 if r['end'] and len(r['end'])>=2:
  n=alias.get(r['player'],r['player']);by[norm(n)].append(r)
out={}
for club,ps in roster.items():
 for p in ps:
  rs=by[norm(p['name'])]
  if not rs:continue
  v={'left':[0,0],'centre':[0,0],'right':[0,0],'shootout':0,'n':len(rs)}
  for r in rs:
   end=r['end']; side='left' if end[1]<38.67 else 'right' if end[1]>41.33 else 'centre'
   v[side][0]+=int(r['outcome']=='Goal');v[side][1]+=1;v['shootout']+=int(r['period']==5)
  out[club+'|'+p['name']]=v
Path('web/penalty-directions.js').write_text('const PENALTY_DIRECTIONS='+json.dumps({'source':'https://github.com/statsbomb/open-data','matches':len(list(Path(sys.argv[1]).glob('*.json'))),'attempts':len(rows),'players':out},ensure_ascii=False,separators=(',',':'))+';\n')
print('matched',len(out),'attempts',sum(v['n'] for v in out.values()))
