import test from 'node:test';
import assert from 'node:assert/strict';
import {createArenaAudio} from '../src/arenaAudio.js';

function audioFixture(t, resume) {
  const tones=[], gains=[];
  const node=()=>({
    connect(destination){return destination},
    disconnect(){this.disconnected=true}
  });
  class Context {
    currentTime=1;
    state='suspended';
    destination={};
    async resume(){
      await resume?.();
      this.state='running';
    }
    async close(){this.state='closed'}
    createGain(){
      const output={...node(),gain:{
        setValueAtTime(){}, exponentialRampToValueAtTime(){},
        linearRampToValueAtTime(value){output.peak=Math.max(output.peak||0,value)}
      }};
      gains.push(output);
      return output;
    }
    createOscillator(){
      const osc={...node(),frequency:{
        setValueAtTime(value){osc.from=value},
        exponentialRampToValueAtTime(value){osc.to=value}
      },start(at){osc.startAt=at},stop(at){osc.stopAt=at}};
      tones.push(osc);
      return osc;
    }
  }
  const original=globalThis.window;
  globalThis.window={webkitAudioContext:Context};
  t.after(()=>{if(original===undefined)delete globalThis.window;else globalThis.window=original});
  return {tones,gains};
}

test('arena effects have distinct directions and bounded levels, and stop on mute', async t=>{
  const {tones,gains}=audioFixture(t);
  const audio=createArenaAudio();
  assert.equal(await audio.play('win'),true);
  assert.equal(tones.length,2);
  assert.ok(tones.every(tone=>tone.to>tone.from));
  assert.ok(tones[1].stopAt-tones[0].startAt>.4);
  const peaks=gains.map(g=>g.peak).filter(Boolean);
  assert.ok(peaks.length===2 && peaks.every(peak=>peak>.1 && peak<=.3));
  assert.equal(await audio.play('miss'),true);
  assert.equal(gains[0].disconnected,true);
  assert.ok(tones.slice(2).every(tone=>tone.to<tone.from));
  audio.stop();
  assert.ok(gains.filter(g=>!g.peak).every(g=>g.disconnected));
  for(const name of ['open','tap','help','restart','bonus','level','medal','end']){
    assert.equal(await audio.play(name),true,name);
  }
  audio.dispose();
});

test('no late sound after closing or muting while the device wakes up', async t=>{
  let wake;
  const {tones}=audioFixture(t,()=>new Promise(resolve=>{wake=resolve}));
  const audio=createArenaAudio();
  const pending=audio.play('open');
  audio.stop();
  wake();
  await pending;
  assert.equal(tones.length,0);
  audio.dispose();
});

test('a blocked device can retry on the next user gesture',async t=>{
  let blocked=true;
  const {tones}=audioFixture(t,()=>{if(blocked)throw Error('blocked')});
  const audio=createArenaAudio();
  assert.equal(await audio.play('open'),false);
  assert.equal(tones.length,0);
  blocked=false;
  assert.equal(await audio.play('open'),true);
  assert.ok(tones.length>0);
  audio.dispose();
});
