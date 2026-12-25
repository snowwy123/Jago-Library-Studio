const assert=require('node:assert/strict'),{plan,papers}=require('../Web/print-plan.cjs');
const many=(n,r=1/Math.SQRT2)=>Array.from({length:n},()=>({ratio:r}));
// Pages keep their size, with the bleed and marks outside it.
let p=plan({mode:'single',width:100,bleed:3,marks:true},many(2,2));assert.equal(p.pages.length,2);assert.deepEqual(p.pages[0].trim.slice(2),[100,50]);for(const [a,b,c,d]of p.pages[0].marks){const [x,y,w,h]=p.pages[0].trim;for(const [px,py]of [[a,b],[c,d]])assert.ok(px<=x-3||px>=x+w+3||py<=y-3||py>=y+h+3,'a crop mark sits in the bleed');}
// Repeats stay on the sheet and never overlap, bleed included.
for(const paper of Object.keys(papers))for(const width of [30,55,85])for(const space of [0,6]){p=plan({mode:'repeat',paper,width,bleed:3,marks:true,space,fill:'each'},many(1,85/55));const s=p.pages[0];for(const [n,i]of s.items.entries()){assert.ok(i.x-i.bleed>=0&&i.y-i.bleed>=0&&i.x+i.w+i.bleed<=s.w&&i.y+i.h+i.bleed<=s.h);for(const j of s.items.slice(n+1))assert.ok(i.x+i.w+i.bleed<=j.x-j.bleed+1e-6||j.x+j.w+j.bleed<=i.x-i.bleed+1e-6||i.y+i.h+i.bleed<=j.y-j.bleed+1e-6||j.y+j.h+j.bleed<=i.y-i.bleed+1e-6)}for(const m of s.marks)assert.ok(m.every((v,k)=>v>=0&&v<=(k%2?s.h:s.w)))}
assert.throws(()=>plan({mode:'repeat',paper:'a5',width:400,fill:'each'},many(1)),/does not fit/);
// Mixed designs carry on over as many sheets as they need.
p=plan({mode:'repeat',paper:'a4',width:85,space:6,fill:'mix'},many(23,85/55));assert.equal(p.pages.flatMap(s=>s.items).length,23);assert.deepEqual([...new Set(p.pages.flatMap(s=>s.items.map(i=>i.design)))].length,23);
// Folding a booklet gives the pages in order: unstack the sheets and read each leaf.
for(const n of [4,8,12]){p=plan({mode:'booklet',paper:'a4'},many(n));assert.equal(p.pages.length,n/2);const order=Array(n);for(let s=0;s<n/4;s++){const side=k=>p.pages[k].items.map(i=>i.design),[ol,or]=side(s*2),[il,ir]=side(s*2+1);order[2*s]=or;order[2*s+1]=il;order[n-2-2*s]=ir;order[n-1-2*s]=ol}assert.deepEqual(order,[...Array(n).keys()])}
p=plan({mode:'booklet',paper:'a4',coverLast:true},many(6));assert.deepEqual(p.pages[0].items.map(i=>i.design),[5,0]);assert.deepEqual(p.pages.flatMap(s=>s.items.map(i=>i.design)).sort(),[0,1,2,3,4,5]);
// A zine: every pair that ends up back to back shares a fold.
p=plan({mode:'zine',paper:'a4'},many(8));const at=d=>p.pages[0].items.find(i=>i.design===d);assert.equal(p.pages[0].items.length,8);for(const [a,b]of [[0,1],[2,3],[4,5],[6,7]]){const q=at(a),w=at(b),near=Math.hypot(q.x-w.x,q.y-w.y);assert.ok(near<110)}assert.deepEqual([1,2,3,4].map(d=>at(d).turn),[180,180,180,180]);
console.log('print plan ok');
