import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { glowsAtNight } from "./atmosphere.js";

export const CITY_STYLES = {
  kitsilano: {
    city: "Vancouver",
    coast: true,
    accent: "#6ec7a1",
    houses: [0xc6d3c0, 0xddd2b7, 0xa6bdbe, 0xe5e1d1],
    frontage: "shop-row",
  },
  mount_pleasant: {
    city: "Vancouver",
    coast: true,
    accent: "#e0a778",
    houses: [0xcab39e, 0xa9b9ae, 0xd6ccc0, 0xb18f78],
  },
  victoria: {
    city: "Victoria",
    coast: true,
    accent: "#deb988",
    houses: [0xd9c9a9, 0xb7c1ad, 0xc6a591, 0xe0d8c7],
    skyline: "dome",
  },
  toronto: {
    city: "Toronto",
    accent: "#8cadde",
    houses: [0xad8270, 0xc3b1a1, 0xa69384, 0xd9c9b5],
    skyline: "needle",
    frontage: "arcade",
  },
  montreal: {
    city: "Montréal",
    accent: "#c29be2",
    houses: [0xb7aea7, 0xb99583, 0xd7cbbd, 0x9b9390],
    skyline: "terraces",
    frontage: "paired",
    stopText: "ARRÊT", // Québec's stop signs
  },
  calgary: {
    city: "Calgary",
    accent: "#dc927d",
    houses: [0xc6b89e, 0xd5cbbb, 0xb6aca3, 0xc9a18a],
    skyline: "towers",
    frontage: "market",
  },
  ottawa: { city: "Ottawa", accent: "#8ebbc0", houses: [0xb69f86, 0xb1b8a4, 0xd2c4af, 0xc1a089], skyline: "spire" },
  quebec_city: {
    city: "Québec City",
    accent: "#c4b27f",
    houses: [0xd9cda9, 0xbfc1b3, 0xc8a98c, 0xe1d9c4],
    skyline: "roofs",
    stopText: "ARRÊT",
  },
  halifax: {
    city: "Halifax",
    coast: true,
    accent: "#e3928a",
    houses: [0xc79a8e, 0xd8c79c, 0x9fb3bf, 0xe2dccd],
    skyline: "citadel",
  },
  winnipeg: {
    city: "Winnipeg",
    accent: "#d6c26f",
    houses: [0xa8775f, 0xc8b79a, 0x9a6a58, 0xd7cdb8],
    skyline: "prairie",
    frontage: "masonry",
  },
  edmonton: {
    city: "Edmonton",
    accent: "#9cc77c",
    houses: [0xb5866c, 0xcfc4ad, 0xa9b19a, 0xd9cfbd],
    skyline: "valley",
  },
  saskatoon: {
    city: "Saskatoon",
    accent: "#9b93dc",
    houses: [0xc9b79a, 0xb7a08a, 0xd4cfc0, 0xa9b3b8],
    skyline: "bridges",
  },
  karachi_seaview: {
    city: "Karachi · Sea View & Clifton",
    coast: true,
    warm: true,
    accent: "#d98a55",
    houses: [0xe5d4b4, 0xd6c4a3, 0xf0e7d6, 0xc98768],
    skyline: "karachi",
    frontage: "market",
  },
};

const LOW_SKYLINES = new Set(["terraces", "roofs", "dome", "citadel"]);

// Height of the i-th of 18 background blocks: low roofs for historic towns, mid-rise for the
// prairie downtowns, towers for the big skylines.
function blockHeight(skyline, i) {
  if (skyline === "karachi") return i % 5 === 0 ? 88 + ((i * 17) % 40) : 18 + ((i * 13) % 30);
  if (LOW_SKYLINES.has(skyline)) return 15 + ((i * 13) % 25);
  if (skyline === "prairie" || skyline === "bridges") return 18 + ((i * 23) % 55);
  return 30 + ((i * 31) % 100);
}

// Lit windows for the skyline's blocks: 8 x 8 window cells, about a third lit, on a dark wall
// (the emissive map of the windowed blocks; one cell is 4 m wide and 3.5 m tall).
let windowsTexture = null;
function skylineWindows() {
  if (windowsTexture) return windowsTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 128, 128);
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const r = rnd();
      if (r > 0.36) continue;
      const k = 0.55 + r;
      ctx.fillStyle = `rgb(${Math.round(255 * k)},${Math.round(190 * k)},${Math.round(120 * k)})`;
      ctx.fillRect(x * 16 + 4, y * 16 + 5, 8, 7);
    }
  windowsTexture = new THREE.CanvasTexture(c);
  windowsTexture.colorSpace = THREE.SRGBColorSpace;
  windowsTexture.wrapS = windowsTexture.wrapT = THREE.RepeatWrapping;
  return windowsTexture;
}

// A box whose side faces map the window texture at one cell per 4 m x 3.5 m (lids map to the
// unlit corner of the texture).
function windowedBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const across = [d, d, 0, 0, w, w]; // BoxGeometry faces: +x, -x, +y, -y, +z, -z
  for (let face = 0; face < 6; face++)
    for (let k = 0; k < 4; k++) {
      const i = face * 4 + k;
      if (!across[face]) uv.setXY(i, 0, 0);
      else uv.setXY(i, (uv.getX(i) * across[face]) / 32, (uv.getY(i) * h) / 28);
    }
  return g;
}

// Decorative city silhouettes outside the playable map. Stylized cues, not surveyed landmarks.
// The parts are merged into one mesh per material, so a skyline costs a handful of draws.
export function buildCityIdentity(map, id) {
  const profile = Object.hasOwn(CITY_STYLES, id) ? CITY_STYLES[id] : null,
    group = new THREE.Group();
  group.name = "stylized-city-silhouette";
  group.userData.parts = 0;
  if (!profile?.skyline) return group;
  const extent = map?.extent;
  if (!Array.isArray(extent) || extent.length < 4 || ![extent[0], extent[2], extent[3]].every(Number.isFinite))
    return group;
  const [x0, , x1, y1] = extent;
  const material = new THREE.MeshStandardMaterial({ color: 0x6c838c, roughness: 0.82 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xb2ac9b, roughness: 0.92 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x55786e, roughness: 0.85 });
  const terracotta = new THREE.MeshStandardMaterial({ color: 0xb96d4e, roughness: 0.9 });
  const grass = new THREE.MeshStandardMaterial({ color: 0x6f8a5a, roughness: 0.95 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.25, metalness: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x4d5559, roughness: 0.7, metalness: 0.3 });
  const lit = (base) => {
    const m = base.clone();
    m.emissive.setRGB(1, 1, 1);
    m.emissiveMap = skylineWindows();
    return glowsAtNight(m, 0, 0.9);
  };
  const towers = lit(material),
    terraces = lit(stone);
  const parts = new Map(); // material -> placed geometries
  // A part placed at (x, y, z); the returned stand-in takes a rotation or scale before merging.
  const mesh = (geometry, x, y, z, mat = material) => {
    const m = new THREE.Object3D();
    m.position.set(x, y, z);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push({ geometry, object: m });
    group.userData.parts++;
    return m;
  };
  const cx = (x0 + x1) / 2,
    z = -y1 - 500;
  for (let i = 0; i < 18; i++) {
    const h = blockHeight(profile.skyline, i);
    const x = cx + (i - 8.5) * 62;
    if (profile.skyline === "citadel" && Math.abs(i - 8.5) < 3) continue; // the hill stands clear of the town
    mesh(windowedBox(35, h, 32), x, h / 2, z - Math.sin(i) * 60, profile.skyline === "terraces" ? terraces : towers);
    if (profile.skyline === "roofs")
      mesh(new THREE.ConeGeometry(26, 22, 4), x, h + 11, z - Math.sin(i) * 60, roof).rotation.y = Math.PI / 4;
  }
  if (profile.skyline === "needle") {
    mesh(new THREE.CylinderGeometry(3, 8, 180, 8), cx, 90, z + 40);
    mesh(new THREE.CylinderGeometry(18, 14, 12, 16), cx, 156, z + 40);
    mesh(new THREE.ConeGeometry(2, 35, 8), cx, 197, z + 40);
  } else if (profile.skyline === "dome") {
    mesh(new THREE.BoxGeometry(120, 25, 50), cx, 12.5, z + 40, stone);
    mesh(new THREE.SphereGeometry(23, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), cx, 25, z + 40, roof);
  } else if (profile.skyline === "spire") {
    mesh(new THREE.BoxGeometry(22, 75, 22), cx, 37.5, z + 40, stone);
    mesh(new THREE.ConeGeometry(18, 42, 4), cx, 96, z + 40, roof).rotation.y = Math.PI / 4;
  } else if (profile.skyline === "citadel") {
    // a grassy drumlin with a low star fort and a small clock tower on its slope
    mesh(new THREE.SphereGeometry(150, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), cx, 0, z + 60, grass).scale.y = 0.22;
    mesh(new THREE.CylinderGeometry(70, 76, 9, 5), cx, 35, z + 60, stone);
    mesh(new THREE.BoxGeometry(9, 22, 9), cx + 70, 33, z + 150, stone);
    mesh(new THREE.CylinderGeometry(4, 6, 8, 8), cx + 70, 48, z + 150, roof);
  } else if (profile.skyline === "prairie") {
    // a slender glass tower rising out of a low stone mass, alone over a flat skyline
    mesh(new THREE.BoxGeometry(110, 22, 60), cx + 180, 11, z + 60, stone).rotation.y = 0.35;
    mesh(new THREE.CylinderGeometry(2.5, 7, 100, 8), cx + 180, 72, z + 60, glass);
  } else if (profile.skyline === "valley") {
    // a long steel truss bridge on tall piers across the valley below the towers
    const span = 6 * 62 + 120,
      deck = 46;
    mesh(new THREE.BoxGeometry(span, 7, 9), cx, deck, z + 30, steel);
    for (let k = -3; k <= 3; k++) mesh(new THREE.BoxGeometry(5, deck, 6), cx + (k * span) / 7, deck / 2, z + 30, steel);
    mesh(new THREE.BoxGeometry(90, 30, 50), cx - 260, 15, z + 70, stone);
    mesh(new THREE.SphereGeometry(18, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), cx - 260, 30, z + 70, roof);
  } else if (profile.skyline === "bridges") {
    // a riverside château hotel with steep copper roofs, and an arched bridge on the river
    mesh(new THREE.BoxGeometry(60, 34, 30), cx - 200, 17, z + 70, stone);
    for (const dx of [-22, 0, 22])
      mesh(
        new THREE.ConeGeometry(dx ? 12 : 16, dx ? 22 : 30, 4),
        cx - 200 + dx,
        dx ? 45 : 49,
        z + 70,
        roof,
      ).rotation.y = Math.PI / 4;
    const arch = new THREE.TorusGeometry(40, 2.5, 6, 18, Math.PI);
    mesh(new THREE.BoxGeometry(5 * 80 + 20, 3, 12), cx + 120, 22, z + 20, stone);
    for (let k = -2; k <= 2; k++) mesh(arch, cx + 120 + k * 80, -18, z + 20, stone);
  } else if (profile.skyline === "karachi") {
    // Landmark cues are original low-poly silhouettes placed from approximate OSM-area coordinates.
    // They are decorative and intentionally do not claim survey accuracy or affect routing.
    const origin = map?.pack?.origin;
    if (Number.isFinite(origin?.lat) && Number.isFinite(origin?.lon)) {
      const at = (lon, lat) => [
        (lon - origin.lon) * 111320 * Math.cos((origin.lat * Math.PI) / 180),
        -((lat - origin.lat) * 111320),
      ];
      const landmark = (lon, lat, geometry, h, mat = stone) => {
        const [x, groundZ] = at(lon, lat);
        mesh(geometry, x, h, groundZ, mat);
      };
      // Teen Talwar monument: three upright blades on a low plinth.
      const talwar = at(67.0285, 24.8135);
      mesh(new THREE.BoxGeometry(20, 1.4, 12), talwar[0], 0.7, talwar[1], stone);
      for (let i = -1; i <= 1; i++) {
        const blade = mesh(new THREE.ConeGeometry(2.2, 21, 4), talwar[0] + i * 4, 11, talwar[1], steel);
        blade.rotation.z = i * 0.12;
      }
      // Bahria Icon Tower and a simplified Dolmen City pair.
      landmark(67.0304, 24.8117, new THREE.BoxGeometry(22, 92, 20), 46, glass);
      // Ocean Tower's twin tapered slabs, simplified into an original low-poly silhouette.
      const ocean = at(67.031, 24.813);
      mesh(new THREE.BoxGeometry(34, 72, 25), ocean[0], 36, ocean[1], glass).rotation.y = -0.08;
      mesh(new THREE.BoxGeometry(28, 8, 22), ocean[0], 76, ocean[1], stone);
      landmark(67.0315, 24.8025, new THREE.BoxGeometry(42, 58, 24), 29, glass);
      landmark(67.0279, 24.8027, new THREE.BoxGeometry(28, 38, 22), 19, glass);
      for (const [lon, lat, height] of [
        [67.0304, 24.8117, 92],
        [67.0315, 24.8025, 58],
      ]) {
        const [x, zz] = at(lon, lat);
        mesh(new THREE.CylinderGeometry(2.2, 2.4, 3, 8), x, height + 1.5, zz, stone);
        mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.35, 8), x, height + 3.15, zz, steel);
      }
      // Abdullah Shah Ghazi shrine: cream drum, green dome and a short minaret.
      const shrine = at(67.0286, 24.8107);
      mesh(new THREE.CylinderGeometry(12, 14, 17, 8), shrine[0], 8.5, shrine[1], stone);
      mesh(new THREE.SphereGeometry(10, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), shrine[0], 17, shrine[1], roof);
      mesh(new THREE.CylinderGeometry(2.4, 3.2, 28, 6), shrine[0] + 15, 14, shrine[1], stone);
      mesh(new THREE.ConeGeometry(3.3, 8, 6), shrine[0] + 15, 32, shrine[1], roof);
      // Jehangir Kothari Parade: a low arcade and a stepped promenade terrace.
      const parade = at(67.0305, 24.8132);
      mesh(new THREE.BoxGeometry(58, 4, 13), parade[0], 2, parade[1], stone);
      for (let i = -2; i <= 2; i++) mesh(new THREE.BoxGeometry(5, 13, 5), parade[0] + i * 11, 8.5, parade[1], stone);
      for (let i = 0; i < 4; i++)
        mesh(new THREE.BoxGeometry(70 - i * 8, 0.7, 8), parade[0], 0.35 + i * 0.7, parade[1] + 11 + i * 8, stone);
      // Clifton's promenade balustrade and lamp posts are kept inside the Karachi pack bounds.
      for (let i = 0; i < 7; i++) {
        const px = parade[0] - 24 + i * 8;
        mesh(new THREE.BoxGeometry(0.28, 2.3, 0.28), px, 3.2, parade[1] + 10, steel);
        mesh(new THREE.SphereGeometry(0.42, 6, 4), px, 4.5, parade[1] + 10, terracotta);
      }
      // Boat Basin gets a compact market awning silhouette.
      const basin = at(67.0305, 24.824);
      mesh(new THREE.BoxGeometry(35, 6, 22), basin[0], 3, basin[1], stone);
      mesh(new THREE.ConeGeometry(22, 7, 4), basin[0], 9.5, basin[1], roof).rotation.y = Math.PI / 4;
      // Small promenade cues: palms, shaded tea cart and backless benches, all merged with the
      // landmark materials above so the coastal dressing adds no per-frame work.
      for (let i = 0; i < 4; i++) {
        const [px, pz] = at(67.005 + (i % 2) * 0.003, 24.811 + Math.floor(i / 2) * 0.018);
        mesh(new THREE.CylinderGeometry(0.24, 0.4, 7.5, 6), px, 3.75, pz, stone);
        for (let leaf = 0; leaf < 7; leaf++) {
          const angle = (leaf / 7) * Math.PI * 2;
          const frond = mesh(
            new THREE.BoxGeometry(0.2, 2.7, 0.55),
            px + Math.cos(angle) * 0.9,
            7.2,
            pz + Math.sin(angle) * 0.9,
            roof,
          );
          frond.rotation.y = angle;
          frond.rotation.z = Math.cos(angle) * 0.42;
        }
      }
      const tea = at(67.0105, 24.822);
      mesh(new THREE.BoxGeometry(8, 2.1, 4), tea[0], 1.05, tea[1], terracotta);
      mesh(new THREE.BoxGeometry(9, 0.25, 5), tea[0], 2.45, tea[1], roof);
      mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 4), tea[0] - 3.7, 1.25, tea[1] - 1.9, steel);
      mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 4), tea[0] + 3.7, 1.25, tea[1] + 1.9, steel);
      for (let i = -1; i <= 1; i++) {
        const bench = at(67.008 + i * 0.001, 24.819);
        mesh(new THREE.BoxGeometry(3.2, 0.16, 0.55), bench[0], 0.55, bench[1], roof);
        mesh(new THREE.BoxGeometry(3.2, 0.8, 0.15), bench[0], 0.98, bench[1] - 0.35, stone);
      }
    }
  }
  for (const [mat, list] of parts) {
    const geometries = list.map(({ geometry, object }) => {
      object.updateMatrix();
      return geometry.clone().applyMatrix4(object.matrix);
    });
    const merged = mergeGeometries(geometries);
    for (const g of geometries) g.dispose();
    for (const g of new Set(list.map((p) => p.geometry))) g.dispose();
    const m = new THREE.Mesh(merged, mat);
    m.name = `silhouette-${group.children.length}`;
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  for (const mat of [material, stone, roof, terracotta, grass, glass, steel, towers, terraces])
    if (!parts.has(mat)) mat.dispose();
  group.userData.decorative = true;
  return group;
}
