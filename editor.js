"use strict";
const $ = s => document.querySelector(s);
const canvas = $("#map");
const ghost = $("#ghost");
const dialog = $("dialog");
const small = matchMedia("(max-width: 720px)");
const storageKey = "hexforge.map.v1";
const sprites = {}, miniatures = {}, thumbs = {};
const baseGroups = {
  "Terrain": ["clear","fields","woodland","mixed","hill","settlement"],
  "Roads & paths": ["road-straight","road-bend","road-junction","trail","railroad","bridge"],
  "Water": ["river-straight","river-bend","stream"],
  "Woodland": ["woodland-end","woodland-straight","woodland-bend"],
  "Ridges": ["ridge-end","ridge-straight","ridge-bend"]
};
const overlayGroups = {};
const kinds = {road:"Road", river:"River", rail:"Rail", stream:"Stream", trail:"Trail", forest:"Forest", ridge:"Ridge"};
for (const [kind,name] of Object.entries(kinds)) {
  overlayGroups[name] = ["straight","bend60","bend120","end"].map(shape => "overlays/"+kind+"-"+shape).filter(id => ports[id]);
}
const tools = [
  ["brush","Brush","B"], ["erase","Eraser","E"], ["fill","Fill","F"], ["pick","Eyedropper","I"],
  ["right","Rotate tile","T"], ["text","Label","L"], ["pan","Pan","H"]
];
const names = { straight:"Straight", bend:"Bend", bend60:"Bend 60°", bend120:"Bend 120°", junction:"Junction", end:"End" };
function tileName(id, short=false) {
  const [kind,shape] = id.split("/").pop().split("-");
  const title = kind[0].toUpperCase()+kind.slice(1);
  return shape ? (short ? "" : title+" ") + names[shape] : title;
}
let map, view = {x:0,y:0,scale:1}, tool = "brush", brush = tile("woodland");
let showOverlays = false, hover = -1, drag = null, space = false, ready = false, frame;
const past = [], future = [], folded = new Set();
const radius = 72;
let timer;
function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => toast.hidden = true, 2600);
}
function saveLocal() {
  let saved = false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(map));
    saved = true;
  } catch {}
  $("#saveState span").textContent = saved ? "Saved locally" : "Local save unavailable";
  $("#saveState i").innerHTML = icon(saved ? "checkCloud" : "x");
  if (!saved) notify("Local storage unavailable. Use Save to keep your map.");
}
function updateMap() {
  $("#mapName").textContent = map.name;
  document.title = map.name + " · Hexforge";
  $("#size").textContent = map.width + " × " + map.height + " hexes";
  $('[data-action="undo"]').disabled = !past.length;
  $('[data-action="redo"]').disabled = !future.length;
  saveLocal();
  draw();
}
function commit(before) {
  if (before === JSON.stringify(map)) return;
  past.push(before);
  while (past.length > 80 || past.reduce((n,s)=>n+s.length,0) > 10000000) past.shift();
  future.length = 0;
  updateMap();
}
function historyStep(from, to) {
  if (!from.length || drag) return;
  to.push(JSON.stringify(map));
  const old = map;
  map = JSON.parse(from.pop());
  if (old.width !== map.width || old.height !== map.height) fit();
  setHover(-1);
  updateMap();
}
function replaceMap(next, sample=false) {
  const before = JSON.stringify(map);
  map = next;
  setHover(-1);
  if (sample) resetView(); else fit();
  commit(before);
  draw();
}

async function loadArt() {
  const bytes = Uint8Array.from(atob(packedSVG), ch => ch.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const svgs = await new Response(stream).json();
  await Promise.all(Object.entries(svgs).map(async ([id,svg]) => {
    const img = new Image();
    img.src = "data:image/svg+xml;base64," + btoa(svg);
    await img.decode();
    const bitmap = document.createElement("canvas");
    bitmap.width = 540;
    bitmap.height = Math.round(bitmap.width * ROOT3/2);
    bitmap.getContext("2d").drawImage(img, 0,0,bitmap.width,bitmap.height);
    sprites[id] = bitmap;
    const tiny = document.createElement("canvas");
    tiny.width = 60;
    tiny.height = 52;
    const ctx = tiny.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap,0,0,60,52);
    miniatures[id] = tiny;
  }));
  const thumb = document.createElement("canvas");
  thumb.width = 180;
  thumb.height = 156;
  const ctx = thumb.getContext("2d");
  for (const id in sprites) {
    ctx.clearRect(0,0,180,156);
    if (id.startsWith("overlays/")) ctx.drawImage(sprites.clear,0,0,180,156);
    ctx.drawImage(sprites[id],0,0,180,156);
    thumbs[id] = thumb.toDataURL();
  }
}
function renderLibrary() {
  const library = $("#library"), term = $("#search").value.toLowerCase().trim();
  $("#tilesTab").setAttribute("aria-pressed",!showOverlays);
  $("#overlaysTab").setAttribute("aria-pressed",showOverlays);
  $("#search").placeholder = showOverlays ? "Search overlays..." : "Search tiles...";
  $("#clearSearch").hidden = !term;
  $(".search kbd").hidden = !!term;
  library.replaceChildren();
  if (showOverlays && !term) library.innerHTML = "<p>Click to stamp a piece, or drag to draw a connected path.</p>";
  for (const [title,ids] of Object.entries(showOverlays ? overlayGroups : baseGroups)) {
    const matches = ids.filter(id => (title+" "+tileName(id)+" "+id).toLowerCase().includes(term));
    if (!matches.length) continue;
    const head = document.createElement("button");
    head.className = "group";
    head.innerHTML = title + " <small>" + matches.length + "</small><i>" + icon("down") + "</i>";
    const grid = document.createElement("div");
    grid.className = "tiles";
    const key = showOverlays + title;
    grid.hidden = !term && folded.has(key);
    head.setAttribute("aria-expanded", !grid.hidden);
    head.onclick = () => {
      grid.hidden = !grid.hidden;
      head.setAttribute("aria-expanded", !grid.hidden);
      if (grid.hidden) folded.add(key); else folded.delete(key);
    };
    for (const id of matches) {
      const btn = document.createElement("button");
      btn.className = "swatch";
      btn.title = tileName(id);
      btn.dataset.tile = id;
      btn.setAttribute("aria-pressed",id === brush.id);
      btn.innerHTML = '<img draggable="false" alt="" src="'+thumbs[id]+'">'+tileName(id,true);
      btn.onclick = () => selectTile(tile(id));
      grid.append(btn);
    }
    library.append(head,grid);
  }
  if (!library.children.length) library.innerHTML = "<p>No matching tiles</p>";
  library.scrollTop = 0;
}
function changeTab(overlays) {
  showOverlays = overlays;
  $("#search").value = "";
  renderLibrary();
}
function updateBrush() {
  $("#selectedName").textContent = tileName(brush.id);
  $("#selectedName").title = tileName(brush.id);
  $("#angle").textContent = "Rotation " + brush.rot*60 + "°";
  $("#preview").innerHTML = '<img alt="" src="'+thumbs[brush.id]+'" style="transform:rotate('+brush.rot*60+'deg)">';
  draw();
}
function selectTile(part) {
  brush = {...part};
  if (showOverlays !== brush.id.startsWith("overlays/")) changeTab(!showOverlays);
  document.querySelectorAll(".swatch").forEach(b => b.setAttribute("aria-pressed", b.dataset.tile === brush.id));
  updateBrush();
  if (tool !== "fill") selectTool("brush");
  if (small.matches) document.body.classList.add("collapsed");
}
function selectTool(next) {
  tool = next;
  document.querySelectorAll("[data-tool]").forEach(b => b.setAttribute("aria-pressed",b.dataset.tool === tool));
  cursor();
  draw();
}
function cursor() {
  canvas.style.cursor = drag?.mode === "pan" ? "grabbing" : space || tool === "pan" ? "grab" : tool === "text" ? "text" : "crosshair";
}
function toolbar() {
  const bar = $("#tools");
  for (const [id,title,key] of tools) {
    const b = document.createElement("button");
    b.title = title + " (" + key + ")";
    b.dataset.tool = id;
    b.innerHTML = "<i>" + icon(id) + "</i>";
    b.onclick = () => selectTool(id);
    bar.append(b);
  }
  bar.insertAdjacentHTML("beforeend", '<span class="divider"></span><button data-action="undo" title="Undo (Ctrl+Z)"><i>'+icon("undo")+'</i></button><button data-action="redo" title="Redo (Ctrl+Y)"><i>'+icon("redo")+'</i></button>');
  selectTool("brush");
}

// Coordinates in view are the world point at the center of the viewport, in hex radii.
function resetView() {
  const [w,h] = extent(map);
  view = {x:w/2-1,y:(h-ROOT3)/2,scale:1};
  draw();
}
function fit() {
  resetView();
  const [w,h] = extent(map);
  view.scale = clamp(Math.min((canvas.clientWidth-36)/w,(canvas.clientHeight-170)/h)/radius,.015,3);
  draw();
}
function zoom(factor, x=0, y=0) {
  const oldScale = view.scale;
  const [w,h] = extent(map);
  const min = Math.min(.25,Math.max(.015,Math.min((canvas.clientWidth-36)/w,(canvas.clientHeight-170)/h)/radius));
  view.scale = clamp(oldScale*factor,min,3);
  view.x += x/radius*(1/oldScale-1/view.scale);
  view.y += y/radius*(1/oldScale-1/view.scale);
  draw();
}
const hexagon = new Path2D();
for (let i=0;i<6;i++) hexagon.lineTo(Math.cos(i*Math.PI/3), Math.sin(i*Math.PI/3));
hexagon.closePath();
function paintPart(ctx,part,images=sprites) {
  if (!part) return;
  ctx.save();
  ctx.rotate(part.rot*Math.PI/3);
  ctx.drawImage(images[part.id], -1,-ROOT3/2,2,ROOT3);
  ctx.restore();
}
function render(ctx, w, h, size, ox, oy, grid, labels, editing) {
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.translate(ox,oy);
  ctx.scale(size,size);
  const visible = [], lines = new Path2D();
  const images = editing && size*devicePixelRatio < 23 ? miniatures : sprites;
  const minX = Math.max(0, Math.floor((-ox/size-1)/1.5));
  const minY = Math.max(0, Math.floor(-oy/size/ROOT3)-1);
  for (let y=minY;y<map.height && y*ROOT3 < (h-oy)/size+1;y++) {
    for (let x=minX;x<map.width && x*1.5 < (w-ox)/size+1;x++) {
      const [cx,cy] = center(x,y);
      const i = indexOfCell(map,x,y);
      visible.push({cx,cy,i,cell:map.cells[i]});
      if (grid) lines.addPath(hexagon,new DOMMatrix().translate(cx,cy));
    }
  }
  // Paint an undercoat so transparent antialiased boundaries don't produce seams.
  ctx.fillStyle = ctx.strokeStyle = "#f3e7c9";
  ctx.lineWidth = 1/size;
  for (const {cx,cy,cell} of visible) {
    ctx.save();
    ctx.translate(cx,cy);
    if (cell.base) { ctx.fill(hexagon); ctx.stroke(hexagon); }
    else if (editing) { ctx.fillStyle = "#eee7d9"; ctx.fill(hexagon); }
    ctx.restore();
  }
  for (const {cx,cy,cell} of visible) {
    ctx.save();
    ctx.translate(cx,cy);
    paintPart(ctx,cell.base,images);
    for (const p of cell.overlays) paintPart(ctx,p,images);
    ctx.restore();
  }
  if (grid) {
    ctx.strokeStyle = "rgba(106,92,64,.47)";
    ctx.lineWidth = Math.min(.024, .85/size);
    ctx.stroke(lines);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const {cx,cy,i,cell} of visible) {
    if (!(editing && $("#numbers").checked && size>=32) && !(labels && cell.label)) continue;
    ctx.save();
    ctx.translate(cx,cy);
    ctx.scale(1/100,1/100);
    if (editing && $("#numbers").checked && size>=32) {
      ctx.font = "16px Segoe UI, sans-serif";
      ctx.fillStyle = "#625338";
      ctx.fillText(coords(map,i).join(", "),0,-66);
    }
    if (labels && cell.label) {
      ctx.font = "italic bold 24px Georgia, serif";
      ctx.strokeStyle = "#f8edcf";
      ctx.lineWidth = 6;
      ctx.strokeText(cell.label,0,42,280);
      ctx.fillStyle = "#51422e";
      ctx.fillText(cell.label,0,42,280);
    }
    ctx.restore();
  }
  ctx.restore();
}
// Moving the brush across the map only redraws this one transparent hex.
function drawGhost() {
  ghost.hidden = hover < 0 || space || tool === "pan" || !!drag;
  if (ghost.hidden) return;
  const [cx,cy] = center(...coords(map,hover));
  const size = view.scale*radius, side = Math.ceil(size+6)*2;
  ghost.style.width = ghost.style.height = side + "px";
  ghost.style.left = (canvas.clientWidth/2 + (cx-view.x)*size - side/2) + "px";
  ghost.style.top = (canvas.clientHeight/2 + (cy-view.y)*size - side/2) + "px";
  ghost.width = ghost.height = Math.round(side*devicePixelRatio);
  const ctx = ghost.getContext("2d");
  ctx.translate(ghost.width/2,ghost.height/2);
  ctx.scale(ghost.width/side*size,ghost.width/side*size);
  if (tool === "brush") {
    ctx.globalAlpha = .7;
    paintPart(ctx,brush);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = tool === "erase" ? "#bf432532" : "#e9b05525";
  ctx.strokeStyle = tool === "erase" ? "#b4331a" : "#aa691c";
  ctx.lineWidth = 2/size;
  ctx.fill(hexagon);
  ctx.stroke(hexagon);
  if (tool === "brush" && size > 20) {
    ctx.fillStyle = "#fff2ce";
    for (const edge of ports[brush.id]) {
      const a = (edge + brush.rot)*Math.PI/3;
      ctx.beginPath();
      ctx.arc(Math.sin(a)*ROOT3/2,-Math.cos(a)*ROOT3/2,3.5/size,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
function draw() {
  if (!ready || frame) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width = Math.round(w*dpr);
      canvas.height = Math.round(h*dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    const size = view.scale*radius;
    render(ctx,w,h,size,w/2-view.x*size,h/2-view.y*size,$("#gridCheck").checked,$("#labels").checked,true);
    drawGhost();
    $("#percent").textContent = Math.round(view.scale*100)+"%";
  });
}

// Each pointer gesture is one undoable change.
function setHover(i) {
  if (hover === i) return;
  hover = i;
  const [x,y] = i < 0 ? ["—","—"] : coords(map,i);
  $("#position").textContent = "X "+x+"    Y "+y;
  drawGhost();
}
function localPoint(e) {
  const box = canvas.getBoundingClientRect();
  return [e.clientX - box.left - box.width/2, e.clientY - box.top - box.height/2];
}
function hit(x,y) {
  return cellAt(map,view.x+x/(radius*view.scale),view.y+y/(radius*view.scale));
}
function stamp(cell) {
  if (brush.id.startsWith("overlays/")) addOverlay(cell,{...brush});
  else cell.base = {...brush};
}
function fill(start) {
  const stack = [start], seen = new Set(stack);
  const original = map.cells[start].base?.id;
  while (stack.length) {
    const i = stack.pop();
    stamp(map.cells[i]);
    for (let d=0;d<6;d++) {
      const j = neighbor(map,i,d);
      if (j !== -1 && !seen.has(j) && map.cells[j].base?.id === original) {
        stack.push(j);
        seen.add(j);
      }
    }
  }
}
function stroke(i) {
  if (i < 0) { drag.last = -1; drag.enter = null; return; }
  if (drag.last === i) return;
  const cell = map.cells[i];
  if (drag.mode === "erase") {
    if (!drag.seen.has(i)) {
      if (cell.label) cell.label = "";
      else if (cell.overlays.length) cell.overlays.pop();
      else cell.base = null;
    }
  } else if (drag.mode === "brush") {
    const exit = drag.last < 0 ? -1 : direction(map,drag.last,i);
    if (brush.id.startsWith("overlays/") && exit >= 0 && !drag.manual) {
      const kind = family(brush.id);
      addOverlay(map.cells[drag.last], connection(kind,exit,drag.enter));
      drag.enter = mod6(exit+3);
      addOverlay(cell,connection(kind,drag.enter));
    } else {
      drag.enter = null;
      stamp(cell);
    }
  }
  drag.seen.add(i);
  drag.last = i;
  draw();
}
function start(e) {
  if (!ready || drag || e.button>2) return;
  const [x,y] = localPoint(e), i = hit(x,y);
  const mode = space || e.button === 1 ? "pan" : e.button === 2 ? "erase" : e.altKey ? "pick" : tool;
  if (i === -1 && mode !== "pan") return;
  const cell = map.cells[i];
  if (mode === "text") { labelDialog(i); return; }
  if (mode === "pick") {
    const top = cell.overlays.at(-1) || cell.base;
    if (top) { selectTile(top); selectTool("brush"); }
    return;
  }
  const before = JSON.stringify(map);
  if (mode === "fill" || mode === "right") {
    if (mode === "fill") fill(i);
    else {
      const top = cell.overlays.at(-1) || cell.base;
      if (top) top.rot = mod6(top.rot+(e.shiftKey ? -1 : 1));
    }
    commit(before);
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  drag = {mode,id:e.pointerId,x,y,before,last:-1,seen:new Set(),enter:null,manual:e.shiftKey};
  ghost.hidden = true;
  if (mode !== "pan") stroke(i);
  cursor();
}
function move(e) {
  if (!ready || (drag && drag.id !== e.pointerId)) return;
  const [x,y] = localPoint(e);
  if (drag) {
    const dx=x-drag.x, dy=y-drag.y;
    if (drag.mode === "pan") {
      view.x -= dx/(radius*view.scale);
      view.y -= dy/(radius*view.scale);
      draw();
    } else {
      const n = Math.ceil(Math.hypot(dx,dy)/(radius*view.scale*.4));
      for (let j=1;j<=n;j++) stroke(hit(drag.x+dx*j/n,drag.y+dy*j/n));
    }
    drag.x=x;
    drag.y=y;
  }
  setHover(hit(x,y));
}
function finish(e) {
  if (!drag || (e.pointerId != null && drag.id !== e.pointerId)) return;
  const completed = drag;
  drag = null;
  if (completed.mode !== "pan") commit(completed.before);
  cursor();
  setHover(-1);
}
function toggleGrid() {
  $("#gridCheck").checked = !$("#gridCheck").checked;
  updateView();
}
function updateView() {
  $('[data-action="grid"]').setAttribute("aria-pressed",$("#gridCheck").checked);
  $("#compass").style.display = $("#north").checked ? "" : "none";
  draw();
}
function download(blob,name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}
function fileName(ext) {
  return map.name.replace(/[\\/:*?"<>|]/g,"_") + "." + ext;
}
function saveFile() {
  download(new Blob([JSON.stringify(map)],{type:"application/json"}),fileName("json"));
}
async function openFile() {
  const input = $("#file"), file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 8000000) throw Error();
    const next = readMap(JSON.parse(await file.text()));
    replaceMap(next);
    notify("Map opened");
  } catch { notify("Couldn’t open this file. Choose a Hexforge JSON map."); }
  input.value = "";
}
function modal(title,body,action,accept) {
  $("h2").textContent = title;
  $("#fields").innerHTML = body;
  $("#dialogActions").innerHTML = (accept ? '<button type="button" data-action="close">Cancel</button>' : "") +
    '<button class="primary" type="submit">'+action+'</button>';
  $("#form").onsubmit = e => {
    e.preventDefault();
    if (accept?.() !== false) dialog.close();
  };
  dialog.showModal();
}
const titleInput = '<label>Map name<input id="newName" required maxlength="60" pattern=".*\\S.*" autofocus></label>';
function newDialog() {
  modal("New map",titleInput+
    '<div class="columns"><label>Columns<input id="cols" type="number" min="2" max="80" value="21" required></label>'+
    '<label>Rows<input id="rows" type="number" min="2" max="80" value="15" required></label></div>'+
    '<label>Starting terrain<select id="ground"><option value="empty">Empty grid</option><option value="clear">Clear terrain</option></select></label>'+
    '<p>This replaces the local map. Use Save first to keep a copy.</p>',"Create map",() => {
    replaceMap(newMap($("#newName").value.trim(),+$("#cols").value,+$("#rows").value,$("#ground").value === "clear"));
    selectTool("brush");
  });
  $("#newName").value = "Untitled map";
  $("#newName").select();
}
function renameDialog() {
  modal("Rename map",titleInput,"Rename",() => {
    const before = JSON.stringify(map);
    map.name = $("#newName").value.trim();
    commit(before);
  });
  $("#newName").value = map.name;
  $("#newName").select();
}
function labelDialog(i) {
  modal("Map label",'<label>Label text<input id="label" maxlength="32" autofocus></label><p>Leave blank to remove the label.</p>',"Apply",() => {
    const before = JSON.stringify(map);
    map.cells[i].label = $("#label").value.trim();
    $("#labels").checked = true;
    commit(before);
    draw();
  });
  $("#label").value = map.cells[i].label;
  $("#label").select();
}
function exportDialog() {
  modal("Export PNG",'<label>Image size<select id="resolution"></select></label>'+
    '<label><input type="checkbox" id="exportGrid">Include grid</label>'+
    '<label><input type="checkbox" id="exportLabels">Include map labels</label>'+
    '<p>The full map will be exported. Empty hexes are transparent.</p>',"Export PNG",() => {
    const image = document.createElement("canvas");
    const size = +$("#resolution").value;
    const [w,h] = extent(map);
    image.width = Math.ceil(w*size);
    image.height = Math.ceil(h*size);
    const name = fileName("png");
    render(image.getContext("2d"),image.width,image.height,size,size,ROOT3/2*size,
      $("#exportGrid").checked,$("#exportLabels").checked,false);
    image.toBlob(blob => blob ? download(blob,name) : notify("Export failed. Try a smaller size."));
  });
  const [w,h] = extent(map);
  const max = Math.min(180, Math.floor(Math.sqrt(24000000/(w*h))),Math.floor(8192/Math.max(w,h)));
  for (const size of new Set([Math.round(max/3),Math.round(max*2/3),max])) {
    $("#resolution").add(new Option(Math.ceil(w*size)+" × "+Math.ceil(h*size)+" px",size));
  }
  $("#resolution").selectedIndex = 1;
  $("#exportGrid").checked = $("#gridCheck").checked;
  $("#exportLabels").checked = $("#labels").checked;
}
function helpDialog() {
  const lines = [...tools.map(([,name,key])=>[name,key]), ["Rotate brush","R / Shift+R"],["Pan","Space + drag"],
    ["Erase top layer","Right click"],["Stamp overlays while dragging","Shift + drag"],["Zoom","Wheel / + / −"],
    ["Fit map / reset zoom","1 / 0"],["Grid / library","G / ["],["Undo / redo","Ctrl+Z / Ctrl+Y"],
    ["Open / save map","Ctrl+O / Ctrl+S"]];
  modal("Shortcuts",lines.map(([title,key])=>'<div class="helpLine">'+title+'<kbd>'+key+'</kbd></div>').join(""),"Done");
}
function rotate(step) {
  brush.rot = mod6(brush.rot+step);
  updateBrush();
}
const actions = {
  new:newDialog, rename:renameDialog, close:()=>dialog.close(), help:helpDialog,
  sample:()=>modal("Load example map","<p>This replaces the local map with Alder Vale. Save a copy of your current map first if you want to keep it.</p>","Load example",()=>replaceMap(exampleMap(),true)),
  open:()=>$("#file").click(), save:saveFile, export:exportDialog,
  right:()=>rotate(1), left:()=>rotate(-1), undo:()=>historyStep(past,future), redo:()=>historyStep(future,past),
  sidebar:()=>document.body.classList.toggle("collapsed"), grid:toggleGrid, fit,
  reset:()=>zoom(1/view.scale), plus:()=>zoom(1.25), minus:()=>zoom(.8)
};
function popups(target) {
  for (const [btn,menu] of [["#project","#projectMenu"],["#options","#viewMenu"]]) {
    if ($(btn).contains(target)) $(menu).hidden = !$(menu).hidden;
    else if (!$(menu).contains(target) || target?.closest("[data-action]")) $(menu).hidden = true;
    $(btn).setAttribute("aria-expanded",!$(menu).hidden);
  }
}
function shortcuts(e) {
  if (dialog.open || !ready) return;
  const key = e.key.toLowerCase();
  if (key === "escape") {
    popups(null);
    $("#search").blur();
    return;
  }
  if (e.target.matches("input,select,textarea") || drag) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const action = ctrl ? ({s:"save",o:"open",z:e.shiftKey?"redo":"undo",y:"redo"})[key] :
    ({r:e.shiftKey?"left":"right",g:"grid","1":"fit","0":"reset","+":"plus","=":"plus","-":"minus","?":"help","[":"sidebar"})[key];
  if (action) { e.preventDefault(); actions[action](); return; }
  if (ctrl || e.altKey) return;
  if (key === "/") {
    e.preventDefault();
    document.body.classList.remove("collapsed");
    $("#search").focus();
  }
  if (key === " ") {
    e.preventDefault();
    space = true; cursor(); draw();
  }
  const found = tools.find(([, ,k])=>k.toLowerCase()===key);
  if (found) selectTool(found[0]);
}
async function init() {
  try { map = readMap(JSON.parse(localStorage.getItem(storageKey))); }
  catch { map = exampleMap(); }
  toolbar();
  await loadArt();
  ready = true;
  document.body.classList.toggle("collapsed",small.matches);
  small.onchange = () => document.body.classList.toggle("collapsed",small.matches);
  resetView();
  renderLibrary();
  updateBrush();
  updateMap();
  document.addEventListener("click",e => {
    popups(e.target);
    const action = e.target.closest("[data-action]")?.dataset.action;
    if (action) actions[action]();
  });
  $("#file").onchange = openFile;
  $("#tilesTab").onclick = () => changeTab(false);
  $("#overlaysTab").onclick = () => changeTab(true);
  $("#search").oninput = renderLibrary;
  $("#clearSearch").onclick = () => { $("#search").value = ""; renderLibrary(); $("#search").focus(); };
  $("#viewMenu").onchange = updateView;
  canvas.onpointerdown = start;
  canvas.onpointermove = move;
  canvas.onpointerleave = () => setHover(-1);
  canvas.onlostpointercapture = finish;
  canvas.onpointerup = finish;
  canvas.onpointercancel = finish;
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener("wheel",e => {
    e.preventDefault();
    if (drag) return;
    const [x,y] = localPoint(e);
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode ? 15 : 1),-200,200)*.0016),x,y);
    setHover(hit(x,y));
  },{passive:false});
  window.onkeydown = shortcuts;
  window.onkeyup = e => { if (e.key === " ") { space = false; cursor(); draw(); } };
  window.onblur = e => { space = false; finish(e); cursor(); };
  new ResizeObserver(draw).observe(canvas);
}
init().catch(err => {
  console.error(err);
  $("#toast").textContent = "Couldn’t load the artwork. Open in a current browser with art.js beside index.html.";
  $("#toast").hidden = false;
});

