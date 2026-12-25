// SPDX-License-Identifier: MIT
// Where every design lands on every printed sheet, in millimetres from the top left. Nothing here draws.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.JagoPrintPlan=factory();})(typeof globalThis==='object'?globalThis:this,()=>{
 const papers={a4:['A4',210,297],a3:['A3',297,420],a5:['A5',148,210],letter:['US Letter',215.9,279.4],tabloid:['US Tabloid',279.4,431.8],sra3:['SRA3',320,450]};
 const MARK=5,GAP=2;
 // Short lines outside each corner, starting clear of the bleed.
 function crops(x,y,w,h,bleed){const g=Math.max(GAP,bleed+1),out=[];for(const [cx,sx]of [[x,-1],[x+w,1]])for(const [cy,sy]of [[y,-1],[y+h,1]])out.push([cx+sx*g,cy,cx+sx*(g+MARK),cy],[cx,cy+sy*g,cx,cy+sy*(g+MARK)]);return out}
 // designs: [{ratio}] width over height. Returns {pages:[{w,h,items,marks,folds}], note}
 function plan(o,designs){
  const bleed=o.bleed||0,marks=!!o.marks,edge=marks?Math.max(GAP,bleed+1)+MARK+2:bleed;
  if(!designs.length)throw Error('Add a design first.');
  if(o.mode==='single')return{pages:designs.map((d,i)=>{const w=o.width,h=w/d.ratio;return{w:w+edge*2,h:h+edge*2,trim:[edge,edge,w,h],items:[{design:i,x:edge,y:edge,w,h,bleed}],marks:marks?crops(edge,edge,w,h,bleed):[],folds:[]}})};
  const [,pw,ph]=papers[o.paper]||papers.a4;
  if(o.mode==='repeat'){
   const pages=[],margin=Math.max(5,edge),space=Math.max(o.space||0,bleed*2),kinds=o.fill==='each'?designs.map((_,i)=>[i]):[designs.map((_,i)=>i)];
   for(const group of kinds){const w=o.width,h=Math.max(...group.map(i=>w/designs[i].ratio)),count=(W,H)=>[Math.floor((W-margin*2+space)/(w+space)+1e-6),Math.floor((H-margin*2+space)/(h+space)+1e-6)],up=count(pw,ph),side=count(ph,pw),turned=side[0]*side[1]>up[0]*up[1],[cols,rows]=turned?side:up,W=turned?ph:pw,H=turned?pw:ph;if(cols<1||rows<1)throw Error('That size does not fit on this paper. Make it smaller or choose bigger paper.');
    const x0=(W-cols*w-(cols-1)*space)/2,y0=(H-rows*h-(rows-1)*space)/2,wanted=o.fill==='each'?cols*rows:group.length;for(let n=0;n<wanted;n+=cols*rows){const items=[],lines=[];for(let k=0;k<cols*rows&&n+k<wanted;k++){const design=group[(n+k)%group.length],c=k%cols,r=Math.floor(k/cols),dh=w/designs[design].ratio;items.push({design,x:x0+c*(w+space),y:y0+r*(h+space)+(h-dh)/2,w,h:dh,bleed:Math.min(bleed,space/2||bleed)})}
     // Cut lines sit in the margins only, so nothing is printed between the pieces.
     if(marks){const g=Math.max(1,bleed+1),used=[Math.min(cols,items.length),Math.ceil(items.length/cols)],R=x0+used[0]*(w+space)-space,B=y0+used[1]*(h+space)-space;for(let c=0;c<used[0];c++)for(const x of [x0+c*(w+space),x0+c*(w+space)+w])lines.push([x,y0-g-MARK,x,y0-g],[x,B+g,x,B+g+MARK]);for(let r=0;r<used[1];r++)for(const y of [y0+r*(h+space),y0+r*(h+space)+h])lines.push([x0-g-MARK,y,x0-g,y],[R+g,y,R+g+MARK,y])}
     pages.push({w:W,h:H,items,marks:lines,folds:[]})}}
   return{pages,note:pages[0].items.length+' on a sheet'}}
  const W=ph,H=pw,margin=o.margin??5,put=(design,x,y,w,h,turn=0)=>{if(design==null||design>=designs.length)return null;const r=designs[design].ratio,k=Math.min((w-margin*2)/r,h-margin*2),iw=k*r;return{design,x:x+(w-iw)/2,y:y+(h-k)/2,w:iw,h:k,bleed:0,turn}};
  if(o.mode==='booklet'){const n=Math.max(4,Math.ceil(designs.length/4)*4),pages=[],spare=n-designs.length,at=p=>{if(!spare||!o.coverLast)return p;return p===n-1?designs.length-1:p>=designs.length-1?null:p};
   for(let s=0;s<n/4;s++){const outer=[n-1-2*s,2*s],inner=[2*s+1,n-2-2*s];for(const [l,r]of [outer,inner])pages.push({w:W,h:H,items:[put(at(l),0,0,W/2,H),put(at(r),W/2,0,W/2,H)].filter(Boolean),marks:[],folds:[[W/2,0,W/2,H]]})}
   return{pages,note:n/4+(n===4?' sheet':' sheets')+', printed on both sides'+(spare?' · '+spare+(spare===1?' blank page':' blank pages'):'')}}
  if(o.mode==='zine'){const w=W/4,h=H/2,top=[4,3,2,1],low=[5,6,7,0],items=[];for(let c=0;c<4;c++)items.push(put(top[c],c*w,0,w,h,180),put(low[c],c*w,h,w,h));return{pages:[{w:W,h:H,items:items.filter(Boolean),marks:[],folds:[[W/4,0,W/4,H],[W/2,0,W/2,H],[W*3/4,0,W*3/4,H],[0,h,W/4,h],[W*3/4,h,W,h]],cut:[[W/4,h,W*3/4,h]]}],note:designs.length>8?'Only the first 8 designs fit':designs.length<8?8-designs.length+' panels are blank':'One sheet, printed on one side'}}
  throw Error('Choose a kind of print.');
 }
 return{papers,plan,crops};
});
