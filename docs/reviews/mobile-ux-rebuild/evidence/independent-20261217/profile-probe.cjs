// Offline probe. All inputs, ordinary storage and secret references are synthetic, in memory. No transport.
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const name = path.resolve('tests/profile-store.test.cjs')
const helpers=fs.readFileSync(name,'utf8').split("\ntest(")[0]
const source = new Module(name, module)
source.filename = name
source.paths=Module._nodeModulePaths(path.dirname(name))
source._compile(helpers+'\nmodule.exports={loadProfileStore,memoryStorage}',name)
const {loadProfileStore,memoryStorage}=source.exports
async function probe(fault, empty) {
  const store=memoryStorage(), api=loadProfileStore(store), refs=new Map()
  const secrets={ async get(ref){return refs.get(ref)}, async set(ref,v){refs.set(ref,v)} }
  const config=n=>({id:null, name:n,endpoint:'https://'+n+'.invalid/v1',model:'custom-model',reasoningTier:'high'})
  const initial=await api.saveConfiguredApiProfile(config('one'), 'synthetic-1', secrets)
  await api.saveConfiguredApiProfile(config('two'), 'synthetic-2', secrets)
  const before=(await api.listApiProfiles()).length
  const v2='shineword.api.profiles.v2'
  if(fault==='transientRead'){
    const get=store.getItem; let once=true
    store.getItem=async k=>{if(once){once=false;throw new Error('injected read fault')}return get(k)}
  }else{
    const collection=JSON.parse(store.data.get(v2))
    collection.profiles.push({id:'synthetic-malformed'})
    store.data.set(v2,JSON.stringify(collection))
  }
  let next
  try{next=await api.saveConfiguredApiProfile(config('other'),empty?'':'synthetic-3',secrets)}catch{}
  const after=await api.listApiProfiles().catch(()=>null)
  console.log(JSON.stringify({fault,empty,before,accepted:!!next,after:after?.length,oldEndpointsPreserved:after?.filter(p=>p.name==='one'||p.name==='two').length,reusedOriginalRef:!!next && next.keyRef===initial.keyRef,firstCredentialChanged:refs.get(initial.keyRef)!=='synthetic-1',networkRequests:0}))
}
;(async()=>{for (const f of ['transientRead','malformedRecord']) for(const b of [false,true]) await probe(f,b)})().catch(e=>{console.error(e.name);process.exitCode=1})

