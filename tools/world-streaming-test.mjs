import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeLod } from '../src/world/lod.js';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
camera.position.set(0, 0, 0);
const G = {
  THREE,
  params: {},
  level: {
    cells: [
      { id: 'near', minX: -10, maxX: 10, minZ: -10, maxZ: 10, range: 20 },
      { id: 'far', minX: 490, maxX: 510, minZ: -10, maxZ: 10, range: 20 },
    ],
  },
  camera,
  scene,
  time: { frame: 1 },
};
G.lod = makeLod(G);

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.Float32BufferAttribute([
  0, 0, 0, 1, 0, 0, 0, 0, 1,
  500, 0, 0, 501, 0, 0, 500, 0, 1,
], 3));
geometry.setIndex([0, 1, 2, 3, 4, 5]);
const group = new THREE.Group();
group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
scene.add(group);
G.lod.splitGroup(group);

assert.equal(group.children.length, 2, 'the source mesh is split by cell');
const near = group.children.find((mesh) => mesh.userData.lodCell === 'near');
const far = group.children.find((mesh) => mesh.userData.lodCell === 'far');
let disposed = 0;
far.geometry.addEventListener('dispose', () => disposed++);

G.lod.update();
assert.equal(near.parent, group, 'nearby cell remains attached');
assert.equal(far.parent, null, 'distant cell is detached');
assert.equal(disposed, 1, 'detached cell releases its GPU geometry');
assert.deepEqual(G.lod.stats().streamedCells, ['far'], 'fully distant cell is reported as streamed out');

camera.position.x = 500;
G.time.frame = 2;
G.lod.update();
assert.equal(near.parent, null, 'previous cell unloads after travel');
assert.equal(far.parent, group, 'streamed cell reattaches when approached');
assert.equal(G.lod.stats().residentChunks, 1, 'only nearby cell geometry is resident');
assert.deepEqual(G.lod.stats().streamedCells, ['near'], 'previous cell is reported as streamed out');

console.log('World streaming test passed: cell geometry detaches, releases GPU buffers, and reattaches.');
