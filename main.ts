// MONSOON DERBY — the hand-in program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules — no library, no
// network). This program copies game/ and screenshots/ to the output folder
// and writes dossier.json there with the vendored make.fun library, which is
// the summary the judge reads. Run it locally before submitting:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game itself with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, mirrored so a local run refuses what the scorer
// would refuse: at most 4 screenshots of 256 KiB, at most 993 entries and
// 48 MiB under game/, no path under game/ longer than 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of myOwnRefusals()) console.error(`  ${line}`);
  process.exitCode = 1;
}

/**
 * A short second opinion when buildDossier refuses: the screenshot names and
 * sizes, and the game tree's entry count and total bytes, measured directly —
 * enough to see which cap was crossed without re-reading the library.
 */
function myOwnRefusals(): string[] {
  const lines: string[] = [];
  const shotsDir = join(out, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    lines.push(`screenshots/: ${shots.length} file(s) (max ${caps.screenshots?.max ?? 4})`);
    for (const name of shots) {
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > (caps.screenshots?.max_bytes ?? 262144)) {
        lines.push(`screenshots/${name} is ${bytes} bytes (max ${caps.screenshots?.max_bytes ?? 262144})`);
      }
    }
  }
  let entries = 0;
  let bytes = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      entries += 1;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) bytes += lstatSync(path).size;
    }
  };
  const gameDir = join(out, 'game');
  if (existsSync(gameDir)) {
    walk(gameDir);
    lines.push(`game/: ${entries} entries (max ${caps.game_max_files ?? 993}), ${bytes} bytes (max ${caps.game_max_bytes ?? 50331648})`);
  }
  return lines;
}
