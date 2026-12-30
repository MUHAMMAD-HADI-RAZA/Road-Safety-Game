import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

// OpenStreetDrive-owned catalogue and loader. Missing or over-budget assets leave callers on their
// existing procedural mesh path. Keep a per-session cache; never put model state into simulation.
export const KARACHI_VEHICLES = Object.freeze({
  mehran: { length: 3.3, width: 1.4, height: 1.4, wheelbase: 2.2, mass: 780, model: null },
  alto: { length: 3.5, width: 1.5, height: 1.5, wheelbase: 2.36, mass: 850, model: "/models/alto.glb" },
  cultus: { length: 3.6, width: 1.6, height: 1.55, wheelbase: 2.4, mass: 950, model: null },
  swift: { length: 3.86, width: 1.74, height: 1.5, wheelbase: 2.45, mass: 1050, model: null },
  city: { length: 4.55, width: 1.75, height: 1.48, wheelbase: 2.6, mass: 1200, model: null },
  civic: { length: 4.7, width: 1.8, height: 1.42, wheelbase: 2.7, mass: 1350, model: null },
  rickshaw: { length: 2.7, width: 1.35, height: 1.8, wheelbase: 2.0, mass: 410, model: "/models/rickshaw.glb" },
  minibus: { length: 6.1, width: 2.0, height: 2.7, wheelbase: 3.6, mass: 4200, model: "/models/minibus.glb" },
  bike: { length: 2.0, width: 0.75, height: 1.2, wheelbase: 1.3, mass: 135, model: "/models/bike.glb" },
});

const cache = new Map();
const wheelPattern = /wheel|tire|tyre/i;
// GLBs use EXT_meshopt_compression, so configure the matching r187 decoder before loading.
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
export async function loadKarachiVehicle(id, { triangleBudget = 18000, lod = "traffic" } = {}) {
  const entry = KARACHI_VEHICLES[id];
  if (!entry?.model) return null;
  const key = `${id}:${lod}`;
  if (cache.has(key)) return cache.get(key).then((root) => root?.clone(true) ?? null);
  const pending = new Promise((resolve) => {
    loader.load(
      entry.model,
      ({ scene }) => {
        scene.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(scene);
        const center = bounds.getCenter(new THREE.Vector3());
        const height = Math.max(bounds.max.y - bounds.min.y, 0.01);
        scene.position.sub(center);
        scene.position.y += height / 2;
        scene.rotation.y = Math.PI / 2;
        let triangles = 0;
        const wheels = [];
        scene.traverse((node) => {
          if (!node.isMesh) return;
          triangles += node.geometry.index
            ? node.geometry.index.count / 3
            : (node.geometry.attributes.position?.count || 0) / 3;
          if (wheelPattern.test(node.name)) wheels.push(node);
          node.castShadow = false;
          node.receiveShadow = false;
          node.userData.karachiWheel = wheelPattern.test(node.name);
        });
        if (lod === "traffic" && triangles > triangleBudget) return resolve(null);
        scene.userData.karachiVehicle = {
          id,
          wheels: wheels.map((wheel) => wheel.name),
          wheelNodes: wheels,
          wheelAngle: 0,
          wheelRadius: id === "bike" ? 0.31 : id === "rickshaw" ? 0.36 : 0.39,
          triangles,
        };
        resolve(scene);
      },
      undefined,
      () => resolve(null),
    );
  });
  cache.set(key, pending);
  return (await pending)?.clone(true) ?? null;
}

export function clearKarachiVehicleCache() {
  for (const promise of cache.values())
    promise.then((root) =>
      root?.traverse((node) => {
        if (node.isMesh) node.geometry.dispose();
      }),
    );
  cache.clear();
}

export function rooftopTankMesh() {
  const geometry = new THREE.CylinderGeometry(0.42, 0.42, 0.82, 8);
  const material = new THREE.MeshStandardMaterial({ color: 0xe4e2d8, roughness: 0.9 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "karachi-rooftop-water-tank";
  return mesh;
}
