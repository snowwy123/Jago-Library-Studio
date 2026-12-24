// SPDX-License-Identifier: MIT
// Pictures are recognised by what is in the file, never by its name alone. Nothing dropped on a board may vanish:
// it is added, added as a lighter copy, or named in the list of what could not be shown and why.
const BOARD_MAX_ITEMS=1000,BOARD_MAX_SIDE=32768,PICTURE_MAX_PIXELS=270000000;
const JagoPictures=(()=>{
 const text=(b,from,n)=>String.fromCharCode(...b.subarray(from,from+n));
 function sniff(b){
  if(!b||b.length<4)return null;
  if(b[0]===0x89&&text(b,1,3)==='PNG')return {mime:'image/png',ext:'png'};
  if(b[0]===0xff&&b[1]===0xd8)return {mime:'image/jpeg',ext:'jpg'};
  if(text(b,0,4)==='GIF8')return {mime:'image/gif',ext:'gif'};
  if(text(b,0,4)==='RIFF'&&text(b,8,4)==='WEBP')return {mime:'image/webp',ext:'webp'};
  if(text(b,0,2)==='BM'&&b.length>26&&b[6]===0&&b[7]===0)return {mime:'image/bmp',ext:'bmp'};
  if(b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0&&b[4]>0)return {mime:'image/x-icon',ext:'ico'};
  if(text(b,4,4)==='ftyp'){const brands=text(b,8,Math.min(40,b.length-8));if(/avi[fs]/.test(brands))return {mime:'image/avif',ext:'avif'};if(/hei[cxsm]|hev[cx]|mif1/.test(brands))return {mime:'image/heic',ext:'heic',outside:true};return null;}
  if((b[0]===0x49&&b[1]===0x49&&b[2]===42)||(b[0]===0x4d&&b[1]===0x4d&&b[3]===42))return {mime:'image/tiff',ext:'tiff',outside:true};
  if((b[0]===0xff&&b[1]===0x0a)||text(b,4,4)==='JXL ')return {mime:'image/jxl',ext:'jxl',outside:true};
  const start=new TextDecoder().decode(b.subarray(0,1024)).replace(/^\uFEFF/,'').trimStart();
  if(/^(<\?xml|<!--|<!DOCTYPE\s+svg|<svg)/i.test(start)&&/<svg[\s>]/i.test(start))return {mime:'image/svg+xml',ext:'svg'};
  return null;
 }
 const head=async file=>new Uint8Array(await file.slice(0,1024).arrayBuffer());
 const decode=blob=>new Promise((resolve,reject)=>{const url=URL.createObjectURL(blob),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('the picture is damaged or unfinished'));};img.src=url;});
 // A working copy small enough to keep inside the project; the original on disk is never touched.
 async function lighter(blob,edge=4096){
  const img=await decode(blob),w=img.naturalWidth,h=img.naturalHeight;if(w*h>PICTURE_MAX_PIXELS)throw Error('it is '+Math.round(w*h/1e6)+' megapixels, beyond the '+Math.round(PICTURE_MAX_PIXELS/1e6)+' this can open');
  const k=Math.min(1,edge/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  const out=await new Promise(r=>c.toBlob(r,'image/webp',.92));if(!out)throw Error('there was not enough memory to open it');return out;
 }
 // Something visible and easy to grab at any proportion: icons stay small and crisp, ribbons stay thick enough to see.
 function boardSize(sw,sh){
  if(!(sw>0&&sh>0)){sw=320;sh=220;}
  const ratio=sw/sh,long=Math.max(sw,sh);let w=Math.min(320,640*ratio),h=w/ratio;
  if(long<160){const k=Math.max(64,long)/long;w=sw*k;h=sh*k;}
  if(Math.min(w,h)<24){const k=Math.min(24/Math.min(w,h),4096/Math.max(w,h));if(k>1){w*=k;h*=k;}}
  return {w:Math.max(20,w),h:Math.max(20,h),ratio};
 }
 // Clear pictures drawn in the board's own colour would look empty, so they are given a hairline on screen only.
 function sample(img){try{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,32,32);const d=g.getImageData(0,0,32,32).data,seen=[];for(let i=0;i<d.length;i+=4)if(d[i+3]>100)seen.push([d[i],d[i+1],d[i+2]]);return {clear:1-seen.length/1024,seen};}catch{return null;}}
 function blends(found,colour){if(!found||found.clear<.03)return false;const p=String(colour||'').match(/\d+/g);if(!p||p.length<3)return false;const [r,g,b]=p.map(Number);return !found.seen.length||found.seen.filter(q=>Math.abs(q[0]-r)*.3+Math.abs(q[1]-g)*.59+Math.abs(q[2]-b)*.11<34).length>found.seen.length*.9;}
 return {sniff,head,lighter,boardSize,sample,blends};
})();
// Video and PDF references show a still picture; the file itself stays linked.
async function boardStill(a){
 if(a.type==='video'){const v=await productionVideo(a);if(v.duration>0&&Number.isFinite(v.duration)){v.currentTime=Math.min(1,v.duration*.1);await new Promise(r=>{v.onseeked=r;setTimeout(r,2500);});}const k=Math.min(1,960/Math.max(v.videoWidth,v.videoHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(v.videoWidth*k));c.height=Math.max(1,Math.round(v.videoHeight*k));c.getContext('2d').drawImage(v,0,0,c.width,c.height);a.preview=c.toDataURL('image/jpeg',.86);a.previewMethod='Still from the video';}
 else if(a.type==='pdf'){const {renderer}=await pdfReady(),source=await resolveSource(a),bytes=Uint8Array.from(atob(source.split(',')[1]),x=>x.charCodeAt(0)),task=renderer.getDocument({data:bytes}),doc=await task.promise;try{const page=await doc.getPage(1),base=page.getViewport({scale:1}),view=page.getViewport({scale:1200/Math.max(base.width,base.height)}),c=document.createElement('canvas');c.width=Math.round(view.width);c.height=Math.round(view.height);await page.render({canvasContext:c.getContext('2d'),viewport:view}).promise;a.preview=c.toDataURL('image/jpeg',.88);a.previewMethod='First page';}finally{await task.destroy();}}
}
// Moving pictures keep moving; everything else uses a bounded display copy.
async function boardPicture(a){
 if(!a.preview&&a.size<20000000){if(/\.(gif|apng)$/i.test(a.name))return resolveSource(a);if(/\.webp$/i.test(a.name)){const source=await resolveSource(a),b=atob(source.split(',')[1].slice(0,40));if(b.slice(12,16)==='VP8X'&&(b.charCodeAt(20)&2))return source;}}
 return libraryThumbnail(a,{edge:2048});
}
function boardImportReport(added,failed,extra=''){
 if(!failed.length){notice((added===1?'1 reference added':added+' references added')+(extra?' · '+extra:''));return;}
 $('toast').classList.remove('show');dialog('<h2>'+(added?added+(added===1?' reference added, ':' references added, ')+failed.length+' could not be':'Nothing could be added')+'</h2><p>Your files are unchanged.</p><ul class="boardImportList">'+failed.slice(0,60).map(f=>'<li><strong>'+esc(f.name)+'</strong><br>'+esc(f.why)+'</li>').join('')+'</ul>'+(failed.length>60?'<p>and '+(failed.length-60)+' more.</p>':'')+(extra?'<p>'+esc(extra)+'</p>':''));
}
