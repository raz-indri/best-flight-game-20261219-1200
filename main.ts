// EMBERWING POST hand-in (Node 22, standard library only, deterministic).
// Copies this repository's game/ and screenshots/ into the output
// directory and writes dossier.json with the kit's vendored
// buildDossier, byte for byte as the gate rebuilds it.
// Outside the grader: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Clear only the entries inside the output directory: the grader
// mounts it, so the directory itself must never be removed or chmodded.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  rmSync(join(outputDir, entry), { recursive: true, force: true });
}

cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The scorer's caps for this bounty: dossier text, screenshot count
// and size, and the game/ file-count and byte budgets.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, buildDossier(outputDir, caps));
  chmodSync(dossierPath, 0o644);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('dossier refused: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
