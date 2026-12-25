// SPDX-License-Identifier: MIT
// Effects any Production layer can carry. They sit in `layer.fx` and are absent until used, so earlier designs draw as before.
const LayerEffects=(()=>{
 const blends={'source-over':'Normal',multiply:'Multiply · darkens',screen:'Screen · lightens',overlay:'Overlay','soft-light':'Soft light','hard-light':'Hard light',darken:'Darken only',lighten:'Lighten only','color-dodge':'Glow',difference:'Difference',luminosity:'Brightness only',color:'Colour only'};
 const hex=v=>/^#[0-9a-f]{6}$/i.test(v||''),num=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
 const ranges={bright:[0,2],contrast:[0,2],rich:[0,2],blur:[0,200]},shadow0=()=>({x:0,y:12,blur:24,colour:'#101418',strength:.35}),outline0=()=>({width:8,colour:'#ffffff'}),duo0=()=>({dark:'#241c4e',light:'#ffb45c'}),grade0=l=>({to:l.kind==='text'?'#f2a516':'#2d5c88',angle:90});
 function check(l){
  for(const k of ['flipX','flipY'])if(l[k]!==undefined&&typeof l[k]!=='boolean')throw Error('Invalid layer flip.');
  if(l.curve!==undefined&&!num(l.curve,-360,360))throw Error('Invalid text curve.');
  if(l.grade!==undefined&&(!l.grade||!hex(l.grade.to)||!num(l.grade.angle,-360,360)))throw Error('Invalid layer gradient.');
  const f=l.fx;if(f===undefined)return;if(!f||typeof f!=='object')throw Error('Invalid layer effects.');
  if(f.blend!==undefined&&!blends[f.blend])throw Error('Invalid layer blend.');
  for(const [k,[a,b]]of Object.entries(ranges))if(f[k]!==undefined&&!num(f[k],a,b))throw Error('Invalid picture adjustment.');
  if(f.shadow&&(!num(f.shadow.x,-1000,1000)||!num(f.shadow.y,-1000,1000)||!num(f.shadow.blur,0,1000)||!hex(f.shadow.colour)||!num(f.shadow.strength,0,1)))throw Error('Invalid layer shadow.');
  if(f.outline&&(!num(f.outline.width,0,400)||!hex(f.outline.colour)))throw Error('Invalid layer outline.');
  if(f.duo&&(!hex(f.duo.dark)||!hex(f.duo.light)))throw Error('Invalid two-colour print.');
 }
 const used=l=>!!(l.fx&&Object.values(l.fx).some(v=>v!==undefined&&v!==false));
 const flip=(ctx,l)=>{if(!l.flipX&&!l.flipY)return;ctx.translate(l.x+l.w/2,l.y+l.h/2);ctx.scale(l.flipX?-1:1,l.flipY?-1:1);ctx.translate(-l.x-l.w/2,-l.y-l.h/2)};
 // A second colour across a shape or words, at an angle: 90 runs downwards.
 function colour(ctx,l,base){if(!l.grade)return base;const a=l.grade.angle*Math.PI/180,cx=l.x+l.w/2,cy=l.y+l.h/2,r=(Math.abs(Math.cos(a))*l.w+Math.abs(Math.sin(a))*l.h)/2,g=ctx.createLinearGradient(cx-Math.cos(a)*r,cy-Math.sin(a)*r,cx+Math.cos(a)*r,cy+Math.sin(a)*r);g.addColorStop(0,base);g.addColorStop(1,l.grade.to);return g}
 // Words along an arc. The curve is how many degrees the line turns; the box holds its middle.
 function curved(ctx,l){const words=l.text.replaceAll('\n',' '),letters=[...words],space=l.spacing||0;ctx.letterSpacing='0px';ctx.textAlign='center';ctx.textBaseline='alphabetic';const widths=letters.map((c,i)=>ctx.measureText(letters.slice(0,i+1).join('')).width-ctx.measureText(letters.slice(0,i).join('')).width+space),total=widths.reduce((a,b)=>a+b,0)||1,turn=l.curve*Math.PI/180,R=total/turn,cx=l.x+l.w/2,sag=R*(1-Math.cos(turn/2)),base=l.y+l.h/2+l.size*.35-sag/2;let at=-total/2;letters.forEach((c,i)=>{const mid=(at+widths[i]/2)/R;ctx.save();ctx.translate(cx+Math.sin(mid)*R,base+R*(1-Math.cos(mid)));ctx.rotate(mid);ctx.fillText(c,0,0);ctx.restore();at+=widths[i]})}
 const spare=(like)=>{const c=document.createElement('canvas');c.width=like.width;c.height=like.height;return c};
 // The layer is drawn alone first, then adjusted, outlined, shadowed and laid down.
 async function lay(ctx,l,scale,layout,selection){
  const f=l.fx,c=spare(ctx.canvas),plain={...l,opacity:1,fx:undefined};await paint(c.getContext('2d'),scale,selection&&'quiet',{...layout,transparent:true,boardClip:null,boardMarks:null,layers:[plain]});if(plain.font&&plain.font!==l.font)l.font=plain.font;if(plain.placement&&l.placement)Object.assign(l.placement,plain.placement);
  let art=c;
  if(f.duo){const g=art.getContext('2d'),pixels=g.getImageData(0,0,c.width,c.height),d=pixels.data,a=[1,3,5].map(i=>parseInt(f.duo.dark.slice(i,i+2),16)),b=[1,3,5].map(i=>parseInt(f.duo.light.slice(i,i+2),16)),con=f.contrast??1,br=f.bright??1;for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const t=Math.max(0,Math.min(1,((d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255*br-.5)*con+.5));for(let k=0;k<3;k++)d[i+k]=a[k]+(b[k]-a[k])*t}g.putImageData(pixels,0,0)}
  const filter=[!f.duo&&f.bright!==undefined&&f.bright!==1?'brightness('+f.bright+')':'',!f.duo&&f.contrast!==undefined&&f.contrast!==1?'contrast('+f.contrast+')':'',f.rich!==undefined&&f.rich!==1?'saturate('+f.rich+')':'',f.blur?'blur('+f.blur*scale+'px)':''].filter(Boolean).join(' ');
  if(filter){const n=spare(c),g=n.getContext('2d');g.filter=filter;g.drawImage(art,0,0);art=n}
  if(f.outline?.width){const n=spare(c),g=n.getContext('2d'),r=f.outline.width*scale,steps=Math.max(16,Math.min(48,Math.round(r*2)));for(const k of r>6?[.5,1]:[1])for(let i=0;i<steps;i++){const a=i/steps*Math.PI*2;g.drawImage(art,Math.cos(a)*r*k,Math.sin(a)*r*k)}g.globalCompositeOperation='source-in';g.fillStyle=f.outline.colour;g.fillRect(0,0,n.width,n.height);g.globalCompositeOperation='source-over';g.drawImage(art,0,0);art=n}
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=l.opacity;ctx.globalCompositeOperation=f.blend||'source-over';
  if(f.shadow){ctx.shadowColor=f.shadow.colour+Math.round(f.shadow.strength*255).toString(16).padStart(2,'0');ctx.shadowBlur=f.shadow.blur*scale;ctx.shadowOffsetX=f.shadow.x*scale;ctx.shadowOffsetY=f.shadow.y*scale}
  ctx.drawImage(art,0,0);ctx.restore();
 }
 /* ---------- Controls ---------- */
 const open=new Set();
 function controls(){
  const l=layer();if(!l)return;const f=l.fx||{},host=document.createElement('div');host.className='layerLook';
  const slide=(key,label,value,min,max,step)=>'<label>'+label+'<input data-look="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>',tint=(key,label,value)=>'<label>'+label+'<input data-look="'+key+'" type="color" value="'+value+'"></label>',tick=(key,label,on)=>'<label class="inlineCheck"><input data-look="'+key+'" type="checkbox" '+(on?'checked':'')+'> '+label+'</label>',fold=(key,title,on,body)=>'<details data-look-fold="'+key+'" '+(open.has(key)||on&&open.has('*')?'open':'')+'><summary>'+title+(on?' <em>on</em>':'')+'</summary>'+body+'</details>';
  host.innerHTML='<div class="toolbar"><button data-look-flip="flipX" aria-pressed="'+!!l.flipX+'">Flip across</button><button data-look-flip="flipY" aria-pressed="'+!!l.flipY+'">Flip over</button></div>'
   +(l.kind==='text'?slide('curve','Curve the words',l.curve||0,-340,340,5):'')
   +'<label>Mix with what is under it<select data-look="blend">'+Object.entries(blends).map(([k,n])=>'<option value="'+k+'" '+((f.blend||'source-over')===k?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'
   +(l.kind!=='image'&&l.shape!=='line'?fold('grade','Second colour',!!l.grade,tick('grade','Blend into another colour',l.grade)+(l.grade?tint('grade.to','Into',l.grade.to)+slide('grade.angle','Direction',l.grade.angle,0,360,5):'')):'')
   +(l.kind==='image'?fold('photo','Adjust the picture',['bright','contrast','rich','duo'].some(k=>f[k]!==undefined),slide('bright','Brightness',f.bright??1,0,2,.02)+slide('contrast','Contrast',f.contrast??1,0,2,.02)+slide('rich','Colour strength',f.rich??1,0,2,.02)+tick('duo','Print in two colours',f.duo)+(f.duo?tint('duo.dark','Dark ink',f.duo.dark)+tint('duo.light','Light ink',f.duo.light):'')):'')
   +fold('outline','Outline',!!f.outline,tick('outline',l.kind==='image'?'Sticker edge':'Outline',f.outline)+(f.outline?slide('outline.width','Thickness',f.outline.width,1,80,1)+tint('outline.colour','Colour',f.outline.colour):''))
   +fold('shadow','Shadow',!!f.shadow,tick('shadow','Cast a shadow',f.shadow)+(f.shadow?slide('shadow.strength','Strength',f.shadow.strength,0,1,.01)+slide('shadow.blur','Softness',f.shadow.blur,0,120,1)+slide('shadow.x','Across',f.shadow.x,-120,120,1)+slide('shadow.y','Down',f.shadow.y,-120,120,1)+tint('shadow.colour','Colour',f.shadow.colour):''))
   +fold('soften','Blur',!!f.blur,slide('blur','Amount',f.blur||0,0,60,.5));
  $('layerDetails').append(host);
  host.querySelectorAll('[data-look-fold]').forEach(d=>d.ontoggle=()=>d.open?open.add(d.dataset.lookFold):open.delete(d.dataset.lookFold));
  host.querySelectorAll('[data-look-flip]').forEach(b=>b.onclick=()=>{checkpoint();const k=b.dataset.lookFlip;if(l[k])delete l[k];else l[k]=true;mark();renderLayerDetails();draw()});
  const starts={shadow:shadow0,outline:outline0,duo:duo0};
  host.querySelectorAll('[data-look]').forEach(el=>{const key=el.dataset.look,[part,field]=key.split('.');let started=false;const put=()=>{
    if(!started){checkpoint();started=true}const value=el.type==='range'?+el.value:el.type==='checkbox'?el.checked:el.value;
    if(part==='curve'){if(value)l.curve=value;else delete l.curve}
    else if(part==='grade'){if(field)l.grade={...l.grade,[field]:value};else if(value)l.grade=grade0(l);else delete l.grade}
    else{const next={...(l.fx||{})};if(field)next[part]={...next[part],[field]:value};else if(starts[part]){if(value)next[part]=starts[part]();else delete next[part]}else if(part==='blend'){if(value==='source-over')delete next.blend;else next.blend=value}else if(value===(part==='blur'?0:1))delete next[part];else next[part]=value;if(Object.keys(next).length)l.fx=next;else delete l.fx}
    mark();draw()};
   if(el.type==='checkbox'||el.tagName==='SELECT')el.onchange=()=>{put();renderLayerDetails()};else{el.oninput=put;el.onchange=()=>{started=false}}});
 }
 return{check,used,flip,colour,curved,lay,controls,blends};
})();
{const before=extraLayerControls;extraLayerControls=function(){before();LayerEffects.controls()}}
