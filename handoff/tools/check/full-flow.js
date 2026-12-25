// DELETES EVERY WISH on the server it talks to. Run only against a server started WITHOUT .env.local.
if (process.env.LOCAL_STORE_OK !== "1") { console.error("Script nay XOA HET loi chuc. Chi chay voi server khong co .env.local, roi dat LOCAL_STORE_OK=1."); process.exit(1); }

const {chromium}=require('playwright');const S=process.argv[2];const B='http://localhost:3123';
const post=(m)=>fetch(B+'/api/signatures',{method:'POST',headers:{'Content-Type':'application/json','x-client-id':crypto.randomUUID()},body:JSON.stringify({message:m})}).then(r=>r.status);
const flag=(flag,active)=>fetch(B+'/api/key-moment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({flag,active})});
(async()=>{
 await fetch(B+'/api/signatures',{method:'DELETE'});for(const f of ['key_moment','wish_burst','wish_wall','wish_backup'])await flag(f,false);
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const errs=[];
 const p=await b.newPage({viewport:{width:896,height:224}});const a=await b.newPage({viewport:{width:1000,height:900}});
 for(const [n,x] of [['wall',p],['admin',a]]){x.on('pageerror',e=>errs.push(n+' '+e.message));x.on('console',m=>m.type()=='error'&&errs.push(n+' '+m.text()));}
 const st=()=>p.evaluate(()=>({stage:document.querySelector('main').dataset.ledStage,km:document.querySelector('main').dataset.kmPhase,pills:document.querySelectorAll('.led-pills [data-wish-id]').length,full:document.querySelectorAll('.led-full [data-wish-id]').length,e:document.querySelector('[data-energy]')?.dataset.energy}));
 const ok=async(sel)=>{await a.click(sel);await a.getByRole('button',{name:'Xác nhận'}).click();};
 const go=id=>ok(`[data-led-goto=${id}]`);
 await p.goto(B+'/wall');await a.goto(B+'/admin');await p.waitForTimeout(1500);
 for(let i=0;i<120;i+=10)await Promise.all(Array.from({length:10},(_,j)=>post('Lời thử '+(i+j))));
 const t=Date.now();await go('energy');await p.waitForTimeout(3000);
 await ok('[data-led-backup]');await a.waitForTimeout(1500);await a.screenshot({path:S+'/adm.png'});
 await p.waitForSelector('[data-led-stage=full-open]',{timeout:90000});console.log('auto-burst s',(Date.now()-t)/1000);await p.waitForTimeout(2500);console.log('open',await st());
 await p.reload();await p.waitForTimeout(4000);console.log('reload',await st());
 await post('Đến muộn');await p.waitForTimeout(2500);console.log('late',await st());
 await go('reward');await p.waitForSelector('[data-km-phase=video]',{timeout:20000});console.log('reward',await st());
 await go('full');await p.waitForTimeout(2500);console.log('back full',await st());
 await go('qr');await p.waitForTimeout(2500);console.log('qr',await st(),'backup flag',await (await fetch(B+'/api/key-moment?flag=wish_backup')).json());
 await go('energy');await p.waitForTimeout(3000);console.log('again',await st());
 await go('full');await p.waitForSelector('[data-led-stage=full-open]');await p.waitForTimeout(2000);console.log('early burst',await st());
 console.log('errors',errs);await b.close()})()
