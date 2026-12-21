import { embeddedJson, escapeXml as esc } from '../paths.js';
import { themeCss, themeScript } from './theme.js';
import { navigationCss, navigationScript } from './navigation.js';
import type { Architecture, Scene } from '../types.js';
import type { ExcalidrawFile } from '../render/excalidraw.js';
import { DRAWIO_FOOTER, DRAWIO_HEADER } from '../render/drawio.js';

export interface ViewArtifact { scene: Scene; svg: string; png: Buffer; excalidraw: ExcalidrawFile; drawio: string }

export function html(model: Architecture, artifacts: ViewArtifact[], includeAllViewsDownload = true): string {
  const allViewsDownload = includeAllViewsDownload && artifacts.length > 1;
  const payload = {
    title: model.title, revision: model.revision,
    views: artifacts.map(({ scene, svg, png, excalidraw, drawio }) => ({
      id: scene.id, title: scene.title, question: scene.question, width: scene.width, height: scene.height,
      nodes: scene.nodes.map(node => node.id), svg, png: `data:image/png;base64,${png.toString('base64')}`, excalidraw, drawio,
      edges: scene.edges.map(edge => edge.id), flows: model.views.find(view => view.id === scene.id)!.flows,
      overview: scene.nodes.map(({ x, y, width, height }) => ({ x, y, width, height }))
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
    flows: model.flows,
    boundaries: model.boundaries.map(({ id, name }) => ({ id, name }))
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
.export-panel{container-type:inline-size}.exports{flex-wrap:nowrap}.exports button{padding:8px 6px}.download-toggle{display:none}
#download-menu{position:fixed;inset:auto 16px 16px auto;margin:0;padding:8px;border:1px solid var(--cp-border);border-radius:12px;background:var(--cp-surface);color:var(--cp-text);box-shadow:0 6px 18px #0002}
#download-menu:popover-open{display:grid;gap:6px;min-width:180px}#download-menu button{text-align:left;min-height:44px}
@container(max-width:245px){.exports-inline{display:none}.download-toggle{display:inline-block}}
@media(max-width:600px){.exports-inline{display:none}.download-toggle{display:inline-block}}
footer{display:flex;gap:16px;justify-content:space-between;font-size:11px;line-height:1.5;color:var(--cp-text-muted)}kbd{font-family:Consolas,"Courier New",Courier,monospace;border:1px solid var(--cp-border);border-radius:4px;padding:0 4px}#live{min-height:16px}.help{font-size:12px}
@media(max-width:900px){.app{height:auto;min-height:100dvh;padding:12px}main{grid-template-columns:1fr}.diagram{min-height:65vh}aside{overflow:visible;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}header,footer{align-items:flex-start;flex-direction:column;gap:8px}h1{font-size:20px}}
${navigationCss}
</style></head><body>
<div class="app">
<header><div><h1>${esc(model.title)}</h1><p class="muted help">${esc(model.status)} · ${esc(model.revision)} · ${esc(model.date)}</p></div><div><span class="badge">● Offline · verified assets</span> <button id="theme" aria-label="Toggle color theme">Light / dark</button> <button id="present" aria-pressed="false" aria-keyshortcuts="P">Present</button></div></header>
<nav id="views" role="tablist" aria-label="Architecture views"></nav>
<main><section class="diagram" aria-label="Architecture diagram">
<div class="toolbar"><span id="question" class="question"></span><button id="zoom-out" aria-label="Zoom out">−</button><output id="scale" aria-label="Zoom relative to fit">100%</output><button id="zoom-in" aria-label="Zoom in">+</button><button id="fit" title="Fit the complete view (F)">Fit</button><button id="focus" title="Frame the selected component (C)" disabled>Focus</button><button id="clear">Clear</button></div>
<div id="viewport" role="tabpanel" tabindex="0" aria-label="Interactive diagram" aria-description="Wheel or pinch to zoom. Drag anywhere to pan. Select a component, then press C to focus. F fits the view."></div>
<div id="map" role="button" tabindex="0" aria-label="Diagram minimap. Drag to navigate; Enter fits the view." hidden><svg id="map-svg" aria-hidden="true"><rect id="map-window"/></svg></div>
<button id="exit-present" title="Exit presentation (Escape)">Exit presentation · Esc</button>
<div class="present-controls" role="group" aria-label="Presentation controls">
<label for="present-view">View</label><select id="present-view" aria-label="Presentation view"></select>
<button id="present-out" aria-label="Zoom out">−</button><output id="present-scale" aria-label="Presentation zoom relative to fit">100%</output><button id="present-in" aria-label="Zoom in">+</button><button id="present-fit">Fit</button>
<label for="present-route">Route</label><select id="present-route" aria-label="Presentation route"></select>
<button id="route-prev" aria-label="Previous route step (B)" disabled>←</button><button id="route-next" aria-label="Next route step (N)" disabled>→</button>
<span id="route-status" role="status">Choose a route to walk through</span></div>
<div class="legend" id="legend">Directed, labeled relationships. Products keep their original official artwork.</div>
</section><aside>
<section class="panel"><h2>Find a component</h2><label for="search" class="help">Search across every view</label><input id="search" type="search" autocomplete="off" placeholder="Name, product or responsibility"><div id="results"></div></section>
<section class="panel"><h2 id="selection">Solution explorer</h2><div id="details"><p class="muted">Select a service to inspect ownership, scope and access. Double-click a summary to open its detail.</p></div></section>
<section class="panel"><h2>Follow a route</h2><label for="route" class="help">Directed, confirmed steps only</label><select id="route"><option value="">All relationships</option></select><ol id="steps"></ol></section>
<section class="panel export-panel"><h2>Current view</h2><div class="exports exports-inline" role="group" aria-label="Download current view"><button data-export="png">PNG</button><button data-export="svg">SVG</button><button data-export="excalidraw">Excalidraw</button><button data-export="drawio">draw.io</button></div><button id="download-toggle" class="download-toggle" popovertarget="download-menu" aria-label="Download current view">Download</button><p class="help muted">Edit a local copy. Regenerate from architecture.json into a new directory; edits are never imported back. ${allViewsDownload ? 'HTML contains all views. Current-view downloads contain one. None are encrypted.' : 'HTML contains all views; each download contains one. Neither is encrypted.'}</p>${allViewsDownload ? '<button id="download-all-views" type="button">All views (.drawio)</button>' : ''}</section>
</aside></main>
<footer><span>Drag anywhere · Wheel / pinch zoom · <kbd>F</kbd> Fit · <kbd>C</kbd> Focus · <kbd>P</kbd> Present · <kbd>N</kbd>/<kbd>B</kbd> Steps · <kbd>+</kbd>/<kbd>−</kbd> Zoom · Arrows pan · <kbd>[</kbd>/<kbd>]</kbd> Views · <kbd>/</kbd> Search · <kbd>Esc</kbd> Exit / clear</span><span id="live" role="status" aria-live="polite"></span></footer>
</div><div id="download-menu" popover aria-label="Download current view"><button data-export="png">PNG</button><button data-export="svg">SVG</button><button data-export="excalidraw">Excalidraw</button><button data-export="drawio">draw.io</button></div><script type="application/json" id="architecture-data">${embeddedJson(payload)}</script>
<script>
(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('architecture-data').textContent);
  const $ = id => document.getElementById(id);
  let current = data.views[0], selected = null, activeRoute = '';
  const viewport = $('viewport');
  const getSvg = () => viewport.querySelector('svg');
  const viewHash = () => '#view='+encodeURIComponent(current.id)+(selected?'&node='+encodeURIComponent(selected):'');
  const announce = text => { $('live').textContent = text; };
  const button = (text, action) => { const element = document.createElement('button'); element.textContent = text; element.addEventListener('click', action); return element; };
${navigationScript}
  function emphasize() {
    const flow = data.flows.find(flow => flow.id === activeRoute);
    const edgeIds = flow ? (routeStep<0?flow.steps:[flow.steps[routeStep]]) : selected ? current.edges.filter(id => { const e=data.edges.find(e=>e.id===id); return e.from===selected||e.to===selected; }) : [];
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
    getSvg().querySelectorAll('[data-group]').forEach(group=>group.classList.toggle('focus-dim',!!flow&&routeStep>=0&&!nodeIds.has(group.dataset.group)));
    $('focus').disabled=!selected;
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
    selected=id;activeRoute='';routeStep=-1;$('route').value='';$('steps').replaceChildren();syncRoute();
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
    pointers.clear();gesture=null;viewport.classList.remove('dragging');
    current=data.views.find(view=>view.id===id);viewport.innerHTML=current.svg;
    getSvg().setAttribute('role','group');
    $('question').textContent=current.question;
    $('legend').textContent='Line samples are shown in the diagram. Every arrow is directed and labeled. Bridges are crossings, not junctions.';
    $('views').querySelectorAll('button').forEach(tab=>tab.setAttribute('aria-selected',String(tab.dataset.view===id)));
    if(!current.nodes.includes(selected)) {selected=null;resetDetails();}
    activeRoute='';routeStep=-1;$('route').replaceChildren(new Option('All relationships',''));
    current.flows.forEach(id=>{const flow=data.flows.find(flow=>flow.id===id);$('route').append(new Option(flow.name,id));});
    $('present-view').value=id;
    $('steps').replaceChildren();rebuildMap();fit();emphasize();syncRoute();
    getSvg().querySelectorAll('[data-node]').forEach(node=>{
      node.addEventListener('click',()=>select(node.dataset.node));
      node.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select(node.dataset.node);}});
      node.addEventListener('focus',()=>{if(node.matches(':focus-visible'))frame([node]);});
      node.addEventListener('dblclick',()=>{const item=data.components.find(n=>n.id===node.dataset.node);if(item.detailView)show(item.detailView);});
    });
    // User switches must not replay through the hashchange restoration handler.
    if(recordHistory&&location.hash!==viewHash())history.pushState(null,'',viewHash());
  }
  data.views.forEach(view=>{const tab=button(view.title,()=>show(view.id));tab.dataset.view=view.id;tab.role='tab';$('views').append(tab);$('present-view').append(new Option(view.title,view.id));});
  $('search').addEventListener('input',()=>{
    const query=$('search').value.toLowerCase().trim();$('results').replaceChildren();if(!query)return;
    const matches=data.components.filter(n=>(n.name+' '+n.service+' '+n.role).toLowerCase().includes(query));
    matches.slice(0,20).forEach(node=>$('results').append(button(node.name,()=>{if(!current.nodes.includes(node.id))show(data.views.find(view=>view.nodes.includes(node.id)).id);select(node.id);})));
    announce(matches.length+' results');
  });
  $('route').addEventListener('change',()=>{
    activeRoute=$('route').value;routeStep=-1;selected=null;resetDetails();$('steps').replaceChildren();
    const flow=data.flows.find(flow=>flow.id===activeRoute);
    if(flow)flow.steps.forEach((id,index)=>{const li=document.createElement('li');li.append(button(edgeDescription(id),()=>stepRoute(index)));$('steps').append(li);});
    emphasize();syncRoute();announce(flow?flow.name:'All relationships');
  });
  $('fit').onclick=fit;$('zoom-in').onclick=()=>zoom(.8);$('zoom-out').onclick=()=>zoom(1.25);
  $('clear').onclick=()=>{selected=null;activeRoute='';routeStep=-1;$('route').value='';$('steps').replaceChildren();resetDetails();emphasize();syncRoute();announce('Focus cleared');};
  $('focus').onclick=()=>{
    if(!selected)return;
    frame([entity(selected)]);announce('Focused on selected component');
  };
  $('theme').onclick=()=>document.documentElement.setAttribute('data-theme',document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark');
  document.addEventListener('keydown',event=>{
    if($('download-menu').matches(':popover-open')){if(event.key==='Escape'){$('download-menu').hidePopover();$('download-toggle').focus();event.preventDefault();}return;}
    if(event.key==='Escape'&&presenting){event.preventDefault();exitPresentation();return;}
    if(event.target.matches('input,select,textarea')){if(event.key==='Escape')event.target.blur();return;}
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    if(event.target.closest('button')&&(event.key===' '||event.key==='Enter'))return;
    if(event.key==='/'&&!presenting){event.preventDefault();$('search').focus();}
    else if(event.key.toLowerCase()==='p'){event.preventDefault();presenting?exitPresentation():enterPresentation();}
    else if(event.key.toLowerCase()==='c')$('focus').click();
    else if(event.key.toLowerCase()==='n')stepRoute(routeStep+1);
    else if(event.key.toLowerCase()==='b')stepRoute(routeStep-1);
    else if(event.key.toLowerCase()==='f')fit();
    else if(event.key==='+'||event.key==='=')zoom(.8);
    else if(event.key==='-')zoom(1.25);
    else if(event.key==='Escape')$('clear').click();
    else if(event.key==='['||event.key===']'){const index=data.views.indexOf(current);show(data.views[(index+(event.key===']'?1:-1)+data.views.length)%data.views.length].id);}
    else if(event.key.startsWith('Arrow')){event.preventDefault();const b=getSvg().viewBox.baseVal,step=b.width*.06;setBox(b.x+(event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0),b.y+(event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0),b.width,b.height);}
  });
  document.querySelectorAll('[data-export]').forEach(element=>element.onclick=()=>{
    const type=element.dataset.export,raw=type==='svg'?current.svg:type==='drawio'?current.drawio:type==='excalidraw'?JSON.stringify(current.excalidraw,null,2):null;
    const url=raw!==null?URL.createObjectURL(new Blob([raw],{type:type==='svg'?'image/svg+xml':type==='drawio'?'application/vnd.jgraph.mxfile':'application/json'})):current.png;
    const anchor=document.createElement('a');anchor.download=current.id+'.'+type;anchor.href=url;anchor.click();if(raw!==null)setTimeout(()=>URL.revokeObjectURL(url),1000);
    if($('download-menu').matches(':popover-open')){$('download-menu').hidePopover();$('download-toggle').focus();}
  });
${allViewsDownload ? `  $('download-all-views').onclick=()=>{
    const header=${embeddedJson(DRAWIO_HEADER)},footer=${embeddedJson(DRAWIO_FOOTER)};
    const pages=data.views.map(view=>view.drawio.slice(header.length,-footer.length));
    const url=URL.createObjectURL(new Blob([header,...pages,footer],{type:'application/vnd.jgraph.mxfile'}));
    const anchor=document.createElement('a');anchor.download='architecture.all-views.drawio';anchor.href=url;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
` : ''}  function restoreFromHash() {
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
