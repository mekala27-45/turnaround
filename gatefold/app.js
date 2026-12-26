const get=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:1});
const two=n=>String(n).padStart(2,'0');
const clock=t=>two(Math.floor(t/60)%24)+':'+two(t%60)+(t>=1440?'+1':'');
const range=f=>clock(f.start)+' / '+clock(f.end);
const gateLabel=f=>f.gate?'A'+f.gate:'Remote';
const tell=s=>{get('notice').textContent=s};
const planeMarkup='<svg viewBox="0 0 110 108" aria-hidden="true">'+
  '<g fill="#275575"><rect x="25" y="36" width="9" height="19" rx="4"/>'+
  '<rect x="76" y="36" width="9" height="19" rx="4"/></g>'+
  '<path fill="#fdfdf8" stroke="#476276" stroke-width="1.2" d="M55 2Q49 5 49 17V36L5 62V68L49 56L51 86L35 98V102L55 98L75 102V98L59 86L61 56L105 68V62L61 36V17Q61 5 55 2Z"/>'+
  '<path fill="#183e5b" d="M50 14L55 11L60 14V17L55 15L50 17Z"/>'+
  '<path fill="currentColor" d="M51 76H59L58 88L74 98V101L55 96L36 101V98L52 88ZM5 62L13 57V65L5 68ZM105 62L97 57V65L105 68Z"/>'+
  '<path d="M55 82V104" stroke="#ffcc33" stroke-width="3"/></svg>';

let rows,gates,gap,mode,selected,moment,plans,trialData,loadSequence=0,dirty=false;
const methods = [...document.querySelectorAll('[data-mode]')];
const bays=[];
const positions=[[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]];
function terminal() {
  const map=get('map');
  const jetways=positions.map(([x,y])=>{
    const cx=150+x*300;
    return '<g transform="translate('+cx+' '+(y?212:148)+') scale(1 '+(y?1:-1)+')">'+
      '<path d="M0 139V44m-51 28H52" stroke="#fff6c8" stroke-width="3" fill="none"/>'+
      '<rect x="-95" y="15" width="190" height="115" rx="20" fill="none" stroke="white" stroke-width="1.5" stroke-dasharray="8 5"/>'+
      '<path d="M-61 -1V23L-17 39" fill="none" stroke="#82939a" stroke-width="15"/>'+
      '<path d="M-61 -1V23L-17 39" fill="none" stroke="#eef1eb" stroke-width="9"/>'+
      '<rect x="-23" y="31" width="15" height="15" rx="2" fill="#576a73"/></g>';
  }).join('');
  map.innerHTML='<svg viewBox="0 0 900 360" preserveAspectRatio="none" aria-hidden="true">'+
    '<defs><pattern id="tiles" width="42" height="42" patternUnits="userSpaceOnUse">'+
    '<path d="M0 42V0H42" fill="none" stroke="#b3c0c2" stroke-width="1"/></pattern>'+
    '<pattern id="roof" width="45" height="45" patternUnits="userSpaceOnUse">'+
    '<rect width="45" height="45" fill="#f5f4eb"/><path d="M0 0V45" stroke="#c4d1d1" stroke-width="4"/></pattern></defs>'+
    '<rect width="900" height="360" fill="url(#tiles)"/>'+
    '<path d="M0 8H900M0 352H900" stroke="#fff7be" stroke-width="3" stroke-dasharray="19 10"/>'+
    jetways+'<rect y="154" width="900" height="65" fill="#667e8c" opacity=".4"/>'+
    '<rect y="150" width="900" height="60" fill="url(#roof)" stroke="#849ba2" stroke-width="4"/>'+
    '<path d="M30 180H268M632 180H870" stroke="#799097" stroke-width="11" stroke-dasharray="42 8"/>'+
    '<rect x="300" y="159" width="300" height="42" rx="5" fill="#102b43"/></svg>'+
    '<div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:white;font:bold clamp(10px,1.3vw,15px) monospace;white-space:nowrap">CONCOURSE A</div>';
  for (const [x,y] of positions) {
    const button=document.createElement('button');
    button.className='bay';
    button.style.left=((x+.5)*100/3)+'%';
    button.style.transform='translateX(-50%)';
    button.style[y?'bottom':'top']='1%';
    button.style.flexDirection=y?'column-reverse':'column';
    button.innerHTML='<span></span>'+planeMarkup;
    button.querySelector('svg').style.transform=y?'none':'rotate(180deg)';
    button.onclick=()=>choose(button.dataset.flight,false);
    map.append(button);
    bays.push(button);
  }
}

function draw() {
  get('clock').value=moment;
  get('clock').setAttribute('aria-valuetext',clock(moment));
  get('now').value=clock(moment);
  const flights=plans[mode].flights;
  const occupied=[];
  bays.forEach((b,i)=>{
    const k=i+1, closed=k>gates;
    const f=flights.find(r=>r.gate===k && r.start<=moment && moment<r.end+gap);
    const cleaning=f && f.end<=moment;
    const label=closed?'Closed':cleaning?'Clearing':f?f.to:'Open';
    const active=f && !cleaning;
    b.querySelector('span').textContent='A'+k+' · '+label;
    b.querySelector('svg').style.visibility=active?'visible':'hidden';
    b.disabled=!f;
    b.dataset.flight=f?.id??'';
    b.dataset.moved=String(!!f && mode==='hindsight' &&
      plans.frozen.flights.find(r=>r.id===f.id).gate!==f.gate);
    b.classList.toggle('closed',closed);
    b.setAttribute('aria-pressed',String(!!f && f.id===selected));
    b.setAttribute('aria-label','Gate A'+k+', '+label+(f?', '+f.id:''));
    if(f) occupied.push('A'+k+' '+label);
  });
  tell(clock(moment)+'. '+(occupied.join(', ')||'No occupied gates.'));
}

function detail() {
  const f=plans[mode].flights.find(r=>r.id===selected);
  get('flight').textContent=f.id;
  get('code').textContent=f.to;
  get('stand').textContent=gateLabel(f);
  get('reason').textContent=({
    contact:'Contact gate with a direct terminal connection.',
    remote:'Assigned to remote parking in the original plan.',
    full:'All available gates were busy on arrival.',
    conflict:'Reserved gate A'+f.booked+' was busy at arrival.'
  })[f.reason];
  if(mode==='optimal' && !f.gate) get('reason').textContent='Remote under the passenger-maximizing plan.';
  if(mode==='hindsight') get('reason').textContent='With delays known. Fixed replay used '+gateLabel(plans.frozen.flights.find(r=>r.id===selected))+'.';
  get('window').textContent=range(f);
  get('pax').textContent=f.pax;
  get('free').textContent=f.gate?clock(f.end+gap):'No gate';
  get('delay').value=f.delay;
  get('late').value='+'+f.delay+' min';
}

function choose(id,move=true) {
  selected=id;
  if(move) moment=plans[mode].flights.find(f=>f.id===id).start;
  for(const b of get('manifest').children) b.setAttribute('aria-pressed',String(b.dataset.flight===id));
  draw();
  detail();
  tell(id+' to '+get('code').textContent+', '+get('stand').textContent+', '+get('window').textContent);
}

function manifest() {
  const list=get('manifest');
  list.replaceChildren();
  const visible=plans[mode].flights.filter(f=>!get('remote').checked || !f.gate);
  for (const f of visible) {
    const b=document.createElement('button');
    b.className='strip';
    b.dataset.remote=String(!f.gate);
    b.dataset.flight=f.id;
    b.setAttribute('aria-pressed',String(f.id===selected));
    for(const value of [f.id,f.to,range(f),f.pax,'+'+f.delay,gateLabel(f)]) {
      const el=document.createElement('span');
      el.textContent=value;
      b.append(el);
    }
    b.onclick=()=>{
      choose(f.id);
      if(get('map').getBoundingClientRect().top<0) get('map').scrollIntoView({block:'start'});
    };
    list.append(b);
  }
  if(!visible.length) list.textContent='Every flight in this plan has a contact gate.';
  get('count').textContent=visible.length+' OF '+rows.length;
}

function drawConflicts() {
  const board=get('conflicts');
  board.replaceChildren();
  const trail=conflictTrail(plans.frozen,gap);
  if (!trail.length) {
    board.textContent='All reserved gates were free when their flights arrived.';
    return;
  }
  function inspectFlight(id) {
    const button=document.createElement('button');
    button.textContent=id;
    button.setAttribute('aria-label','Inspect '+id+' in the delay replay');
    button.onclick=()=>{
      mode='frozen';
      selected=id;
      get('remote').checked=false;
      render(true);
      get('delay').focus();
      tell(id+' selected in the delay replay. '+get('reason').textContent);
    };
    return button;
  }
  for (const item of trail) {
    const line=document.createElement('div');
    const gate=document.createElement('strong');
    gate.textContent='A'+item.gate;
    const time=document.createElement('span');
    time.textContent=clock(item.arrival)+' → '+clock(item.release);
    const length=document.createElement('b');
    length.textContent=item.minutes+' min';
    const why=document.createElement('span');
    why.textContent=item.clearanceOnly?'Clearing after':'Occupied by';
    line.append(gate,inspectFlight(item.flight),why,inspectFlight(item.blocker),time,length);
    board.append(line);
  }
}

function render(move=false) {
  plans=compare(rows,gates,gap);
  drawConflicts();
  const result=plans[mode];
  const low=Math.min(...rows.map(f=>f.start));
  const high=Math.max(...rows.map(f=>f.end+f.delay+gap));
  if(move) moment=result.flights.find(f=>f.id===selected).start;
  moment=Math.max(low,Math.min(high,moment));
  get('clock').min=low;
  get('clock').max=high;
  for(const b of methods) b.setAttribute('aria-pressed',String(mode===b.dataset.mode));
  const gain=plans.optimal.pax-plans.queue.pax;
  const lost=plans.optimal.pax-plans.frozen.pax;
  const upside=plans.hindsight.pax-plans.frozen.pax;
  get('served').textContent=fmt(result.pax);
  get('total').textContent='of '+fmt(rows.reduce((n,f)=>n+f.pax,0))+' people at gates';
  get('delta').textContent=({
    queue:fmt(gain)+' fewer than optimized',
    optimal:'+'+fmt(gain)+' compared with first come',
    frozen:fmt(lost)+' lost to gate conflicts',
    hindsight:'+'+fmt(upside)+' over the frozen replay'
  })[mode];
  get('explain').textContent=result.count+' of '+rows.length+' flights at contact gates. '+({
    queue:'Assign the first free gate at each scheduled arrival. Delays are ignored.',
    optimal:'Maximize passengers at gates for the scheduled times. Select a flight or a gate to inspect it.',
    frozen:'Keep the optimized reservations. Arrivals that find their gate busy go remote.',
    hindsight:'Reassign with every delay known in advance. Dashed bays changed from the frozen replay.'
  })[mode];
  manifest();
  detail();
  draw();
}

function setTime(t) {
  moment=Math.max(+get('clock').min,Math.min(t,+get('clock').max));
  draw();
}
function download(name,text,type='text/csv') {
  const a=document.createElement('a');
  a.download=name;
  a.href=URL.createObjectURL(new Blob([text],{type}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  tell('Requested download of '+name+'.');
}
function init(data,isDemo) {
  rows=data;
  dirty=false;
  selected=isDemo?'GF188':rows[0].id;
  gates=4;
  gap=5;
  mode='optimal';
  moment=isDemo?400:rows[0].start;
  get('gates').value=gates;
  get('gap').value=gap;
  get('remote').checked=false;
  get('origin').textContent=isDemo?'SYNTHETIC SCHEDULE  /  MORNING':'IMPORTED SCHEDULE  /  LOCAL';
  get('problem').textContent='';
  render();
}
function showStudy() {
  trialData=study(rows,gates,gap);
  const total=rows.reduce((n,f)=>n+f.pax,0);
  get('riskConfig').textContent=gates+' gates, '+gap+' minutes clearance. Passengers at gates across simulated mornings.';
  const chart=get('chart');
  chart.replaceChildren();
  for(const {extra,planned,mean,p10,p90} of trialData) {
    const line=document.createElement('div');
    line.className='risklabel';
    for(const text of ['+'+extra+' min','Plan '+fmt(planned),'Avg '+fmt(mean),fmt(p10)+' to '+fmt(p90)]) {
      const label=document.createElement('span');
      label.textContent=text;
      line.append(label);
    }
    const track=document.createElement('div');
    track.className='track';
    const bar=document.createElement('b'),point=document.createElement('i');
    bar.style.left=p10*100/total+'%';
    bar.style.width=(p90-p10)*100/total+'%';
    point.style.left=mean*100/total+'%';
    track.append(bar,point);
    chart.append(line,track);
  }
  get('stress').showModal();
}
terminal();
for(let n=1;n<=6;n++) get('gates').add(new Option(n+' open',n));
for(const n of [0,5,10,15]) get('gap').add(new Option(n+' min',n));
get('gates').onchange=e=>{gates=+e.target.value;render()};
get('gap').onchange=e=>{gap=+e.target.value;render()};
get('clock').oninput=e=>setTime(+e.target.value);
get('back').onclick=()=>setTime(moment-5);
get('forward').onclick=()=>setTime(moment+5);
get('jump').onclick=()=>{
  const list=plans[mode].flights;
  choose((list.find(f=>f.start>moment)??list[0]).id);
};
methods.forEach(b=>b.onclick=()=>{
  mode=b.dataset.mode;
  render();
});
get('remote').onchange=manifest;
get('delay').oninput=e=>{
  const delay=+e.target.value;
  rows=rows.map(f=>f.id===selected?{...f,delay}:f);
  dirty=true;
  render();
  tell(selected+' delay '+delay+' minutes. '+(mode==='optimal'||mode==='queue'?'Replay to apply delays.':'Plan updated.'));
};
get('apply').onclick=()=>{mode='frozen';render(true)};
get('risk').onclick=showStudy;
get('report').onclick=()=>download('Gatefold-trials.json',JSON.stringify({rows,gates,clearance:gap,
  seed:1926,trials:200,sensitivity:trialData},null,2),'application/json');
get('guide').onclick=()=>get('help').showModal();
get('schedule').onclick=()=>download('Gatefold-schedule.csv',scheduleCSV(rows));
get('save').onclick=()=>{
  const lines=['id,to,start,end,pax,delay,gate,reason,method,gates,clearance,clock_minute'];
  for(const f of plans[mode].flights) lines.push([f.id,f.to,f.start,f.end,f.pax,f.delay,
    gateLabel(f),f.reason,mode,gates,gap,moment].join(','));
  download('Gatefold-'+mode+'.csv',lines.join('\n')+'\n');
};
get('reset').onclick=()=>{
  if(dirty && !confirm('Discard edited delays and reset the demo?')) return;
  loadSequence++;
  init(sample(),true);
};
get('load').onclick=()=>get('input').click();
get('input').onchange=async e=>{
  const file=e.target.files[0],token=++loadSequence;
  e.target.value='';
  if(!file) return;
  try {
    if(file.size>65536) throw Error('Choose a plain CSV up to 64 KiB.');
    const next=parseSchedule(await file.text());
    if(token!==loadSequence || (dirty&&!confirm('Replace edited delays with the imported schedule?'))) return;
    init(next,false);
    tell('Loaded '+next.length+' flights.');
  } catch(err) {
    if(token===loadSequence) get('problem').textContent=err.message+' The previous schedule is still open.';
  }
};
init(sample(),true);
