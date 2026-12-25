// node cap.js <outdir> <reward> <fps> <script-json>; frame-by-frame capture on a virtual clock
const {chromium}=require('playwright');const fs=require('fs');
const [,,out,reward,FPS,plan]=process.argv;const steps=JSON.parse(plan);const dt=1000/+FPS;
(async()=>{
 fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1792,height:448}});p.on('pageerror',e=>console.log('ERR',e.message));
 p.on('console',m=>m.type()==='error'&&console.log('CON',m.text().slice(0,300)));
 const flags={...steps.start};let wishes=steps.wishes||[];
 await p.route('**/api/key-moment*',r=>r.fulfill({json:{active:!!flags[new URL(r.request().url()).searchParams.get('flag')]}}));
 await p.clock.install({time:new Date('2027-01-01T09:00:00')});
 await p.goto('http://localhost:3123/wall?reward='+reward);
 await p.waitForTimeout(800);await p.clock.pauseAt(new Date('2027-01-01T09:01:00'));
 await p.evaluate(()=>{const seen=new WeakMap();window.__tick=()=>{const now=performance.now();for(const a of document.getAnimations()){if(!seen.has(a)){seen.set(a,now);a.pause();}
   const t=now-seen.get(a),end=a.effect.getComputedTiming().endTime;if(t>=end)a.finish();else a.currentTime=t;}}});
 const adv=async(ms)=>{await p.clock.runFor(ms);await p.evaluate(()=>window.__tick());};
 for(let i=0;i<steps.settle*10;i++){await adv(100);if(i%5==0)await p.waitForTimeout(40);}
 let n=0;
 for(const [secs,set,until] of steps.cuts){Object.assign(flags,set);
  if(until){for(let i=0;i<400&&!await p.$(until);i++){await adv(50);await p.waitForTimeout(8);}}
  for(let i=0;i<secs*FPS;i++){await adv(Math.round((n+1)*dt)-Math.round(n*dt));await p.screenshot({path:`${out}/${String(n++).padStart(5,'0')}.jpg`,type:'jpeg',quality:92});}}
 console.log(reward,n,'frames');await b.close()})()
