// Rozseká video na snímky pro data-frames (desktop + mobil) a vypíše velikost sad proti rozpočtu.
// Použití: npm run frames -- video.mp4 [název] [počet_desktop] [počet_mobil] [--quality 70] [--format webp|avif]
// Výstup: public/frames/<název>/desktop/frame-001.webp … (šířka 1280 px), public/frames/<název>/mobile/… (720 px,
//         výřez na výšku 9:16 ze středu), poster.<formát> v každé sadě (= 1. snímek).
// Rozpočet: mobilní sada ≤ 4 MB, desktopová ≤ 12 MB (scripts/frames-report.mjs); při překročení exit 1 →
//           snížit --quality nebo počet snímků. Brána 18b (≤ 6 MB po scrollu na mobilu) platí pro celý web.
// Vyžaduje ffmpeg a ffprobe v PATH. Testovací sekvence bez videa: scripts/gen-demo-frames.mjs.
import { execSync } from 'node:child_process';
import { mkdirSync, copyFileSync } from 'node:fs';
import { reportFrames } from './frames-report.mjs';

const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf('--' + k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const QUALITY = Number(flag('quality', 70));
const FORMAT = flag('format', 'webp');
const [video, name = 'sequence', nDesk = '90', nMob = '60'] = argv;
if (!video || !['webp', 'avif'].includes(FORMAT)) {
  console.error('Použití: npm run frames -- video.mp4 [název] [počet_desktop] [počet_mobil] [--quality 70] [--format webp|avif]');
  process.exit(1);
}
const codec = FORMAT === 'webp' ? `-c:v libwebp -quality ${QUALITY}` : `-c:v libaom-av1 -still-picture 1 -crf ${Math.round(63 - QUALITY * 0.5)}`;

const dur = parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${video}"`).toString());
const run = (dir, count, filter) => {
  const out = `public/frames/${name}/${dir}`;
  mkdirSync(out, { recursive: true });
  const fps = (Number(count) / dur).toFixed(4);
  execSync(`ffmpeg -y -loglevel error -i "${video}" -vf "fps=${fps},${filter}" -frames:v ${count} ${codec} "${out}/frame-%03d.${FORMAT}"`, { stdio: 'inherit' });
  copyFileSync(`${out}/frame-001.${FORMAT}`, `${out}/poster.${FORMAT}`);
  console.log(`✓ ${count} snímků → ${out}`);
};
run('desktop', nDesk, 'scale=1280:-2');
run('mobile', nMob, 'crop=ih*9/16:ih,scale=720:-2'); // výřez na výšku ze středu
console.log(`Sada public/frames/${name} (${FORMAT}, kvalita ${QUALITY}):`);
process.exit(reportFrames(`public/frames/${name}`) ? 0 : 1);
