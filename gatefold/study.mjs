import {plan,replay} from './engine.mjs';

// Same delay draws for every policy. Reserved slack affects planning only.
// Realized turnarounds always require the physical clearance, without the slack.
export function study(rows,gates,clearance,trials=200,seed=1926) {
  const next = () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const policies = [0,5,10,15].map(extra=>{
    const schedule=plan(rows,gates,clearance+extra);
    return {extra,schedule,values:[]};
  });
  for (let i=0;i<trials;i++) {
    const late = new Map();
    for (const id of rows.map(f=>f.id).sort()) {
      const u = next();
      late.set(id, u<.45 ? 0 : u<.70 ? 5 : u<.85 ? 15 : u<.95 ? 30 : 45);
    }
    for (const p of policies) {
      const flights=p.schedule.flights.map(f=>({...f,delay:late.get(f.id)}));
      p.values.push(replay({flights},gates,clearance).pax);
    }
  }
  return policies.map(({extra,schedule,values})=>{
    const sorted=values.slice().sort((a,b)=>a-b);
    return {extra,planned:schedule.pax,mean:values.reduce((a,b)=>a+b,0)/trials,
      p10:sorted[Math.ceil(.10*trials)-1],p90:sorted[Math.ceil(.90*trials)-1],values};
  });
}
