# Vendored packages

## `three-0.188.0-dev.a70ee1a.tgz`

Three.js r188 in development (milestone 101, release planned for 25 November 2026). npm still only has r187.

- Source: `mrdoob/three.js`, `dev` branch, commit `a70ee1ad92a681b7b8c42d23b6ede4febb28b25c` (6 November 2026, "Updated builds."). This is the last commit whose `build/` files match `src/` (`REVISION = '188dev'`).
- Contents: `build/`, `src/`, `examples/jsm/`, `package.json`, `LICENSE` and `README.md`, exactly the `files` of the official package. The version is renamed `0.188.0-dev.a70ee1a`. The `scripts` and `devDependencies` are removed.
- Rebuilt with:

  ```bash
  git clone --filter=blob:none --no-checkout --depth 1 https://github.com/mrdoob/three.js three-dev
  cd three-dev
  git fetch --depth 1 --filter=blob:none origin a70ee1ad92a681b7b8c42d23b6ede4febb28b25c
  git sparse-checkout set --no-cone /build/ /src/ /examples/jsm/ /package.json /LICENSE /README.md
  git checkout a70ee1ad92a681b7b8c42d23b6ede4febb28b25c
  # version → 0.188.0-dev.a70ee1a, scripts and devDependencies removed, then:
  npm pack
  ```

- Once r188 is on npm: `npm install three@0.188.0 @types/three@0.188.0 --save-exact`, then delete this archive. `src/graphics/gpu-adapter.ts` already accepts `REVISION` `188`.
