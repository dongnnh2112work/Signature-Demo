// node cap.js <from> <to> <width> <out.mp4|-> <keyMs|0>  Deterministic frame-by-frame capture at 60 fps.
const {chromium}=require('playwright');const {spawn}=require('child_process');const crypto=require('crypto');
const [,,F,T,W,out,KEY]=process.argv;const from=+F,to=+T,w=+W,key=+KEY,FPS=60;
const msgs=require('./msgs.json');
const at=n=>Math.round(n*1000/FPS);
const arrive=i=>i<16?0:i<26?7600+(i-16)*1250:20500+Math.floor((i-26)/8)*250;
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--force-color-profile=srgb']});
 const p=await b.newPage({viewport:{width:w,height:w/4}});p.on('pageerror',e=>console.log('ERR',e.message));
 let ms=0;
 const t0=Date.parse('2027-01-01T09:00:00Z');
 await p.route('**/api/key-moment*',r=>{const f=new URL(r.request().url()).searchParams.get('flag');r.fulfill({json:{active:f==='wish_wall'?ms>=4000:f==='key_moment'?key>0&&ms>=key:false}})});
 await p.route('**/api/signatures*',r=>{const rows=msgs.map((message,i)=>({id:'w'+String(i).padStart(3,'0'),message,created_at:new Date(t0+i*1000).toISOString(),i})).filter(x=>arrive(x.i)<=ms).map(({i,...x})=>x);r.fulfill({json:rowsShape(rows)})});
 let rowsShape=x=>x;
 const probe=await (await fetch('http://localhost:3123/api/signatures')).json();
 if(!Array.isArray(probe)){const k=Object.keys(probe).find(k=>Array.isArray(probe[k]));rowsShape=x=>({...probe,[k]:x});}
 await p.clock.install({time:t0-1000});await p.clock.pauseAt(t0);
 await p.addInitScript(()=>{
  let q=new Map(),id=0;window.requestAnimationFrame=f=>{q.set(++id,f);return id};window.cancelAnimationFrame=i=>{q.delete(i)};
  let busy=0;const of=window.fetch;window.fetch=(...a)=>{busy++;return of(...a).finally(()=>{busy--})};
  const ch=new MessageChannel();let res=[];ch.port1.onmessage=()=>res.shift()?.();const y=()=>new Promise(r=>{res.push(r);ch.port2.postMessage(0)});
  const da=WebGLRenderingContext.prototype.drawArrays;WebGLRenderingContext.prototype.drawArrays=function(...a){if(!window.__skip)da.apply(this,a)};
  const seen=new WeakMap();
  window.__tick=async()=>{for(let i=0;i<4;i++)await y();while(busy)await y();for(let i=0;i<8;i++)await y();
   const now=performance.now();const c=q;q=new Map();for(const f of c.values())f(now);for(let i=0;i<4;i++)await y();
   for(const a of document.getAnimations()){if(!seen.has(a)){seen.set(a,now);a.pause();}const t=now-seen.get(a),e=a.effect.getComputedTiming().endTime;if(t>=e)a.finish();else a.currentTime=t;}
   const m=document.querySelector('main');return m.dataset.ledStage+'/'+m.dataset.kmPhase;};
 });
 await p.goto('http://localhost:3123/wall');await p.waitForTimeout(1500);
 for(let i=0;i<100&&!await p.$('[data-led-backdrop=live]');i++)await p.waitForTimeout(100);
 await p.evaluate(()=>document.fonts.ready.then(()=>0));await p.waitForTimeout(500);
 await p.evaluate(()=>window.__tick());
 for(let i=0;i<20;i++){await p.clock.runFor(100);await p.evaluate(()=>window.__tick());await p.waitForTimeout(60);}
 let ff;if(out!=='-')ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','fast','-crf','15','-threads','1','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',out],{stdio:['pipe','inherit','inherit']});
 const cdp=await p.context().newCDPSession(p);let last='';const start=Date.now();
 await p.evaluate(()=>{window.__skip=true});
 for(let n=1;n<=to;n++){
  if(n===from)await p.evaluate(()=>{window.__skip=false});
  const d=at(n)-at(n-1);ms=at(n);await p.clock.runFor(d);const s=await p.evaluate(()=>window.__tick());
  if(s!==last){console.log(n,ms,s);last=s;await p.waitForTimeout(500);await p.evaluate(()=>window.__tick());}
  if(n>=from&&ff){const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:96,optimizeForSpeed:true});const buf=Buffer.from(data,'base64');if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));}
  if(n%200===0)console.log('at',n,((Date.now()-start)/1000).toFixed(0)+'s');
 }
 if(ff){ff.stdin.end();await new Promise(r=>ff.on('close',r));}
 console.log('done',from,to,((Date.now()-start)/1000).toFixed(1)+'s');await b.close()})()
