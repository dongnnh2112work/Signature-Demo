// DELETES EVERY WISH on the server it talks to. Run only against a server started WITHOUT .env.local.
if (process.env.LOCAL_STORE_OK !== "1") { console.error("Script nay XOA HET loi chuc. Chi chay voi server khong co .env.local, roi dat LOCAL_STORE_OK=1."); process.exit(1); }
const {chromium}=require('playwright');const S=process.argv[2];const B='http://localhost:3123';
const post=(m)=>fetch(B+'/api/signatures',{method:'POST',headers:{'Content-Type':'application/json','x-client-id':crypto.randomUUID()},body:JSON.stringify({message:m})}).then(r=>r.status);
const flag=(flag,active)=>fetch(B+'/api/key-moment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({flag,active})}).then(r=>r.status);
(async()=>{
 await fetch(B+'/api/signatures',{method:'DELETE'});for(const f of ['key_moment','wish_burst','wish_wall','wish_backup'])console.log(f,await flag(f,false));
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const errs=[];
 const p=await b.newPage({viewport:{width:1792,height:448}});p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>['error','warning'].includes(m.type())&&errs.push(m.text().slice(0,300)));
 const st=()=>p.evaluate(()=>({bd:document.querySelector('[data-led-backdrop]').dataset.ledBackdrop,stage:document.querySelector('main').dataset.ledStage,km:document.querySelector('main').dataset.kmPhase,pills:document.querySelectorAll('.led-pills [data-wish-id]').length,full:document.querySelectorAll('.led-full [data-wish-id]').length,e:document.querySelector('[data-energy]')?.dataset.energy}));
 const shot=n=>p.screenshot({path:`${S}/g-${n}.png`});
 await p.goto(B+'/wall');await p.waitForTimeout(5000);await shot('qr');console.log(await st());
 for(let i=0;i<90;i++)await post('Lời chúc thử số '+(i+1));
 await flag('wish_wall',true);await p.waitForTimeout(6000);await shot('low');console.log(await st());
 await p.waitForTimeout(25000);await shot('mid');console.log('90',await st());
 const t=Date.now();await flag('wish_backup',true);
 await p.waitForFunction(()=>+document.querySelector('[data-energy]').dataset.energy>.93,null,{timeout:120000});await shot('high');
 await p.waitForSelector('[data-led-stage=full-charge]',{timeout:120000});console.log('auto after',(Date.now()-t)/1000);await p.waitForTimeout(500);await shot('charge');
 await p.waitForSelector('[data-led-stage=full-open]');await p.waitForTimeout(5000);await shot('full');console.log('full',await st());
 console.log('fps',await p.evaluate(()=>new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;performance.now()-t>3000?r(n/3):requestAnimationFrame(f)};f()})));
 console.log('errors',errs);await b.close()})()
