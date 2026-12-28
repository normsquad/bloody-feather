// Looks for shader code that Direct3D (every Windows browser) refuses: loops without a fixed upper limit, and shadow maps read with
// textureLod or texture (use textureGrad with zeros). One such line means nothing drawn with that shader shows up on Windows.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js'), bad = [];
for (const f of fs.readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js'))) fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((l, i) => {
  for (const m of l.matchAll(/for \((?:int|float|uint) \w+ ?= ?[^;]*; ?\w+ ?[<>]=? ?([^;]+);/g)) if (!/^-?[\d.]+u?$|^\$\{/.test(m[1])) bad.push(`js/${f}:${i + 1} loop limit "${m[1]}" is not a number`);
  for (const m of l.matchAll(/texture(?:Lod)?\((uShadow2?|m), /g)) if (/sampler2DShadow/.test(l) || m[1] !== 'm') bad.push(`js/${f}:${i + 1} shadow map read with ${m[0]}`);
  if (/while \([^)]*\)[^\n]*texture/.test(l) && /vec3/.test(l)) bad.push(`js/${f}:${i + 1} while loop around a texture`);
});
if (bad.length) { console.error('These lines do not work on Windows:\n' + bad.join('\n')); process.exit(1); } console.log('Shader loops are fine.');
