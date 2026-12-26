import test from 'node:test';
import assert from 'node:assert/strict';
import {conflictTrail, plan, sample, compare, parseSchedule, scheduleCSV, replay} from './engine.mjs';
import {study} from './study.mjs';

const flight=(id,start,end,pax,delay=0)=>({id:'G'+id,to:'BOS',start,end,pax,delay});

// Small independent oracle. Test every subset using an occupancy count at
// each arrival, without constructing a flow graph or assigning gate numbers.
function oracle(rows,k,gap) {
  let best=[0,0];
  for (let mask=0;mask<2**rows.length;mask++) {
    const set=rows.filter((_,i)=>mask & (1<<i));
    if (set.some(a=>set.filter(b=>b.start<=a.start && b.end+gap>a.start).length>k)) continue;
    const pax=set.reduce((n,f)=>n+f.pax,0);
    if (pax>best[0] || (pax===best[0] && set.length>best[1])) best=[pax,set.length];
  }
  return best;
}

function feasible(result,k,gap) {
  const busy=Array(k).fill(0);
  for (const f of result.flights) {
    if (!f.gate) continue;
    assert.ok(f.gate<=k && busy[f.gate-1]<=f.start);
    busy[f.gate-1]=f.end+gap;
  }
  assert.equal(new Set(result.flights.map(r=>r.id)).size,result.flights.length);
}

test('reassign the center flight when a second gate opens',()=>{
  const rows=[[0,1,8],[1,4,6],[4,5,8],[0,3,10],[2,5,10]].map((r,i)=>flight(i,...r));
  assert.equal(plan(rows,1,0).pax,22);
  const two=plan(rows,2,0);
  assert.equal(two.pax,36);
  assert.deepEqual(two.flights.filter(f=>!f.gate).map(f=>f.id),['G1']);
});

test('200 seeded schedules agree with every feasible subset and are order independent',()=>{
  let seed=2838;
  const draw=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
  for (let t=0;t<200;t++) {
    const k=1+draw(4), gap=draw(3);
    const rows=Array.from({length:8},(_,i)=>{
      const start=draw(30);
      return flight(i,start,start+1+draw(13),1+draw(12),draw(8));
    });
    const modes=compare(rows,k,gap);
    for (const v of Object.values(modes)) feasible(v,k,gap);
    const best=modes.optimal;
    assert.deepEqual([best.pax,best.count],oracle(rows,k,gap));
    assert.deepEqual(plan(rows.slice().reverse(),k,gap),best);
    assert.ok(best.pax>=modes.queue.pax && modes.frozen.pax<=modes.hindsight.pax);
    assert.ok(best.pax<=plan(rows,k+1,gap).pax);
  }
});

test('exact handoff with clearance, half-open edges and secondary objective',()=>{
  const rows=[flight(0,1,9,10),flight(1,1,4,5),flight(2,5,9,5)];
  assert.equal(plan(rows,1,1).count,2);
  assert.equal(plan(rows,1,2).count,1);
  assert.equal(plan(rows,1,1).pax,10);
});

test('replay keeps remote assignments fixed and respects true arrival order',()=>{
  const rows=[flight(1,0,10,20,15),flight(2,10,20,14),flight(3,20,25,12),flight(4,4,8,1,50)];
  const planned=plan(rows,1,0);
  const actual=replay(planned,1,0);
  assert.deepEqual(actual.flights.map(f=>[f.id,f.gate]),[['G2',1],['G1',0],['G3',1],['G4',0]]);
  assert.equal(actual.flights[1].reason,'conflict');
  assert.equal(actual.pax,26);
});

test('reject invalid CSV and keep valid round trips exact',()=>{
  const good=scheduleCSV(sample());
  assert.deepEqual(parseSchedule(good),sample());
  for (const bad of ['id,to,start,end,pax,delay\n',good.replace('GF241','GF602'),
      good.replace('360,420','420,420'),good.replace('GF241','=A1'),good.replace('72,20','-2,0'),
      good.replace('BOS','<x>'),good.replace('72,20','72,181'),good.replace('72,20','72,')])
    assert.throws(()=>parseSchedule(bad));
  assert.throws(()=>plan(Array(121).fill(sample()[0]),4,0));
});

test('fixed morning fixture and common random numbers',()=>{
  const rows=sample();
  const results=compare(rows,4,5);
  assert.deepEqual(Object.values(results).map(r=>r.pax),[2354,2035,1403,2005]);
  const a=study(rows,4,5);
  assert.deepEqual(a,study(rows.slice().reverse(),4,5));
  assert.ok(a.every(s=>s.values.length===200 && s.values.every(v=>v<=s.planned)));
});

test('frozen gate conflicts link back to the occupying flight',()=>{
  const {frozen}=compare(sample(),4,5);
  const trail=conflictTrail(frozen,5);
  assert.equal(trail.length,frozen.flights.filter(f=>f.reason==='conflict').length);
  assert.deepEqual(trail.find(item=>item.flight==='GF282'),{
    flight:'GF282',gate:2,blocker:'GF315',arrival:430,release:470,minutes:40,clearanceOnly:false
  });
});

test('a remote flight never blocks another and clearance ends at release',()=>{
  const schedule={flights:[flight(1,1,10,20),flight(2,11,35,20),flight(3,12,22,20),
    flight(4,15,20,20)].map(f=>({...f,gate:1,reason:'contact'}))};
  const trail=conflictTrail(replay(schedule,1,5),5);
  assert.deepEqual(trail.map(x=>[x.flight,x.blocker,x.minutes,x.clearanceOnly]),
    [['G2','G1',4,true],['G3','G1',3,true]]);
});
