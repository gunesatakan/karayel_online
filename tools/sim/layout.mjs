/**
 * Harita geometrisi ve yerlesim plani (botun "gozu"), us duzeni.
 *
 * Bot odanin durumunu okuyor ama hicbir kurali kendisi uygulamiyor:
 * yerlestirme gecerliligini odanin `canPlaceTower`ina soruyor; sonucu odanin
 * kendi isleyicisi veriyor. Burada yalnizca botun nereye ne koymak istedigi
 * hesaplaniyor.
 *
 * Us duzeni (docs/us-duzeni.md): takimin tek nexusu sol alt kosede; dusmanlar
 * dalganin acik kenarlarindan (`team.edges`: ust, 8. dalgadan sonra sag da)
 * dogup nexusa yuruyor, icine giren sizinti.
 *
 * Plan (halka):
 * - nexusun cevresinde `getRingRadius` kare uzakta, haritanin iki kenarina
 *   dayanan L bicimli bir duvar: ust yuz ve sag yuz;
 * - acik kenara bakan yuzde, halkanin sag ust kosesinde 2 parcalik bir kapi
 *   (`getGateIndices`). Kapi nexusa en uzak noktada: iceri giren dusman
 *   butun ic alani kulelerin menzilinde capraz geciyor. Sag kenar acilinca
 *   (`team.newEdges`) o yuzun kapisi da aciliyor (duvar satiliyor);
 * - iki yuzun kapi yolu (kapinin agzindan usse, dusmanin kendi kuraliyla
 *   yurutulmus; kapilar sonradan aciliyor) ve us bos kaliyor;
 * - dusmanin yolu tahmin edilmiyor, yurutuluyor: her acik kenar karesinden
 *   surunun ogrenilmis yoluyla (odanin gorusle gezinme alani, `walkGoalField`,
 *   capraz adim dahil), planlanan halka ve mevcut yapilarla. Gorusle
 *   gezinmede ilk dusmanlar kesfediyor, surunun cogu bilinen haritada en
 *   kisa yoldan gidiyor; bot o yolu bekliyor (odanin ana kapi uyarisi da
 *   ayni). Ucanlar dogduklari yerden ussun ortasina duz ucuyor;
 * - savas kuleleri halkanin icinde, yurunen karelere menzilden bakan
 *   yuvalara (ic yer dolarsa halkanin hemen disinda yurunmeyen kareler);
 * - kaynak binalari halkanin icinde, acik kapilarin yolundan uzak; halkanin
 *   icindeki kaynak dugumleri guvenli (`getNodeSafety`).
 *
 * Duvarsiz planda (`walls: false`) halka yok: kuleler dusmanin yurudugu
 * kareleri kapsayacak sekilde ussun cevresine yayiliyor.
 */
import { shared } from "./match.mjs";

const {
  getMapGridSize,
  getMapOrigin,
  gridToWorld,
  worldToGrid,
  WALL_TOWER_ID,
  BASE_SIZE_CELLS,
  getBaseRect,
  getBaseCells,
  getCellDistanceToRect,
  getEdgeLength,
  getEdgeCell,
  getWaveEdges,
  getNewWaveEdges,
  computeGoalField,
  walkGoalField
} = shared;

/** Halkanin yuzleri, harita kenarlariyla ayni numara: 0 ust, 1 sag. Sol ve alt haritanin kenari. */
const SIDES = [0, 1];

export function getGeometry(room) {
  const map = room.activeMap;
  const size = getMapGridSize(map);
  const origin = getMapOrigin(map);
  return {
    cols: map.cols,
    rows: map.rows,
    size,
    origin,
    bounds: { left: origin.x, top: origin.y, right: origin.x + map.cols * size, bottom: origin.y + map.rows * size },
    cellCenter: (col, row) => gridToWorld(col, row, map),
    /** Satir `row-1` ile `row` arasindaki yatay kenarin ortasi. */
    hEdge: (col, row) => ({ x: origin.x + (col + 0.5) * size, y: origin.y + row * size }),
    /** Sutun `col-1` ile `col` arasindaki dikey kenarin ortasi. */
    vEdge: (col, row) => ({ x: origin.x + col * size, y: origin.y + (row + 0.5) * size }),
    toCell: (x, y) => worldToGrid(x, y, map)
  };
}

/** Kenar parcasinin dunya noktasi (duvarin birakildigi yer). */
export function edgePoint(geometry, edge) {
  return edge.orientation === "vertical" ? geometry.vEdge(edge.col, edge.row) : geometry.hEdge(edge.col, edge.row);
}

export function getZoneSet(room) {
  const zones = room.buildZones;
  const set = new Set();
  if (zones && zones.cols === room.activeMap.cols) for (const index of zones.cells) set.add(index);
  return set;
}

/** Kaynak dugumlerinin kareleri: kara dusmani ustunden gecemiyor, kirilamiyor. */
export function getNodeSet(room) {
  const cols = room.activeMap.cols;
  const set = new Set();
  for (const cell of Object.values(room.resourceLayout?.cells ?? {})) set.add(cell.row * cols + cell.col);
  return set;
}

/** Snapshot'taki `bases` (`BaseSnapshot[]`): istemcinin gordugu us kayitlari. */
export function readBases(room) {
  return room.getBasesWire?.() ?? [];
}

/**
 * Snapshot'taki `team.edges` ve `team.newEdges`: kurulumda siradaki,
 * dalgada suregiden dalganin acik kenarlari; yeni acilanlar.
 */
export function readEdges(room) {
  const edges = room.getCurrentWaveEdges?.() ?? getWaveEdges(room.wave);
  return { edges: [...edges], newEdges: getNewWaveEdges(room.wave) };
}

/** Yapilarin kapladigi kareler ve kapattigi kenarlar (yikik yapi engel degil). */
export function getBlockers(room) {
  const geometry = getGeometry(room);
  const cells = new Set();
  const edges = new Set();
  for (const tower of room.towers.values()) {
    if (tower.hp <= 0) continue;
    if (tower.definition.engine?.placement?.requiresEdge) {
      for (const segment of room.getAbartiEdgeSegments(tower.x, tower.y, tower.orientation, room.getEdgeLength(tower.definition.id))) {
        edges.add(edgeKey(segment.orientation, segment.col, segment.row));
      }
      continue;
    }
    for (const cell of room.getTowerFootprintCells(tower.x, tower.y, tower.definition.id, tower.orientation)) {
      cells.add(cell.row * geometry.cols + cell.col);
    }
  }
  return { cells, edges };
}

export const edgeKey = (orientation, col, row) => `${orientation[0]}:${col}:${row}`;

/** Halkanin nexustan uzakligi (kare): 1x arenada (16 sutun) 5, ici 7x7; 2x arenada 7. */
export function getRingRadius(cols) {
  return Math.max(3, Math.min(7, Math.round(cols * 0.3)));
}

/** Halkanin cevreledigi kareler (us dahil). */
export function getRingRect(base, radius) {
  return {
    colMin: base.col,
    colMax: base.col + BASE_SIZE_CELLS - 1 + radius,
    rowMin: base.row - radius,
    rowMax: base.row + BASE_SIZE_CELLS - 1
  };
}

const insideRect = (rect, col, row) => col >= rect.colMin && col <= rect.colMax && row >= rect.rowMin && row <= rect.rowMax;

/** Karenin dikdortgene Chebyshev uzakligi (icinde 0). */
function chebyshevToRect(rect, col, row) {
  const dx = col < rect.colMin ? rect.colMin - col : col > rect.colMax ? col - rect.colMax : 0;
  const dy = row < rect.rowMin ? rect.rowMin - row : row > rect.rowMax ? row - rect.rowMax : 0;
  return Math.max(dx, dy);
}

/** Halkanin duvar parcalari, yuz yuz; `index` ust yuzde soldan saga, sag yuzde yukaridan asagi. */
export function getRingSegments(base, radius) {
  const ring = getRingRect(base, radius);
  const segments = [];
  for (let col = ring.colMin; col <= ring.colMax; col += 1) segments.push({ orientation: "horizontal", col, row: ring.rowMin, side: 0, index: col - ring.colMin });
  for (let row = ring.rowMin; row <= ring.rowMax; row += 1) segments.push({ orientation: "vertical", col: ring.colMax + 1, row, side: 1, index: row - ring.rowMin });
  return segments;
}

/** Kapili yuzler: acik kenarlara bakanlar. */
export function getGateSides(edges) {
  return new Set(edges);
}

/**
 * Yuzun kapi parcalari (yuz boyunca sira, 2 parca).
 *
 * - "corner": halkanin sag ust kosesinde, nexusa en uzak nokta;
 * - "facing": nexusun hizasinda (dusman dogrudan girer; karsilastirma icin).
 */
export function getGateIndices(radius, gates, side) {
  const last = BASE_SIZE_CELLS + radius - 1;
  const near = gates === "corner" ? side === 1 : side === 0;
  return near ? [0, 1] : [last - 1, last];
}

/** Kapinin agzi: kapi parcasinin halka disindaki karesi. */
function getGateMouth(ring, segment) {
  if (segment.side === 0) return { col: segment.col, row: ring.rowMin - 1 };
  if (segment.side === 1) return { col: ring.colMax + 1, row: segment.row };
  throw new Error(`yuz ${segment.side}`);
}

/**
 * Yurunebilirlik: harita ici, dugum ve yapi karesi degil, aradaki kenarda
 * duvar yok (odanin `isStructurePassable`i). Capraz adim kose kesmiyor
 * (`isEnemyDiagonalOpen`).
 */
function createWalkability(cols, rows, blockedCells, blockedEdges) {
  const isOpen = (from, col, row) => {
    if (col < 0 || col >= cols || row < 0 || row >= rows) return false;
    if (blockedCells.has(row * cols + col)) return false;
    if (col === from.col) return !blockedEdges.has(edgeKey("horizontal", col, Math.max(row, from.row)));
    return !blockedEdges.has(edgeKey("vertical", Math.max(col, from.col), row));
  };
  const isDiagonalOpen = (from, col, row) => isOpen(from, col, from.row) && isOpen(from, from.col, row)
    && isOpen({ col, row: from.row }, col, row) && isOpen({ col: from.col, row }, col, row);
  return { isOpen, isDiagonalOpen };
}

/**
 * Her seyi bilen yol alani (odanin `findBaseModeMainGateCell`iyla ayni):
 * yurunebilirlik `createWalkability`den, capraz adim kose kesmeden.
 */
function createFieldGraph(cols, rows, walkability) {
  return {
    cols,
    rows,
    diagonals: true,
    passCost: (fromCol, fromRow, toCol, toRow) => (walkability.isOpen({ col: fromCol, row: fromRow }, toCol, toRow) ? 0 : Number.POSITIVE_INFINITY)
  };
}

/**
 * Usse bir yuruyus, surunun ogrenilmis yoluyla: hedef usse varinca `true`;
 * yol yoksa (kirmak zorunda kalirdi) `false`. Ugranan her kare (baslangic
 * dahil, hedef haric) `visit`e.
 */
function walkToBase(start, graph, field, limit, visit) {
  return walkGoalField(graph, field, start, { limit, visit });
}

/**
 * Kapi yollari: her yuz icin, o yuzun kapisinin agzindan usse (halka yalniz
 * o kapidan acik, yapisiz, dugumler engel), iki elle. Bu kareler bos
 * tutuluyor: kapi henuz acik degilse de (kenar sonra aciliyor). Donus: yuz
 * -> kare indeksleri (agiz dahil, harita icindekiler).
 */
function getGateLanes(geometry, nodes, base, radius, gates) {
  const { cols, rows } = geometry;
  const ring = getRingRect(base, radius);
  const segments = getRingSegments(base, radius);
  const goalCells = getBaseCells(base);
  const lanes = new Map();
  for (const side of SIDES) {
    const indices = getGateIndices(radius, gates, side);
    const gate = segments.filter((segment) => segment.side === side && indices.includes(segment.index));
    const blockedEdges = new Set(segments.filter((segment) => !gate.includes(segment)).map((segment) => edgeKey(segment.orientation, segment.col, segment.row)));
    const walkability = createWalkability(cols, rows, nodes, blockedEdges);
    const graph = createFieldGraph(cols, rows, walkability);
    const field = computeGoalField(graph, goalCells);
    const lane = new Set();
    const inMap = (cell) => cell.col >= 0 && cell.row >= 0 && cell.col < cols && cell.row < rows;
    for (const segment of gate) {
      const mouth = getGateMouth(ring, segment);
      if (!inMap(mouth)) continue;
      lane.add(mouth.row * cols + mouth.col);
      if (nodes.has(mouth.row * cols + mouth.col)) continue;
      walkToBase(mouth, graph, field, cols * rows, (cell) => {
        if (insideRect(ring, cell.col, cell.row)) lane.add(cell.row * cols + cell.col);
      });
    }
    lanes.set(side, lane);
  }
  return lanes;
}

/**
 * Dusmanin yuruyusu (odanin `findBaseModeMainGateCell`iyla ayni yol): her
 * acik kenar karesinden, iki elle, o kareye en yakin usse. Kareler yapi,
 * dugum ve kenar yapilariyla (duvar) kapali; capraz adim kose kesmiyor.
 * Cikmaz sokak ve kalkan hafizasi yok (anlik durum).
 *
 * `extraEdges`: kurulmamis ama planlanan duvarlar; `openEdges`: duran ama
 * kaldirilacak duvarlar (acilacak kapi). Donus: kare -> agirlik (her
 * yuruyus ugradigi kareye 1/yuruyus sayisi; toplam ortalama yol boyu) ve
 * kirmadan varamayan yuruyus sayisi.
 */
export function simulateWalks(room, { bases, edges, blockers = getBlockers(room), extraEdges = [], openEdges = [] }) {
  const { cols, rows } = room.activeMap;
  const nodes = getNodeSet(room);
  const blockedEdges = new Set(blockers.edges);
  for (const edge of extraEdges) blockedEdges.add(edgeKey(edge.orientation, edge.col, edge.row));
  for (const edge of openEdges) blockedEdges.delete(edgeKey(edge.orientation, edge.col, edge.row));
  const blockedCells = new Set([...nodes, ...blockers.cells]);
  const walkability = createWalkability(cols, rows, blockedCells, blockedEdges);
  const graph = createFieldGraph(cols, rows, walkability);
  const goals = bases.map((base) => ({ rect: getBaseRect(base), cells: getBaseCells(base), field: undefined }));
  const weights = new Map();
  const starts = [];
  for (const edge of edges) {
    const length = getEdgeLength(edge, cols, rows);
    for (let index = 0; index < length; index += 1) {
      const cell = getEdgeCell(edge, index, cols, rows);
      const key = cell.row * cols + cell.col;
      if (!nodes.has(key) && !blockers.cells.has(key)) starts.push(cell);
    }
  }
  if (goals.length === 0 || starts.length === 0) return { weights, walks: 0, sealed: 0, starts };
  const visits = [];
  let sealed = 0;
  for (const start of starts) {
    let target = goals[0];
    for (const candidate of goals) {
      if (getCellDistanceToRect(candidate.rect, start.col, start.row) < getCellDistanceToRect(target.rect, start.col, start.row)) target = candidate;
    }
    target.field ??= computeGoalField(graph, target.cells);
    if (!walkToBase(start, graph, target.field, cols * rows, (cell) => visits.push(cell.row * cols + cell.col))) sealed += 1;
  }
  const walks = starts.length;
  for (const key of visits) weights.set(key, (weights.get(key) ?? 0) + 1 / walks);
  return { weights, walks, sealed, starts };
}

/** Ucanlar dogduklari kareden en yakin ussun ortasina duz ucuyor (yapilari yok sayip). */
function simulateFlights(geometry, bases, starts) {
  const weights = new Map();
  if (bases.length === 0 || starts.length === 0) return weights;
  const { cols, size, origin } = geometry;
  for (const start of starts) {
    let target = bases[0];
    for (const base of bases) {
      if (getCellDistanceToRect(getBaseRect(base), start.col, start.row) < getCellDistanceToRect(getBaseRect(target), start.col, start.row)) target = base;
    }
    const from = geometry.cellCenter(start.col, start.row);
    const to = { x: origin.x + (target.col + BASE_SIZE_CELLS / 2) * size, y: origin.y + (target.row + BASE_SIZE_CELLS / 2) * size };
    const samples = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (size / 2)));
    for (let step = 0; step <= samples; step += 1) {
      const t = step / samples;
      const cell = geometry.toCell(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
      const key = cell.row * cols + cell.col;
      weights.set(key, (weights.get(key) ?? 0) + 0.5 / starts.length);
    }
  }
  return weights;
}

/**
 * Kara yolu var mi: dalganin acik kenarlarindaki her dogum karesinden ayakta
 * bir usse (dort komsu; yapilar, kaynak dugumleri ve kenar yapilari engel).
 * Halka kapanmasin, kule yuvasi kapiyi tikamasin diye her yerlestirmeden
 * once soruluyor; kapali halkada dusman yolu kirarak acar (oyunun kurali),
 * bot bunu istemiyor. Us yokken (eski harita) ust satirdan alt satira.
 */
export function isMapRoutable(room, blockers = getBlockers(room), extraCells = [], extraEdges = []) {
  const { cols, rows } = room.activeMap;
  const nodes = getNodeSet(room);
  const blockedCells = new Set(blockers.cells);
  for (const cell of extraCells) blockedCells.add(cell.row * cols + cell.col);
  const blockedEdges = new Set(blockers.edges);
  for (const edge of extraEdges) blockedEdges.add(edgeKey(edge.orientation, edge.col, edge.row));
  const free = (col, row) => col >= 0 && col < cols && row >= 0 && row < rows && !blockedCells.has(row * cols + col) && !nodes.has(row * cols + col);
  const passable = (fromCol, fromRow, col, row) => {
    if (!free(col, row)) return false;
    if (col === fromCol) return !blockedEdges.has(edgeKey("horizontal", col, Math.max(row, fromRow)));
    return !blockedEdges.has(edgeKey("vertical", Math.max(col, fromCol), row));
  };
  const bases = readBases(room).filter((base) => !base.destroyed);
  const seeds = [];
  const starts = [];
  if (bases.length > 0) {
    for (const base of bases) for (const cell of getBaseCells(base)) if (free(cell.col, cell.row)) seeds.push(cell);
    for (const edge of readEdges(room).edges) {
      for (let index = 0; index < getEdgeLength(edge, cols, rows); index += 1) {
        const cell = getEdgeCell(edge, index, cols, rows);
        if (free(cell.col, cell.row)) starts.push(cell);
      }
    }
  } else {
    for (let col = 0; col < cols; col += 1) {
      if (free(col, rows - 1)) seeds.push({ col, row: rows - 1 });
      if (free(col, 0)) starts.push({ col, row: 0 });
    }
  }
  const seen = new Uint8Array(cols * rows);
  const queue = [];
  for (const cell of seeds) {
    const index = cell.row * cols + cell.col;
    if (seen[index]) continue;
    seen[index] = 1;
    queue.push(index);
  }
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const col = index % cols;
    const row = Math.floor(index / cols);
    for (const [dc, dr] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      const nextCol = col + dc;
      const nextRow = row + dr;
      if (!passable(col, row, nextCol, nextRow)) continue;
      const next = nextRow * cols + nextCol;
      if (seen[next]) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return starts.length > 0 && starts.every((cell) => seen[cell.row * cols + cell.col]);
}

/**
 * Halka plani. Zarsiz: ayni oda (us, kenarlar, yasak bolgeler, dugumler,
 * yapilar) -> ayni plan.
 *
 * @param {object} room
 * @param {object} options
 *   base: botun ussu (`BaseSnapshot`); zorunlu
 *   edges: acik kenarlar (`team.edges`)
 *   walls: halka kurulsun mu (false: duvarsiz yayilma)
 *   gates: kapinin yeri (`getGateIndices`): "corner" (varsayilan), "facing"
 *   spacing: "isolated" | "trio" | "cluster" (bilgi; kurala bot uyuyor)
 *   reach: hucre cinsinden etkili menzil (yuva puani icin)
 */
export function planLayout(room, { base, edges = readEdges(room).edges, walls = true, gates = "corner", spacing = "isolated", reach = 2.4 } = {}) {
  if (!base) throw new Error("planLayout: us yok");
  const geometry = getGeometry(room);
  const { cols, rows } = geometry;
  const zones = getZoneSet(room);
  const nodes = getNodeSet(room);
  const radius = getRingRadius(cols, rows);
  const ring = walls ? getRingRect(base, radius) : undefined;
  const blockers = getBlockers(room);
  const bases = readBases(room).filter((entry) => !entry.destroyed);
  const facing = new Set(edges);
  const gateSides = walls ? getGateSides(edges) : new Set();
  const baseCells = new Set(getBaseCells(base).map((cell) => cell.row * cols + cell.col));

  // Halka. Kurulamayan parca (yasak bolgeye degen kenar) delik: yuruyus onu
  // da goruyor.
  const segments = walls ? getRingSegments(base, radius).map((segment) => {
    const built = blockers.edges.has(edgeKey(segment.orientation, segment.col, segment.row));
    const point = edgePoint(geometry, segment);
    return {
      ...segment,
      open: gateSides.has(segment.side) && getGateIndices(radius, gates, segment.side).includes(segment.index),
      buildable: built || room.canPlaceTower(point.x, point.y, WALL_TOWER_ID, segment.orientation)
    };
  }) : [];
  const wallEdges = segments.filter((segment) => !segment.open);
  const gateEdges = segments.filter((segment) => segment.open);
  // Kurulus sirasi: acik kenara bakan yuz, sonra ona komsu yuzler, en son
  // arka yuz; yuzun icinde ortadan uclara (dusman yuze ussun hizasinda carpiyor).
  const sidePriority = (side) => (facing.has(side) ? 0 : 1);
  const middle = (BASE_SIZE_CELLS + radius - 1) / 2;
  wallEdges.sort((a, b) => sidePriority(a.side) - sidePriority(b.side) || Math.abs(a.index - middle) - Math.abs(b.index - middle) || a.side - b.side || a.index - b.index);

  // Bos kalacak kareler: nexus ve iki yuzun kapi yolu (agiz dahil; kapisi
  // henuz acik olmayan yuzun de).
  const reserved = new Set(baseCells);
  const openLanes = new Set();
  if (walls) {
    for (const [side, lane] of getGateLanes(geometry, nodes, base, radius, gates)) {
      for (const index of lane) {
        reserved.add(index);
        if (gateSides.has(side)) openLanes.add(index);
      }
    }
  }

  const walk = simulateWalks(room, {
    bases,
    edges,
    blockers,
    extraEdges: wallEdges.filter((segment) => segment.buildable),
    openEdges: gateEdges
  });
  const pathWeights = walk.weights;
  const airWeights = simulateFlights(geometry, bases, walk.starts);
  const walked = (index) => (pathWeights.get(index) ?? 0) > 0;

  const within = (weights, col, row) => {
    let sum = 0;
    for (const [key, weight] of weights) {
      const distance = Math.hypot(key % cols - col, Math.floor(key / cols) - row);
      if (distance <= reach) sum += weight * (1 + (reach - distance) * 0.15);
    }
    return sum;
  };
  const isFree = (col, row) => {
    const index = row * cols + col;
    return !reserved.has(index) && !zones.has(index) && !nodes.has(index) && !blockers.cells.has(index);
  };

  // Savas yuvalari: halkanin ici; ic yer dolarsa halkanin iki kare disina
  // kadar, yurunmeyen kareler (dusman carpip kirmasin) dusuk puanla.
  // Duvarsiz planda ussun cevresi, yurunen kareler dahil (dusman dolasir).
  const slots = [];
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      if (!isFree(col, row)) continue;
      const inside = ring ? insideRect(ring, col, row) : true;
      if (ring && !inside && (chebyshevToRect(ring, col, row) > 2 || walked(row * cols + col))) continue;
      const scale = inside ? 1 : 0.6;
      const value = within(pathWeights, col, row) * scale;
      const airValue = within(airWeights, col, row) * scale;
      if (value > 0 || airValue > 0) slots.push({ col, row, value, airValue, inside });
    }
  }
  slots.sort((a, b) => b.value - a.value || a.row - b.row || a.col - b.col);

  // Destek yuvalari: halkanin ici, acik kapilarin koridorundan uzak, usse
  // yakin; yoksa halkanin hemen disinda yurunmeyen kareler. Duvarsiz planda
  // ussun cevresi, yurunmeyen kareler. Harita kenarindan uzak: hasatci
  // akincilari kenarlardan giriyor ve once kaynak binalarina yuruyor.
  const supportSlots = [];
  const baseRect = getBaseRect(base);
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      if (!isFree(col, row)) continue;
      const index = row * cols + col;
      const inside = ring ? insideRect(ring, col, row) : false;
      if (!inside && (walked(index) || chebyshevToRect(ring ?? baseRect, col, row) > (ring ? 2 : radius + 1))) continue;
      let laneDistance = 4;
      for (const lane of openLanes) laneDistance = Math.min(laneDistance, Math.max(Math.abs(lane % cols - col), Math.abs(Math.floor(lane / cols) - row)));
      if (laneDistance < 1) continue;
      const edgeDistance = Math.min(col, row, cols - 1 - col, rows - 1 - row);
      const value = (inside ? 4 : 0) + Math.min(laneDistance, 3) - getCellDistanceToRect(baseRect, col, row) * 0.3 + Math.min(3, edgeDistance) * 0.8;
      supportSlots.push({ col, row, value, inside });
    }
  }
  supportSlots.sort((a, b) => b.value - a.value || a.row - b.row || a.col - b.col);

  return {
    walls,
    gates,
    base: { col: base.col, row: base.row },
    radius,
    ring,
    edges: [...edges],
    wallEdges,
    gateEdges,
    holes: wallEdges.filter((segment) => !segment.buildable).length,
    reserved,
    slots,
    supportSlots,
    pathWeights,
    airWeights,
    sealedWalks: walk.sealed,
    spacing,
    geometry,
    isInside: (col, row) => Boolean(ring && insideRect(ring, col, row))
  };
}

/**
 * Kaynak dugumunun guvenligi: halkanin icindeki 2; halkanin iki kare
 * yakinindaki ve acik kenarlardan uzaktaki 1; gerisi 0. Duvarsiz planda
 * ussun yakini 1.
 */
export function getNodeSafety(plan, node) {
  if (plan.ring && insideRect(plan.ring, node.col, node.row)) return 2;
  const { cols, rows } = plan.geometry;
  const nearEdge = plan.edges.some((edge) => (edge === 0 && node.row <= 2) || (edge === 2 && node.row >= rows - 3)
    || (edge === 3 && node.col <= 2) || (edge === 1 && node.col >= cols - 3));
  const around = plan.ring ?? getRingRect(plan.base, plan.radius);
  return !nearEdge && chebyshevToRect(around, node.col, node.row) <= 2 ? 1 : 0;
}

/** Iki kare Chebyshev komsusu mu (Atakan yalnizlik kurali). */
export function isAdjacent(a, b) {
  return Math.abs(a.col - b.col) <= 1 && Math.abs(a.row - b.row) <= 1;
}
