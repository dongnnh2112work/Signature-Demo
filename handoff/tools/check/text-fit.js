// Many realistic and hostile wishes: does every chip hold its words, inside, at N=300?
const {chromium}=require('playwright');const S=process.argv[2];const B='http://localhost:3123';const {writeFileSync}=require('fs');
const W="chúc mừng năm mới bình an hạnh phúc thịnh vượng sức khoẻ dồi dào gia đình công ty phát triển vững mạnh tấn tài lộc vạn sự như ý những người thương yêu luôn cười thật nhiều Đường Trường ƯỚC MƠ thành 2027 S-REWARD tuyệt vời!".split(" ");
let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;
const mk=()=>{let t=W[r()*W.length|0];const L=8+r()*42;for(;;){const w=(r()<.06?"- ":"")+W[r()*W.length|0];if((t+" "+w).length>L)break;t+=" "+w}return r()<.1?t.toUpperCase():t};
const rows=Array.from({length:300},(_,i)=>({id:crypto.randomUUID(),message:i<4?["Đ".repeat(50),"W".repeat(50),"Nghiêng nghiêng nghiêng nghiêng nghiêng nghiêng ng","MỪNG XUÂN - "+"PHÁT ĐẠT ".repeat(4).trim()][i]:mk(),created_at:new Date(1.76e12+i*1000).toISOString()}));
(async()=>{const b=await chromium.launch();const out=await Promise.all([24,45,120,300].map(async n=>{
 const p=await b.newPage({viewport:{width:3584,height:896}});
 await p.route('**/api/signatures*',x=>x.fulfill({json:{rows:rows.slice(0,n)}}));await p.route('**/api/key-moment*',x=>x.fulfill({json:{active:!x.request().url().includes('key_moment')}}));
 await p.goto(B+'/wall');await p.waitForTimeout(9000);await p.screenshot({path:`${S}/fit-${n}.png`});
 return p.evaluate(n=>{const c=[...document.querySelectorAll('.led-full article')];const bad=[];for(const a of c){const chip=a.querySelector('.led-chip')||a.querySelector('.led-pill-copy');const R=chip.getBoundingClientRect();const g=document.createRange();g.selectNodeContents(chip);const T=[...g.getClientRects()];const fs=parseFloat(getComputedStyle(chip.querySelector('p')).fontSize);
  const t=Math.min(...T.map(x=>x.top)),bo=Math.max(...T.map(x=>x.bottom)),l=Math.min(...T.map(x=>x.left)),ri=Math.max(...T.map(x=>x.right));if(t<R.top-1||bo>R.bottom+1||l<R.left||ri>R.right)bad.push([chip.innerText,Math.round(R.top-t),Math.round(bo-R.bottom)]);}
  const f=document.querySelector('.led-pill-body');return JSON.stringify({n,shown:c.length,bodyPx:f&&getComputedStyle(f).fontSize,bad:bad.length,ex:bad.slice(0,5)})},n)}));console.log(out.join("\n"));await b.close()})()
