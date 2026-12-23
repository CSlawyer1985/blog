// Each bough has its own cached foliage and snow cap. Units are relative to the trunk.
const tau=Math.PI*2;
const rand=Math.random;
const ease=x=>1-(1-Math.max(0,Math.min(1,x)))**3;
function circle(c,x,y,r,fill){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill();
}
function stroke(c,x,y,u,v,color,width){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function layer(w,paint){
  const canvas=document.createElement('canvas');
  canvas.width=(w+18)*4;canvas.height=360;
  const c=canvas.getContext('2d');
  c.scale(2,2);c.translate(w+18,0);c.lineCap='round';
  paint(c);
  return canvas;
}
function bough(i){
  const w=205-i*28,y=411-i*57;
  const tips=[];
  const foliage=layer(w,c=>{
    const green=c.createLinearGradient(0,35,0,149);
    green.addColorStop(0,'#172f1b');green.addColorStop(.65,'#274a22');green.addColorStop(1,'#112d1c');
    c.fillStyle=green;c.beginPath();c.moveTo(0,10);
    c.lineTo(w,125);c.quadraticCurveTo(0,172,-w,125);c.fill();
    for(let row=0;row<3;row++){
      const count=Math.ceil(w/16);
      for(let k=count;k>=0;k--) for(const side of [-1,1]){
        const t=k/count;
        const x=side*t*w*(1-row*.095);
        const end=118+row*12+Math.sin(k*2+i)*6+rand()*6;
        const start=x*.09;
        const mid=x*.59;
        const curve=u=>[start*(1-u)**2+2*mid*u*(1-u)+x*u*u,12+row*16+(end-12-row*16)*Math.pow(u,1.05)];
        const tones=['#102d20','#153f27','#28562d','#366731','#577d37','#78933d'];
        for(let j=0;j<58;j++){
          const u=j/58;
          const [a,b]=curve(u);
          const len=6+16*(1-u)+rand()*7;
          const angle=Math.atan2(95,x-start);
          for(const sign of [-1,1]){
            const theta=angle+sign*(.2+rand()*.81);
            const color=tones[Math.min(5,Math.floor(rand()*3+u*2+(sign===side?0:1)))];
            stroke(c,a,b,a+len*Math.cos(theta),b+len*Math.sin(theta),color,1+rand()*1.7);
          }
        }
        if(row===2 && k%2===0) tips.push([x,end-20]);
      }
    }
  });
  const snow=layer(w,c=>{
    const g=c.createLinearGradient(0,82,0,140);
    g.addColorStop(0,'#fcfdff');g.addColorStop(.56,'#fff');g.addColorStop(1,'#b2c5d4');
    c.fillStyle=g;c.shadowColor='#0c271d80';c.shadowBlur=9;c.shadowOffsetY=5;
    c.beginPath();c.moveTo(-w*.94,131);
    c.bezierCurveTo(-w*.74,99,-w*.48,99,-w*.23,89);
    c.quadraticCurveTo(0,74,w*.27,94);
    c.bezierCurveTo(w*.45,96,w*.8,101,w*.95,132);
    for(let j=8;j>=0;j--){
      const a=(j/9*2-1)*.95,b=a+.95/9;
      const h=106+Math.abs(a)*25;
      c.quadraticCurveTo(b*w,h+rand()*19,a*w,h+rand()*6);
    }
    c.fill();
  });
  return {w,y,foliage,snow,tips,cap:1};
}
function star(c,y,k){
  c.save();c.translate(0,y);c.scale(k,k);
  c.shadowColor='#ffc233';c.shadowBlur=25;
  const p=i=>[Math.sin(i*Math.PI/5)*(i%2?16:38),-Math.cos(i*Math.PI/5)*(i%2?16:38)];
  c.beginPath();for(let i=0;i<10;i++) c.lineTo(...p(i));c.closePath();
  c.fillStyle='#ffce49';c.fill();c.fill();c.shadowBlur=0;
  c.strokeStyle='#fff5bc';c.lineWidth=2;c.stroke();
  for(let i=0;i<10;i++){
    c.beginPath();c.moveTo(0,0);c.lineTo(...p(i));c.lineTo(...p(i+1));
    c.fillStyle=['#fff3a0','#f39b13','#ffe575','#ca6e08'][i%4];c.fill();
  }
  c.restore();
}
function bauble(c,x,y,r,red){
  stroke(c,x,y-r-10,x,y,'#d09a46',2);
  stroke(c,x-3,y-r,x+3,y-r,'#ffcd68',6);
  const g=c.createRadialGradient(x-r*.4,y-r*.5,0,x,y,r);
  ['#fff9d5',red?'#ff5a31':'#ffdb65',red?'#bb1608':'#df8518',red?'#6d1108':'#95500e',red?'#f65c32':'#ffdc72'].forEach((color,i)=>g.addColorStop([0,.18,.55,.88,1][i],color));
  circle(c,x,y,r,g);
  circle(c,x-r*.42,y-r*.48,r*.17,'white');
}
export function fir(c,bank,dust,plane){
  const root=document.createElement('div');
  root.id='winter-fir';
  root.style.cssText='position:fixed;z-index:39;pointer-events:none;inset:0';
  const en=document.documentElement.dataset.lang==='en';
  const parts=[],buttons=[];
  let shower=false,
    elapsed=0,shake=0,closed=false,drop=0,focus=null,prevPlane=null;
  function button(label,fn){
    const el=document.createElement('button');
    el.type='button';el.setAttribute('aria-label',label);
    el.style.cssText='position:absolute;pointer-events:auto;cursor:pointer;background:transparent;border:0;padding:0;color:#48382b';
    el.addEventListener('click',fn);root.append(el);
    return el;
  }
  function scatter(){
    if(elapsed<2 || shake>0) return;
    shake=.75;
    for(const p of parts){
      p.cap=Math.max(.1,p.cap-.48);
      for(const [x,y] of p.tips) dust.push({x:focus.x+x*focus.s,y:focus.base+(p.y+y-625)*focus.s,t:0,v:(rand()-.5)*195,r:1+rand()*3,jump:rand()*70});
    }
  }
  const tree=button(en?'Shake snow off the tree':'摇落树上的雪',scatter);
  tree.style.clipPath='polygon(50% 0,100% 100%,0 100%)';
  const close=button(en?'Put the tree away':'收起圣诞树',()=>{closed=true;root.remove();});
  close.textContent='×';close.title=close.getAttribute('aria-label');
  close.style.cssText+=';background:#fffcf3e8;border:1px solid #806a5144;border-radius:50%;font:21px/1 serif';
  const card=document.createElement('a');
  card.style.cssText='z-index:2;position:absolute;pointer-events:auto;transform:translateX(-50%);color:#733418;background:#fffaf0;border:1px solid #d6b676;padding:10px 14px;max-width:min(80vw,330px);width:max-content;border-radius:6px;font:14px/1.5 system-ui;box-shadow:0 3px 15px #42281424';
  card.hidden=true;root.append(card);
  function open(i){
    const candidates=[...document.querySelectorAll(['.wpost,.feat','.project-link','a[href="https://legalagi.cn/"]'][i])].filter(a=>a.getAttribute('href')!=='#');
    const item=candidates[Math.floor(rand()*candidates.length)];
    card.href=item?.href || ['#writing','#project-gallery','https://legalagi.cn/'][i];
    const title=item?.querySelector('h3,h2')?.innerText || item?.getAttribute('aria-label');
    card.textContent=(i===2 ? (en?'AI Night School':'四明山法师 AI 夜校') : title || (en?['Read an article','Explore a project']:['读一篇文章','探索一个作品'])[i])+'  ↗';
    card.target='_blank';card.rel='noopener';
    card.hidden=false;buttons[i].opened=true;
  }
  for(let i=0;i<3;i++){
    const b=button((en?['Open an article','Unwrap a project','AI Night School']:['拆开文章礼物','拆开作品礼物','拆开夜校礼物'])[i],()=>open(i));
    b.hidden=true;buttons.push(b);
  }
  document.body.append(root);
  function place(el,x,y,w,h){
    Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  }
  function catchFlake(f,prev) {
    if(!focus || elapsed<3 || closed) return false;
    const dx=Math.abs(f.x-focus.x)/focus.s;
    for(let i=parts.length-1;i>=0;i--){
      const b=parts[i];
      if(dx>b.w*.94) continue;
      const y=focus.base+(b.y+88+38*dx/b.w-625)*focus.s;
      if(prev<=y && f.y>=y) {
        b.cap=Math.min(1,b.cap+.019*f.r);
        return true;
      }
    }
    return false;
  }
  function draw(dt){
    if(closed) return;
    elapsed+=dt;
    if(parts.length<7) parts.push(bough(parts.length));
    const x=Math.floor(bank.width/2), base=bank.y+bank.base[x]-bank.depth[x]*.5;
    const s=Math.min(bank.y*.73/625,bank.width/505,(base-55)/625);
    if(s<=0) return;
    focus={x,base,s,y:base-300*s};
    if(!shower && elapsed>5) {
      shower=true;
      for(let i=0;i<54;i++) dust.push({x:x+(rand()-.5)*s*370,y:base-rand()*s*480,v:rand()*150-75,jump:90+rand()*90,t:0,r:1+rand()*2.6});
    }
    const lift=ease((elapsed-.55)/2.55);
    place(tree,x-203*s,base-590*s*lift,406*s,590*s*lift);
    place(close,x+Math.min(164*s,bank.width/2-42),base-575*s,31,31);
    close.hidden=elapsed<3;
    card.style.left=x+'px';card.style.top=(base-185*s)+'px';
    shake=Math.max(0,shake-dt);
    const p=plane?.getBoundingClientRect();
    if(p && elapsed>6 && prevPlane!=null && (prevPlane-x)*(p.left+p.width/2-x)<0 && p.top<base && p.bottom>base-600*s) drop=1;
    prevPlane=p?p.left+p.width/2:null;
    drop=Math.max(0,drop-dt);
    c.save();c.translate(x,base);c.scale(s,s);
    c.save();c.rotate(Math.sin(shake*23)*shake*.086);
    c.translate(0,-625*lift);c.scale(1,lift);
    c.fillStyle='#4f2d18';c.beginPath();c.moveTo(-20,490);c.lineTo(20,490);
    c.quadraticCurveTo(15,596,48,621);c.lineTo(-48,621);c.quadraticCurveTo(-19,603,-20,490);c.fill();
    for(let j=-2;j<=2;j++) stroke(c,j*7,549,j*8,615,'#86502c',3);
    for(const [i,b] of parts.entries()){
      const k=ease((elapsed-.54-i*.27)/.91);
      if(!k) continue;
      c.save();c.translate(0,b.y);c.scale(k,1);
      const left=-b.foliage.width/4;
      c.drawImage(b.foliage,left,0,-2*left,180);
      b.cap=Math.min(1,b.cap+dt*.039);
      c.globalAlpha=ease((elapsed-2.5-i*.1)/.8)*b.cap;
      c.drawImage(b.snow,left,0,-2*left,180);c.globalAlpha=1;
      if(i<6){
        const light=ease((elapsed-3.85-i*.14)/.55);
        const balls=ease((elapsed-3-i*.12)/.55);
        for(const side of [-1,1]) if(balls) bauble(c,side*b.w*(side===1?.54:.31),side===1?132:142,balls*(14-i*.8),(i+side+1)%3===0);
        if(light){
          c.save();c.globalAlpha=light;
          let last;
          for(let j=0;j<=18-i*2;j++){
            const t=j/(18-i*2),v=(2*t-1)*b.w*.88;
            const y=107+Math.sin(t*Math.PI)*34+(t-.5)*(i%2?38:-38);
            if(last) stroke(c,...last,v,y,'#f8bc4b',1.6);
            last=[v,y];
            c.shadowColor='#ffae15';c.shadowBlur=10;
            circle(c,v,y,3.4+.65*Math.sin(elapsed*3+j+i),'#fff9c6');c.shadowBlur=0;
          }
          c.restore();
        }
      }
      c.restore();
    }
    if(elapsed>4.95) star(c,78,ease((elapsed-4.95)/.65));
    c.restore();
    c.fillStyle='#f9fcff';c.beginPath();c.ellipse(0,-3,75+100*lift,18+9*Math.sin(elapsed*2)*Math.max(0,1-lift),0,0,tau);c.fill();
    for(let i=0;i<3;i++){
      const k=ease((elapsed-5.2-i*.17)/.5);
      if(!k) continue;
      const px=[-109,65,121][i], size=[54,42,62][i];
      const py=-size-(1-k)*225-(i===1?drop*drop*320:0);
      buttons[i].hidden=false;
      place(buttons[i],x+(px-size*.58)*s,base+(py-16)*s,size*1.16*s,(size+20)*s);
      c.save();c.translate(px,py);
      const wrap=c.createLinearGradient(-size/2,0,size/2,0);
      wrap.addColorStop(0,'#f34c25');wrap.addColorStop(.7,'#c32710');wrap.addColorStop(.71,'#881609');wrap.addColorStop(1,'#ac1709');
      c.fillStyle=wrap;c.fillRect(-size/2,0,size,size);
      c.fillStyle='#ffc853';c.fillRect(-5,0,10,size);
      if(buttons[i].opened) {c.translate(10,-16);c.rotate(.24);}
      c.fillStyle='#e44125';c.fillRect(-size*.56,-3,size*1.12,12);
      c.fillStyle='#ffdd70';c.fillRect(-6,-3,12,12);
      for(const side of [-1,1]){
        c.strokeStyle='#f9bd47';c.lineWidth=4;c.beginPath();c.ellipse(side*10,-10,12,6,side*.55,0,tau);c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  return {draw,catchFlake,get focus(){return closed || elapsed>7?null:focus;},get closed(){return closed;},destroy(){root.remove();}};
}
