// Runs inside the generated viewer's closure; artifacts remain immutable.
export const navigationScript = `
  let presenting=false, previousFocus=null, idleTimer, routeStep=-1, suppressClick=false, fittedNotice=false;
  const pointers=new Map();
  let gesture=null;
  const stage=document.querySelector('.app');
  const box=()=>{const b=getSvg().viewBox.baseVal;return {x:b.x,y:b.y,w:b.width,h:b.height};};
  function zoomLevel(b=box()) {
    const r=viewport.getBoundingClientRect();
    return Math.min(r.width/b.w,r.height/b.h)/Math.min(r.width/current.width,r.height/current.height);
  }
  function point(x,y) {
    const matrix=getSvg().getScreenCTM();
    return matrix ? new DOMPoint(x,y).matrixTransform(matrix.inverse()) : new DOMPoint();
  }
  function updateCamera() {
    if(fittedNotice){announce('');fittedNotice=false;}
    const scale=zoomLevel();
    $('scale').textContent=Math.round(scale*100)+'%';
    $('present-scale').textContent=$('scale').textContent;
    const r=viewport.getBoundingClientRect(),a=point(r.left,r.top),z=point(r.right,r.bottom);
    $('map').hidden=a.x<=1&&a.y<=1&&z.x>=current.width-1&&z.y>=current.height-1;
    const area=$('map-window');
    area.setAttribute('x',a.x);area.setAttribute('y',a.y);
    area.setAttribute('width',z.x-a.x);area.setAttribute('height',z.y-a.y);
  }
  function setBox(x,y,w,h) {
    if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return;
    const level=zoomLevel({w,h}),ratio=level/Math.max(.5,Math.min(12,level)),centerX=x+w/2,centerY=y+h/2;
    w*=ratio;h*=ratio;x=centerX-w/2;y=centerY-h/2;
    // Keep at least a useful strip of the architecture within reach, even in letterboxing.
    const r=viewport.getBoundingClientRect(),s=Math.max(w/Math.max(1,r.width),h/Math.max(1,r.height));
    const visibleW=r.width*s,visibleH=r.height*s;
    const cx=Math.max(-visibleW*.25,Math.min(current.width+visibleW*.25,x+w/2));
    const cy=Math.max(-visibleH*.25,Math.min(current.height+visibleH*.25,y+h/2));
    getSvg().setAttribute('viewBox',[cx-w/2,cy-h/2,w,h].join(' '));
    updateCamera();
  }
  function fit() { setBox(0,0,current.width,current.height);announce('View fitted. 100 percent');fittedNotice=true; }
  function zoom(factor,x,y) {
    const r=viewport.getBoundingClientRect(),p=point(x??r.left+r.width/2,y??r.top+r.height/2),b=box();
    const level=zoomLevel(b),f=level/Math.max(.5,Math.min(12,level/factor));
    setBox(p.x+(b.x-p.x)*f,p.y+(b.y-p.y)*f,b.w*f,b.h*f);
  }
  function entity(id) { return [...getSvg().querySelectorAll('[data-node],[data-group]')].find(el=>el.dataset.node===id||el.dataset.group===id); }
  function frame(elements) {
    const bounds=elements.filter(Boolean).map(el=>el.getBBox());
    if(!bounds.length)return;
    const x=Math.min(...bounds.map(b=>b.x)),y=Math.min(...bounds.map(b=>b.y));
    const right=Math.max(...bounds.map(b=>b.x+b.width)),bottom=Math.max(...bounds.map(b=>b.y+b.height));
    const r=viewport.getBoundingClientRect();
    const top=presenting?76:24,lower=presenting?document.querySelector('.present-controls').getBoundingClientRect().height+38:24;
    const scale=Math.max(Math.max(300,right-x+80)/Math.max(1,r.width-40),Math.max(220,bottom-y+80)/Math.max(1,r.height-top-lower));
    const w=r.width*scale,h=r.height*scale;
    setBox((x+right-w)/2,(y+bottom-h)/2+(lower-top)*scale/2,w,h);
  }
  function rebuildMap() {
    const svg=$('map-svg');svg.setAttribute('viewBox','0 0 '+current.width+' '+current.height);
    svg.querySelectorAll('.map-node').forEach(el=>el.remove());
    current.overview.forEach(b=>{
      const el=document.createElementNS('http://www.w3.org/2000/svg','rect');
      el.classList.add('map-node');
      ['x','y','width','height'].forEach(k=>el.setAttribute(k,b[k]));
      svg.insertBefore(el,$('map-window'));
    });
    updateCamera();
  }
  function mapJump(event) {
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform($('map-svg').getScreenCTM().inverse()),b=box();
    setBox(p.x-b.w/2,p.y-b.h/2,b.w,b.h);
  }
  $('map').addEventListener('pointerdown',event=>{event.preventDefault();$('map').setPointerCapture(event.pointerId);mapJump(event);});
  $('map').addEventListener('pointermove',event=>{if($('map').hasPointerCapture(event.pointerId))mapJump(event);});
  $('map').addEventListener('keydown',event=>{
    if(event.key==='Enter'||event.key===' '){event.preventDefault();fit();viewport.focus();}
  });
  function seedGesture() {
    const points=[...pointers.values()],r=viewport.getBoundingClientRect();
    const mid=points.length>1?{x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}:points[0];
    gesture=mid?{mid,anchor:point(mid.x,mid.y),box:box(),zoom:zoomLevel(),scale:Math.max(box().w/r.width,box().h/r.height),
      distance:points.length>1?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):0,moved:false}:null;
  }
  viewport.addEventListener('pointerdown',event=>{
    if(event.button!==0||pointers.size>=2)return;
    wake();suppressClick=false;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    // Capture on the original node so a stationary click still selects it.
    event.target.setPointerCapture(event.pointerId);
    if(pointers.size>1)suppressClick=true;
    seedGesture();
  });
  viewport.addEventListener('pointermove',event=>{
    if(!pointers.has(event.pointerId)||!gesture)return;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    const points=[...pointers.values()],mid=points.length>1?{x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}:points[0];
    const dx=mid.x-gesture.mid.x,dy=mid.y-gesture.mid.y;
    if(points.length===1&&!gesture.moved&&Math.hypot(dx,dy)<5)return;
    gesture.moved=true;suppressClick=true;viewport.classList.add('dragging');
    const factor=points.length>1?gesture.distance/Math.max(1,Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y)):1;
    const b=gesture.box,f=gesture.zoom/Math.max(.5,Math.min(12,gesture.zoom/factor));
    setBox(gesture.anchor.x+(b.x-gesture.anchor.x)*f-dx*gesture.scale*f,
      gesture.anchor.y+(b.y-gesture.anchor.y)*f-dy*gesture.scale*f,b.w*f,b.h*f);
  });
  function endPointer(event) {
    if(!pointers.delete(event.pointerId))return;
    if(pointers.size)seedGesture();else{gesture=null;viewport.classList.remove('dragging');}
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>viewport.addEventListener(type,endPointer));
  viewport.addEventListener('click',event=>{if(suppressClick){event.preventDefault();event.stopImmediatePropagation();}},true);
  viewport.addEventListener('dblclick',event=>{if(suppressClick){event.preventDefault();event.stopImmediatePropagation();}},true);
  viewport.addEventListener('wheel',event=>{
    event.preventDefault();
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?viewport.clientHeight:1);
    zoom(Math.exp(Math.max(-1,Math.min(1,delta*.0015))),event.clientX,event.clientY);
  },{passive:false});
  function wake() {
    stage.classList.remove('controls-idle');clearTimeout(idleTimer);
    if(presenting)idleTimer=setTimeout(()=>{if(!pointers.size)stage.classList.add('controls-idle');},3200);
  }
  function setPresentation(value) {
    if(presenting===value)return;
    presenting=value;stage.classList.toggle('presenting',value);
    $('present').setAttribute('aria-pressed',String(value));
    if(value){
      previousFocus=document.activeElement;
      [...stage.children].filter(el=>el.matches('header,nav,footer')).forEach(el=>el.inert=true);
      document.querySelector('aside').inert=true;
      document.querySelector('.toolbar').inert=true;
      $('exit-present').focus();wake();
    }else{
      clearTimeout(idleTimer);stage.classList.remove('controls-idle');
      stage.querySelectorAll('[inert]').forEach(el=>el.inert=false);
      if(previousFocus?.isConnected)previousFocus.focus();
    }
    requestAnimationFrame(updateCamera);
  }
  async function enterPresentation() {
    setPresentation(true);
    // Call synchronously in the real click/key gesture, never after an awaited operation.
    try { if(!stage.requestFullscreen)throw new Error('Fullscreen unavailable');await stage.requestFullscreen(); }
    catch { if(presenting)announce('Presenting in this window. Fullscreen unavailable or denied. Escape exits.'); }
  }
  async function exitPresentation() {
    setPresentation(false);
    if(document.fullscreenElement===stage){
      try { await document.exitFullscreen(); }
      catch { announce('Browser could not leave fullscreen. Use the browser fullscreen exit control.'); }
    }
  }
  document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement===stage)setPresentation(true);else if(presenting)setPresentation(false);});
  $('present').onclick=enterPresentation;$('exit-present').onclick=exitPresentation;
  stage.addEventListener('pointerdown',()=>stage.classList.add('pointer-controls'),true);
  stage.addEventListener('keydown',()=>stage.classList.remove('pointer-controls'),true);
  ['pointermove','pointerdown','focusin','keydown'].forEach(type=>stage.addEventListener(type,wake));
  // Return pointer users to the canvas, but never steal native select keyboard input.
  let pointerSelect=false;
  [$('present-view'),$('present-route')].forEach(select=>{
    select.addEventListener('pointerdown',()=>{pointerSelect=true;});
    select.addEventListener('keydown',()=>{pointerSelect=false;});
    select.addEventListener('blur',()=>{pointerSelect=false;});
  });
  function finishSelect() { if(pointerSelect){pointerSelect=false;viewport.focus({preventScroll:true});} }
  $('present-view').onchange=()=>{show($('present-view').value);finishSelect();};
  $('present-route').onchange=()=>{$('route').value=$('present-route').value;$('route').dispatchEvent(new Event('change'));finishSelect();};
  $('present-fit').onclick=fit;$('present-in').onclick=()=>zoom(.8);$('present-out').onclick=()=>zoom(1.25);
  function syncRoute() {
    $('present-route').replaceChildren(...[...$('route').options].map(option=>option.cloneNode(true)));
    $('present-route').value=activeRoute;
    const flow=data.flows.find(flow=>flow.id===activeRoute);
    $('route-prev').disabled=!flow||routeStep<=0;
    $('route-next').disabled=!flow||routeStep>=flow.steps.length-1;
    $('route-status').textContent=flow?(routeStep<0?flow.name+' · '+flow.steps.length+' steps':(routeStep+1)+' / '+flow.steps.length+' · '+edgeDescription(flow.steps[routeStep])):(current.flows.length?'Choose a route to walk through':'No confirmed route in this view');
    $('steps').querySelectorAll('button').forEach((el,index)=>el.setAttribute('aria-current',String(index===routeStep)));
  }
  function edgeDescription(id) {
    const e=data.edges.find(e=>e.id===id),name=id=>data.components.find(n=>n.id===id)?.name||data.boundaries.find(n=>n.id===id)?.name||id;
    return name(e.from)+' → '+name(e.to)+': '+e.label;
  }
  function stepRoute(index) {
    const flow=data.flows.find(flow=>flow.id===activeRoute);if(!flow||index<0||index>=flow.steps.length)return;
    routeStep=index;emphasize();syncRoute();
    const e=data.edges.find(e=>e.id===flow.steps[index]);
    frame([entity(e.from),entity(e.to),[...getSvg().querySelectorAll('[data-edge]')].find(el=>el.dataset.edge===e.id)]);
    announce('Step '+(index+1)+' of '+flow.steps.length+'. '+edgeDescription(e.id));
  }
  $('route-prev').onclick=()=>stepRoute(routeStep-1);$('route-next').onclick=()=>stepRoute(routeStep+1);
  new ResizeObserver(()=>{if(getSvg())updateCamera();}).observe(viewport);
`;

export const navigationCss = `
button:disabled{opacity:.5;cursor:default}button:disabled:hover{background:var(--cp-surface);border-color:var(--cp-border)}
button,select{min-height:40px}#viewport{position:relative;overflow:hidden;cursor:grab;outline-offset:-3px}
#viewport:focus-visible{outline:2px solid var(--cp-accent)}.diagram{position:relative;overflow:hidden}
#scale{min-width:60px;font-variant-numeric:tabular-nums;padding:0 4px;text-align:center;font-size:12px}
#map{position:absolute;bottom:48px;left:16px;width:152px;height:100px;padding:6px;border:1px solid var(--cp-border-strong);border-radius:8px;background:var(--cp-panel-strong);cursor:crosshair;touch-action:none}
#map[hidden]{display:none}#map svg{width:100%;height:100%;display:block}.map-node{fill:var(--cp-border-strong)}
#map-window{fill:var(--cp-accent-soft);stroke:var(--cp-accent);stroke-width:2;vector-effect:non-scaling-stroke;pointer-events:none}
.present-controls,#exit-present{display:none}.presenting{position:fixed;inset:0;width:100%;height:100dvh;padding:0;gap:0;display:block;background:var(--cp-surface)}
.presenting>header,.presenting>nav,.presenting>footer,.presenting aside,.presenting .toolbar,.presenting .legend{display:none}
.presenting main,.presenting .diagram{display:block;width:100%;height:100%;border:0;border-radius:0}
.presenting #viewport{width:100%;height:100%}.presenting #map{bottom:18px}
.presenting #exit-present{display:block;position:absolute;right:16px;top:16px;z-index:3;box-shadow:var(--cp-shadow)}
.presenting .present-controls{display:flex;position:absolute;bottom:18px;left:50%;transform:translateX(-50%);z-index:2;gap:6px;align-items:center;flex-wrap:wrap;width:max-content;max-width:calc(100% - 360px);padding:10px;background:var(--cp-panel-strong);border:1px solid var(--cp-border);border-radius:12px;box-shadow:var(--cp-shadow)}
.present-controls select{width:auto;max-width:220px}.present-controls label{font-size:12px}.present-controls button{flex-shrink:0}#present-scale{font-size:12px;font-variant-numeric:tabular-nums;min-width:42px;text-align:center}
#route-status{flex-basis:100%;font-size:13px;line-height:1.5;overflow-wrap:anywhere;max-width:780px}
.controls-idle .present-controls:not(:has(:focus-visible)),.controls-idle.pointer-controls .present-controls:not(:has(select:focus)){opacity:0;pointer-events:none}
.presenting footer{display:block;position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none}
.presenting footer>span:first-child{display:none}
#steps button[aria-current="true"]{background:var(--cp-accent-soft);border-color:var(--cp-accent)}
@media(max-width:900px){.app{padding:10px;gap:8px}header{gap:8px}header>div:last-child{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.badge{display:none}.toolbar{padding:8px;gap:4px}.toolbar .question{flex-basis:100%;font-size:12px}.toolbar button{padding:6px 10px}.diagram{height:70dvh;min-height:420px}#map{width:112px;height:74px;bottom:46px;left:8px}
.presenting{padding:0}.presenting .diagram{min-height:0}.presenting .present-controls{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));left:10px;right:10px;bottom:10px;transform:none;width:auto;max-width:none;padding:8px}.presenting #map{bottom:auto;top:10px;left:10px}.present-controls select{max-width:none;min-width:0}.present-controls label{display:none}#present-view{grid-column:1/4;grid-row:1}#present-route{grid-column:4/7;grid-row:1}.present-controls button,#present-scale{grid-row:2}.present-controls button{padding:6px}#route-status{font-size:12px;grid-column:1/-1;grid-row:3}.presenting #exit-present{top:10px;right:10px}}
@media(prefers-reduced-motion:no-preference){.present-controls{transition:opacity 180ms ease-out}}
`;
