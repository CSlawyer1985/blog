// Ball centres use document coordinates. Each stack moves as one body.
export function playground(canvas,c,mouse,dust,signal) {
  const bodies=[];
  let lastScroll=scrollY;
  let held, suppress=false, active=[];
  const ground=(s,x)=>{
    const i=Math.floor(x-s.x);
    return scrollY+s.y+s.base[i]-s.depth[i];
  };
  const head=b=>b.count===1?b.r:b.r*(b.count===2?.76:.62);
  const offset=b=>b.r*[0,0,1.59,2.82][b.count];
  function pick(x,y) {
    return bodies.find(b=>!b.dead && !b.tip && (!b.s || active.includes(b.s)) &&
      Math.abs(b.x-x)<b.r+3 && y>=b.y-offset(b)-head(b)-3 && y<=b.y+b.r+3);
  }
  function grab(e,target) {
    suppress=false;
    const x=e.clientX, y=e.clientY+scrollY;
    let b=pick(x,y);
    if(!b) {
      if(!target || bodies.length>=24 || target.s.portrait) return;
      const s=target.s;
      b={x,y:ground(s,x)-6,r:6,vx:0,vy:0,count:1,angle:0,s};
      bodies.push(b);
    }
    held={b,x,y,start:x,lift:!b.s,time:e.timeStamp,path:[[x,e.clientY,e.timeStamp]],
      part:b.count===1?'ball':y<b.y-offset(b)+head(b)*.72?'head':'body'};
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if(!held) return;
    const {b}=held;
    const x=e.clientX, y=e.clientY+scrollY;
    if(held.part!=='ball') {
      if(Math.hypot(x-held.start,y-held.y)<6) return;
      suppress=true;
      if(held.part==='body') {
        if(Math.abs(x-held.start)>Math.abs(y-held.y)) topple(b,Math.sign(x-held.start));
        else collapse(b);
        held=null;return;
      }
      const piece={bank:b.s?.foot,x,y,r:head(b),vx:0,vy:0,count:1,angle:0,s:null};
      b.count--;
      bodies.push(piece);
      Object.assign(held,{b:piece,part:'ball',lift:true,x,time:e.timeStamp,path:[[x,e.clientY,e.timeStamp]]});
      return;
    }
    const dx=x-held.x;
    if(Math.abs(dx)+Math.abs(y-held.y)>3) suppress=true;
    const speed=dx*1000/Math.max(8,e.timeStamp-held.time);
    held.time=e.timeStamp;
    held.x=x;
    if(y<held.y-16) held.lift=true;
    if(held.lift) {
      // Measure the pointer itself, never the offset from a large ball's centre.
      const path=held.path;
      path.push([x,e.clientY,e.timeStamp]);
      while(path.length>1 && e.timeStamp-path[0][2]>85) path.shift();
      if(b.s) b.bank=!!b.s.foot;
      b.s=null; b.x=x; b.y=y; b.vx=0; b.vy=0;
      return;
    }
    b.vx=Math.max(-560,Math.min(560,speed*.42));
    // Sample the entire path so a quick drag cannot tunnel through a neighbour.
    const dir=Math.sign(x-b.x);
    while(dir && (x-b.x)*dir>0.01) {
      const nx=b.x+dir*Math.min(1,Math.abs(x-b.x));
      const floor=ground(b.s,nx);
      if(!Number.isFinite(floor)) {
        b.x=nx; b.s=null; b.vx=dir*Math.max(85,Math.abs(b.vx));held=null;return;
      }
      const other=bodies.find(o=>o!==b && Math.hypot(nx-o.x,b.y-o.y)<b.r+o.r && (o.x-b.x)*dir>0);
      if(other) {
        const impact=Math.max(65,Math.abs(b.vx));
        const ratio=b.r**2/(b.r**2+other.r**2*other.count);
        if(other.count>1 && impact*ratio>58) topple(other,dir);
        else other.vx+=dir*impact*1.7*ratio;
        b.vx=dir*impact*(1-1.7*(1-ratio));held=null;return;
      }
      const i=Math.floor(nx-b.s.x);
      const collected=b.s.depth[i]*.76*Math.abs(nx-b.x);
      b.r=Math.sqrt(b.r*b.r+collected*.24);
      b.s.depth[i]-=collected;
      b.angle+=(nx-b.x)/b.r;
      b.x=nx;b.y=floor-b.r;
    }
  }
  function release(e) {
    if(!held) return;
    const {b,path,lift}=held;
    // A flick must still be moving at release, over several distinct samples.
    if(lift && e.type==='pointerup' && path.length>=4) {
      const [x,y,t]=path[0], end=path[path.length-1];
      const elapsed=e.timeStamp-t;
      const distance=Math.hypot(end[0]-x,end[1]-y);
      if(elapsed>=35 && elapsed<=95 && e.timeStamp-end[2]<22 &&
          distance>220 && distance/elapsed>3.6) {
        burst(b);
        b.dead=true;
      }
    }
    b.vx=0;
    held=null;
  }
  window.addEventListener('click',e=>{
    if(suppress && e.detail) { e.preventDefault();e.stopImmediatePropagation(); }
    suppress=false;
  },{signal,capture:true});
  window.addEventListener('pointerdown',()=>{suppress=false;},{signal,capture:true});
  function burst(o) {
    for(let i=0;i<32 && dust.length<135;i++)
      dust.push({x:o.x+randomSigned()*o.r,y:o.y-scrollY-o.r*Math.random(),v:randomSigned()*165,t:0});
  }
  function topple(b,dir) {
    b.tip=dir*.04;
    b.vx=0;
  }
  function collapse(o) {
    if(!o.s) {burst(o);o.dead=true;return;}
    const s=o.s;
    const width=o.r*2.7;
    for(let i=0;i<s.width;i++) {
      const t=(s.x+i-o.x)/width;
      if(Math.abs(t)<1) s.depth[i]=Math.min(s.limit+54,s.depth[i]+o.r*(.65+.43*o.count)*(1-t*t)**2);
    }
    burst(o);
    o.dead=true;
  }
  const randomSigned=()=>Math.random()*2-1;
  function step(dt) {
    for(const b of bodies) {
      if(held?.b===b || b.dead) continue;
      if(b.s && !active.includes(b.s)) {
        if(!b.s.el.isConnected) b.dead=true;
        continue;
      }
      if(b.tip) {
        b.tip+=Math.sign(b.tip)*dt*(2+Math.abs(b.tip)*5);
        if(Math.abs(b.tip)>1.52) collapse(b);
        continue;
      }
      if(b.s?.foot && (b.x<b.r || b.x>innerWidth-b.r)) {
        b.x=Math.max(b.r,Math.min(innerWidth-b.r,b.x));b.vx*=-.45;
      }
      b.x+=b.vx*dt;b.angle+=b.vx*dt/b.r;
      if(b.s) {
        const floor=ground(b.s,b.x);
        if(Number.isFinite(floor)) {
          b.y=floor-b.r;
          const slope=(ground(b.s,b.x+10)-ground(b.s,b.x-10))/20;
          if(b.count===1 && Math.abs(slope)>.65 && Math.abs(slope)<1.8)
            b.vx+=slope*dt*92;
          b.vx*=Math.exp(-4.5*dt);
        } else b.s=null;
      }
      if(!b.s) {
        const prev=b.y+b.r;
        b.vy+=1080*dt;b.y+=b.vy*dt;
        for(const o of bodies) {
          if(b.bank && !o.s?.foot) continue;
          if(o===b || o.tip || held?.b===o || o.dead || !o.s || !active.includes(o.s)) continue;
          const top=o.y-offset(o)-head(o);
          if(b.count===1 && b.vy>0 && prev<=top+3 && b.y+b.r>=top && Math.abs(b.x-o.x)<head(o)+b.r*.6) {
            b.dead=true;
            const impactSize=b.r/o.r;
            if(o.count===3 && impactSize<.55 && b.vy>330) {
              burst(b);o.count=2;o.bounce=.18;
            } else if(o.count===3 || impactSize>1.28) collapse(o);
            else {o.count++;o.vx=0;o.bounce=.18;}
            break;
          }
        }
        if(b.dead) continue;
        for(const s of active) {
          if(b.bank && !s.foot) continue;
          const floor=ground(s,b.x);
          if((prev<=floor+1 || s.foot) && b.y+b.r>=floor && b.vy>0) {
            b.y=floor-b.r;
            if(b.vy>240) b.vy*=-.21;
            else {b.vy=0;b.s=s;}
            break;
          }
        }
        if(b.s?.foot && (b.x<b.r || b.x>innerWidth-b.r)) {
          b.x=Math.max(b.r,Math.min(innerWidth-b.r,b.x));b.vx*=-.45;
        }
        if(b.y>scrollY+innerHeight+100 || b.x<0 || b.x>innerWidth) b.dead=true;
      }
    }
    for(let i=0;i<bodies.length;i++) {
      const a=bodies[i];
      if(a.dead || held?.b===a || !a.s) continue;
      for(const b of bodies.slice(i+1)) {
        if(b.dead || held?.b===b || b.s!==a.s) continue;
        const sign=Math.sign(b.x-a.x)||1;
        const overlap=a.r+b.r-Math.abs(a.x-b.x);
        if(overlap<=0 || Math.abs(a.y-b.y)>a.r+b.r) continue;
        const impulse=Math.max(0,(a.vx-b.vx)*sign)*.84;
        a.x-=sign*overlap/2;b.x+=sign*overlap/2;
        const ma=a.r**2*a.count,mb=b.r**2*b.count;
        a.vx-=sign*impulse*2*mb/(ma+mb);
        b.vx+=sign*impulse*2*ma/(ma+mb);
      }
    }
    for(let i=bodies.length-1;i>=0;i--) if(bodies[i].dead) bodies.splice(i,1);
  }
  function dot(x,y,r,color) {
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  }
  function draw(b,dt,look) {
    const x=b.x;
    b.bounce=Math.max(0,(b.bounce||0)-dt);
    const y=b.y-scrollY+Math.sin(b.bounce*17)*2;
    c.save();
    if(b.tip) {c.translate(x,y);c.rotate(b.tip);c.translate(-x,-y);}
    for(let i=0;i<b.count;i++) {
      const r=b.r*[1,.76,.62][i], cy=y-b.r*[0,1.59,2.82][i];
      const shade=c.createRadialGradient(x-r*.32,cy-r*.46,0,x,cy,r);
      shade.addColorStop(0,'white');shade.addColorStop(.72,'#edf5fa');shade.addColorStop(1,'#a9bdcb');
      dot(x,cy,r,shade);
      if(b.count===1) {
        for(let j=0;j<4;j++) dot(x+Math.cos(b.angle+j*1.7)*r*.6,cy+Math.sin(b.angle+j*1.7)*r*.6,r*.075,'#abc0d69a');
      } else if(i===b.count-1) {
        const dx=look.x-x,dy=look.y-cy,k=r/Math.max(60,Math.hypot(dx,dy));
        const fx=x+dx*k*.27,fy=cy+dy*k*.22;
        for(const side of [-1,1]) dot(fx+side*r*.32,fy-r*.19,Math.max(1,r*.115),'#302a24');
        c.fillStyle='#cf602e';c.beginPath();c.moveTo(fx,fy);c.lineTo(fx+(dx<0?-1:1)*r*.53,fy+r*.17);c.lineTo(fx,fy+r*.24);c.fill();
        if(b.count===3) {
          c.strokeStyle='#a63825';c.lineWidth=r*.28;c.lineCap='round';
          c.beginPath();c.moveTo(x-r*.8,cy+r*.78);c.quadraticCurveTo(x,cy+r,x+r*.8,cy+r*.78);c.lineTo(x+r*1.06,cy+r*1.5);c.stroke();
        }
      } else dot(x,cy,r*.095,'#524337');
    }
    c.restore();
  }
  return {
    grab,move,release,pick,
    get dragging(){return !!held;},
    reset(){held=null;bodies.length=0;},
    update(surfaces,dt,onCount){
      active=surfaces;
      for(const b of bodies) if(b.s?.foot || !b.s) b.y+=scrollY-lastScroll;
      lastScroll=scrollY;
      const steps=Math.ceil(dt*120)||1;
      for(let i=0;i<steps;i++) step(dt/steps);
      const count=bodies.filter(b=>!b.dead && !b.tip && b.count>=2 && b.s?.el.isConnected).length;
      const look=onCount(count) || mouse;
      c.save();
      for(const b of bodies) if(!b.s || active.includes(b.s)) draw(b,dt,look);
      c.restore();
    }
  };
}
