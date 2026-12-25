// Deterministic image lifetimes. Exercise both eviction limits and allow
// canceled requests to settle late, even after the same file is requested.
import assert from 'node:assert/strict'
import {atlasCache} from '../src/atlas.js'
const jobs=[]
globalThis.document={getElementById:()=>null}
globalThis.Image=class {
  constructor(){this.gate=Promise.withResolvers();jobs.push(this)}
  decode(){return this.gate.promise}
  set src(value){this.aborted=value.startsWith('data:image/gif;')}
  finish(mib=8){
    this.naturalWidth=2048;this.naturalHeight=mib*128
    this.gate.resolve()
  }
}
const fresh=async(cache,name,mib)=>{
  const n=jobs.length
  const p=cache.load(name)
  assert.equal(jobs.length,n+1,'expected miss for '+name)
  const image=jobs[n]
  image.finish(mib)
  assert.equal(await p,image)
  return image
}
const pinned=()=>['visible']
{
  const cache=atlasCache(pinned)
  const image=await fresh(cache,'visible',17.5)
  await fresh(cache,'b',17.5)
  const c=await fresh(cache,'c',17.5)
  await fresh(cache,'d',17.5)
  assert.equal(await cache.load('visible'),image)
  assert.equal(await cache.load('c'),c)
  await fresh(cache,'b',17.5)
}
{
  const cache=atlasCache(pinned)
  for(const key of ['visible','b','c','d','e','f'])await fresh(cache,key)
  const n=jobs.length
  cache.load('b')
  assert.equal(n,jobs.length)
  await fresh(cache,'g')
  await fresh(cache,'c')
}
{
  const cache=atlasCache(pinned)
  const started=cache.warm('waiting'),first=jobs.at(-1)
  const same=cache.load('waiting')
  assert.equal(jobs.at(-1),first)
  const second=cache.load('second'),other=jobs.at(-1)
  assert(cache.busy('next')&&!cache.busy('waiting'))
  assert.equal(cache.warm('noRoom'),undefined)
  assert.equal(jobs.at(-1),other)
  const third=cache.load('third'),last=jobs.at(-1)
  await fresh(cache,'latest')
  assert(first.aborted&&!other.aborted&&!last.aborted)
  const retry=cache.load('waiting'),newer=jobs.at(-1)
  assert.notEqual(newer,first)
  first.finish()
  await Promise.all([started,same])
  assert.equal(cache.load('waiting'),retry)
  newer.finish();other.finish();last.finish()
  await Promise.all([retry,second,third])
  assert.equal(await cache.load('waiting'),newer)
  const bad=cache.load('broken')
  jobs.at(-1).gate.reject(Error('decode failed'))
  await assert.rejects(bad,/decode failed/)
  await fresh(cache,'broken')
}
console.log('Atlas byte budget, LRU, pins, priority, late completion and retry passed')
