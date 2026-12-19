// Run with node test.cjs. Exercise the same classic scripts used by index.html.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const meta = require("./assets/metadata.json");
const source = ["art.js","map.js"].map(f=>fs.readFileSync(f,"utf8")).join("\n");
const api = vm.runInNewContext(source + `
  ({ports, exampleMap, newMap, readMap, coords, center, cellAt, neighbor, connection, mod6})
`);
const {ports, exampleMap, newMap, readMap, coords, center, cellAt, neighbor, connection, mod6} = api;
const dirs = Object.keys(meta.edge_ports);
const map = exampleMap();
assert.equal(JSON.stringify(readMap(map)), JSON.stringify(map));
assert.throws(()=>readMap({...map,width:81}));
assert.throws(()=>readMap({...map,cells:[]}));
const invalid = newMap("Invalid",3,4,true);
invalid.cells[0].base.id = "no-such-tile";
assert.throws(()=>readMap(invalid));

for (let i = 0; i < map.cells.length; i++) {
  const [x,y] = center(...coords(map,i));
  assert.equal(cellAt(map,x,y), i);
  for (let d=0;d<6;d++) {
    const j = neighbor(map,i,d);
    const [dx,dy] = meta.edge_ports[dirs[d]].position.map(v=>v/meta.radius);
    assert.equal(cellAt(map,x+.99*dx,y+.99*dy),i);
    assert.equal(cellAt(map,x+1.01*dx,y+1.01*dy),j);
    if (j !== -1) assert.equal(neighbor(map,j,mod6(d+3)),i);
  }
}
const types = [...meta.overlays.terrain, ...meta.overlays.transport_and_water];
for (const kind of types) {
  for (let a=0;a<6;a++) {
    for (let b=0;b<6;b++) {
      if (a===b) continue;
      const p = connection(kind,a,b);
      const ends = Array.from(ports[p.id],d=>mod6(d+p.rot));
      assert.deepEqual(ends.sort(),[a,b].sort());
    }
  }
}
// On the sample map each internal feature must continue on the opposite edge.
function edges(cell) {
  const result = [];
  const base = meta.tiles.find(t=>t.id===cell.base.id);
  for (const f of base.features) {
    for (const d of f.edges) result.push([f.type,mod6(dirs.indexOf(d)+cell.base.rot)]);
  }
  for (const p of cell.overlays) {
    const kind = p.id.split("/")[1].split("-")[0];
    for (const d of ports[p.id]) result.push([kind,mod6(d+p.rot)]);
  }
  return result;
}
map.cells.forEach((cell,i)=>{
  for (const [kind,d] of edges(cell)) {
    const j = neighbor(map,i,d);
    if (j < 0) continue;
    assert.ok(edges(map.cells[j]).some(([k,e])=>k===kind && e===mod6(d+3)),
      kind + " from " + coords(map,i) + " to " + coords(map,j));
  }
});
console.log("Passed map format, hex hit testing, overlay rotations and sample connections.");
