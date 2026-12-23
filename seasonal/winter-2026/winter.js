import { start } from './snow.js';

export function mount(end) {
  const key = 'winter-2026-off';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'winter-toggle';
  button.textContent = '❄';
  button.style.cssText = 'position:fixed;bottom:max(18px,env(safe-area-inset-bottom));left:16px;width:40px;height:40px;border:1px solid #81736255;border-radius:50%;background:var(--paper,#faf8f2);color:var(--ink,#403830);font:23px/1 serif;cursor:pointer;z-index:45';
  let off = false, stop, timer;
  try { off = localStorage.getItem(key) === '1'; } catch {}
  const controller = new AbortController();
  const options = {signal:controller.signal};
  const tip = document.createElement('aside');
  tip.id = 'winter-help';
  tip.setAttribute('role','tooltip');
  tip.hidden = true;
  tip.style.cssText = 'position:fixed;left:16px;bottom:calc(max(18px,env(safe-area-inset-bottom)) + 40px);padding-bottom:8px;width:min(324px,calc(100vw - 32px));z-index:46';
  const card = document.createElement('div');
  card.style.cssText = 'padding:16px 18px;background:var(--paper,#faf8f2);color:var(--ink,#403830);border:1px solid #81736255;border-radius:8px;box-shadow:0 5px 18px #45352314;font:14px/1.65 system-ui,sans-serif';
  tip.append(card);
  button.setAttribute('aria-describedby',tip.id);
  const compact = matchMedia('(max-width:719px), (pointer:coarse)');
  compact.addEventListener('change',refresh,options);
  function describe(en,enabled) {
    const title = en ? 'Playing in the snow' : '雪景怎么玩';
    const steps = compact.matches
      ? [en ? 'Tap snow on a heading to brush it away. Use a desktop mouse to build snowmen.' : '轻触标题上的积雪就能扫雪。堆雪人请用电脑鼠标。']
      : en ? [
        'Drag sideways on the snow above a frame or along the screen bottom. Balls bounce apart and roll off edges.',
        'Pick up a ball and drop it above another. Two make a snowman. A third adds a scarf. Move the mouse to catch its eye.',
        'Lift the head to remove it. Lift the body or drop a heavy ball to collapse it. A sideways push tips it over. Fast flicks break the ball.'
      ] : [
        '滚球　沿屏幕底边或画框上的雪横拖。慢慢提起，甩得太快会碎。',
        '堆雪人　按住一颗雪球往上提，在另一颗正上方松手。两颗就有眼睛，第三颗添围巾。动动鼠标，它会看你。',
        '拆雪人　头能摘下，提身体会塌，横推会倒。第四颗重球能把它砸成雪堆。'
      ];
    const heading = document.createElement('strong');
    heading.textContent = title;
    heading.style.fontSize = '16px';
    card.replaceChildren(heading);
    for (const line of steps) {
      const row = document.createElement('p');
      row.style.margin = '8px 0';
      row.textContent = line;
      card.append(row);
    }
    const action = document.createElement('small');
    action.style.cssText = 'display:block;border-top:1px solid #81736244;padding-top:8px;font-size:13px';
    action.textContent = en ? (enabled ? 'Click ❄ to turn snow off' : 'Click ❄ to turn snow on')
      : (enabled ? '点击雪花关闭雪景' : '点击雪花开启雪景');
    card.append(action);
  }
  for (const el of [button,tip]) {
    el.addEventListener('pointerenter',e=>{
      if(e.pointerType==='mouse') tip.hidden=false;
    },options);
    el.addEventListener('pointerleave',e=>{
      if(!tip.contains(e.relatedTarget) && e.relatedTarget!==button && !button.matches(':focus-visible')) tip.hidden=true;
    },options);
  }
  button.addEventListener('focus',()=>{ if(button.matches(':focus-visible')) tip.hidden=false; },options);
  button.addEventListener('blur',()=>{ tip.hidden=true; },options);
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') tip.hidden=true; },options);
  const language = new MutationObserver(refresh);
  language.observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
  function destroy() {
    language.disconnect();
    stop?.();
    clearTimeout(timer);
    controller.abort();
    tip.remove();
    button.remove();
  }
  function refresh() {
    clearTimeout(timer);
    const left = end - Date.now();
    if (left <= 0) {
      try { localStorage.removeItem(key); } catch {}
      return destroy();
    }
    timer = setTimeout(refresh, Math.min(left, 3600000));
    const enabled = !off && !motion.matches;
    button.hidden = motion.matches;
    button.style.display = motion.matches ? 'none' : 'block';
    button.style.opacity = enabled ? '1' : '.55';
    const en = document.documentElement.dataset.lang === 'en';
    describe(en,enabled);
    if(motion.matches) tip.hidden=true;
    const label = en ? (enabled ? 'Disable snow' : 'Enable snow') : (enabled ? '关闭雪景' : '开启雪景');
    button.setAttribute('aria-label',label);
    if (enabled && !stop) stop = start();
    if (!enabled && stop) { stop(); stop = null; }
  }
  button.addEventListener('click', () => {
    off = !off;
    try { localStorage.setItem(key,off ? '1' : '0'); } catch {}
    refresh();
  },options);
  for (const target of [motion,document,window]) {
    target.addEventListener(target === motion ? 'change' : target === document ? 'visibilitychange' : 'pageshow',refresh,options);
  }
  document.body.append(button,tip);
  refresh();
  return destroy;
}
