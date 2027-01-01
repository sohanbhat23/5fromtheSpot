import {prepareVisionAssets} from './vision-assets.mjs';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,rmSync,copyFileSync} from 'node:fs';
import {join,extname} from 'node:path';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const assets={};
function walk(dir,prefix=''){for(const e of readdirSync(dir,{withFileTypes:true})){const file=join(dir,e.name),url=prefix+'/'+e.name;if(e.isDirectory())walk(file,url);else if(mime[extname(file)])assets[url]={type:mime[extname(file)],data:readFileSync(file).toString('base64')}}}
walk('web');
const workerSource=readFileSync('worker/index.js','utf8');
const validator='(()=>{'+workerSource.slice(workerSource.indexOf('const isObject='),workerSource.indexOf('async function account('))+';window.validateProgressBackup=normalizeProgress;})();';
assets['/backup-validator.js']={type:mime['.js'],data:Buffer.from(validator).toString('base64')};
const app=readFileSync('web/app.js','utf8');
const leagueSource="importScripts('/free-kick-data.js','/statsbomb-free-kicks.js','/ball-flight.js');\nconst clamp=(x,a,b)=>Math.max(a,Math.min(b,x));\n"+app.slice(app.indexOf('function fittedRange('),app.indexOf('function fittedRange(')+app.slice(app.indexOf('function fittedRange(')).indexOf('\n'))+'\n'+app.slice(app.indexOf('function factors('),app.indexOf('function pmf('))+"\nself.onmessage=e=>{const {key,s,players}=e.data;self.postMessage({key,rows:players.map(p=>({id:p.id,role:p.role,p:rivalBest(s,p.r).p}))})};";
assets['/league-worker.js']={type:mime['.js'],data:Buffer.from(leagueSource).toString('base64')};
rmSync('public',{recursive:true,force:true});rmSync('dist',{recursive:true,force:true});mkdirSync('dist/server',{recursive:true});mkdirSync('dist/.openai',{recursive:true});
writeFileSync('dist/server/index.js','const ASSETS = '+JSON.stringify(assets)+';\n'+readFileSync('worker/index.js','utf8'));
mkdirSync('public',{recursive:true});
for(const [url,asset] of Object.entries(assets)){const f='public'+url;mkdirSync(f.slice(0,f.lastIndexOf('/')),{recursive:true});writeFileSync(f,Buffer.from(asset.data,'base64'));}
prepareVisionAssets();
console.log('Compiled',Object.keys(assets).length,'assets into Worker.');
