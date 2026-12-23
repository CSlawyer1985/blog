// A column receives direct snowfall only on its first exposed surface.
export function winterDrift(bank,on,dust) {
  const preview=['127.0.0.1','localhost'].includes(location.hostname)
    ? Number(new URLSearchParams(location.search).get('snowMinutes')) : 0;
  let manual=false;
  let previewAge=[10,30].includes(preview)?preview*60:0;
  let idle=0,last=performance.now(),next=0;
  let roof,profile,owner,previous;
  if(['127.0.0.1','localhost'].includes(location.hostname) && location.search.includes('snowLab=1')) {
    on(window,'keydown',e=>{
      if(e.code==='KeyS' && !e.ctrlKey && !e.metaKey && !e.altKey) {manual=true;previewAge=600;next=0;}
    });
  }
  const phase=Math.random()*Math.PI*2;
  function wake() {
    idle=0;
    last=performance.now();
  }
  for(const event of ['pointermove','pointerdown','keydown','scroll','wheel','touchstart'])
    on(window,event,wake);
  on(document,'visibilitychange',()=>{last=performance.now();previous=null;});
  on(document,'pointerleave',()=>{previous=null;});
  on(window,'scroll',()=>{previous=null;next=0;});

  let swept;
  function reset() {
    swept=new Float64Array(bank.width);
    wake();
    previous=null;
    next=0;
    dirty=true; carry=fall=0; sliding?.fill(0);
    profile=new Float32Array(bank.width);
    roof=new Float32Array(bank.width);
    owner=new Array(bank.width);
    bank.exposed=new Uint8Array(bank.width);
  }
  function exposure(active) {
    const n=bank.width;
    roof.fill(Infinity);
    owner.fill(null);
    for(const s of active) {
      if(s===bank) continue;
      const left=Math.round(s.x);
      if(s.exposed?.length!==s.width) s.exposed=new Uint8Array(s.width);
      else s.exposed.fill(0);
      for(let j=Math.max(0,-left);j<Math.min(s.width,n-left);j++) {
        const y=s.y+s.base[j]-s.depth[j], i=left+j;
        if(y<roof[i] && y<bank.y+bank.base[i]-bank.depth[i] && (y>=0 || (!s.logo && !s.portrait && s.bottom>0))) {
          roof[i]=Math.max(0,y);
          owner[i]=s;
        }
      }
    }
    for(let i=0;i<n;i++) {
      const s=owner[i];
      if(s) s.exposed[i-Math.round(s.x)]=1;
      bank.exposed[i]=s?0:1;
      const x=i/n;
      const corners=.22*Math.exp(-22*x*x)+.19*Math.exp(-25*(1-x)**2);
      const wind=.11*Math.sin(phase+x*13)+.07*Math.cos(26*x-phase)+.035*Math.cos(39*x+phase);
      profile[i]=s?0:bank.y*Math.min(.84,.67+corners+wind);
    }
    // Saturated ledges shed part of the incoming snow at their exposed edges.
    // Route it past successive roofs to the closest open columns, never through a roof.
    for(let i=0;i<n;) {
      if(!owner[i]) {i++;continue;}
      const start=i;
      while(i<n && owner[i]) i++;
      const sides=Number(start>0)+Number(i<n);
      if(!sides) continue;
      const spill=(i-start)*bank.y*.48/sides;
      if(start>0) profile[start-1]+=spill;
      if(i<n) profile[i]+=spill;
    }
  }

  // Equal-width cells hold the thick layer, independent of the loose playable cap.
  // Transfer equal amounts down a slope. A moving slide settles at a lower angle.
  let cells,flux,sliding,carry=0,dirty=true,fall=0;
  function settle(seconds,secondsOfSnow) {
    const n=bank.width, count=Math.ceil(n/14), dx=n/count;
    if(cells?.length!==count) {
      cells=new Float64Array(count);
      flux=new Float64Array(count);
      sliding=new Int8Array(count);
    }
    fall+=secondsOfSnow;
    carry+=seconds;
    if(carry<.12 || (!dirty && !fall && carry<1)) return;
    const elapsed=carry;
    carry=0;
    const snow=fall;fall=0;
    if(dirty) cells.fill(0);
    flux.fill(0);
    // Fractional overlaps preserve volume even when width is not a multiple of dx.
    for(let i=0;i<n;i++) {
      const j=Math.floor(i/dx);
      const a=Math.min(1,(j+1)*dx-i);
      if(dirty) cells[j]-=bank.base[i]*a/dx;
      flux[j]+=profile[i]*a/dx;
      if(a<1 && j+1<count) {
        if(dirty) cells[j+1]-=bank.base[i]*(1-a)/dx;
        flux[j+1]+=profile[i]*(1-a)/dx;
      }
    }
    dirty=false;
    const start=dx*.87, stop=dx*.62;
    const ticks=Math.min(240,Math.max(1,Math.ceil(elapsed/3)));
    const cap=Math.max(1,bank.y/3-bank.limit);
    const gain=snow/(ticks*1450);
    for(let t=0;t<ticks;t++) {
      for(let i=0;i<count;i++) cells[i]+=flux[i]*gain*Math.max(0,1-cells[i]/cap);
      for(let pass=0;pass<(ticks>1?22:4);pass++) {
        for(let k=1;k<count;k++) {
          const j=pass%2?k:count-k;
          const delta=cells[j-1]-cells[j];
          const dir=Math.sign(delta);
          if(Math.abs(delta)<=(sliding[j]===dir?stop+.02:start)) {
            sliding[j]=0;
            continue;
          }
          sliding[j]=dir;
          const amount=(delta-dir*stop)*.45;
          cells[j-1]-=amount;
          cells[j]+=amount;
        }
      }
    }
    // Round wind-packed crests with a symmetric kernel; leave the simulation cells intact.
    let smooth=cells;
    for(let pass=0;pass<3;pass++) {
      const src=smooth;
      smooth=src.map((v,i)=>{
        const at=j=>src[Math.min(count-1,Math.max(0,j))];
        return (at(i-2)+4*at(i-1)+6*v+4*at(i+1)+at(i+2))/16;
      });
    }
    // Render cell centres as a continuous bank.
    for(let i=0;i<n;i++) {
      const p=Math.max(0,Math.min(count-1,(i+.5)/dx-.5));
      const j=Math.floor(p);
      bank.base[i]=-Math.min(cap,smooth[j]+(p-j)*(smooth[Math.min(j+1,count-1)]-smooth[j]));
    }
  }
  function update(active,paused) {
    const now=performance.now();
    let seconds=Math.max(0,(now-last)/1000);
    last=now;
    if(previewAge && (manual || now>2200)) {
      seconds+=previewAge;
      previewAge=0;
    }
    if(now>=next || active.some(s=>s.exposed?.length!==s.width)) { exposure(active);next=now+180; }
    if(paused) {wake();return;}
    const before=idle;
    idle+=seconds;
    // Long preview jumps still update which ledges are buried as the bank rises.
    let growing=Math.max(0,idle-Math.max(60,before));
    if(seconds>30) {
      const step=Math.max(15,growing/120);
      while(growing>step) {
        settle(step,step);
        exposure(active);
        growing-=step;
      }
      settle(growing,growing);
    } else settle(seconds,growing);
    if(idle<=60) return;
  }
  // A stroke samples a continuous segment. Each column loses only the largest
  // brush weight reached this pass, independent of pointer-event frequency.
  let pass=0, direction=0, weights, stamps;
  function brush(x,y,touch=false) {
    const now=performance.now();
    const from=previous && now-previous.time<160 ? previous : {x,y};
    const dx=x-from.x, dy=y-from.y;
    const sign=Math.sign(dx);
    if(from!==previous) { pass++;direction=0; }
    else if(Math.abs(dx)>2 && direction && sign!==direction) pass++;
    if(Math.abs(dx)>2) direction=sign;
    previous={x,y,time:now};
    if(Math.max(from.y,y)<bank.y*2/3-6) return;
    if(weights?.length!==bank.width) {
      weights=new Float32Array(bank.width);
      stamps=new Uint32Array(bank.width);
    }
    const radius=touch?54:44;
    const left=Math.max(0,Math.floor(Math.min(from.x,x)-radius));
    const right=Math.min(bank.width,Math.ceil(Math.max(from.x,x)+radius));
    const length=dx*dx+dy*dy;
    for(let i=left;i<right;i++) {
      const loose=bank.depth[i], packed=-bank.base[i];
      const top=bank.y-packed-loose;
      const t=length ? Math.max(0,Math.min(1,((i-from.x)*dx+(top-from.y)*dy)/length)) : 1;
      const cx=from.x+dx*t;

      const proximity=Math.max(0,Math.min(1,(Math.max(from.y,y)-top+3)/12));
      const u=Math.max(0,Math.min(1,(i-Math.min(from.x,x))/Math.max(1,Math.abs(dx))));
      const py=dx===0?Math.max(y,from.y):from.y+dy*(dx>0?u:1-u);
      const gap=Math.max(0,Math.min(from.x,x)-i,i-Math.max(from.x,x));
      const weight=Math.cos(Math.min(1,gap/radius)*Math.PI/2)**2 *
        Math.min(proximity,Math.max(0,(py-top+4)/12));
      const old=stamps[i]===pass?weights[i]:0;
      if(weight<=old || loose+packed<2) continue;
      weights[i]=weight; stamps[i]=pass;
      const cut=Math.min(loose+packed-1,(weight-old)*(touch?21:15));
      const amount=Math.min(loose,cut);
      bank.depth[i]-=amount;
      bank.base[i]=Math.min(0,bank.base[i]+cut-amount);
      if(cut>amount) dirty=true;
      if(dust.length<95 && Math.random()<cut*.012)
        dust.push({x:i,y:top,v:Math.max(-90,Math.min(90,dx*3))+(i-cx)*2,t:0,
          jump:65+Math.random()*85,r:1+Math.random()*1.8});
    }
  }
  function covered(x,y) {
    const i=Math.floor(x);
    return bank.base[i]<-2 && y>bank.y+bank.base[i]+3;
  }
  return {reset,update,wake,brush,covered,blocked:(x,y)=>y>roof[Math.floor(x)]};
}
