// Emberwing Courier — hand-in entrypoint for Node 22.
//
// The playable game is the dependency-free static site in game/.
// Running this file stages that site plus the screenshots into the
// output folder, then asks the vendored make.fun helper to build
// dossier.json, the compact summary the judges score from.
//
// Try it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function stageFolder(name: string): void {
  const from = join(rootDir, name);
  if (!existsSync(from)) return;
  cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
stageFolder('game');
stageFolder('screenshots');

// Mirror the scorer's limits so an oversized hand-in fails here,
// on this machine, instead of after the entry has been counted:
// four screenshots at 256 KiB apiece, a bounded game tree, and a
// text budget for the dossier the judge view is rendered from.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierText = buildDossier(outputDir, limits);
  writeFileSync(join(outputDir, 'dossier.json'), dossierText);
  console.log(`Emberwing Courier dossier ready: ${dossierText.length} bytes`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`dossier build failed: ${error.message}`);
  process.exitCode = 1;
}
