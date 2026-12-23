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
  document.body.append(canvas);
  const ctrl = new AbortController();
  const on = (el,event,fn) => el.addEventListener(event,fn,{signal:ctrl.signal,passive:true});
  const plane = document.querySelector('.travelling-plane');
  const video = document.querySelector('#speak video, #speak iframe');
  const titles='.hero__wordmark a,.about__title,.writing__title,.speak__title,.build__title,.contact__title a,#gallery-heading span[lang]';
  const frames='.blueprint,.build__terminal,.feat__frame,.wpost__thumb,.project-art,.speak__stage,.speak__pick-thumb';
  const surfaces=[];
  function register(el) {
    const logo=el.matches(titles);
    const range=logo ? document.createRange() : null;
    range?.selectNodeContents(el);
    surfaces.push({el,range,logo,foot:el.id==='contact',portrait:el.matches('.portrait__img'),balls:[]});
    observer.observe(el);
  }
  const visible = new Set();
  const observer = new IntersectionObserver(entries=>{
    for(const entry of entries) {
      const s = surfaces.find(v=>v.el===entry.target);
      if(!s) continue;
      if(entry.isIntersecting) visible.add(s); else visible.delete(s);
    }
  });
  document.querySelectorAll([titles,frames,'#contact','.portrait__img'].join(',')).forEach(register);
  const list=document.getElementById('writing-list');
  const articles=new MutationObserver(()=>{
    for(const s of [...surfaces]) {
      if(!s.el.isConnected) {
        observer.unobserve(s.el);
        visible.delete(s);
        surfaces.splice(surfaces.indexOf(s),1);
      }
    }
    list.querySelectorAll('.wpost__thumb').forEach(el=>{
      if(!surfaces.some(s=>s.el===el)) register(el);
    });
  });
  if(list) articles.observe(list,{childList:true,subtree:true});
  let w,h,mobile,flakes,frame,last=0,drag,slow=0;
  const mouse={x:-500,y:-500,v:0};
  const dust=[];
  function flake(initial) {
    const z=random();
    return {x:random()*w,y:initial?random()*h:-6,r:.75+z*z*2.45,speed:15+z*48,phase:random()*7,v:0};
  }
  function resize() {
    w=canvas.clientWidth; h=canvas.clientHeight;
    mobile=w<720 || matchMedia('(pointer:coarse)').matches;
    const scale=Math.min(devicePixelRatio,mobile?1.3:1.6);
    canvas.width=w*scale; canvas.height=h*scale;
    c.setTransform(scale,0,0,scale,0,0);
    flakes=Array.from({length:mobile?48:clamp(Math.round(w*h/7100),100,180)},()=>flake(true));
    drag=null;
    for(const s of surfaces) s.width=0;
  }
  resize();
  on(window,'resize',resize);
  on(document.fonts,'loadingdone',()=>surfaces.forEach(s=>{if(s.logo)s.width=0;}));

  function measure(s) {
    if(s.portrait && s.el.closest('.is-particle-ready:not(.is-base-visible)')) return false;
    if(s.range && s.range.getClientRects().length>1) return false;
    const b=(s.range || s.el).getBoundingClientRect();
    s.x=b.left;
    s.y=s.foot?b.bottom-1:b.top;
    const n=Math.round(b.width);
    if(n<2 || !b.height || s.y>h+90 || s.y+b.height<0) return false;
    if(n!==s.width) {
      s.width=n;
      const height=Math.round(b.height);
      if(s.logo) s.limit=clamp(height*.15,7,22);
      else if(s.portrait) s.limit=clamp(n*.025,7,14);
      else s.limit=s.foot?24:clamp(n*.045,5,mobile?10:15);
      s.base=s.logo ? outline(s.el,n,height) : s.portrait ? shoulders(n,height) : new Float32Array(n);
      s.depth=initialSnow(s);
      s.balls=[];
    }
    return true;
  }
  function pile(s,dt) {
    const {depth:d,base:b,width:n,limit}=s;
    c.save();
    c.translate(s.x,s.y);
    c.beginPath();
    // Smooth adjacent columns, but never bridge separate letter contours.
    for(let i=0;i<n;i++){
      if(!Number.isFinite(b[i])) continue;
      const left=Math.abs(b[i]-b[i-1])<4;
      const right=Math.abs(b[i]-b[i+1])<4;
      const slope=(left?d[i-1]-d[i]:0)+(right?d[i+1]-d[i]:0);
      d[i]=clamp(d[i]+dt*(slope*7+.016*(limit*.45-d[i])),0,limit);
      if(!left) c.moveTo(i,b[i]);
      c.lineTo(i,b[i]-d[i]);
      if(!right) {
        c.lineTo(i,b[i]+1);
        for(let j=i-1;j>=0 && Math.abs(b[j]-b[j+1])<4;j--) c.lineTo(j,b[j]+1);
        c.closePath();
      }
    }
    c.fillStyle='#fcfeff';
    c.shadowColor='#485d7670'; c.shadowBlur=3; c.shadowOffsetY=2;
    c.fill();
    c.shadowBlur=c.shadowOffsetY=0;
    c.strokeStyle='#8ba5b969'; c.lineWidth=.8; c.stroke();
    for(const ball of s.balls) drawBall(ball);
    c.restore();
  }
  function dot(x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=color; c.fill();
  }
  function drawBall({x,r,count}) {
    let y=-5;
    for(let i=0;i<count;i++) {
      y-=r;
      const shade=c.createRadialGradient(x-r*.3,y-r*.5,0,x,y,r);
      shade.addColorStop(0,'white'); shade.addColorStop(.75,'#edf5fa'); shade.addColorStop(1,'#aec3d1');
      dot(x,y,r,shade);
      if(i===2) {
        for(const side of [-1,1]) dot(x+side*r*.34,y-r*.2,1.1,'#403632');
        c.fillStyle='#cc592a'; c.beginPath(); c.moveTo(x,y); c.lineTo(x+r*.85,y+1); c.lineTo(x,y+2); c.fill();
      } else if(count>1) dot(x,y,1.3,'#514842');
      y-=r*.82; r*=.79;
    }
  }
  function hit(e) {
    for(const s of visible) {
      if(!s.depth || !s.active) continue;
      const i=Math.floor(e.clientX-s.x);
      const distance=s.y+s.base[i]-e.clientY;
      if(distance>=-2 && distance<s.depth[i]+(s.foot ? 12 : 5)) return {s,i};
    }
  }
  window.addEventListener('selectstart',e=>{if(drag)e.preventDefault();},{signal:ctrl.signal});
  on(window,'pointerdown',e=>{
    if(e.button!==0 || e.target.closest('a,button,input,video,textarea')) return;
    const target=hit(e);
    if(!target) return;
    if(mobile) return sweep(target);
    const {s,i}=target;
    if(!s.foot || s.width<40 || drag || s.balls.length>=4) return;

    const ball={x:i,r:4,count:1};
    s.balls.push(ball);
    drag={s,ball};
  });
  function release() {
    if(!drag) return;
    const {s,ball}=drag;
    drag=null;
    const other=s.balls.find(b=>b!==ball && Math.abs(b.x-ball.x)<b.r+ball.r);
    if(other || ball.r<5 || s.balls.length>3) {
      s.balls.pop();
      if(other && other.count<3 && ball.r>=5) other.count++;
    }
  }
  for(const event of ['pointerup','pointercancel','blur']) on(window,event,release);
  function sweep({s,i}) {
    for(let j=Math.max(0,i-18);j<Math.min(s.width,i+19);j++){
      if(!Number.isFinite(s.base[j])) continue;
      if(s.depth[j]>2 && random()<.1 && dust.length<70)
        dust.push({x:s.x+j,y:s.y+s.base[j]-s.depth[j],v:random()*100-50,t:0});
      s.depth[j]*=.06+.94*Math.abs(j-i)/18;
    }
  }
  on(window,'pointermove',e=>{
    if(mobile) return;
    mouse.v=clamp((e.clientX-mouse.x)*8,-170,170);
    mouse.x=e.clientX; mouse.y=e.clientY;
    if(!drag) {
      const target=hit(e);
      if(target && !e.buttons) sweep(target);
      return;
    }
    const {s,ball}=drag;
    const x=clamp(Math.round(mouse.x-s.x),16,s.width-17);
    for(let j=ball.x;j!==x;j+=Math.sign(x-j)) {
      ball.r=Math.min(16,Math.sqrt(ball.r**2+s.depth[j]*.19));
      s.depth[j]*=.16;
    }
    ball.x=x;
  });
  on(document,'pointerleave',()=>{mouse.x=-500;release();});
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
    if(document.fullscreenElement || document.body.classList.contains('fb-active')) return;
    const active=[...visible].filter(s=>(s.active=measure(s)));
    const p=plane?.getBoundingClientRect();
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
      for(const s of active) {
        const i=Math.floor(f.x-s.x);
        const top=s.y+s.base[i]-s.depth[i];
        if(prev<=top && f.y>=top) {
          for(let j=Math.max(0,i-7);j<=Math.min(s.width-1,i+7);j++)
            s.depth[j]=Math.min(s.limit,s.depth[j]+(1-Math.abs(i-j)/8)*f.r);
          f.y=h+8; break;
        }
      }
      if(f.y>h+5 || f.x< -8 || f.x>w+8) Object.assign(f,flake(false));
      dot(f.x,f.y+.45,f.r+.45,'#718fa95c');
      dot(f.x,f.y,f.r,'#ffffffec');
    }
    for(const s of active) pile(s,dt);
    for(let i=dust.length-1;i>=0;i--) {
      const a=dust[i]; a.t+=dt;
      dot(a.x+a.v*a.t,a.y-75*a.t+195*a.t*a.t,1.4,'#cedde7');
      if(a.t>.42) dust.splice(i,1);
    }
    if(video) {
      const b=video.getBoundingClientRect();
      c.clearRect(b.x,b.y,b.width,b.height);
    }
  }
  function resume() {
    cancelAnimationFrame(frame);
    if(!document.hidden) frame=requestAnimationFrame(tick);
  }
  on(document,'visibilitychange',resume);
  resume();
  return ()=>{ctrl.abort();observer.disconnect();articles.disconnect();cancelAnimationFrame(frame);canvas.remove();};
}
