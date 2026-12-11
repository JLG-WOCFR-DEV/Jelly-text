# Vendored packages

## `three-0.188.0-dev.bbb0634.tgz`

Three.js r188 in development. npm still only has r187 (checked 11 December 2026).

- Source: `mrdoob/three.js`, `dev` branch, commit `bbb06340b3784fc611254e565448986413bdcbc9` (10 December 2026, "Updated builds."). This is the last commit whose `build/` files match `src/` (`REVISION = '188dev'`).
- Contents: `build/`, `src/`, `examples/jsm/`, `package.json`, `LICENSE` and `README.md`, exactly the `files` of the official package. The version is renamed `0.188.0-dev.bbb0634`. The `scripts` and `devDependencies` are removed.
- SHA-256: `36014a4ca67711e598d82719e13643da70348508cbb6125b2c89fe3ed0e748a0`.
- Rebuilt with:

  ```bash
  git clone --filter=blob:none --no-checkout --depth 1 https://github.com/mrdoob/three.js three-dev
  cd three-dev
  git fetch --depth 1 --filter=blob:none origin bbb06340b3784fc611254e565448986413bdcbc9
  git sparse-checkout set --no-cone /build/ /src/ /examples/jsm/ /package.json /LICENSE /README.md
  git checkout bbb06340b3784fc611254e565448986413bdcbc9
  # version → 0.188.0-dev.bbb0634, scripts and devDependencies removed, then:
  npm pack
  ```

- Once r188 is on npm: `npm install three@0.188.0 --save-exact` (and `@types/three@0.188.0` once published), then delete this archive. `src/graphics/gpu-adapter.ts` already accepts `REVISION` `188`.
