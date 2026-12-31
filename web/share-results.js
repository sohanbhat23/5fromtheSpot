'use strict';
let sharedResult=null;
const currentShare=()=>({v:1,id:selected.id,score:[...score],dots:results.map(x=>x.map(Boolean))});
function shortOpponent(name){const words=name.trim().split(/\s+/);return words.length===1?name:words[0][0]+'. '+words.slice(1).join(' ')}
function resolveShare(r){if(!r||r.v!==1||typeof r.id!=='string'||!Array.isArray(r.score)||r.score.length!==2||!r.score.every(n=>Number.isInteger(n)&&n>=0&&n<=5))return null;const p=playerMap[r.id]||LEGENDS.find(x=>x.id===r.id);if(!p)return null;const dots=Array.isArray(r.dots)&&r.dots.length===2&&r.dots.every((d,i)=>Array.isArray(d)&&d.length===5&&d.every(x=>typeof x==='boolean')&&d.filter(Boolean).length===r.score[i])?r.dots:r.score.map(n=>Array.from({length:5},(_,i)=>i<n));return {v:1,id:p.id,score:r.score,dots}}
function resultText(r,p){return '5fromtheSpot 🏟️\n'+r.dots[0].map(x=>x?'⚽️':'❌').join(' ')+'\n'+r.score.join('-')+' '+(r.score[0]>r.score[1]?'Win':r.score[0]===r.score[1]?'Draw':'Loss')+' vs '+shortOpponent(p.name)}
function shareText(){const p=playerMap[sharedResult.id]||LEGENDS.find(x=>x.id===sharedResult.id);return resultText(sharedResult,p)}
function openShare(r){sharedResult=resolveShare(r);if(!sharedResult)return;$('shareText').textContent=shareText();$('shareStatus').textContent='Copy your five kicks and score, or share straight to a messaging app.';$('friendChallenge').hidden=!done;if(!$('shareDialog').open)$('shareDialog').showModal()}
$('shareResult').addEventListener('click',()=>{if(done)openShare(currentShare())});
$('shareClose').addEventListener('click',()=>$('shareDialog').close());
$('shareDialog').addEventListener('click',e=>{if(e.target===$('shareDialog'))$('shareDialog').close()});
async function copyResult(){try{await navigator.clipboard.writeText(shareText());$('shareStatus').textContent='Result copied.'}catch{window.prompt('Copy your result:',shareText())}}
$('shareCopy').addEventListener('click',copyResult);
$('shareNative').addEventListener('click',async()=>{try{if(navigator.share){await navigator.share({title:'Five From the Spot',text:shareText()});return}}catch(e){if(e.name==='AbortError')return}await copyResult()});
function openSharedLink(){if(!location.hash.startsWith('#result='))return;try{const r=JSON.parse(decodeURIComponent(location.hash.slice(8)));if(resolveShare(r)){openShare(r);$('shareStatus').textContent='Shared simulation result. Scores in shared links are not verified leaderboard entries.'}}catch{}}
openSharedLink();
