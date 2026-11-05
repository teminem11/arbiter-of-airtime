import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Engine, buildPlan, replay, fmt } from '../js/engine.js';
import { DEMO_CFG, DEMO_SCRIPT } from '../js/examples.js';

const original = fs.readFileSync(new URL('../original/arbiter-online-v10.html',import.meta.url),'utf8');
const legacy = vm.runInNewContext(original.split('// ENGINE START')[1].split('// ENGINE END')[0]+
  '\n({Engine,buildPlan,replay,fmt,DEMO_CFG,DEMO_SCRIPT})');
const clone = x => JSON.parse(JSON.stringify(x));
const config = (overrides={}) => ({names:['One','Two'],lim:180,zt:5,zfee:2,
  pairs:[{t:20,int:1,fee:2,k:true,kt:20},{t:20,int:0,fee:3,k:false,kt:20}],...overrides});
const snapshot = e => clone({A:e.A,q:e.q,i:e.i,log:e.log,pair:e.pair,kres:e.kres,cur:e.cur,done:e.done});

test('original engine and example code are preserved verbatim',()=>{
  const engine = fs.readFileSync(new URL('../js/engine.js',import.meta.url),'utf8');
  const originalEngine = original.match(/<script>\s*([\s\S]*?)<\/script>/)[1].split('  const DEMO_CFG')[0];
  assert.ok(engine.includes(originalEngine));
  assert.deepEqual(DEMO_CFG,clone(legacy.DEMO_CFG));
  assert.deepEqual(DEMO_SCRIPT,clone(legacy.DEMO_SCRIPT));
});
test('original calculation example has identical queue, balances and complete log',()=>{
  const current = replay(clone(DEMO_CFG),clone(DEMO_SCRIPT));
  assert.deepEqual(snapshot(current),snapshot(legacy.replay(clone(DEMO_CFG),clone(DEMO_SCRIPT))));
  assert.equal(current.A,-60);
  assert.equal(current.done,true);
  assert.deepEqual(current.q.filter(p=>p.type==='add').map(p=>[p.who,p.dur]),[[1,180]]);
  assert.deepEqual(current.q.filter(p=>p.type==='final').map(p=>[p.who,p.dur]),[[0,60]]);
});
test('plan retains two blocks, pair checks, optional K checks and final placeholder',()=>{
  assert.deepEqual(buildPlan(config()).map(p=>p.type),['block','block','check','k','check','block','block','check','final']);
});
test('Int=0 blocks the opponent and excludes blocked speech from fees',()=>{
  const e = new Engine(config({pairs:[{t:2,int:0,fee:9,k:false}]}));
  e.tick(1,[true,true]);
  assert.deepEqual(e.cur.talk,[1,0]);
  assert.deepEqual(e.cur.blocked,[0,1]);
  e.finish(); e.tick(1,[true,true]); e.finish();
  assert.equal(e.A,0); assert.equal(e.done,true);
});
test('interruption fees use opponent speech even if owner is silent',()=>{
  const e = new Engine(config());
  e.tick(3,[false,true]); e.finish();
  e.tick(1,[true,false]); e.finish();
  assert.equal(e.A,-4);
});
test('K adds speech difference and simultaneous speech counts for both',()=>{
  const e = new Engine(config()); e.finish(); e.finish();
  e.tick(4,[true,true]); e.tick(3,[true,false]); e.finish();
  assert.equal(e.A,3);
});
for (const sign of [1,-1]) test(`Lim.fee threshold, sign ${sign}, and partial T.add use elapsed time`,()=>{
  const e = new Engine(config({lim:10}));
  e.A = sign*10; e.finish(); e.finish();
  assert.equal(e.cur.ph.type,'add');
  assert.equal(e.cur.ph.who,sign>0 ? 1 : 0);
  assert.equal(e.allowed(e.cur.ph,sign>0?0:1),false);
  e.tick(4,[false,false]); e.finish();
  assert.equal(e.A,sign*6);
});
test('below threshold gives no T.add; last check uses final time regardless of threshold',()=>{
  const e = new Engine(config({lim:10})); e.A=9; e.finish(); e.finish();
  assert.equal(e.cur.ph.type,'k');
  const f = new Engine(config({lim:100,pairs:[{t:2,int:1,fee:2,k:false}]}));
  f.tick(1,[false,true]); f.finish(); f.finish();
  assert.equal(f.cur.ph.type,'final'); assert.equal(f.cur.ph.who,0); assert.equal(f.cur.ph.dur,2);
  f.tick(2,[false,false]); assert.equal(f.A,-2); assert.equal(f.done,true);
});
test('Z countdown boundary, blocked speech, repeated use and Z.fee accounting',()=>{
  const e = new Engine(config());
  assert.equal(e.lockStart(),true); assert.equal(e.lockStart(),false);
  e.tick(4,[false,true]); assert.equal(e.cur.lock.state,'count');
  e.tick(1,[false,true]); assert.equal(e.cur.lock.state,'on');
  assert.equal(e.cur.talk[1],4); assert.equal(e.cur.blocked[1],1);
  assert.equal(e.cur.lock.time,0);
  e.tick(2,[false,true]); assert.equal(e.cur.lock.time,2);
  e.lockStop(); e.lockStart(); e.tick(5,[false,false]); e.tick(1,[false,false]);
  assert.equal(e.cur.lock.uses,2); assert.equal(e.cur.lock.time,3);
  e.finish(); e.finish();
  assert.equal(e.A,-4*2+3*2);
});
test('Z.t=0 activates immediately; Int=0 and K cannot start a lock',()=>{
  const e = new Engine(config({zt:0})); e.lockStart(); e.tick(2,[false,true]);
  assert.equal(e.cur.lock.time,2); assert.equal(e.cur.talk[1],0);
  e.finish(); e.finish(); assert.equal(e.lockStart(),false);
  const f = new Engine(config({pairs:[{t:2,int:0,k:false}]})); assert.equal(f.lockStart(),false);
});
test('tick clips at phase boundary without carrying the unused remainder',()=>{
  const e = new Engine(config()); e.tick(100,[true,true]);
  assert.equal(e.cur.elapsed,0); assert.equal(e.cur.ph.owner,1);
  assert.equal(e.pair[0].int[1],20);
});
test('final cutoff and rounded display retain original tolerances',()=>{
  for (const [balance,done] of [[0.499,true],[0.5,false],[-0.5,false]]) {
    const e = new Engine(config({pairs:[{t:2,int:0,k:false}]}));
    e.A=balance; e.finish(); e.finish(); assert.equal(e.done,done);
  }
  for (const value of [-60.5,-0.5,0,0.5,59.5,3600]) assert.equal(fmt(value),legacy.fmt(value));
});
test('deterministic differential traces cover fees, thresholds, locks, early finishes and signs',()=>{
  let seed=217;
  const random = () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  for (let run=0;run<100;run++) {
    const cfg=config({lim:1+Math.floor(random()*20),zt:Math.floor(random()*4),zfee:random()*4,
      pairs:Array.from({length:3},()=>({t:1+random()*8,int:random()<.5?0:1,fee:1+Math.floor(random()*4),k:random()<.7,kt:1+random()*8}))});
    const a=new Engine(clone(cfg)), b=new legacy.Engine(clone(cfg));
    for (let step=0;!a.done && step<1000;step++) {
      const action=random(),dt=random()*3,act=[random()<.6,random()<.6];
      if (action<.1) {assert.equal(a.lockStart(),b.lockStart());}
      else if (action<.2) {assert.equal(a.lockStop(),b.lockStop());}
      else if (action<.3) {a.finish();b.finish();}
      else {assert.equal(a.tick(dt,act),b.tick(dt,act));}
      assert.deepEqual(snapshot(a),snapshot(b),`run ${run}, step ${step}`);
    }
    assert.equal(a.done,true);
  }
});
