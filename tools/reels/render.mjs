// Renderiza tarjetas 3D con paralaje para los reels de MMercedesEnglish.
// Uso: node tools/reels/render.mjs tarjetas.json carpeta-salida
// tarjetas.json: [{ "nombre": "do", "tipo": "ficha", "palabra": "DO", "glosa": "tareas y actividades", "duracion": 3 },
//                 { "nombre": "mistake", "tipo": "chips", "palabras": ["make", "a", "mistake"], "marcar": [0], "duracion": 3 }]
// Sale un MP4 por tarjeta (720×1280, 30 fps, sin audio), listo para entrar al plan como "tipo": "animacion".
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [, , entrada, salida = 'tarjetas-3d'] = process.argv;
if (!entrada) { console.error('Uso: node tools/reels/render.mjs tarjetas.json carpeta-salida'); process.exit(1); }
const tarjetas = JSON.parse(readFileSync(entrada, 'utf8'));
mkdirSync(salida, { recursive: true });
const pagina = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), 'tarjeta3d.html')).href;
const FPS = 30;

const navegador = await chromium.launch();
const p = await navegador.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1 });

for (const t of tarjetas) {
  const dur = t.duracion || 3;
  await p.goto(`${pagina}?d=${encodeURIComponent(JSON.stringify(t))}`);
  await p.evaluate(() => window.listo);
  const archivo = resolve(salida, `${t.nombre}.mp4`);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', archivo],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(dur * FPS);
  for (let i = 0; i < total; i++) {
    await p.evaluate(s => window.cuadro(s), i / FPS);
    ff.stdin.write(await p.screenshot({ type: 'png' }));
  }
  ff.stdin.end();
  await new Promise((ok, mal) => ff.on('close', c => (c === 0 ? ok() : mal(new Error(`ffmpeg salió con ${c}`)))));
  console.log(`${archivo}  ${dur}s`);
}
await navegador.close();
