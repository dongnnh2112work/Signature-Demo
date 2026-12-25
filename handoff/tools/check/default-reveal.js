const {chromium}=require('playwright');const S=process.argv[2];const B='http://localhost:3123';
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:896,height:224}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));
const f={wish_wall:true,wish_burst:true,wish_backup:true};await p.route('**/api/key-moment*',r=>r.fulfill({json:{active:!!f[new URL(r.request().url()).searchParams.get('flag')]}}));
await p.goto(B+'/wall');await p.waitForSelector('[data-led-stage=full-open]');await p.waitForTimeout(3000);f.key_moment=true;
await p.waitForSelector('[data-km-phase=fly]');const t=Date.now();console.log('star',await p.locator('.led-star-vortex').count(),'wishes',await p.locator('.led-m-vortex').count());
await p.waitForSelector('.led-reward-vortex');console.log('reveal after ms',Date.now()-t);await p.waitForTimeout(3500);await p.screenshot({path:S+'/def.png'});console.log('errors',errs);await b.close()})()
