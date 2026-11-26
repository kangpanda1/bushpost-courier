// Bushpost Courier — the make.fun hand-in program (Node 22, standard library
// only). The game is this repository's game/ folder: static ES modules plus
// a vendored three.js, no build step, no network. This program copies game/
// and screenshots/ into the output directory and writes dossier.json, the
// summary the judge reads, with the kit's vendored make.fun library.
//
// Deterministic by construction: no clock, no randomness, no network here —
// the grader runs this twice and both runs must write identical bytes.
//
// Locally: `node serve.ts` plays it on http://localhost:8080, and
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// reproduces the graded output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
