// Keep unfinished requests out of the decoded-image LRU. Cache size is
// estimated in RGBA pixels, independent of the compressed WebP byte count.
const maxBytes=64*1024*1024, maxImages=6, maxPending=3;
// A replacement source cancels the old request. Removing src alone can
// leave Chromium's decode() promise pending indefinitely.
const blank='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
export function atlasCache(pinned,timeoutMs=10_000) {
  const ready=new Map(), pending=new Map();
  let bytes=0;
  function remember(file,image) {
    const size=image.naturalWidth*image.naturalHeight*4;
    ready.set(file,{image,size});bytes+=size;
    const keep=pinned();
    for(const [key,entry] of ready){
      if(bytes<=maxBytes && ready.size<=maxImages)break;
      if(keep.includes(key))continue;
      ready.delete(key);bytes-=entry.size;
    }
  }
  function load(file) {
    const hit=ready.get(file);
    if(hit){
      ready.delete(file);ready.set(file,hit);
      return Promise.resolve(hit.image);
    }
    const job=pending.get(file);
    if(job){
      pending.delete(file);pending.set(file,job);
      return job.task;
    }
    const replacing=pending.size>=maxPending;
    if(replacing){
      // Only a new foreground selection can displace a running decode.
      // Stop the least recently requested image, even if its server stalls.
      const [key,obsolete]=pending.entries().next().value;
      pending.delete(key);
      obsolete.image.src=blank;
    }
    const image=new Image(), embedded=document.getElementById('asset-'+file);
    image.src=embedded?'data:image/webp;base64,'+embedded.textContent:'assets/kling/'+file;
    const entry={image};
    const current=()=>pending.get(file)===entry;
    // Allow cancellation callbacks to run before starting another decode,
    // without waiting for the old server or its promise to settle.
    const start=replacing ? new Promise(resolve=>setTimeout(resolve,0)).then(()=>image.decode()) : image.decode();
    // One deadline per shared request, even if a prefetch becomes visible.
    // Ignore a late decode after the timeout or a retry of the same file.
    let timer;
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>{
        reject(new DOMException('Atlas decode timed out','TimeoutError'));
        if(current()){
          pending.delete(file);
          image.src=blank;
        }
      },timeoutMs);
    });
    entry.task=Promise.race([start,deadline]).then(()=>{
      if(current())remember(file,image);
      return image;
    }).finally(()=>{
      clearTimeout(timer);
      if(current())pending.delete(file);
    });
    pending.set(file,entry);
    return entry.task;
  }
  const missing=file=>!ready.has(file)&&!pending.has(file);
  return {
    load,
    busy:file=>pending.size>=maxPending-1 && missing(file),
    warm(file){
      // Leave a slot free for the user's next selection.
      if(pending.size<maxPending-1 && missing(file))return load(file).catch(()=>{});
    }
  };
}
