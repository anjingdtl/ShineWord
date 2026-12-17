// Defensive regression check. Synthetic in-memory store only. No request, transport or OS key store.
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const name = path.resolve('tests/profile-store.test.cjs')
const source = new Module(name, module)
source.filename=name
source.paths=Module._nodeModulePaths(path.dirname(name))
source._compile(fs.readFileSync(name,'utf8').split("\ntest(")[0]+'\nmodule.exports={loadProfileStore,memoryStorage}',name)
const {loadProfileStore,memoryStorage}=source.exports
async function run(mode){
 const store=memoryStorage(),api=loadProfileStore(store),map=new Map()
 const box={async set(k,v){map.set(k,v)},async get(k){return map.get(k)}}
 const form={name:'local dummy',model:'custom-model',endpoint:'https://first.invalid/v1',reasoningTier:'high',id:null}
 const initial=await api.saveConfiguredApiProfile(form,'synthetic-only',box)
 const input={...form,id:mode==='create'?null:initial.id,endpoint:mode==='rename'?form.endpoint:'https://other.invalid/v1',name:'revised'}
 let accepted=false
 try{await api.saveConfiguredApiProfile(input,'',box);accepted=true}catch{}
 const active=await api.loadApiProfile()
 return {mode,accepted,endpointChanged:active.endpoint!==initial.endpoint,unchangedRef:active.keyRef===initial.keyRef,credentialAvailable:map.has(active.keyRef),count:(await api.listApiProfiles()).length}
}
;(async()=>{for(const m of ['rename','create','edit-endpoint'])console.log(JSON.stringify(await run(m)))})().catch(e=>{console.error(e.name);process.exitCode=1})

