import {spawn} from 'node:child_process';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {recipeOutput} from './recipe-output.mjs';
import {GPU_BUSY_EXIT,checkGpu,requireFreeGpu} from './review-gpu.mjs';

const sets = {
  salon: ['ergonomie', 'play-first', 'salon-basin', 'chimere', 'duo-chimera', 'video-chimera'],
  village: ['village', 'game', 'game-arrival', 'game-journey', 'island', 'island-ground', 'island-anchoring', 'village-sky', 'game-camera', 'world-bend', 'gamepad', 'seasons', 'village-items', 'village-icons', 'village-pockets', 'village-put-down', 'village-phone', 'village-herbarium-loading', 'village-herbarium', 'village-frost', 'village-residents', 'village-dialogue', 'village-island-note', 'village-economy', 'village-furnishing', 'village-tabs', 'village-import', 'village-activities', 'village-museum', 'village-orchard', 'village-garden', 'village-tools', 'village-tool-wheel', 'village-hand', 'village-events', 'village-ergonomie', 'village-keyboard', 'village-demo'],
  'village-pages': ['village-tabs', 'village-frost', 'village-furnishing', 'village-herbarium'],
  performance: ['village-performance'],
  ville: ['ville', 'town-challenges', 'riviere', 'water-materials'],
};
const args = process.argv.slice(2), base = new URL(args.shift() ?? 'http://127.0.0.1:5284/');
const setIndex = args.indexOf('--set'), set = setIndex < 0 ? 'tout' : args[setIndex + 1];
const outIndex = args.indexOf('--out');
const out = outIndex < 0 ? recipeOutput('') : resolve(args[outIndex + 1]);
const subjects = set === 'tout' ? [...sets.salon, ...sets.ville, ...sets.village] : sets[set];
if (!subjects) throw new Error(`Ensemble inconnu : ${set}`);
await mkdir(out, {recursive: true});
const report = {base: base.href, set, out, started: new Date().toISOString(), results: []};
const save = () => writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2));
async function run(subject, attempt) {
  const target = join(out, subject, `attempt-${attempt}`);
  await mkdir(target, {recursive: true});
  const url = new URL(base);
  if (sets.salon.includes(subject)) url.searchParams.set('decor', 'salon');
  // Historical recipes append their own query; pass a clean base for those.
  if (subject === 'ergonomie') url.search = '';
  const start = Date.now(), chunks = [];
  let gpu;
  try { gpu=subject==='village-performance'?requireFreeGpu():checkGpu(); } catch (error) {
    await writeFile(join(target, 'recipe.log'), String(error)+'\n');
    return {attempt,code:error.exitCode??1,seconds:0,lastError:String(error),gpu:error.gpu,artifacts:target};
  }
  const child = spawn(process.execPath, [fileURLToPath(new URL(`review-${subject}.mjs`, import.meta.url)), url.href, target], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'pipe', 'pipe'], detached: true,
  });
  child.stdout.on('data', chunk => chunks.push(chunk));
  child.stderr.on('data', chunk => chunks.push(chunk));
  let failure;
  child.on('error', error => { failure = String(error); });
  const timeout = setTimeout(() => { failure = 'Délai de recette dépassé'; try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, subject==='village-performance'?1800000:600000);
  const code = await new Promise(resolve => child.on('close', code => resolve(code ?? 1)));
  clearTimeout(timeout);
  const log = Buffer.concat(chunks).toString();
  await writeFile(join(target, 'recipe.log'), log);
  const lastError = code === 0 ? null : failure ?? log.trim().split('\n').filter(Boolean).slice(-12).join('\n');
  // What a recipe could not check here (a build lacks the dev server's modules and hooks) is part of the result.
  let unchecked;
  try { unchecked = JSON.parse(await readFile(join(target, 'review.json'), 'utf8')).unchecked; } catch {}
  return {attempt, code, gpu, seconds: (Date.now() - start) / 1000, lastError, artifacts: target, ...(unchecked?.length ? {unchecked} : {})};
}
console.log(`Recettes ${set} : ${out}`);
await save();
for (const subject of subjects) {
  const entry = {subject, attempts: []};
  report.results.push(entry);
  entry.attempts.push(await run(subject, 1));
  if (entry.attempts[0].code !== 0 && entry.attempts[0].code !== GPU_BUSY_EXIT && args.includes('--retry-failed')) entry.attempts.push(await run(subject, 2));
  Object.assign(entry, entry.attempts.at(-1));
  await save();
  console.log(`${subject}: code ${entry.code}, ${entry.seconds}s${entry.unchecked ? ` · non vérifié ici : ${entry.unchecked.join(', ')}` : ''}${entry.lastError ? `\n${entry.lastError}` : ''}`);
  if(subject==='village-performance'&&entry.code===GPU_BUSY_EXIT){report.blocked='GPU occupé : ensemble interrompu, recettes suivantes non lancées';break;}
}
report.finished = new Date().toISOString();
await save();
if (report.results.some(result => result.code !== 0)) process.exitCode = report.blocked?GPU_BUSY_EXIT:1;
