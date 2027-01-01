const {chromium}=require('playwright');const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const http=require('node:http');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'five-video-test-'));
function fixtures(){
  const w=320,h=180,frames=[];
  for(let i=0;i<31;i++){
    const b=Buffer.alloc(w*h*3);const cx=40+7*i,cy=130-3*i;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const k=(y*w+x)*3,ball=(x-cx)**2+(y-cy)**2<=25;
      b[k]=ball?240:20;b[k+1]=ball?240:100;b[k+2]=ball?240:35;
    }
    frames.push(b);
  }
  const r=spawnSync('ffmpeg',['-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size','320x180','-framerate','30','-i','pipe:0','-c:v','libvpx','-crf','8','-b:v','0',path.join(temp,'kick.webm')],{input:Buffer.concat(frames),timeout:20000});
  assert.equal(r.status,0,r.stderr?.toString());fs.writeFileSync(path.join(temp,'bad.mp4'),'not a video');
}
fixtures();
(async()=>{
const {default:worker}=await import('../dist/server/index.js');
const headers=Object.fromEntries(require('../vercel.json').headers[0].headers.map(h=>[h.key,h.value]));
const assetTypes={'.onnx':'application/octet-stream','.mjs':'text/javascript','.wasm':'application/wasm'};
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method!=='GET'||url.pathname.startsWith('/api/')){
   res.writeHead(503,{...headers,'Content-Type':'application/json'});res.end('{"error":"offline test"}');return;
  }
  if(url.pathname.startsWith('/vision-assets/')){
   const name=path.basename(url.pathname),type=assetTypes[path.extname(name)];
   if(!type){res.writeHead(404);res.end();return}
   res.writeHead(200,{...headers,'Content-Type':type});res.end(fs.readFileSync(path.join(__dirname,'../public/vision-assets',name)));return;
  }
  const response=await worker.fetch(new Request(base+req.url));
  res.writeHead(response.status,{...Object.fromEntries(response.headers),...headers});res.end(Buffer.from(await response.arrayBuffer()));
 }catch(e){res.writeHead(500);res.end(String(e))}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));server.unref();
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const report=[];
for(const [width,height] of [[320,568],[390,844],[430,932],[768,1024],[1280,720],[1440,900]].filter(([w])=>!process.env.FIVE_QA_SIZES||process.env.FIVE_QA_SIZES.split(",").includes(String(w)))){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<=430,hasTouch:width<=430,deviceScaleFactor:1,reducedMotion:'reduce'});
 const page=await context.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message));await context.route('**/*',async r=>{
  const url=new URL(r.request().url());
  if(url.protocol==='blob:')return r.continue();
  if(url.origin!==base)return r.abort();
  return r.continue();
 });await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#startGame').click({timeout:15000});
 await page.locator('#age').fill(width===320?'10':'22');await page.locator('#height').fill(width===320?'135':'178');await page.locator('#weight').fill(width===320?'30':'75');
 if(width===390){
  await page.locator('#measurementUnits').selectOption('imperial');assert.equal(await page.locator('#heightImperial').inputValue(),'70.1');assert.equal(await page.locator('#weightImperial').inputValue(),'165.3');
  await page.locator('#measurementUnits').selectOption('metric');assert.equal(await page.locator('#height').inputValue(),'178');assert.equal(await page.locator('#weight').inputValue(),'75');
  await page.locator('#measurementUnits').selectOption('imperial');
 }

 for(let i=0;i<3;i++)await page.locator('#customNext').click();
 await page.locator('#hairChoices button').last().click();await page.locator('#skinColor').scrollIntoViewIfNeeded();
 const head=await page.locator('#avatarPreview').boundingBox();
 if(width<=430)assert(head.y>=-2&&head.y+head.height<=height,'head preview not visible '+JSON.stringify(head));
 await page.locator('#customNext').click();
 await page.locator('[data-palette=bootColor] button').last().scrollIntoViewIfNeeded();await page.locator('[data-palette=bootColor] button').last().click();
 const kit=await page.locator('#avatarPreview').boundingBox();if(width<=430)assert(kit.y>=-2&&kit.y+kit.height<=height,'kit preview not visible '+JSON.stringify(kit));
 await page.locator('#profileFinish').click();await page.evaluate(()=>window.scrollTo(0,0));
 const cta=await page.locator('#confirmOpponent').boundingBox();
 if(process.env.TRIAL_SCREENSHOTS&&width>=1280)await page.screenshot({path:process.env.TRIAL_SCREENSHOTS+'/opponent-'+width+'.png'});
 if(width>=1280)assert(cta.y>=0&&cta.y+cta.height<=height,'Opponent CTA below fold '+JSON.stringify(cta));
 assert.equal(await page.locator('#winPct').count(),1);
 await page.locator('#confirmOpponent').click({timeout:15000});await page.locator('#tutorialSkip').click();await page.evaluate(()=>window.scrollTo(0,0));
 const rects=await page.evaluate(()=>Object.fromEntries(['matchScore','pitch','power','curve','shoot'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return[id,[Math.round(r.top),Math.round(r.bottom)]]})));
 if(process.env.TRIAL_SCREENSHOTS&&width>=1280){await page.screenshot({path:process.env.TRIAL_SCREENSHOTS+'/play-'+width+'.png'});console.log(await page.evaluate(()=>Object.fromEntries(['header','#playPage .hero','.gamegrid .score','.arcade','.arcade .paneltop','.game-settings','.canvaswrap','.shot-primary','#shotResult','.actionrow'].map(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return [sel,[Math.round(r.top),Math.round(r.bottom)]]}))));}
 if(width<=430||width>=1280)for(const id of ['matchScore','pitch','power','curve','shoot'])assert(rects[id][0]>=0&&rects[id][1]<=height,id+' outside viewport '+JSON.stringify(rects));
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert(!overflow,'overflow at '+width);
 assert.equal(await page.locator('#quickWin,#win').count(),0,'duplicate win display');
 assert((await page.locator('#liveOddsBar').getAttribute('aria-label')).includes('Win'));
 report.push({width,height,headPreview:head.y,kitPreview:kit.y,opponentCTA:[Math.round(cta.y),Math.round(cta.y+cta.height)],rects});
 if(width===390){
  await page.getByRole('checkbox',{name:'Quick play'}).check();
  await page.getByRole('button',{name:'Lock setup',exact:true}).click();
  assert(await page.locator('#wall').isDisabled());
  for(let i=1;i<=5;i++){await page.getByRole('button',{name:'Take kick '+i,exact:true}).click();}
  await page.getByRole('button',{name:'View results in Shot Lab'}).click();
  assert.equal(await page.locator('#labKickResults table tbody tr').count(),5);
  await page.locator('nav button[data-view=challenges]').click();
  assert.equal(await page.locator('#weeklyCount').innerText(),'1 / 3 days');
  assert.equal(await page.locator('#weeklyProgress').evaluate(el=>el.value),1);
 }
 await page.locator('nav button[data-view=study]').click();await page.evaluate(()=>window.scrollTo(0,0));
 assert(await page.locator('#trialApply').isHidden());assert(await page.locator('#trialClear').isHidden());
 assert(await page.locator('#researchPanel').evaluate(el=>!el.open));
 assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)),'Trials overflow at '+width);
 if(process.env.TRIAL_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.TRIAL_SCREENSHOTS+'/trials-phone.png',fullPage:true});
 if(width===430){
  await page.locator('#manualTrial summary').click();
  await page.locator('#trialAttempts').fill('20');await page.locator('#trialGoals').fill('3');await page.locator('#trialBegin').click();
  assert.equal(await page.locator('#trialHistory tbody tr').count(),1);assert((await page.locator('#trialHistory').innerText()).includes('3/20'));
  assert(await page.locator('#trialApply').isHidden());assert(await page.locator('#trialClear').isVisible());
  assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)),'Practice log overflow');
  await page.locator('#trialSetup').selectOption('reference');await page.locator('#trialBegin').click();assert.equal(await page.locator('#trialHistory tbody tr').count(),1);
  await page.locator('#trialConsent').check();await page.locator('#trialBegin').click();assert.equal(await page.locator('#trialHistory tbody tr').count(),2);assert(await page.locator('#trialComparison').isVisible());
 }
 if(width===320){assert(await page.locator('#videoFile').isDisabled());await page.locator('nav button[data-view=progress]').click();assert(await page.locator('#accountSignIn').isHidden());}
 if(width===390){
  await page.locator('#videoFile').setInputFiles(path.join(temp,'bad.mp4'));
  await page.waitForFunction(()=>document.getElementById('videoStatus').textContent.match(/Could not read|could not read|readable video|Unsupported video|not a supported video/),{},{timeout:10000});
  await page.locator('#videoFile').setInputFiles(path.join(temp,'kick.webm'));await page.locator('#videoEditor').waitFor({state:'visible',timeout:10000});assert(await page.locator('#trialExtras').isHidden());
  await page.locator('#trackCanvas').scrollIntoViewIfNeeded();let box=await page.locator('#trackCanvas').boundingBox();await page.locator('#trackCanvas').click({position:{x:box.width*40/320,y:box.height*130/180}});
  await page.locator('#videoScrub').evaluate(el=>{el.value='.9';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await page.waitForFunction(()=>!document.getElementById('trialVideo').seeking&&Math.abs(document.getElementById('trialVideo').currentTime-.9)<.05);
  await page.locator('#trackCanvas').click({position:{x:box.width*225/320,y:box.height*51/180}});await page.locator('#trackBall').click();await page.locator('#trackReview').waitFor({state:'visible',timeout:90000});
  const quality=await page.locator('#trackQuality').innerText();
  if(process.env.TRIAL_SCREENSHOTS)await page.screenshot({path:process.env.TRIAL_SCREENSHOTS+'/trials-review-phone.png',fullPage:true});
  await page.locator('#markEndpoint').click();box=await page.locator('#trackCanvas').boundingBox();await page.locator('#trackCanvas').click({position:{x:box.width*229/320,y:box.height*49/180}});
  await page.locator('#trackBall').click();await page.locator('#trackReview').waitFor({state:'visible',timeout:90000});
  await page.locator('#videoOutcome').selectOption('goal');await page.locator('#videoMeasureOptions summary').click();
  await page.locator('#markGoal').click();await page.waitForFunction(()=>document.getElementById('markGoal').textContent==='Cancel goal marking');box=await page.locator('#trackCanvas').boundingBox();await page.locator('#trackCanvas').click({position:{x:box.width*210/320,y:box.height*15/180}});await page.locator('#trackCanvas').click({position:{x:box.width*305/320,y:box.height*100/180}});
  await page.locator('#videoDistance').fill('20.1');
  assert(!(await page.locator('#videoMetrics').innerText()).match(/\d+ km\/h/),'Unconfirmed timing must not show speed');
  await page.locator('#videoCrossing').check();
  await page.locator('#videoDistance').fill('19.0');
  assert(!(await page.locator('#videoCrossing').isChecked()),'Changing distance must invalidate confirmation');
  assert(!(await page.locator('#videoMetrics').innerText()).match(/\d+ km\/h/));
  await page.locator('#videoDistance').fill('20.1');await page.locator('#videoCrossing').check();
  const metrics=await page.locator('#videoMetrics').innerText();assert(metrics.includes('Middle left'),metrics);assert(metrics.includes('80 km/h'),metrics);
  await page.locator('#saveVideoTrial').click();assert((await page.locator('#reviewError').innerText()).includes('confirm'));
  await page.locator('#videoVerify').check();await page.locator('#saveVideoTrial').click();assert(/shot saved/i.test(await page.locator('#videoStatus').innerText()));
  assert(await page.locator('#videoEditor').isHidden());assert(await page.locator('#trialExtras').isVisible());assert.equal(await page.locator('#trialHistory tbody tr').count(),1);assert((await page.locator('#trialHistory').innerText()).includes('Goal'));assert(await page.locator('#trialApply').isHidden());assert(await page.locator('#trialProgress').isVisible());report.push({video:'decoded actual WebM, tracked, corrected, verified, saved',quality,metrics});
  // Optional CC0 real-footage regression (see research/vision/public_benchmark.md).
  // The clip is downloaded and trimmed outside the repository; no user media.
  if(process.env.FIVE_REAL_PENALTY){
   await page.locator('#videoType').selectOption('penalty');
   await page.locator('#videoFile').setInputFiles(process.env.FIVE_REAL_PENALTY);
   await page.locator('#videoEditor').waitFor({state:'visible',timeout:10000});
   await page.locator('#trackCanvas').scrollIntoViewIfNeeded();let ballBox=await page.locator('#trackCanvas').boundingBox();
   await page.locator('#trackCanvas').click({position:{x:ballBox.width*62/320,y:ballBox.height*115/240}});
   await page.locator('#videoScrub').evaluate(el=>{el.value='.28';el.dispatchEvent(new Event('input',{bubbles:true}))});
   await page.waitForFunction(()=>!document.getElementById('trialVideo').seeking&&Math.abs(document.getElementById('trialVideo').currentTime-.28)<.015);
   ballBox=await page.locator('#trackCanvas').boundingBox();
   await page.locator('#trackCanvas').click({position:{x:ballBox.width*195/320,y:ballBox.height*112/240}});
   await page.locator('#trackBall').click();await page.locator('#trackReview').waitFor({state:'visible',timeout:90000});
   const realQuality=await page.locator('#trackQuality').innerText();
   assert(realQuality.includes('6 of 6 frames'),realQuality);
   assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)),'Real footage review width overflow');
   await page.locator('#videoOutcome').selectOption('unscored');
   await page.locator('#saveVideoTrial').click();assert((await page.locator('#reviewError').innerText()).includes('confirm'));
   await page.locator('#videoVerify').check();await page.locator('#saveVideoTrial').click();
   assert(/shot saved/i.test(await page.locator('#videoStatus').innerText()));
   const realLog=await page.locator('#trialHistory').innerText();assert(realLog.includes('Unscored'),realLog);
   assert(await page.locator('#trialApply').isHidden(),'Unknown result must not calibrate the player');
   report.push({video:'CC0 real penalty clip: tracked distinct decoded frames, unknown result saved locally',quality:realQuality});
  }

 }
 assert(!errors.length,errors.join('\n'));await context.close();
}
console.log(JSON.stringify(report,null,2));await browser.close();await new Promise(r=>server.close(r));fs.rmSync(temp,{recursive:true,force:true});
})().catch(e=>{console.error(e);fs.rmSync(temp,{recursive:true,force:true});process.exit(1)});
