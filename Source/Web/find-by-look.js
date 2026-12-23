// SPDX-License-Identifier: MIT
// Find artwork by the colours in it, its shape, or its likeness to another piece.
// Every colour that covers a real part of the picture counts, so a red poppy in a green field is found under red and under green.
const LOOK_NONE={orientation:'',alpha:'',colour:'',tolerance:50,similar:'',maxDistance:8};
const LOOK_COLOURS=[['Red','#d13b2e'],['Orange','#ea7f22'],['Yellow','#f0c332'],['Green','#4a9a4c'],['Teal','#1f9a94'],['Blue','#2f6cc0'],['Purple','#7d4fb3'],['Pink','#e2769f'],['Brown','#7b4d2b'],['Black','#141414'],['Grey','#8b8b8b'],['White','#fafafa']];
const lookStamp=a=>a.stamp||'embedded:'+a.size,lookArtwork=a=>!!a&&!a.missing&&(a.type==='image'||!!a.preview),lookRead=a=>a.creativeMetadata?.stamp===lookStamp(a)&&Array.isArray(a.creativeMetadata.palette);
const lookActive=()=>!!(creativeSearch.orientation||creativeSearch.alpha||creativeSearch.colour||creativeSearch.similar);
const lookRGB=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),lookHex=c=>'#'+c.slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
function lookLab([r,g,b]){const f=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;r=f(r);g=f(g);b=f(b);const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459248*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];}
// Hue matters more than brightness: a dark and a light red are both red, a red and a brown are not.
const lookGap=(a,b)=>Math.hypot((a[0]-b[0])*.55,(a[1]-b[1])*1.6,(a[2]-b[2])*1.6);
// Groups pixels into cells, then joins near neighbours, biggest first. The same picture always gives the same colours.
function lookPalette(pixels){
 const cells=new Map();let total=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]<128)continue;total++;const key=(pixels[i]>>4)<<8|(pixels[i+1]>>4)<<4|pixels[i+2]>>4,c=cells.get(key)||[0,0,0,0];c[0]+=pixels[i];c[1]+=pixels[i+1];c[2]+=pixels[i+2];c[3]++;cells.set(key,c);}
 const groups=[];for(const c of [...cells.values()].sort((a,b)=>b[3]-a[3])){const rgb=[c[0]/c[3],c[1]/c[3],c[2]/c[3]],lab=lookLab(rgb),near=groups.map(g=>[lookGap(g.lab,lab),g]).sort((a,b)=>a[0]-b[0])[0];if(near&&near[0]<.085){near[1].n+=c[3];}else groups.push({rgb,lab,n:c[3]});}
 return groups.sort((a,b)=>b.n-a.n).filter(g=>g.n/total>=.012).slice(0,8).map(g=>[...g.rgb.map(Math.round),Math.round(g.n/total*1000)/1000]);
}
async function creativeInspect(a){
 const stamp=lookStamp(a);if(lookRead(a))return a.creativeMetadata;const im=await imageFor(a),side=64,c=document.createElement('canvas');c.width=c.height=side;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,side,side);const pixels=ctx.getImageData(0,0,side,side).data;
 let alpha=false,r=0,g=0,b=0,count=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]<250)alpha=true;if(pixels[i+3]<20)continue;r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];count++;}count||=1;
 const raw={width:im.originalWidth||im.naturalWidth||im.width,height:im.originalHeight||im.naturalHeight||im.height};a.projectMetadata={...a.projectMetadata,...raw};a.creativeMetadata={stamp,...raw,alpha,colour:[r,g,b].map(v=>Math.round(v/count)),palette:lookPalette(pixels)};await workflowVisual(a);return a.creativeMetadata;
}
function lookScore(a,hex,tolerance){const want=lookLab(lookRGB(hex)),reach=.05+tolerance/100*.2;let score=0;for(const c of a.creativeMetadata.palette||[]){const gap=lookGap(lookLab(c),want);if(gap<=reach)score+=Math.sqrt(c[3])*(1-gap/reach*.6);}return score;}
const creativeFilteredBefore=filtered;filtered=function(){
 const list=creativeFilteredBefore(),f=creativeSearch;if(!lookActive())return list;const reference=asset(f.similar),scores=new Map();
 const found=list.filter(a=>{const m=a.creativeMetadata;if(!lookRead(a))return false;
  if(f.orientation==='landscape'&&m.width<=m.height||f.orientation==='portrait'&&m.height<=m.width||f.orientation==='square'&&Math.abs(m.width/m.height-1)>.05)return false;
  if(f.alpha==='yes'&&!m.alpha||f.alpha==='no'&&m.alpha)return false;
  if(f.colour){const s=lookScore(a,f.colour,f.tolerance);if(!s)return false;scores.set(a,s);}
  if(f.similar){const one=a.visualFingerprint,two=reference?.visualFingerprint;if(!one||!two||JagoWorkflowModel.distance(one.hash,two.hash)>f.maxDistance)return false;}
  return true;});
 return f.colour?found.sort((a,b)=>scores.get(b)-scores.get(a)):found;
};
// Shows what is already known at once, then reads the rest and fills the results in.
let lookRun=0;
async function lookApply(change){
 creativeSearch={...LOOK_NONE,...creativeSearch,...change};const run=++lookRun,project=projectHome().id;if($('dialog').open)$('dialog').close();setWorkspace('library');page=0;renderLibrary();if(!lookActive())return;
 const wanted=creativeFilteredBefore().filter(a=>lookArtwork(a)&&!lookRead(a)),reference=asset(creativeSearch.similar);if(reference&&!lookRead(reference))wanted.unshift(reference);if(!wanted.length)return;
 let failed=0,drawn=Date.now();for(const [i,a]of wanted.entries()){if(run!==lookRun||project!==projectHome().id)return;try{await creativeInspect(a);}catch{failed++;}if(i%5===4)await exportYield();if(Date.now()-drawn>1200){drawn=Date.now();renderLibrary();notice('Reading colours… '+(i+1)+' of '+wanted.length);}}
 if(run!==lookRun)return;mark();renderLibrary();if(wanted.length>20||failed)notice((wanted.length-failed)+' pictures read'+(failed?' · '+failed+' could not be opened':'')+'.');
}
const lookClear=()=>{lookRun++;creativeSearch={...LOOK_NONE};page=0;renderLibrary();};
function lookSwatches(){const row=document.createElement('div');row.className='lookSwatches';row.setAttribute('role','group');row.setAttribute('aria-label','Find by colour');for(const [name,hex]of LOOK_COLOURS){const b=document.createElement('button');b.type='button';b.className='lookSwatch';b.style.setProperty('--swatch',hex);b.title=name;b.setAttribute('aria-label',name);b.dataset.colour=hex;b.onclick=()=>lookApply({colour:creativeSearch.colour===hex?'':hex});row.append(b);}return row;}
function lookFilterRow(){const box=document.createElement('div');box.className='lookFilter';box.innerHTML='<strong>Colour in the picture</strong>';const more=document.createElement('button');more.id='lookMore';more.textContent='More ways to match…';more.onclick=creativeSearchDialog;box.append(lookSwatches(),more);return box;}
function creativeSearchDialog(){
 const f=creativeSearch;dialog('<h2>Find by look</h2><p>Results show best matches first. Pictures are read on this computer the first time they are needed.</p><div class="creativeForm"><label class="lookWide"><span><input id="creativeUseColour" type="checkbox" '+(f.colour?'checked':'')+'> Contains this colour</span></label><div id="lookRow" class="lookWide"></div><label>Exact colour<input id="creativeColour" type="color" value="'+(f.colour||'#2f6cc0')+'"></label><label>How close<input id="creativeTolerance" type="range" min="5" max="100" value="'+f.tolerance+'"><span class="lookEnds"><small>Exact</small><small>Loose</small></span></label><label>Shape<select id="creativeOrientation"><option value="">Any</option><option value="landscape">Landscape</option><option value="portrait">Portrait</option><option value="square">Square</option></select></label><label>Transparency<select id="creativeAlpha"><option value="">Any</option><option value="yes">Has transparency</option><option value="no">Opaque</option></select></label><label class="lookWide">Looks like<select id="creativeSimilar"><option value="">Anything</option>'+state.assets.filter(lookArtwork).slice(0,2000).map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label></div><div class="workflowActions"><button id="creativeSearchApply" class="primary">Find</button><button id="creativeSearchClear">Clear</button></div>');
 $('creativeOrientation').value=f.orientation;$('creativeAlpha').value=f.alpha;$('creativeSimilar').value=f.similar;const row=lookSwatches();$('lookRow').append(row);for(const b of row.children)b.onclick=()=>{$('creativeColour').value=b.dataset.colour;$('creativeUseColour').checked=true;};
 $('creativeColour').oninput=$('creativeTolerance').oninput=()=>$('creativeUseColour').checked=true;
 $('creativeSearchApply').onclick=()=>lookApply({orientation:$('creativeOrientation').value,alpha:$('creativeAlpha').value,colour:$('creativeUseColour').checked?$('creativeColour').value:'',tolerance:+$('creativeTolerance').value,similar:$('creativeSimilar').value});$('creativeSearchClear').onclick=()=>{$('dialog').close();lookClear();};
}
const creativeResetBefore=resetCatalog;resetCatalog=function(){lookRun++;creativeResetBefore();creativeSearch={...LOOK_NONE};};
const creativeLibraryBefore=renderLibrary;renderLibrary=function(){
 creativeLibraryBefore();if(lookActive()){const b=reviewButton('Clear look',lookClear);b.id='lookClear';$('filterSummary').append(' · Found by look ',b);}
 for(const b of document.querySelectorAll('#filterMenu .lookSwatch'))b.setAttribute('aria-pressed',String(b.dataset.colour===creativeSearch.colour));
 for(const card of $('grid').querySelectorAll('[data-id]')){card.draggable=true;card.addEventListener('dragstart',e=>{const keys=selected.has(card.dataset.id)?[...selected]:[card.dataset.id];e.dataTransfer.setData('application/jago-assets',JSON.stringify(keys));});}
};
// Saved views remember the look too.
const lookSnapshotBefore=catalogueSnapshot;catalogueSnapshot=function(){return {...lookSnapshotBefore(),...(lookActive()?{look:{...creativeSearch}}:{})};};
const lookViewBefore=applySavedView;applySavedView=function(v){lookViewBefore(v);const l=v?.look;if(!l||typeof l!=='object')return;const one=(x,list)=>list.includes(x)?x:'';lookApply({orientation:one(l.orientation,['landscape','portrait','square']),alpha:one(l.alpha,['yes','no']),colour:/^#[0-9a-f]{6}$/i.test(l.colour)?l.colour:'',tolerance:Math.max(5,Math.min(100,+l.tolerance||50)),similar:typeof l.similar==='string'&&asset(l.similar)?l.similar:''});};
// The chosen picture shows its colours. Click one to copy it, or find more like it.
const lookDetailsBefore=renderDetails;renderDetails=function(){
 lookDetailsBefore();const a=asset(focus);if(!lookArtwork(a))return;const box=document.createElement('div');box.className='lookPalette';box.setAttribute('aria-label','Colours in this picture');$('details').append(box);
 const show=()=>{if(!box.isConnected||asset(focus)!==a)return;box.replaceChildren(...a.creativeMetadata.palette.map(c=>{const hex=lookHex(c),b=document.createElement('button');b.type='button';b.className='lookSwatch';b.style.setProperty('--swatch',hex);b.style.flexGrow=Math.max(1,c[3]*12);b.title=hex+' · '+Math.round(c[3]*100)+'% · find more with this colour';b.setAttribute('aria-label','Find artwork with '+hex);b.dataset.colour=hex;b.onclick=()=>lookApply({colour:hex});return b;}));const copy=document.createElement('button');copy.type='button';copy.className='lookCopy';copy.textContent='Copy colours';copy.onclick=async()=>{const codes=a.creativeMetadata.palette.map(lookHex).join(', ');try{await navigator.clipboard.writeText(codes);notice('Copied '+codes);}catch{notice(codes);}};box.append(copy);};
 if(lookRead(a))show();else creativeInspect(a).then(show).catch(()=>box.remove());
};
