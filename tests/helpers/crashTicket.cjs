// Test-only child: boot the actual stores and terminate (without unwinding
// JS or committing an open transaction) at a named journal boundary.
'use strict';
const { harbor, approve, execute } = require('./harbor.cjs');
const { CampaignSession } = require('../../dist/application/campaign/session');
const { existsSync } = require('node:fs');
const { basename, dirname } = require('node:path');
const assert = require('node:assert/strict');

async function crash(file,cut) {
  assert.match(basename(dirname(file)),/^shine-ticket-/);
  assert.equal(basename(file),'crash.sqlite');
  assert.equal(existsSync(file),false);
  const {start,deps}=harbor(file);
  const at=await start('crash','pilot','crossing-v1');
  const session=new CampaignSession(deps);
  await execute(session,at,'pledge');
  await session.resumePostProcessing(at.branchId);
  const request=await approve(session,at,'inspect');
  deps.random.nextIntInclusive=()=>3;
  const die=()=>process.exit(72);
  const intercept=(target,key,after=true)=>{
    const real=target[key].bind(target);
    target[key]=async(...args)=>{
      if(after)await real(...args);
      die();
    };
  };
  switch(cut) {
    case 'staged': intercept(deps.turns,'stageRollTurn');break;
    case 'rolled': intercept(deps.turns,'recordRoll');break;
    case 'candidate': intercept(deps.narratives,'saveCandidate');break;
    case 'transaction': intercept(deps.turns,'insertPostprocessHandoff');break;
    case 'committed': intercept(deps.turns,'commitAtomic');break;
    case 'indexed': intercept(session.postProcessing,'finishHandoff',false);break;
    case 'finished': intercept(session.postProcessing,'finishHandoff');break;
    default: throw new Error('bad cut');
  }
  await session.playTurn(request);
  await session.resumePostProcessing(at.branchId);
  throw new Error('cut did not execute');
}
crash(process.argv[2],process.argv[3]).catch(error=>{console.error(error);process.exitCode=2});
