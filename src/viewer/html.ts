import { embeddedJson, escapeXml as esc } from '../paths.js';
import { themeCss, themeScript } from './theme.js';
import type { Architecture, Scene } from '../types.js';
import type { ExcalidrawFile } from '../render/excalidraw.js';

export interface ViewArtifact { scene: Scene; svg: string; png: Buffer; excalidraw: ExcalidrawFile }

export function html(model: Architecture, artifacts: ViewArtifact[]): string {
  const payload = {
    title: model.title, revision: model.revision,
    views: artifacts.map(({ scene, svg, png, excalidraw }) => ({
      id: scene.id, title: scene.title, question: scene.question, width: scene.width, height: scene.height,
      nodes: scene.nodes.map(node => node.id), svg, png: `data:image/png;base64,${png.toString('base64')}`, excalidraw,
      edges: scene.edges.map(edge => edge.id), flows: model.views.find(view => view.id === scene.id)!.flows
    })),
    components: model.components.map(node => ({
      id: node.id, name: node.name, role: node.role, owner: model.owners.find(owner => owner.id === node.owner)!.name,
      service: node.service ?? '', publicAccess: node.publicAccess ?? 'not specified',
      memberships: node.memberships.map(id => model.boundaries.find(group => group.id === id)!.name),
      detailView: node.detailView
    })),
    edges: model.relationships.map(edge => ({
      id: edge.id, from: edge.from, to: edge.to, label: edge.label, kind: edge.kind,
      protocol: edge.protocol ?? '', access: edge.access, optional: edge.optional
    })),
    flows: model.flows
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>${esc(model.title)} — cloud-diagram</title>
<script>${themeScript}</script>
<style>${themeCss}
*{box-sizing:border-box}body{margin:0;background:var(--cp-bg);color:var(--cp-text);font-family:"Segoe UI",Aptos,Calibri,-apple-system,BlinkMacSystemFont,sans-serif;font-size:14px}
button,input,select{font:inherit;color:var(--cp-text);background:var(--cp-surface);border:1px solid var(--cp-border);border-radius:.625rem;padding:8px 12px}
button{cursor:pointer}button:hover,button[aria-selected="true"]{background:var(--cp-accent-soft);border-color:var(--cp-accent)}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--cp-accent);outline-offset:2px}
.app{height:100dvh;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:12px;padding:20px}
header{display:flex;align-items:center;justify-content:space-between;gap:24px}h1{font-size:24px;font-weight:600;line-height:1.3;margin:0}h2{font-size:16px;margin:0 0 12px}p{line-height:1.5;margin:8px 0}
.eyebrow{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:var(--cp-text-muted);margin-bottom:4px}.badge{color:var(--cp-success);font-size:12px}.muted{color:var(--cp-text-muted)}
nav{display:flex;gap:8px;flex-wrap:wrap}main{display:grid;grid-template-columns:minmax(0,1fr) 284px;gap:16px;min-height:0;min-width:0}
.diagram{display:grid;grid-template-rows:auto minmax(0,1fr) auto;min-height:0;min-width:0;border:1px solid var(--cp-border);border-radius:16px;background:var(--cp-surface)}
.toolbar{display:flex;gap:8px;align-items:center;padding:12px;border-bottom:1px solid var(--cp-border);flex-wrap:wrap}.toolbar .question{flex:1;min-width:160px;color:var(--cp-text-muted);font-size:13px}
#viewport{min-height:0;min-width:0;touch-action:none;background:var(--cp-surface)}#viewport>svg{display:block;width:100%;height:100%;user-select:none}#viewport.dragging{cursor:grabbing}
.legend{font-size:11px;line-height:1.5;padding:8px 12px;border-top:1px solid var(--cp-border);color:var(--cp-text-muted)}
aside{min-height:0;min-width:0;overflow:auto;display:flex;flex-direction:column;gap:12px}.panel{padding:16px;border:1px solid var(--cp-border);border-radius:16px;background:var(--cp-surface)}
input,select{width:100%}#results{display:grid;gap:6px;margin-top:8px}#results button{text-align:left;font-size:12px}.field{font-size:12px;color:var(--cp-text-muted);margin-top:12px}.value{margin-top:4px;line-height:1.5;overflow-wrap:anywhere}
#steps{padding-left:20px;font-size:12px;line-height:1.6}#steps button{padding:4px 8px;text-align:left;width:100%;font-size:12px}.exports{display:flex;gap:6px;flex-wrap:wrap}.exports button{font-size:12px;padding:6px 10px}
footer{display:flex;gap:16px;justify-content:space-between;font-size:11px;line-height:1.5;color:var(--cp-text-muted)}kbd{font-family:Consolas,"Courier New",Courier,monospace;border:1px solid var(--cp-border);border-radius:4px;padding:0 4px}#live{min-height:16px}.help{font-size:12px}
@media(max-width:900px){.app{height:auto;min-height:100dvh;padding:12px}main{grid-template-columns:1fr}.diagram{min-height:65vh}aside{overflow:visible;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}header,footer{align-items:flex-start;flex-direction:column;gap:8px}h1{font-size:20px}}
</style></head><body>
<div class="app">
<header><div><div class="eyebrow">Architecture / ${esc(model.status)} / ${esc(model.revision)} / ${esc(model.date)}</div><h1>${esc(model.title)}</h1></div><div><span class="badge">● Offline · verified assets</span> <button id="theme" aria-label="Toggle color theme">Light / dark</button></div></header>
<nav id="views" role="tablist" aria-label="Architecture views"></nav>
<main><section class="diagram" aria-label="Architecture diagram">
<div class="toolbar"><span id="question" class="question"></span><button id="zoom-out" aria-label="Zoom out">−</button><button id="zoom-in" aria-label="Zoom in">+</button><button id="fit">Fit</button><button id="focus">Focus</button><button id="clear">Clear</button></div>
<div id="viewport" role="tabpanel" aria-label="Interactive diagram"></div>
<div class="legend" id="legend">Directed, labeled relationships. Products keep their original official artwork.</div>
</section><aside>
<section class="panel"><h2>Find a component</h2><label for="search" class="help">Search across every view</label><input id="search" type="search" autocomplete="off" placeholder="Name, product or responsibility"><div id="results"></div></section>
<section class="panel"><h2 id="selection">Solution explorer</h2><div id="details"><p class="muted">Select a service to inspect ownership, scope and access. Double-click a summary to open its detail.</p></div></section>
<section class="panel"><h2>Follow a route</h2><label for="route" class="help">Directed, confirmed steps only</label><select id="route"><option value="">All relationships</option></select><ol id="steps"></ol></section>
<section class="panel"><h2>Current view</h2><div class="exports"><button data-export="svg">SVG</button><button data-export="png">PNG</button><button data-export="excalidraw">Excalidraw</button></div><p class="help muted">Edit a copy. Regenerate from architecture.json into a new directory; edits are never imported back.</p></section>
</aside></main>
<footer><span><kbd>/</kbd> Search · <kbd>F</kbd> Fit · <kbd>+</kbd>/<kbd>−</kbd> Zoom · Arrow keys pan · <kbd>[</kbd>/<kbd>]</kbd> Views · <kbd>Esc</kbd> Clear</span><span id="live" role="status" aria-live="polite"></span></footer>
</div><script type="application/json" id="architecture-data">${embeddedJson(payload)}</script>
<script>
(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('architecture-data').textContent);
  const $ = id => document.getElementById(id);
  let current = data.views[0], selected = null, activeRoute = '', dragging = null;
  const viewport = $('viewport');
  const getSvg = () => viewport.querySelector('svg');
  const viewHash = () => '#view='+encodeURIComponent(current.id)+(selected?'&node='+encodeURIComponent(selected):'');
  const announce = text => { $('live').textContent = text; };
  const button = (text, action) => { const element = document.createElement('button'); element.textContent = text; element.addEventListener('click', action); return element; };
  const setBox = (x,y,w,h) => getSvg().setAttribute('viewBox', [x,y,w,h].join(' '));
  function fit() { setBox(0,0,current.width,current.height); announce('View fitted'); }
  function zoom(factor) {
    const b = getSvg().viewBox.baseVal, w = Math.max(100,Math.min(current.width*4,b.width*factor)), h = w*b.height/b.width;
    setBox(b.x+(b.width-w)/2,b.y+(b.height-h)/2,w,h);
  }
  function emphasize() {
    const flow = data.flows.find(flow => flow.id === activeRoute);
    const edgeIds = flow ? flow.steps : selected ? current.edges.filter(id => { const e=data.edges.find(e=>e.id===id); return e.from===selected||e.to===selected; }) : [];
    const nodeIds = new Set(selected ? [selected] : []);
    edgeIds.forEach(id=>{const edge=data.edges.find(e=>e.id===id);nodeIds.add(edge.from);nodeIds.add(edge.to);});
    const focused = !!selected || !!flow;
    getSvg().querySelectorAll('[data-node]').forEach(node=>{
      node.classList.toggle('focus-dim',focused&&!nodeIds.has(node.dataset.node));
      node.classList.toggle('selected',node.dataset.node===selected);
    });
    getSvg().querySelectorAll('[data-edge]').forEach(edge=>{
      edge.classList.toggle('focus-dim',focused&&!edgeIds.includes(edge.dataset.edge));
      edge.querySelector('path').classList.toggle('traced',edgeIds.includes(edge.dataset.edge));
    });
    getSvg().querySelectorAll('[data-edge-label]').forEach(label=>label.classList.toggle('focus-dim',focused&&!edgeIds.includes(label.dataset.edgeLabel)));
  }
  function field(name,value) {
    const label=document.createElement('div'), content=document.createElement('div');
    label.className='field';label.textContent=name;content.className='value';content.textContent=value;
    $('details').append(label,content);
  }
  function resetDetails() {
    $('selection').textContent='Solution explorer';
    const hint=document.createElement('p');hint.className='muted';
    hint.textContent=current.title+': '+current.nodes.length+' components and '+current.edges.length+' directed relationships. Select a service to inspect its responsibility, scope and access.';
    $('details').replaceChildren(hint);
    field('Responsible owners',[...new Set(current.nodes.map(id=>data.components.find(node=>node.id===id).owner))].join(' / '));
  }
  function select(id) {
    selected=id;activeRoute='';$('route').value='';$('steps').replaceChildren();
    const node=data.components.find(n=>n.id===id);
    $('selection').textContent=node.name;$('details').replaceChildren();
    field('Product',node.service||'Custom / logical component');
    field('Responsibility',node.role);field('Owner',node.owner);
    field('Declared scopes',node.memberships.join(' / ')||'Outside declared boundaries');
    field('Public access',node.publicAccess);
    data.edges.filter(edge=>edge.from===id||edge.to===id).forEach(edge=>{
      field(edge.from===id?'Initiates':'Receives',edge.label+' ['+edge.kind+'; '+edge.access+(edge.protocol?'; '+edge.protocol:'')+']');
    });
    if(node.detailView)$('details').append(button('Open detail',()=>show(node.detailView)));
    emphasize();announce(node.name+' selected');
  }
  function show(id,recordHistory=true) {
    current=data.views.find(view=>view.id===id);viewport.innerHTML=current.svg;
    $('question').textContent=current.question;
    $('legend').textContent='Line samples are shown in the diagram. Every arrow is directed and labeled. Bridges are crossings, not junctions.';
    $('views').querySelectorAll('button').forEach(tab=>tab.setAttribute('aria-selected',String(tab.dataset.view===id)));
    if(!current.nodes.includes(selected)) {selected=null;resetDetails();}
    activeRoute='';$('route').replaceChildren(new Option('All relationships',''));
    current.flows.forEach(id=>{const flow=data.flows.find(flow=>flow.id===id);$('route').append(new Option(flow.name,id));});
    $('steps').replaceChildren();fit();emphasize();
    getSvg().querySelectorAll('[data-node]').forEach(node=>{
      node.addEventListener('click',()=>select(node.dataset.node));
      node.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select(node.dataset.node);}});
      node.addEventListener('dblclick',()=>{const item=data.components.find(n=>n.id===node.dataset.node);if(item.detailView)show(item.detailView);});
    });
    // User switches must not replay through the hashchange restoration handler.
    if(recordHistory&&location.hash!==viewHash())history.pushState(null,'',viewHash());
  }
  data.views.forEach(view=>{const tab=button(view.title,()=>show(view.id));tab.dataset.view=view.id;tab.role='tab';$('views').append(tab);});
  $('search').addEventListener('input',()=>{
    const query=$('search').value.toLowerCase().trim();$('results').replaceChildren();if(!query)return;
    const matches=data.components.filter(n=>(n.name+' '+n.service+' '+n.role).toLowerCase().includes(query));
    matches.slice(0,20).forEach(node=>$('results').append(button(node.name,()=>{if(!current.nodes.includes(node.id))show(data.views.find(view=>view.nodes.includes(node.id)).id);select(node.id);})));
    announce(matches.length+' results');
  });
  $('route').addEventListener('change',()=>{
    activeRoute=$('route').value;selected=null;resetDetails();$('steps').replaceChildren();
    const flow=data.flows.find(flow=>flow.id===activeRoute);
    if(flow)flow.steps.forEach((id,index)=>{const e=data.edges.find(e=>e.id===id),li=document.createElement('li');li.textContent=e.label+(e.protocol?' · '+e.protocol:'')+' ['+e.kind+']';$('steps').append(li);});
    emphasize();announce(flow?flow.name:'All relationships');
  });
  $('fit').onclick=fit;$('zoom-in').onclick=()=>zoom(.8);$('zoom-out').onclick=()=>zoom(1.25);
  $('clear').onclick=()=>{selected=null;activeRoute='';$('route').value='';$('steps').replaceChildren();resetDetails();emphasize();announce('Focus cleared');};
  $('focus').onclick=()=>{
    if(!selected)return;
    const element=getSvg().querySelector('[data-node="'+selected+'"] .card'),box=element.getBBox();
    setBox(box.x-160,box.y-100,box.width+320,box.height+200);announce('Focused on selected component');
  };
  $('theme').onclick=()=>document.documentElement.setAttribute('data-theme',document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark');
  viewport.addEventListener('pointerdown',event=>{if(event.target.closest('[data-node]'))return;dragging={x:event.clientX,y:event.clientY,box:[...getSvg().getAttribute('viewBox').split(' ').map(Number)]};viewport.setPointerCapture(event.pointerId);viewport.classList.add('dragging');});
  viewport.addEventListener('pointermove',event=>{if(!dragging)return;const rect=getSvg().getBoundingClientRect(),b=dragging.box,scale=Math.max(b[2]/rect.width,b[3]/rect.height);setBox(b[0]-(event.clientX-dragging.x)*scale,b[1]-(event.clientY-dragging.y)*scale,b[2],b[3]);});
  viewport.addEventListener('pointerup',()=>{dragging=null;viewport.classList.remove('dragging');});
  viewport.addEventListener('pointercancel',()=>{dragging=null;viewport.classList.remove('dragging');});
  viewport.addEventListener('wheel',event=>{event.preventDefault();zoom(event.deltaY>0?1.12:.89);},{passive:false});
  document.addEventListener('keydown',event=>{
    if(event.target.matches('input,select,textarea')){if(event.key==='Escape')event.target.blur();return;}
    if(event.key==='/'){event.preventDefault();$('search').focus();}
    else if(event.key.toLowerCase()==='f')fit();
    else if(event.key==='+'||event.key==='=')zoom(.8);
    else if(event.key==='-')zoom(1.25);
    else if(event.key==='Escape')$('clear').click();
    else if(event.key==='['||event.key===']'){const index=data.views.indexOf(current);show(data.views[(index+(event.key===']'?1:-1)+data.views.length)%data.views.length].id);}
    else if(event.key.startsWith('Arrow')){event.preventDefault();const b=getSvg().viewBox.baseVal,step=b.width*.06;setBox(b.x+(event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0),b.y+(event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0),b.width,b.height);}
  });
  document.querySelectorAll('[data-export]').forEach(element=>element.onclick=()=>{
    const type=element.dataset.export,raw=type==='svg'?current.svg:type==='excalidraw'?JSON.stringify(current.excalidraw,null,2):null;
    const url=raw!==null?URL.createObjectURL(new Blob([raw],{type:type==='svg'?'image/svg+xml':'application/json'})):current.png;
    const anchor=document.createElement('a');anchor.download=current.id+'.'+type;anchor.href=url;anchor.click();if(raw!==null)setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  function restoreFromHash() {
    const hash=new URLSearchParams(location.hash.slice(1)),view=data.views.find(view=>view.id===hash.get('view'));
    selected=null;
    show(view?view.id:data.views[0].id,false);
    if(current.nodes.includes(hash.get('node')))select(hash.get('node'));
  }
  window.addEventListener('hashchange',restoreFromHash);
  restoreFromHash();
  history.replaceState(null,'',viewHash());
})();
</script></body></html>`;
}
