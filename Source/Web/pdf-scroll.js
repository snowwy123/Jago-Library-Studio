// SPDX-License-Identifier: MIT
// Reads a PDF from wherever Library keeps it. The reader itself is in reader.js.
async function readNativePDF(asset, cancelled) {
  const bridge=window.chrome.webview;
  let bytes, offset=0;
  do {
    if(cancelled())throw Error('PDF opening was cancelled.');
    const request=crypto.randomUUID();
    const chunk=await new Promise((resolve,reject)=>{
      function cleanup(){clearTimeout(timer);bridge.removeEventListener('message',receive);}
      function receive(event){
        const message=event.data;
        if(message.type!=='pdf-reader-chunk'||message.request!==request)return;
        cleanup();
        if(message.error)reject(Error(message.error));else resolve(message);
      }
      const timer=setTimeout(()=>{cleanup();reject(Error('Library could not read the linked PDF.'));},15000);
      bridge.addEventListener('message',receive);
      try{bridge.postMessage({type:'pdf-reader-chunk',request,id:asset.id,offset});}
      catch(error){cleanup();reject(error);}
    });
    bytes??=new Uint8Array(chunk.length);
    const part=atob(chunk.data);
    if(chunk.length!==bytes.length||!part.length||offset+part.length>bytes.length)
      throw Error('The PDF changed while opening. Try opening it again.');
    for(let i=0;i<part.length;i++)bytes[offset+i]=part.charCodeAt(i);
    offset+=part.length;
  }while(offset<bytes.length);
  return bytes;
}
async function continuousPDFSource(asset,cancelled) {
  if (asset.size > 256 * 1024 * 1024) throw Error('The reader supports PDFs up to 256 MiB.');
  if (asset.documentPreview) return {data:Uint8Array.from(atob(asset.documentPreview.split(',')[1]), c=>c.charCodeAt(0))};
  const url = new URL(asset.url || '', location.href);
  if (native && asset.rootId) return {data:await readNativePDF(asset,cancelled)};
  if (!native && url.protocol === 'blob:') {
    const response = await fetch(url);
    return {data:new Uint8Array(await response.arrayBuffer())};
  }
  return {data:await pdfAssetBytes(asset)};
}
