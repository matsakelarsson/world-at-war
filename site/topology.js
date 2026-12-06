// Splits the base map topology in two, so that a first visit downloads only
// the part it needs to draw the curated core (Europe, North Africa, the Near
// East): the rest of the world follows right after the first render.
//
//   first: a TopoJSON topology with the core atoms, and the world land, lakes
//          and rivers that lie near them (but not the water `isFarWater`
//          picks: the finer water, drawn only when zoomed in). The other atoms are kept as
//          placeholders ({type: null, properties: {id}}), so atom indices are
//          the same as in the full topology.
//   far:   { arcs, atoms: [[index, {type, arcs}], …], world, lakes, rivers }:
//          the arcs only the rest of the world uses, numbered after the
//          first file's arcs, and the geometries that go with them.
//
// The site appends `far` to `first` with joinTopology and gets
// back the full topology, arc for arc.

/**
 * isFar(atom id) -> true for atoms that go to the second file;
 * isFarWater(lake or river geometry) -> true for water that does, wherever it lies.
 */
export function splitTopology(topo, isFar, isFarWater = () => false) {
  const { scale: [kx, ky], translate: [tx, ty] } = topo.transform;
  const box = topo.arcs.map((arc) => {
    let x = 0, y = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [dx, dy] of arc) {
      x += dx; y += dy;
      const lon = x * kx + tx, lat = y * ky + ty;
      if (lon < x0) x0 = lon; if (lon > x1) x1 = lon; if (lat < y0) y0 = lat; if (lat > y1) y1 = lat;
    }
    return [x0, y0, x1, y1];
  });
  const arcsOf = (g) => {
    const out = [];
    const walk = (a) => (typeof a === 'number' ? out.push(a < 0 ? ~a : a) : a.forEach(walk));
    walk(g.arcs || []);
    return out;
  };
  const near = new Uint8Array(topo.arcs.length);
  const nearBox = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (b) => { nearBox[0] = Math.min(nearBox[0], b[0]); nearBox[1] = Math.min(nearBox[1], b[1]); nearBox[2] = Math.max(nearBox[2], b[2]); nearBox[3] = Math.max(nearBox[3], b[3]); };
  const atoms = topo.objects.atoms.geometries;
  const farAtom = atoms.map((g) => isFar(g.properties.id));
  atoms.forEach((g, i) => { if (!farAtom[i]) for (const a of arcsOf(g)) { near[a] = 1; grow(box[a]); } });
  // Land, lakes and rivers go with the first file when they reach into the
  // box of the core atoms (water only when not isFarWater).
  const overlapsCore = (g) => arcsOf(g).some((a) => box[a][0] <= nearBox[2] && box[a][2] >= nearBox[0] && box[a][1] <= nearBox[3] && box[a][3] >= nearBox[1]);
  const others = {};
  for (const k of ['world', 'lakes', 'rivers']) {
    others[k] = topo.objects[k].geometries.map((g) => ({ g, near: overlapsCore(g) && (k === 'world' || !isFarWater(g)) }));
    for (const { g, near: n } of others[k]) if (n) for (const a of arcsOf(g)) near[a] = 1;
  }

  const map = new Int32Array(topo.arcs.length);
  const firstArcs = [], farArcs = [];
  topo.arcs.forEach((arc, i) => { if (near[i]) { map[i] = firstArcs.length; firstArcs.push(arc); } });
  topo.arcs.forEach((arc, i) => { if (!near[i]) { map[i] = firstArcs.length + farArcs.length; farArcs.push(arc); } });
  const remapArcs = (a) => (typeof a === 'number' ? (a < 0 ? ~map[~a] : map[a]) : a.map(remapArcs));
  const remap = (g) => ({ ...g, ...(g.arcs ? { arcs: remapArcs(g.arcs) } : {}) });
  const bare = (g) => { const { type, arcs } = remap(g); return { type, arcs }; };

  const collection = (geometries) => ({ type: 'GeometryCollection', geometries });
  const first = {
    ...topo,
    arcs: firstArcs,
    objects: {
      atoms: collection(atoms.map((g, i) => (farAtom[i] ? { type: null, properties: { id: g.properties.id } } : remap(g)))),
      ...Object.fromEntries(Object.entries(others).map(([k, list]) => [k, collection(list.filter((o) => o.near).map((o) => remap(o.g)))])),
    },
  };
  const far = {
    arcs: farArcs,
    atoms: atoms.flatMap((g, i) => (farAtom[i] ? [[i, bare(g)]] : [])),
    ...Object.fromEntries(Object.entries(others).map(([k, list]) => [k, list.filter((o) => !o.near).map((o) => remap(o.g))])),
  };
  return { first, far };
}

/** The inverse, as the site does it: append `far` to `first` (changes `first`). */
export function joinTopology(first, far) {
  for (const arc of far.arcs) first.arcs.push(arc);
  const atoms = first.objects.atoms.geometries;
  for (const [i, g] of far.atoms) Object.assign(atoms[i], g);
  for (const k of ['world', 'lakes', 'rivers']) for (const g of far[k]) first.objects[k].geometries.push(g);
  return first;
}
