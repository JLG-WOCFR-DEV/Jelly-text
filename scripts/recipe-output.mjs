import { join } from "node:path";

// A fresh directory per process: an omitted argument can never overwrite evidence.
const run = new Date().toISOString().replace(/[:.]/g, "-") + `-${process.pid}`;
export const recipeOutput = (subject) => join("/tmp/jelly-recettes", run, subject);
