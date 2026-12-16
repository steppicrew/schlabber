// The picture to share an achievement (goal reached, a new animal) in Signal, WhatsApp and the like:
// the animal as the app draws it, a headline and a line or two, on the app's background.
// Drawn on a canvas: the animal's SVG becomes an image with the page's .animal rules and colours
// copied in (an SVG image sees no page styles), the texts are canvas text in the app's font.
import { animalSVG, type Animal } from '../data.ts';

const W = 1080;
const H = 1350;

export interface Card {
  animal: Animal;
  /** water level, 1 = full */
  frac: number;
  title: string;
  lines: string[];
  footer: string;
  /** a QR code in the corner (viewBox and path, see werkzeug/konfig.py) and the address under the footer */
  qr?: { viewBox: string; path: string; url: string };
}

/** The custom properties the .animal rules use, resolved for the theme on screen. */
const VARS = ['--empty', '--water1', '--water2', '--face', '--pink', '--muted', '--ink', '--font'];

function animalStyle(): string {
  const root = getComputedStyle(document.documentElement);
  const vars = VARS.map((v) => `${v}:${root.getPropertyValue(v).trim()};`).join('');
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try { list = sheet.cssRules; } catch { continue; }
    for (const r of Array.from(list)) {
      if (r instanceof CSSStyleRule && r.selectorText.startsWith('.animal ')) rules.push(r.cssText);
    }
  }
  // no motion in a still picture; the back wave keeps its offset
  return `svg{${vars}}${rules.join('')}.animal *{animation:none!important;transition:none!important}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

/** Breaks a text into lines that fit the width (at most `max` lines, the last one shortened). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  if (out.length > max) {
    const kept = out.slice(0, max);
    let last = kept[max - 1]!;
    while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    kept[max - 1] = `${last}…`;
    return kept;
  }
  return out;
}

/** The card as a PNG. */
export async function renderCard(card: Card): Promise<Blob> {
  const root = getComputedStyle(document.documentElement);
  const color = (v: string, fallback: string): string => root.getPropertyValue(v).trim() || fallback;
  const font = color('--font', 'system-ui, sans-serif');

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');

  // background: the app's, with a soft glow of water behind the animal
  ctx.fillStyle = color('--bg', '#F4F8FB');
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 700, 60, W / 2, 700, 560);
  glow.addColorStop(0, color('--accent-soft', '#E0F4FC'));
  glow.addColorStop(1, color('--bg', '#F4F8FB'));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // headline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color('--accent', '#14A3DB');
  ctx.font = `800 76px ${font}`;
  const title = wrap(ctx, card.title, W - 140, 2);
  title.forEach((l, i) => ctx.fillText(l, W / 2, 150 + i * 88));
  const top = 150 + (title.length - 1) * 88;

  // the animal
  const svg = animalSVG(card.animal, card.frac, 0, { happy: true, bubbles: true })
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="840" `)
    .replace('<defs>', `<defs><style>${animalStyle()}</style>`);
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const ah = 760 - Math.max(0, top - 150);
  const aw = (ah * 240) / 280;
  ctx.drawImage(img, (W - aw) / 2, top + 50, aw, ah);

  // the lines under it
  let y = top + 50 + ah + 70;
  card.lines.forEach((text, i) => {
    ctx.fillStyle = i === 0 ? color('--ink', '#1D2733') : color('--muted', '#5B6B7B');
    ctx.font = i === 0 ? `800 58px ${font}` : `700 40px ${font}`;
    for (const l of wrap(ctx, text, W - 160, 2)) { ctx.fillText(l, W / 2, y); y += i === 0 ? 66 : 50; }
    y += 6;
  });

  // footer, with the QR code to the website beside it
  ctx.fillStyle = color('--muted', '#5B6B7B');
  if (!card.qr) {
    ctx.font = `700 34px ${font}`;
    ctx.fillText(card.footer, W / 2, H - 56);
  } else {
    const size = 168, pad = 14, x = W - 56 - size, y = H - 56 - size;
    ctx.textAlign = 'left';
    ctx.font = `700 34px ${font}`;
    ctx.fillText(card.footer, 64, H - 108);
    ctx.font = `600 28px ${font}`;
    ctx.fillText(card.qr.url.replace(/^https:\/\//, '').replace(/\/$/, ''), 64, H - 64);
    ctx.fillStyle = '#fff';   // dark on white in both themes: scanners need the contrast
    ctx.beginPath();
    ctx.roundRect(x - pad, y - pad, size + 2 * pad, size + 2 * pad, 18);
    ctx.fill();
    const modules = Number(card.qr.viewBox.split(' ')[2]) || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / modules, size / modules);
    ctx.fillStyle = '#1D2733';
    ctx.fill(new Path2D(card.qr.path));
    ctx.restore();
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}
