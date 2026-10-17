// Ship the decoder paired with our installed Three.js, including the JS fallback.
import { mkdir, copyFile } from 'node:fs/promises';
const source = new URL('../node_modules/three/examples/jsm/libs/draco/gltf/', import.meta.url);
const target = new URL('../public/draco/', import.meta.url);
await mkdir(target, { recursive: true });
for (const name of ['draco_decoder.js', 'draco_wasm_wrapper.js', 'draco_decoder.wasm']) {
  await copyFile(new URL(name, source), new URL(name, target));
}
await copyFile(new URL('../README.md', source), new URL('README.md', target));
console.log('Draco: local WASM decoder and JS fallback copied');
