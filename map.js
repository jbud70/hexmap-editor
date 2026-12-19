// Odd columns are shifted down by half a hex. Directions run clockwise from north.
const ROOT3 = Math.sqrt(3);
const mod6 = n => (n % 6 + 6) % 6;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const center = (x, y) => [1.5 * x, ROOT3 * (y + (x & 1) / 2)];
const extent = map => [1.5 * map.width + .5, ROOT3 * (map.height + .5)];
const inside = (map, x, y) => x >= 0 && y >= 0 && x < map.width && y < map.height;
const indexOfCell = (map, x, y) => inside(map, x, y) ? (y * map.width + x) || 0 : -1;
const coords = (map, i) => [i % map.width, Math.floor(i / map.width)];
function cellAt(map, px, py) {
  // Round to the nearest center in cube coordinates, including near sloping edges.
  const q = px / 1.5, r = py / ROOT3 - q / 2, s = -q - r;
  let x = Math.round(q), y = Math.round(r), z = Math.round(s);
  const dx = Math.abs(q-x), dy = Math.abs(r-y), dz = Math.abs(s-z);
  if (dx > dy && dx > dz) x = -y-z;
  else if (dy > dz) y = -x-z;
  return indexOfCell(map, x, y + Math.floor(x / 2));
}
function neighbor(map, i, dir) {
  const [x, y] = coords(map, i);
  const odd = x & 1;
  return indexOfCell(map, x + [0,1,1,0,-1,-1][dir], y + [-1, odd-1, odd, 1, odd, odd-1][dir]);
}
function direction(map, from, to) {
  for (let d = 0; d < 6; d++) if (neighbor(map, from, d) === to) return d;
  return -1;
}
const tile = (id, rot = 0) => ({ id, rot: mod6(rot) });
const family = id => id.split("/").pop().split("-")[0];
// Index both directions of every connection using the asset metadata.
const connections = new Map();
for (const [id, edges] of Object.entries(ports)) {
  if (!id.startsWith("overlays/")) continue;
  for (let rot = 0; rot < 6; rot++) {
    const [a,b] = edges.map(d => mod6(d + rot));
    const key = family(id) + ":";
    connections.set(key + a + (b ?? ""), tile(id,rot));
    if (b !== undefined) connections.set(key + b + a, tile(id,rot));
  }
}
function connection(kind, a, b) {
  const key = kind + ":" + a;
  const match = b == null || a === b
    ? connections.get(key) || connections.get(key + mod6(a + 3))
    : connections.get(key + b);
  return {...match};
}
const priority = ["ridge","forest","river","stream","trail","rail","road"];
function addOverlay(cell, part) {
  const kind = family(part.id);
  if (!cell.base) cell.base = tile("clear");
  cell.overlays = cell.overlays.filter(p => family(p.id) !== kind);
  cell.overlays.push(part);
  cell.overlays.sort((a,b) => priority.indexOf(family(a.id)) - priority.indexOf(family(b.id)));
}
function newMap(name, width, height, filled) {
  return { version: 1, name, width, height, cells: Array.from({length: width*height},
    () => ({base: filled ? tile("clear") : null, overlays: [], label: ""})) };
}
function readMap(data) {
  const validSide = n => Number.isInteger(n) && n >= 2 && n <= 80;
  const validText = s => typeof s === "string" && s.length <= 60;
  const validPart = (p, overlay) => p && typeof p.id === "string" && Object.hasOwn(ports, p.id)
    && p.id.startsWith("overlays/") === overlay && Number.isInteger(p.rot) && p.rot >= 0 && p.rot < 6;
  if (data?.version !== 1 || !validSide(data.width) || !validSide(data.height) ||
      !validText(data.name) || !data.name.trim() || !Array.isArray(data.cells) ||
      data.cells.length !== data.width*data.height) throw Error("Invalid map");
  const map = newMap(data.name, data.width, data.height, false);
  data.cells.forEach((c,i) => {
    if (!c || (c.base !== null && !validPart(c.base, false)) || !validText(c.label) ||
        !Array.isArray(c.overlays) || c.overlays.length > priority.length ||
        !c.overlays.every(p => validPart(p, true))) throw Error("Invalid cell");
    map.cells[i].base = c.base && tile(c.base.id, c.base.rot);
    map.cells[i].label = c.label;
    for (const p of c.overlays) addOverlay(map.cells[i], tile(p.id,p.rot));
  });
  return map;
}

function exampleMap() {
  const map = newMap("Alder Vale", 21, 15, true);
  // Local coordinates around the bridge, in columns and half rows.
  const at = (x,y) => indexOfCell(map, x+10, Math.floor(y/2)+7);
  function place(x,y,id,rot=0,label="") {
    const c = map.cells[at(x,y)];
    c.base = tile(id,rot);
    c.label = label;
  }
  let seed = 305;
  function random(n) {
    seed = seed * 16807 % 2147483647;
    return Math.floor(seed / 2147483647 * n);
  }
  const ground = ["fields","clear","clear","woodland","mixed","hill","fields","clear","mixed"];
  for (const cell of map.cells) cell.base = tile(ground[random(ground.length)],random(6));
  for (const [y,row] of [
    [-6, "wmhffmch"], [-5, "chfcfmww"], [-4, "cfmmccfh"], [-3, "fcwccmcf"],
    [-2, "cmchcffm"], [-1, "fhccffcw"], [0, "wwffcfmc"], [1, "fmffcccf"],
    [2, "mfccmfcw"], [3, "cwmffchm"], [4, "hchccwcm"], [5, "fchcmfcw"], [6, "fmcwcfch"]
  ]) {
    [...row].forEach((key,i) => place(-8 + (y&1) + 2*i,y,
      ({m:"mixed", c:"clear", h:"hill", w:"woodland", f:"fields"})[key],random(6)));
  }
  function route(kind, points, start, end) {
    const ids = points.map(([x,y]) => at(x,y));
    ids.forEach((id,i) => {
      let a = i ? direction(map,id,ids[i-1]) : start;
      let b = i+1 < ids.length ? direction(map,id,ids[i+1]) : end;
      const cell = map.cells[id];
      if (kind === "forest" || kind === "ridge") cell.base = tile("clear",random(6));
      addOverlay(cell,connection(kind,a ?? b,a == null ? null : b));
    });
  }
  route("ridge",[[-8,-4],[-7,-3],[-6,-4],[-5,-5],[-4,-6],[-3,-7],[-2,-8]]);
  route("forest",[[-7,1],[-6,0],[-5,-1],[-5,-3],[-4,-4],[-3,-3],[-2,-4],[-2,-6],[-1,-7]]);
  route("forest",[[-4,0],[-3,-1],[-2,0]]);
  route("ridge",[[-8,6],[-7,5],[-6,4],[-5,5],[-4,4],[-3,5],[-2,6],[-2,8]]);
  route("ridge",[[2,2],[3,3],[4,2],[4,0],[5,-1],[6,0],[7,1],[8,0]]);
  route("forest",[[2,-4],[3,-5],[4,-4],[5,-3],[6,-4],[6,-6],[7,-7]]);
  route("forest",[[1,7],[2,6],[2,4],[3,5],[4,4],[5,3],[6,4],[7,5]]);
  route("forest",[[-9,9],[-8,8],[-7,9],[-6,8],[-5,9],[-4,10]]);
  route("ridge",[[0,10],[1,9],[2,10],[3,11],[4,10],[5,9],[6,10]]);
  route("ridge",[[2,-10],[3,-9],[4,-8],[5,-9],[6,-10],[7,-9],[8,-8]]);
  route("river",[[0,-14],[0,-12],[-1,-11],[-1,-9],[0,-8],[1,-7],[1,-5],[0,-4],
    [-1,-3],[-1,-1],[0,0],[1,1],[1,3],[0,4],[-1,5],[-1,7],[0,8],[0,10],[-1,11],[-2,12],[-2,14]],0,3);
  route("road",Array.from([-2,-1,0,-1,0,1,2,3,2,1,0,-1,-2,-1,0,-1,-2,-3,-2,-1,0],(y,i)=>[i-10,y]),5,2);
  route("rail",Array.from([8,7,6,5,4,3,2,1,0,1,2,3,2,1,2,3,2,1,0,1,2],(y,i)=>[i-10,y+6]),4,2);
  for (const [x,y,rot,name] of [[0,0,2,""],[-2,2,2,"Millbrook"],[3,-1,0,"Eastford"]]) {
    place(x,y,name ? "settlement" : "bridge",rot,name);
    map.cells[at(x,y)].overlays = [];
  }
  place(-4,-2,"woodland",2);
  place(-2,-2,"hill",0);
  place(1,-3,"woodland",1);
  place(3,1,"hill",0);
  place(0,2,"mixed",2);
  place(-1,-1,"mixed",0);
  place(0,-4,"fields",3);
  place(2,0,"fields",0);
  place(0,-2,"clear");
  place(-3,1,"mixed",0);
  return map;
}
