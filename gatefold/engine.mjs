// A gate is occupied on [start, end + clearance). All values are integer minutes.
const integer = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const byTime = (a, b) => a.start - b.start || a.end - b.end ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function check(rows, gates, gap) {
  if (!integer(gates, 1, 6) || !integer(gap, 0, 30)) throw Error('Check gate count and clearance.');
  if (!Array.isArray(rows) || !rows.length || rows.length > 120)
    throw Error('Use 1 to 120 flights.');
  const seen = new Set();
  for (const r of rows) {
    if (!r || typeof r.id !== 'string' || !/^[A-Z][A-Z0-9]{1,7}$/.test(r.id) || seen.has(r.id))
      throw Error('Every flight needs a unique code of 2 to 8 uppercase letters or digits, starting with a letter.');
    seen.add(r.id);
    if (typeof r.to !== 'string' || !/^[A-Z]{3}$/.test(r.to) ||
        !integer(r.start, 0, 1439) || !integer(r.end, r.start + 1, 1440) ||
        !integer(r.pax, 1, 600) || !integer(r.delay, 0, 180))
      throw Error('Check destination, times, passengers and delay on ' + r.id + '.');
  }
}

export function parseSchedule(text) {
  const [header, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  if (header !== 'id,to,start,end,pax,delay') throw Error('Use the example CSV header and column order.');
  const rows = lines.map((line,i) => {
    const parts = line.split(',').map(s=>s.trim());
    if (parts.length !== 6 || parts.slice(2).some(s=>!/^\d{1,4}$/.test(s)))
      throw Error('Expected six plain fields on row ' + (i+2) + '.');
    const [id,to,start,end,pax,delay] = parts;
    return {id,to,start:+start,end:+end,pax:+pax,delay:+delay};
  });
  check(rows,1,0);
  return rows;
}

export function scheduleCSV(rows) {
  return ['id,to,start,end,pax,delay', ...rows.map(f =>
    [f.id,f.to,f.start,f.end,f.pax,f.delay].join(','))].join('\n') + '\n';
}

// K units of flow traverse the time axis. A flight edge bypasses the idle
// edges in its interval. Each augmentation may cancel earlier choices.
function bestSet(rows, gates, gap) {
  const times = [...new Set(rows.flatMap(r=>[r.start,r.end+gap]))].sort((a,b)=>a-b);
  const index = new Map(times.map((t,i)=>[t,i]));
  const graph = times.map(()=>[]);
  function edge(u,v,capacity,cost) {
    const a = {to:v,capacity,cost,reverse:graph[v].length};
    const b = {to:u,capacity:0,cost:-cost,reverse:graph[u].length};
    graph[u].push(a);
    graph[v].push(b);
    return a;
  }
  const last = times.length-1;
  for (let i=0;i<last;i++) edge(i,i+1,gates,0);
  // One extra passenger outweighs all possible secondary gains in flight count.
  const arcs = rows.map(r=>edge(index.get(r.start),index.get(r.end+gap),1,-r.pax*(rows.length+1)-1));
  for (let g=0;g<gates;g++) {
    const distance = times.map(()=>Infinity), prev = [];
    distance[0] = 0;
    for (let step=0;step<last;step++) {
      let changed = false;
      for (let u=0;u<=last;u++) {
        for (const arc of graph[u]) {
          if (arc.capacity && distance[u]+arc.cost < distance[arc.to]) {
            distance[arc.to] = distance[u]+arc.cost;
            prev[arc.to] = {u,arc};
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    if (distance[last] >= 0) break;
    for (let v=last;v!==0;) {
      const {u,arc} = prev[v];
      arc.capacity--;
      graph[v][arc.reverse].capacity++;
      v = u;
    }
  }
  return new Set(rows.filter((_,i)=>arcs[i].capacity===0).map(f=>f.id));
}

function allocate(rows, gates, gap, firstCome) {
  const sorted = rows.slice().sort(byTime), free = Array(gates).fill(0);
  const selected = firstCome ? null : bestSet(sorted,gates,gap);
  return sorted.map(f=>{
    const slot = free.findIndex(t=>t<=f.start);
    const chosen = !selected || selected.has(f.id);
    if (selected && chosen && slot<0) throw Error('Infeasible interval allocation.');
    const gate = chosen && slot>=0 ? slot+1 : 0;
    if (gate) free[slot] = f.end+gap;
    return {...f,gate,reason:gate?'contact':firstCome?'full':'remote'};
  });
}

function summarize(flights) {
  const contact = flights.filter(r=>r.gate);
  return {flights, count:contact.length, pax:contact.reduce((n,f)=>n+f.pax,0)};
}

export function plan(rows,gates,gap,firstCome=false) {
  check(rows,gates,gap);
  return summarize(allocate(rows,gates,gap,firstCome));
}

function shifted(rows) {
  return rows.map(f=>({...f,start:f.start+f.delay,end:f.end+f.delay})).sort(byTime);
}

// Planned remote flights stay remote. An arrival that finds its assigned
// gate busy goes directly to a remote stand. It cannot use a different gate.
export function replay(schedule,gates,gap) {
  const free = Array(gates).fill(0);
  return summarize(shifted(schedule.flights).map(f=>{
    const booked = f.gate;
    if (booked && free[booked-1]>f.start) return {...f,booked,gate:0,reason:'conflict'};
    if (booked) free[booked-1]=f.end+gap;
    return {...f,booked};
  }));
}

export function compare(rows,gates,gap) {
  const optimal = plan(rows,gates,gap), queue = plan(rows,gates,gap,true);
  return {optimal, queue, frozen:replay(optimal,gates,gap),
    hindsight:summarize(allocate(shifted(rows),gates,gap,false))};
}

export function sample() {
  return parseSchedule('id,to,start,end,pax,delay\n'+[
    'GF241,BOS,360,420,72,20','GF602,ORD,365,440,159,5',
    'GF315,DEN,370,425,118,40','GF407,PIT,375,435,65,5',
    'GF188,SEA,390,445,191,0','GF531,SFO,395,455,177,10',
    'GF094,MIA,425,480,144,0','GF282,ATL,430,470,153,0',
    'GF820,DFW,447,510,163,0','GF517,LAX,451,519,174,35',
    'GF314,SLC,460,505,121,5','GF704,CLT,475,522,107,0',
    'GF305,IAD,485,532,126,15','GF688,MSP,510,565,131,5',
    'GF609,PHX,518,571,178,0','GF511,AUS,525,589,156,10',
    'GF356,DTW,535,580,96,0','GF907,LAS,540,607,175,10',
    'GF116,MCO,571,622,183,0','GF274,PDX,591,646,149,0'
  ].join('\n'));
}

// Frozen plans are ordered by actual arrival. Only earlier admitted flights
// can occupy a reservation. A flight sent remote cannot block a later one.
export function conflictTrail(frozen,gap) {
  const last=new Map(), conflicts=[];
  for (const f of frozen.flights) {
    if (f.reason==='conflict') {
      const blocker=last.get(f.booked);
      if (!blocker || blocker.end+gap<=f.start) throw Error('Missing occupied gate');
      conflicts.push({flight:f.id,gate:f.booked,blocker:blocker.id,arrival:f.start,
        release:blocker.end+gap,minutes:blocker.end+gap-f.start,
        clearanceOnly:blocker.end<=f.start});
    }
    if (f.gate) last.set(f.gate,f);
  }
  return conflicts;
}
