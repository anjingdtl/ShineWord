// Independent check. Reads the previously collected local, synthetic trace events only.
const fs = require('node:fs'),path = require('node:path')
const dir = path.resolve('docs/reviews/mobile-ux-rebuild/round2/evidence/perf')
const get = p=>fs.readFileSync(path.join(dir,p),'utf8').replace(/^\ufeff/,'')
const q = a=>[...a].sort((a,b)=>a-b)[Math.ceil(.95*a.length)-1]
const summary=[]
for(const file of fs.readdirSync(dir).filter(p=>/^(post|pre)-.+\.json$/.test(p)).sort()){
 const src=JSON.parse(get(file))
 const result=[],resume=[],steps={},bad=[],visits=[]
 let open,commit,prev=null,errors=0,run=0
 for(const line of get(src.label+'.logcat.txt').split(/\r?\n/)){
   if(!line.includes('[startup-trace]'))continue
   const m=line.match(/\s(\d+)\s+\d+\s+I ReactNativeJS:\s+\[startup-trace\]\s+(\{.*\})$/)
   if(!m){bad.push('unparsed');continue}
   const e=JSON.parse(m[2]);e.pid=m[1]
   if(!prev || e.pid!==prev.pid || e.seq<=prev.seq || e.t<prev.t){
     if(open||commit)bad.push('leftover')
     open=commit=null;run++
   }
   prev=e
   if(e.name==='quay_open'){if(open)bad.push('duplicate open');open=e}
   if(e.name==='quay_ready'){
     if(!open)bad.push('ready without open')
     if(open?.fields.resume && e.fields.canPlay===true)resume.push(e.t-open.t)
     if(open?.fields.resume && !e.fields.canPlay)bad.push('not playable')
     open=null
   }
   if(e.name==='quay_commit'){if(commit)bad.push('duplicate commit');commit=e}
   if(e.name==='quay_result'){
     const t=e.fields.elapsedMs
     if(!commit || e.fields.step!==commit.fields.step+1)bad.push('unmatched commit')
     if(commit && Math.abs((e.t-commit.t)-t)>10)bad.push('clock delta >10')
     result.push(t)
     ;(steps[e.fields.step]??=[]).push(t)
     visits.push(run);commit=null
   }
   if(e.name==='quay_error')errors++
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const stats={label:src.label,runs:run,commitRuns:new Set(visits).size,e1N:result.length,e1P95:q(result),e2N:resume.length,e2P95:q(resume),rawEqual:same(result,src.commitSamples)&&same(resume,src.continueSamples),errors,unpaired:bad.length+(open?1:0)+(commit?1:0),perStepP95:Object.fromEntries(Object.entries(steps).map(([k,v])=>[k,{n:v.length,p95:q(v)}]))}
 summary.push(stats)
}
console.log(JSON.stringify(summary,null,2))
