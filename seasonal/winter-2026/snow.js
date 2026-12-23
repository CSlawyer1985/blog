import { winterDrift } from './drift.js';
import { playground } from './balls.js';
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const random = Math.random;

// Sample the rendered typeface, including the CSS baseline and letter spacing.
function outline(element, width, height) {
  const font = getComputedStyle(element);
  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const g = mask.getContext('2d');
  g.font = font.fontWeight+' '+font.fontSize+' '+font.fontFamily;
  g.letterSpacing = font.letterSpacing === 'normal' ? '0px' : font.letterSpacing;
  const m = g.measureText(element.textContent.trim());
  const baseline = (height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)/2;
  g.fillText(element.textContent.trim(),0,baseline);
  const pixels = g.getImageData(0,0,width,height).data;
  return Array.from({length:width},(_,x)=>{
    for(let y=0;y<height*.62;y++) if(pixels[(y*width+x)*4+3]>90) return y;
    return NaN;
  });
}

// The two jacket seams in the 380 × 276 portrait reference. Leave face and mic clear.
function shoulders(n,h) {
  const base=new Float32Array(n).fill(NaN);
  for(const path of [[[53,149],[62,144],[78,144],[89,143]], [[96,142],[105,142]], [[115,143],[122,143],[138,136]],
                     [[244,169],[253,175],[262,178]], [[269,181],[289,188],[294,191]]]) {
    for(let j=1;j<path.length;j++) {
      const [x,y]=path[j-1], [u,v]=path[j];
      for(let i=Math.ceil(x*n/380); i<=u*n/380;i++)
        base[i]=(y+(v-y)*(i*380/n-x)/(u-x))*h/276;
    }
  }
  return base;
}

// Each surface gets a different mix of broad drifts and small windblown ridges.
function initialSnow(s) {
  const {width:n,limit,base}=s;
  const depth=new Float32Array(n);
  const low=.14+random()*.18;
  depth.fill(low);
  for(const scale of [1,.34,.12]) {
    const span=Math.min(n*.37,limit*6)*scale;
    for(let start=0;start<n;start+=span) {
      const center=start+random()*span;
      const radius=span*(.52+random()*.8);
      const peak=(.13+random()*.52)*Math.pow(scale,.7);
      for(let i=Math.max(0,Math.floor(center-radius));i<Math.min(n,center+radius);i++)
        depth[i]+=peak*(1+Math.cos(Math.PI*(i-center)/radius))*.5;
    }
  }
  for(let i=0;i<n;i++) {
    let edge=1;
    for(let j=1;j<=6;j++) {
      if(!(Math.abs(base[i-j]-base[i])<j*2.5 && Math.abs(base[i+j]-base[i])<j*2.5)) {
        edge=.24+.12*j; break;
      }
    }
    const drift=.77+.23*Math.sin(i/(limit*.78)+n);
    depth[i]=Math.min(.98,depth[i])*limit*edge*(s.portrait ? drift : .8+.2*drift);
  }
  return depth;
}

export function start() {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  if (!c) return ()=>{};
  canvas.id = 'winter-snow';
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:35';
  const margin=document.createElement('div');
  margin.setAttribute('aria-hidden','true');
  margin.style.height='min(8vh,72px)';
  document.body.append(canvas,margin);
  const ctrl = new AbortController();
  const on = (el,event,fn) => el.addEventListener(event,fn,{signal:ctrl.signal,passive:true});
  const plane = document.querySelector('.travelling-plane');
  const sleigh=new Image();
  sleigh.alt='';
  sleigh.src=new URL('./sleigh.svg',import.meta.url).href;
  const original=plane?.querySelector('img');
  if(original) {
    sleigh.style.cssText='position:absolute;left:0;top:15%;width:100%;height:auto;transform-origin:center';
    on(sleigh,'load',()=>{
      original.style.visibility='hidden';
      plane.append(sleigh);
    });
  }
  const video = document.querySelector('#speak video, #speak iframe');
  const titles='.hero__wordmark a,.about__title,.writing__title,.speak__title,.build__title,.contact__title a,#gallery-heading span[lang]';
  const frames='.blueprint,.build__terminal,.feat__frame,.wpost__thumb,.project-art,.speak__stage,.speak__pick-thumb';
  // Paint resting snow in document space. The compositor scrolls these strips
  // with the page even between animation frames. Only airborne snow stays fixed.
  const deposits=document.createElement('div');
  deposits.id='winter-deposits';
  deposits.setAttribute('aria-hidden','true');
  deposits.style.cssText='position:absolute;top:0;left:0;width:100%;height:0;pointer-events:none;z-index:34';
  document.body.append(deposits);
  const surfaces=[];
  function register(el) {
    const logo=el.matches(titles);
    const range=logo ? document.createRange() : null;
    range?.selectNodeContents(el);
    surfaces.push({el,range,logo,reveal:el.closest('[data-reveal]'),portrait:el.matches('.portrait__img')});
    observer.observe(el);
  }
  const bank={foot:true,x:0,el:canvas,active:true};
  const dust=[];
  const drift=winterDrift(bank,on,dust);

  const visible = new Set([bank]);
  const observer = new IntersectionObserver(entries=>{
    for(const entry of entries) {
      const s = surfaces.find(v=>v.el===entry.target);
      if(!s) continue;
      if(entry.isIntersecting) visible.add(s);
      else {visible.delete(s);s.strip?.remove();s.strip=s.ctx=null;}
    }
  },{rootMargin:'350px 0px'});
  document.querySelectorAll([titles,frames,'.portrait__img'].join(',')).forEach(register);
  const list=document.getElementById('writing-list');
  const articles=new MutationObserver(()=>{
    for(const s of [...surfaces]) {
      if(!s.el.isConnected) {
        observer.unobserve(s.el);
        s.strip?.remove();
        visible.delete(s);
        surfaces.splice(surfaces.indexOf(s),1);
      }
    }
    list.querySelectorAll('.wpost__thumb').forEach(el=>{
      if(!surfaces.some(s=>s.el===el)) register(el);
    });
  });
  if(list) articles.observe(list,{childList:true,subtree:true});
  let w,h,mobile,flakes,frame,last=0,slow=0;
  const mouse={x:-500,y:-500,v:0};
  let tree=null, loading=false, armed=true, latestCount=0;
  let preview=['127.0.0.1','localhost'].includes(location.hostname) &&
    new URLSearchParams(location.search).get('fir')==='1';
  function celebrate(count,dt){
    if(preview) count=3;
    latestCount=count;
    if(tree?.closed) {tree.destroy();tree=null;}
    if(count<3) armed=true;
    if(count>=3 && armed && !tree && !loading){
      loading=true;
      import('./fir.js').then(({fir})=>{
        if(ctrl.signal.aborted || latestCount<3) return;
        tree=fir(c,bank,dust,plane);
        preview=false;
        armed=false;
      }).catch(console.warn).finally(()=>{loading=false;});
    }
    tree?.draw(dt);
    return tree?.focus;
  }
  const game=playground(canvas,c,mouse,dust,ctrl.signal);
  function flake(initial) {
    const z=random();
    return {x:random()*w,y:initial?random()*h:-6,r:.75+z*z*2.45,speed:15+z*48,phase:random()*7,v:0};
  }
  function resize() {
    const old=bank.base, oldHeight=h;
    w=canvas.clientWidth; h=canvas.clientHeight;
    mobile=w<720 || matchMedia('(pointer:coarse)').matches;
    const scale=Math.min(devicePixelRatio,mobile?1.3:1.6);
    canvas.width=w*scale; canvas.height=h*scale;
    c.setTransform(scale,0,0,scale,0,0);
    flakes=Array.from({length:mobile?48:clamp(Math.round(w*h/7100),100,180)},()=>flake(true));
    game.reset();
    Object.assign(bank,{width:w,y:h,base:new Float32Array(w),limit:mobile?15:Math.min(52,h*.058)});

    drift.reset();
    if(old) for(let i=0;i<w;i++) bank.base[i]=old[Math.floor(i*old.length/w)]*h/oldHeight;
    bank.depth=initialSnow(bank);
    bank.target=bank.depth.map((v,i)=>Math.min(bank.limit,v*.8+bank.limit*(.28+.13*Math.sin(i/87))));
    for(const s of surfaces) s.width=0;
  }
  resize();
  on(window,'resize',resize);
  on(document.fonts,'loadingdone',()=>surfaces.forEach(s=>{if(s.logo)s.width=0;}));

  function measure(s) {
    if(s.foot) return true;
    if(s.portrait && s.el.closest('.is-particle-ready:not(.is-base-visible)')) return false;
    if(s.range && s.range.getClientRects().length>1) return false;
    const b=(s.range || s.el).getBoundingClientRect();
    s.bottom=b.bottom;
    s.x=b.left;
    s.y=b.top;
    const n=Math.round(b.width);
    if(n<2 || !b.height || s.y>h+350 || s.bottom< -350) return false;
    s.alpha=s.reveal ? getComputedStyle(s.reveal).opacity : '1';
    if(n!==s.width || s.height!==Math.round(b.height)) {
      s.height=Math.round(b.height);
      s.width=n;
      const height=Math.round(b.height);
      if(s.logo) s.limit=clamp(height*.15,7,22);
      else if(s.portrait) s.limit=clamp(n*.025,7,14);
      else s.limit=clamp(n*.055,6,mobile?12:21);
      s.base=s.logo ? outline(s.el,n,height) : s.portrait ? shoulders(n,height) : new Float32Array(n);
      s.depth=initialSnow(s);

    }
    return true;
  }
  function positionStrip(s,origin) {
    if(!s.strip) {
      s.strip=document.createElement('canvas');
      s.strip.style.cssText='position:absolute;left:0;top:0;display:block;pointer-events:none';
      s.ctx=s.strip.getContext('2d');
      deposits.append(s.strip);
    }
    const pad=84, width=s.width+12, height=pad+12+(s.logo||s.portrait?s.height:0);
    const scale=Math.min(devicePixelRatio,1.6);
    const el=s.strip;
    if(el.width!==Math.ceil(width*scale) || el.height!==Math.ceil(height*scale)) {
      el.width=Math.ceil(width*scale);el.height=Math.ceil(height*scale);
      el.style.width=width+'px';el.style.height=height+'px';
    }
    const transform='translate3d('+(s.x-origin.left-6)+'px,'+(s.y-origin.top-pad)+'px,0)';
    if(s.transform!==transform || !el.style.transform) el.style.transform=s.transform=transform;
    el.style.opacity=s.alpha;
    s.ctx.setTransform(el.width/width,0,0,el.height/height,0,0);
    s.ctx.clearRect(0,0,width,height);
  }
  function pile(s,dt,ctx) {
    const c=ctx;
    const {depth:d,base:b,width:n,limit}=s;
    c.save();
    if(s.foot) c.translate(s.x,s.y); else c.translate(6,84);
    c.beginPath();
    // Smooth adjacent columns, but never bridge separate letter contours.
    for(let i=0;i<n;i++){
      if(!Number.isFinite(b[i])) continue;
      const left=s.foot ? i>0 : Math.abs(b[i]-b[i-1])<4;
      const right=s.foot ? i<n-1 : Math.abs(b[i]-b[i+1])<4;
      const slope=(left?d[i-1]-d[i]:0)+(right?d[i+1]-d[i]:0);
      const target=s.foot?s.target[i]:limit*(.68+.12*Math.cos(i/28));
      const refill=(!s.exposed?.[i] && d[i]<target) ? 0 : (target-d[i])*(d[i]>target ? .038 : .115);
      d[i]=Math.max(0,d[i]+dt*(slope*7+refill));
      if(s.foot) d[i]=Math.min(d[i],Math.max(0,h/3+b[i]-3));
      if(!left) c.moveTo(i,s.foot?1:b[i]);
      c.lineTo(i,b[i]-d[i]);
      if(!right) {
        if(s.foot) { c.lineTo(n,b[i]-d[i]);c.lineTo(n,1);c.closePath();continue; }
        c.lineTo(i,b[i]+1);
        for(let j=i-1;j>=0 && Math.abs(b[j]-b[j+1])<4;j--) c.lineTo(j,b[j]+1);
        c.closePath();
      }
    }
    if(s.foot) {
      let peak=limit;
      for(let j=0;j<n;j+=6) peak=Math.max(peak,d[j]-b[j]);
      const gradient=c.createLinearGradient(0,-peak,0,0);
      gradient.addColorStop(0,'#fff');
      gradient.addColorStop(.72,'#fdfefe');
      gradient.addColorStop(1,'#f2f6f9');
      c.fillStyle=gradient;
    } else c.fillStyle='#fcfeff';
    c.shadowColor='#485d7670'; c.shadowBlur=3; c.shadowOffsetY=2;
    c.fill();
    c.shadowBlur=c.shadowOffsetY=0;
    c.strokeStyle='#8ba5b969'; c.lineWidth=.8; c.stroke();
    if(s.foot) {
      c.clip();
      c.beginPath();
      for(let i=0;i<n;i+=2) c.lineTo(i,b[i]-d[i]);
      c.shadowBlur=12;c.shadowOffsetY=9;c.shadowColor='rgba(92,121,149,.17)';
      c.strokeStyle='#fff';c.lineWidth=5;c.stroke();
    }
    c.restore();
  }
  function dot(x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=color; c.fill();
  }
  function hit(e) {
    for(const s of visible) {
      if(!s.depth || !s.active) continue;
      const i=Math.floor(e.clientX-s.x);
      const distance=s.y+s.base[i]-e.clientY;
      if(distance>=-2 && distance<s.depth[i]+(s.foot ? 12 : 5)) return {s,i};
    }
  }
  // A first tap on buried content should clear snow without following a hidden link.
  let clearing=false;
  window.addEventListener('pointerdown',e=>{
    const i=Math.floor(e.clientX);
    clearing=drift.covered(e.clientX,e.clientY) &&
      !e.target.closest('#winter-toggle,#winter-help,#winter-fir');
    if(clearing) {
      drift.wake();
      if(mobile) drift.brush(e.clientX,e.clientY,true);
      else if(e.button===0) game.grab(e,{s:bank,i});
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },{capture:true,signal:ctrl.signal});
  window.addEventListener('click',e=>{
    if(clearing && e.detail) {e.preventDefault();e.stopImmediatePropagation();}
    clearing=false;
  },{capture:true,signal:ctrl.signal});
  window.addEventListener('selectstart',e=>{if(game.dragging)e.preventDefault();},{signal:ctrl.signal});
  on(window,'pointerdown',e=>{
    if(e.target.closest("#winter-fir")) return;
    if(e.button!==0 || e.target.closest('button,input,video,textarea,nav,#winter-help')) return;
    const target=hit(e);
    if(mobile) {if(target) sweep(target);return;}
    if(!game.pick(e.clientX,e.clientY+scrollY) && e.target.closest('a')) return;
    game.grab(e,target);
  });
  for(const event of ['pointerup','pointercancel','blur']) on(window,event,game.release);
  function sweep({s,i}) {
    for(let j=Math.max(0,i-18);j<Math.min(s.width,i+19);j++){
      if(!Number.isFinite(s.base[j])) continue;
      if(s.depth[j]>2 && random()<.1 && dust.length<70)
        dust.push({x:s.x+j,y:s.y+s.base[j]-s.depth[j],v:random()*100-50,t:0});
      s.depth[j]*=.06+.94*Math.abs(j-i)/18;
    }
  }
  on(window,'pointermove',e=>{
    if(!game.dragging && !e.buttons && !game.pick(e.clientX,e.clientY+scrollY) && !e.target.closest('#winter-toggle,#winter-help,#winter-fir'))
      drift.brush(e.clientX,e.clientY,e.pointerType==='touch');
    if(e.pointerType==="touch" && e.buttons) drift.brush(e.clientX,e.clientY,true);
    if(mobile) return;
    mouse.v=clamp((e.clientX-mouse.x)*8,-170,170);
    mouse.x=e.clientX; mouse.y=e.clientY;
    if(game.dragging) return game.move(e);
    if(!e.buttons && !game.pick(mouse.x,mouse.y+scrollY)) {
      const target=hit(e);
      if(target && !target.s.foot) sweep(target);
    }
  });
  on(document,'pointerleave',e=>{mouse.x=-500;game.release(e);});
  function tick(time) {
    frame=requestAnimationFrame(tick);
    const elapsed=time-last;
    if(elapsed<(mobile || slow>40?31:15)) return;
    if(!mobile && slow<=40) {
      slow=Math.max(0,slow+(elapsed>26?1:-1));
      if(slow>40) flakes.length=65;
    }
    const dt=Math.min(.05,elapsed/1000);
    last=time;
    c.clearRect(0,0,w,h);
    const paused=document.fullscreenElement || document.body.classList.contains('fb-active');
    deposits.hidden=!!paused;
    if(tree) document.getElementById('winter-fir')?.toggleAttribute('hidden',Boolean(paused));
    if(paused) {drift.wake();return;}
    const origin=deposits.getBoundingClientRect();
    const nearby=[...visible].filter(s=>(s.active=measure(s)));
    const active=nearby.filter(s=>s.foot || (s.bottom>=0 && s.y<h && +s.alpha>0));
    for(const s of visible) if(!s.active && s.strip) s.strip.style.opacity='0';
    drift.update(active,game.dragging || (video?.tagName==='VIDEO' && !video.paused) ||
      (video?.tagName==='IFRAME' && video===document.activeElement));
    const p=plane?.getBoundingClientRect();
    if(sleigh.isConnected) {
      const angle=parseFloat(plane.style.transform.split('rotate(')[1])||0;
      const rad=angle*Math.PI/180;
      const side=Math.cos(rad)<0?-1:1;
      const tilt=Math.sin(rad)*side*10;
      sleigh.style.transform='rotate('+(tilt-angle)+'deg) scaleX('+side+')';
    }
    mouse.v*=Math.exp(-dt*6);
    for(const f of flakes) {
      const dx=f.x-mouse.x,dy=f.y-mouse.y;
      const wind=Math.max(0,1-Math.hypot(dx,dy)/100);
      f.v+=(wind*(dx*6+mouse.v*3)-f.v*3)*dt;
      if(p?.width && Math.abs(f.y-p.top-p.height/2)<42 && Math.abs(f.x-p.left-p.width/2)<70)
        f.v+=(f.x-p.left-p.width/2)*dt*6;
      f.x+=(f.v+12*Math.sin(time*.00048)+10*Math.sin(time*.0014+f.phase))*dt;
      const prev=f.y;
      f.y+=f.speed*dt;
      if(tree?.catchFlake(f,prev) || drift.blocked(f.x,prev)) {Object.assign(f,flake(false));continue;}
      for(const s of active) {
        const i=Math.floor(f.x-s.x);
        const top=s.y+s.base[i]-s.depth[i];
        if(prev<=top && f.y>=top) {
          for(let j=Math.max(0,i-7);j<=Math.min(s.width-1,i+7);j++)
            if(s.exposed?.[j] && s.depth[j]<s.limit) s.depth[j]=Math.min(s.limit,s.depth[j]+(1-Math.abs(i-j)/8)*f.r*2);
          f.y=h+8; break;
        }
      }
      if(f.y>h+5 || f.x< -8 || f.x>w+8) Object.assign(f,flake(false));
      dot(f.x,f.y+.45,f.r+.45,'#718fa95c');
      dot(f.x,f.y,f.r,'#ffffffec');
    }
    for(const s of nearby) if(!s.foot) {
      positionStrip(s,origin);
      pile(s,dt,s.ctx);
    }

    if(video) {
      const b=video.getBoundingClientRect();
      c.clearRect(b.x,b.y,b.width,b.height);
    }
    pile(bank,dt,c);
    game.update(active,dt,count=>celebrate(count,dt));
    for(let i=dust.length-1;i>=0;i--) {
      const a=dust[i]; a.t+=dt;
      const x=a.x+clamp(a.v,-175,175)*a.t,y=a.y-(a.jump||75)*a.t+380*a.t*a.t;
      dot(x,y+.65,(a.r||1.4)+.35,'#9aafc57a');
      dot(x,y,a.r||1.4,'#fff');
      if(a.t>.42) dust.splice(i,1);
    }

  }
  function resume() {
    cancelAnimationFrame(frame);
    if(!document.hidden) frame=requestAnimationFrame(tick);
  }
  on(document,'visibilitychange',resume);
  resume();
  return ()=>{ctrl.abort();
    tree?.destroy();
    sleigh.remove();
    if(original) original.style.removeProperty('visibility');
    observer.disconnect();articles.disconnect();cancelAnimationFrame(frame);deposits.remove();margin.remove();canvas.remove();};
}
