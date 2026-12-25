// SPDX-License-Identifier: MIT
// Links: anything on a design or a reference board can lead to a web page, an email address or another page of the same
// PDF. A link is one string on the layer or item: "https://…", "mailto:…" or "#" and the id of a design or board.
const LibraryLinks=(()=>{
 const WEB=/\b(?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi;
 function clean(value){let v=String(value||'').trim();if(!v)return'';if(/^#./.test(v))return v.slice(0,4001);if(/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(v))v='mailto:'+v;else if(!/^[a-z][a-z0-9+.-]*:/i.test(v))v='https://'+v;try{const u=new URL(v);if(!['http:','https:','mailto:'].includes(u.protocol)||u.protocol!=='mailto:'&&!/\.|^localhost$/.test(u.hostname))return null;return u.href.slice(0,2000);}catch{return null;}}
 const places=boards=>boards.map(b=>({id:b.id,name:b.name}));
 function describe(link,boards){if(!link)return'';if(link[0]==='#')return boards.find(b=>'#'+b.id===link)?.name||'A page that was removed';return link.replace(/^mailto:|^https?:\/\/(www\.)?/,'').replace(/\/$/,'');}
 function ask(current,others,kind,done){
  dialog('<h2>Link</h2><p>In an exported PDF, clicking this opens the place you choose.</p><label>Goes to<select id="linkKind"><option value="web">A web page or email address</option>'+others.map(b=>'<option value="#'+esc(b.id)+'">'+esc(kind+': '+b.name)+'</option>').join('')+'</select></label><label id="linkWebLabel">Address<input id="linkWeb" maxlength="2000" placeholder="example.com or name@example.com"></label><p id="linkStatus" role="status"></p><div class="toolbar"><button id="linkSave" class="primary">Save link</button><button id="linkRemove">Remove link</button></div>');
  const inside=current?.[0]==='#';$('linkKind').value=inside&&others.some(b=>'#'+b.id===current)?current:'web';$('linkWeb').value=inside?'':(current||'').replace(/^mailto:/,'');$('linkRemove').hidden=!current;
  const sync=()=>{$('linkStatus').textContent='';$('linkWebLabel').hidden=$('linkKind').value!=='web';};$('linkKind').onchange=sync;sync();if($('linkKind').value==='web')$('linkWeb').focus();
  const save=()=>{const v=$('linkKind').value==='web'?clean($('linkWeb').value):$('linkKind').value;if(!v){$('linkStatus').textContent='Type a web address such as example.com, or an email address.';return;}$('dialog').close();done(v);};
  $('linkSave').onclick=save;$('linkWeb').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save();}};$('linkRemove').onclick=()=>{$('dialog').close();done('');};
 }
 function follow(link,go){if(!link)return;if(link[0]==='#')go(link.slice(1));else{const safe=clean(link);if(safe)window.open(safe,'_blank','noopener');}}
 // One page of a PDF: words you can select and search, and the places that can be clicked.
 async function page(pdf,sheet,layout,fit,ids,shared){
  const {writer}=await pdfReady(),ctx=document.createElement('canvas').getContext('2d'),font=shared.font||=await pdf.embedFont(writer.StandardFonts.Helvetica),areas=[];
  const turn=(l,x,y)=>{const a=(l.rotation||0)*Math.PI/180,cx=l.x+l.w/2,cy=l.y+l.h/2,dx=x-cx,dy=y-cy;return[fit.x+(cx+dx*Math.cos(a)-dy*Math.sin(a))*fit.k,fit.y+(layout.height-(cy+dx*Math.sin(a)+dy*Math.cos(a)))*fit.k];};
  const area=(l,x,y,w,h,link,words)=>areas.push({link,words,corners:[turn(l,x,y),turn(l,x+w,y),turn(l,x,y+h),turn(l,x+w,y+h)]});
  for(const l of layout.layers){
   if(l.hidden)continue;
   const link=typeof l.link==='string'&&clean(l.link);if(link)area(l,l.x,l.y,l.w,l.h,link,l.text||'');
   if(l.kind!=='text'||!l.text||l.opacity===0)continue;
   ctx.font=`${l.weight||400} ${l.size}px "${String(l.font).replaceAll('"','')}",sans-serif`;ctx.letterSpacing=(l.spacing||0)+'px';
   for(const [i,line]of textLines(ctx,l).entries()){
    const y=l.y+i*l.size*(l.leading||1.25);if(y>=l.y+l.h&&!l.curve)break;if(!line.trim())continue;
    const wide=ctx.measureText(line).width,x=l.x+(l.align==='center'?(l.w-wide)/2:l.align==='right'?l.w-wide:0);
    if(!link)for(const m of line.matchAll(WEB)){const found=clean(m[0]);if(found)area(l,x+ctx.measureText(line.slice(0,m.index)).width,y,ctx.measureText(m[0]).width,l.size*1.15,found,m[0]);}
    const plain=line.replace(/\t/g,' ');let own;try{own=font.widthOfTextAtSize(plain,l.size*fit.k);}catch{shared.skipped=true;continue;}if(!own)continue;
    const [px,py]=turn(l,x,y+l.size*.82);
    sheet.pushOperators(writer.pushGraphicsState(),writer.setTextRenderingMode(3),writer.setCharacterSqueeze(Math.max(10,Math.min(400,wide*fit.k/own*100))));sheet.drawText(plain,{x:px,y:py,size:l.size*fit.k,font,rotate:writer.degrees(-(l.rotation||0))});sheet.pushOperators(writer.popGraphicsState());
   }
  }
  shared.later.push(pages=>{for(const a of areas){
   const xs=a.corners.map(c=>c[0]),ys=a.corners.map(c=>c[1]),at=a.link[0]==='#'?ids.indexOf(a.link.slice(1)):-1;if(a.link[0]==='#'&&at<0){shared.missing=(shared.missing||0)+1;continue;}
   const note={Type:'Annot',Subtype:'Link',Rect:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],QuadPoints:a.corners.flat(),Border:[0,0,0],F:4};if(a.words)note.Contents=writer.PDFHexString.fromText(a.words.slice(0,200));
   if(at>=0)note.Dest=[pages[at].ref,'Fit'];else note.A={Type:'Action',S:'URI',URI:writer.PDFString.of(a.link.replace(/\(/g,'%28').replace(/\)/g,'%29').replace(/\\/g,'%5C'))};
   sheet.node.addAnnot(pdf.context.register(pdf.context.obj(note)));shared.links=(shared.links||0)+1;
  }});
 }
 async function finish(pdf,boards,shared){
  const {writer}=await pdfReady(),pages=pdf.getPages();for(const run of shared.later)run(pages);if(pages.length<2)return;
  const c=pdf.context,root=c.nextRef(),refs=boards.map(()=>c.nextRef());
  boards.forEach((b,i)=>c.assign(refs[i],c.obj({Title:writer.PDFHexString.fromText(b.name||'Page '+(i+1)),Parent:root,...(i?{Prev:refs[i-1]}:{}),...(i<refs.length-1?{Next:refs[i+1]}:{}),Dest:[pages[i].ref,'Fit']})));
  c.assign(root,c.obj({Type:'Outlines',First:refs[0],Last:refs[refs.length-1],Count:refs.length}));pdf.catalog.set(writer.PDFName.of('Outlines'),root);
 }
 // Reference boards as a PDF: this board, or all of them with the links between them working.
 async function boardsPDF(options){
  const owner=projectHome().id,current=referenceCurrent(),all=options.allBoards,chosen=(all?state.creative.referenceBoards.filter(b=>b.items.length):[current]).map(b=>structuredClone(b)),selection=new Set(options.selectionIds||[]);
  const boards=chosen.map(b=>{b.items=boardShown(b,!all&&options.selectionOnly?selection:null);for(const i of b.items)if(i.assetId&&(!asset(i.assetId)||asset(i.assetId).missing))throw Error('Restore unavailable references on "'+b.name+'" before exporting.');return{id:b.id,name:b.name,layout:referenceLayout(b,all?{outputMode:'proportional',axis:'long',edge:options.largest?8192:Math.max(options.width,options.height),margin:options.margin}:options)};});
  for(const b of boards)b.layout.cancelled=options.cancelled;
  const blob=await JagoExport.pdf(boards,{dpi:144,page:'artwork',quality:options.quality||.92,photo:true});if(options.cancelled?.()||owner!==projectHome().id||referenceCurrent()!==current)throw Error('Export cancelled. No PDF was saved.');LibraryFiles.save(blob,safe(all?state.name:current.name)+'.pdf');
 }
 const exportBefore=referenceExport;referenceExport=async function(options={}){return options.format==='pdf'?boardsPDF(options):exportBefore(options);};
 const chosen=()=>referenceCurrent().items.filter(i=>referenceSelection.has(i.id)&&['image','note','swatch','font'].includes(i.kind)),others=()=>places(state.creative.referenceBoards.filter(b=>b!==referenceCurrent()));
 const openBoard=k=>{if(!state.creative.referenceBoards.some(b=>b.id===k))return notice('That board was removed.');$('referenceBoards').value=k;$('referenceBoards').dispatchEvent(new Event('change'));};
 function editItems(){const items=chosen();if(!items.length)return notice('Choose something on the board first.');ask(items[0].link,others(),'Board',v=>{referenceCheckpoint();for(const i of items)if(v)i.link=v;else delete i.link;mark();referenceRender();});}
 const renderBefore=referenceRender;referenceRender=function(){renderBefore();const b=referenceCurrent();for(const node of $('referenceLayer').children){const i=b.items.find(i=>i.id===node.dataset.reference);let tag=node.querySelector('.itemLink');if(!i?.link){tag?.remove();continue;}if(!tag){tag=document.createElement('button');tag.className='itemLink';tag.textContent='↗';tag.onpointerdown=e=>e.stopPropagation();node.append(tag);}tag.title='Open '+describe(i.link,state.creative.referenceBoards);tag.setAttribute('aria-label',tag.title);tag.onclick=e=>{e.stopPropagation();follow(i.link,openBoard);};}};
 const inspectBefore=referenceInspect;referenceInspect=function(){inspectBefore();const items=chosen();if(!items.length)return;const link=items[0].link,b=reviewButton(link?'Link: '+describe(link,state.creative.referenceBoards):'Add a link…',editItems);b.id='boardItemLink';$('referenceInspector').append(b);};
 const menuBefore=referenceContextMenu;referenceContextMenu=function(e){menuBefore(e);const items=chosen();if(!items.length||boardMenu.hidden)return;const add=(words,run)=>{const b=reviewButton(words,()=>{referenceCloseMenu();run();});b.role='menuitem';boardMenu.append(b);};add(items[0].link?'Change link…':'Add a link…',editItems);if(items[0].link)add('Open link',()=>follow(items[0].link,openBoard));const r=boardMenu.getBoundingClientRect();boardMenu.style.top=Math.max(8,Math.min(e.clientY,innerHeight-r.height-8))+'px';};$('referenceArea').oncontextmenu=e=>referenceContextMenu(e);
 const detailsBefore=renderLayerDetails;renderLayerDetails=function(){detailsBefore();const l=layer();if(!l)return;const row=document.createElement('div');row.className='toolbar';const goDesign=k=>{const list=state.boards;if(!list.some(b=>b.id===k))return notice('That design was removed.');const pick=$('boardList');pick.value=k;pick.dispatchEvent(new Event('change'));};row.append(reviewButton(l.link?'Link: '+describe(l.link,state.boards):'Add a link…',()=>ask(l.link,places(state.boards.filter(b=>b.id!==state.activeBoard)),'Design',v=>{checkpoint();if(v)l.link=v;else delete l.link;mark();renderLayerDetails();})));row.firstChild.id='layerLink';if(l.link)row.append(reviewButton('Open',()=>follow(l.link,goDesign)));$('layerDetails').append(row);};
 return{clean,describe,page,finish,boardsPDF};
})();
