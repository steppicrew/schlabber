// Static data: drink catalog, animals and their SVG drawings. No user data in here.
// Names and texts are German here; getters return the active language's text from the catalogue
// (i18n/en.ts: drink.<id>, drink.<id>.note, drink.<id>.src, cat.<id>, shape.<id>, milk.<id>,
// animal.<id>, animal.<id>.desc), falling back to the German.
import { t, tr } from './i18n/index.ts';

export type Shape = 'glass' | 'mug' | 'togo' | 'latte' | 'cappu' | 'espresso' | 'bowl' | 'bottle' | 'beer' | 'wine' | 'flute' | 'shot' | 'can';
export type Extra = 'bubbles' | 'ice' | 'steam' | 'foam' | 'lemon' | 'orange' | 'straw';
export type MilkId = 'kuh' | 'hafer' | 'soja';
export interface Category { id: string; name: string }
export interface MilkOption { id: MilkId; name: string }
/** What a drink icon needs. */
export interface IconSpec { shape: string; color: string; x?: readonly Extra[] }
/** A built-in drink; name, src and note are getters in the active language. */
export interface DrinkDef extends IconSpec {
  id: string; cat: string; name: string; shape: Shape; water: number; pct: number; ml: number;
  abv?: number; x?: Extra[]; milk?: boolean; src?: string; note: string;
}
export interface Animal {
  id: string; name: string; desc: string;
  /** vertical range the water fills */
  top: number; bottom: number;
  /** white shapes forming the silhouette (a mask) */
  body: string;
  /** details drawn on top */
  face: (happy: boolean) => string;
}

/** Replaces each listed field by a getter for `${prefix}.${id}` (+ `.field` except for name). */
function localize<T extends { id: string }>(o: T, prefix: string, fields: (keyof T & string)[], id: string = o.id): T {
  for (const f of fields) {
    const de = o[f] as string;
    Object.defineProperty(o, f, { get: () => tr(f === 'name' ? `${prefix}.${id}` : `${prefix}.${id}.${f}`, de), enumerable: true, configurable: true });
  }
  return o;
}

/* How much of a drink counts as water ("Hydrierung"):
 *   Hydrierung = Wassergehalt − Alkohol-Effekt
 * Wassergehalt: USDA FoodData Central (SR Legacy), for German products/mixes calculated from the label
 * (100 − Zucker − Alkohol in g − sonstige Trockenmasse). Caffeine is NOT deducted: coffee, tea and cola
 * keep as much water in the body as plain water (Maughan et al. 2016, Am J Clin Nutr).
 * Alkohol-Effekt: ~5 ml extra urine per g alcohol (Hobson & Maughan 2010: 1 L 4 % beer → +158 ml),
 * 1 ml alcohol = 0.789 g  →  Vol.-% × 3.95 percentage points. */
export const ML_PER_G_ALCOHOL = 5;
export const alcoholEffect = (abv: number): number => abv * 0.789 * ML_PER_G_ALCOHOL;
export const hydrationPct = (water: number, abv = 0): number => Math.round(water - alcoholEffect(abv));
/** For own drinks with alcohol: water ≈ 100 − alcohol by weight. */
export const alcoholPct = (abv: number): number => hydrationPct(100 - abv * 0.789, abv);

export const CATEGORIES: Category[] = [
  { id: 'wasser', name: 'Wasser' },
  { id: 'tee', name: 'Tee' },
  { id: 'kaffee', name: 'Kaffee' },
  { id: 'matcha', name: 'Matcha' },
  { id: 'saft', name: 'Säfte' },
  { id: 'schorle', name: 'Schorlen' },
  { id: 'soft', name: 'Softdrinks' },
  { id: 'alkohol', name: 'Alkohol' },
  { id: 'andere', name: 'Andere' },
].map((c: Category) => localize(c, 'cat', ['name']));

export const SHAPES: Shape[] = ['glass', 'mug', 'togo', 'latte', 'cappu', 'espresso', 'bowl', 'bottle', 'beer', 'wine', 'flute', 'shot', 'can'];
const SHAPE_DE: Record<Shape, string> = {
  glass: 'Glas', mug: 'Tasse', togo: 'To-go-Becher', latte: 'Latte-Glas', cappu: 'Cappuccino-Tasse',
  espresso: 'Espresso-Tasse', bowl: 'Schale', bottle: 'Flasche', beer: 'Bierkrug', wine: 'Weinglas',
  flute: 'Sektglas', shot: 'Shotglas', can: 'Dose',
};
export const SHAPE_NAMES: Record<Shape, string> = Object.defineProperties({} as Record<Shape, string>, Object.fromEntries(
  Object.entries(SHAPE_DE).map(([k, de]) => [k, { get: () => tr(`shape.${k}`, de), enumerable: true }])));
export const COLORS: string[] = ['#5BC8F5', '#F2C94C', '#E2556F', '#8BC34A', '#A0522D', '#4E342E', '#FFA726', '#F48FB1',
  '#9575CD', '#26A69A', '#EF5350', '#3E2723', '#F5F5F0', '#B0BEC5'];

// x: extras drawn on the icon (bubbles, ice, steam, foam, lemon, straw)
// water = Wassergehalt in %, src = where the number comes from (shown in the app)
type DrinkMore = Partial<Pick<DrinkDef, 'abv' | 'x' | 'milk' | 'src'>> & { note?: string };
const D = (id: string, cat: string, name: string, shape: Shape, color: string, water: number, ml: number, more: DrinkMore = {}): DrinkDef => {
  const abv = more.abv || 0;
  const pct = hydrationPct(water, abv);
  const d = localize({ id, cat, name, shape, color, water, pct, ml, ...more, note: '' } as DrinkDef, 'drink', ['name', 'src']);
  const noteDe = more.note;
  Object.defineProperty(d, 'note', {
    get: () => [noteDe && tr(`drink.${id}.note`, noteDe), abv ? t('drink.alcNote', { water, minus: Math.round(alcoholEffect(abv)) }) : '']
      .filter(Boolean).join(' · '),
    enumerable: true, configurable: true,
  });
  return d;
};
const USDA = 'USDA FoodData Central';

export const DRINKS: DrinkDef[] = [
  D('wasser', 'wasser', 'Wasser', 'glass', '#5BC8F5', 100, 250, { src: USDA }),
  D('sprudel', 'wasser', 'Sprudelwasser', 'glass', '#7FD3F7', 100, 250, { x: ['bubbles'], src: USDA }),
  D('wasser-flasche', 'wasser', 'Wasserflasche', 'bottle', '#5BC8F5', 100, 500, { src: USDA }),

  D('tee-kamille', 'tee', 'Kamillentee', 'mug', '#F2C94C', 100, 250, { x: ['steam'], src: `${USDA}: 99,7 %` }),
  D('tee-fenchel', 'tee', 'Fencheltee', 'mug', '#D7C27A', 100, 250, { x: ['steam'], src: `${USDA} (Kräutertee): 99,7 %` }),
  D('tee-frucht', 'tee', 'Früchtetee', 'mug', '#E2556F', 100, 250, { x: ['steam'], src: `${USDA} (Kräutertee): 99,7 %` }),
  D('tee-kraeuter', 'tee', 'Kräutertee', 'mug', '#8BC34A', 100, 250, { x: ['steam'], src: `${USDA}: 99,7 %` }),
  D('tee-gruen', 'tee', 'Grüner Tee', 'mug', '#A5C255', 100, 250, { x: ['steam'], src: `${USDA}: 99,9 % · Koffein zieht nichts ab` }),
  D('tee-schwarz', 'tee', 'Schwarzer Tee', 'mug', '#A0522D', 100, 250, { x: ['steam'], src: `${USDA}: 99,7 % · Koffein zieht nichts ab` }),

  D('kaffee-schwarz', 'kaffee', 'Schwarzer Kaffee', 'mug', '#4E342E', 99, 200, { x: ['steam'], src: `${USDA}: 99,4 % · Koffein zieht nichts ab (Maughan 2016)` }),
  D('kaffee-milch', 'kaffee', 'Filterkaffee mit Milch', 'mug', '#8D6E63', 97, 250, { x: ['steam'], milk: true, src: 'berechnet: 200 ml Kaffee (99,4 %) + 50 ml Milch (88,6 %)' }),
  D('americano', 'kaffee', 'Americano', 'togo', '#5D4037', 99, 300, { note: 'ohne Milch', src: 'Espresso (97,8 %) + Wasser' }),
  D('latte', 'kaffee', 'Latte Macchiato', 'latte', '#A1765A', 90, 300, { milk: true, src: 'berechnet: 30 ml Espresso + 270 ml Milch (88,6 %)' }),
  D('cappuccino', 'kaffee', 'Cappuccino', 'cappu', '#A1765A', 90, 180, { milk: true, src: 'berechnet: 30 ml Espresso + 150 ml Milch' }),
  D('espresso', 'kaffee', 'Espresso', 'espresso', '#3E2723', 98, 30, { src: `${USDA}: 97,8 %` }),
  D('kakao', 'kaffee', 'Kakao', 'mug', '#8B5A3C', 81, 250, { x: ['steam', 'foam'], milk: true, src: `${USDA} (Kakao mit Milch): 80,8 %` }),

  D('matcha', 'matcha', 'Matcha', 'bowl', '#7CB342', 99, 150, { src: 'Teepulver in Wasser, wie grüner Tee' }),
  D('matcha-latte', 'matcha', 'Matcha Latte', 'latte', '#9CCC65', 89, 300, { milk: true, src: 'berechnet: überwiegend Milch (88,6 %)' }),

  D('saft-apfel', 'saft', 'Apfelsaft', 'glass', '#F4C542', 88, 200, { src: `${USDA}: 88,2 %` }),
  D('saft-orange', 'saft', 'Orangensaft', 'glass', '#FFA726', 88, 200, { x: ['orange'], src: `${USDA}: 88,3 %` }),

  D('schorle-apfel', 'schorle', 'Apfelschorle', 'glass', '#F6D77A', 94, 300, { x: ['bubbles'], src: 'berechnet: halb Saft (88 %), halb Mineralwasser' }),
  D('schorle-rhabarber', 'schorle', 'Rhabarberschorle', 'glass', '#F48FB1', 94, 300, { x: ['bubbles'], src: 'berechnet aus ca. 5–6 g Zucker/100 ml' }),
  D('schorle-johannisbeer', 'schorle', 'Johannisbeerschorle', 'glass', '#C2185B', 94, 300, { x: ['bubbles'], src: 'berechnet aus ca. 5–6 g Zucker/100 ml' }),
  D('schorle-maracuja', 'schorle', 'Maracujaschorle', 'glass', '#FFB74D', 94, 300, { x: ['bubbles'], src: 'berechnet aus ca. 5–6 g Zucker/100 ml' }),
  D('schorle-traube', 'schorle', 'Traubenschorle', 'glass', '#9575CD', 92, 300, { x: ['bubbles'], src: 'berechnet: halb Traubensaft (84 %), halb Wasser' }),

  D('cola', 'soft', 'Cola', 'glass', '#4A2C24', 89, 330, { x: ['ice', 'straw'], src: `${USDA}: 89,4 % (10,6 g Zucker/100 ml)` }),
  D('cola-zero', 'soft', 'Cola Zero', 'can', '#3A3A3A', 100, 330, { src: `${USDA} (Light-Cola): 99,7 %` }),
  D('fanta', 'soft', 'Fanta', 'glass', '#FF8F00', 92, 330, { x: ['ice', 'straw'], src: 'berechnet aus Etikett: 7,6 g Zucker/100 ml' }),
  D('sprite', 'soft', 'Sprite', 'glass', '#CDEBB0', 93, 330, { x: ['ice', 'bubbles'], src: 'berechnet aus ca. 6–7 g Zucker/100 ml' }),
  D('mate', 'soft', 'Club-Mate', 'bottle', '#F9A825', 95, 500, { src: 'berechnet aus Etikett: 5 g Zucker/100 ml' }),
  D('eistee', 'soft', 'Eistee', 'glass', '#D4884A', 94, 330, { x: ['ice', 'lemon'], src: 'berechnet aus ca. 5–6 g Zucker/100 ml' }),

  D('bier', 'alkohol', 'Bier', 'beer', '#F2B705', 92, 500, { abv: 5, src: `${USDA}: 92,0 % Wasser` }),
  D('radler', 'alkohol', 'Radler', 'beer', '#F7D354', 91, 500, { abv: 2.5, src: 'berechnet: halb Bier, halb Limo' }),
  D('bier-af', 'alkohol', 'Alkoholfreies Bier', 'beer', '#E9C46A', 94, 500, { abv: 0.5, src: 'berechnet aus ca. 5 g Kohlenhydrate/100 ml' }),
  D('aperol', 'alkohol', 'Aperol Spritz', 'wine', '#FF6D1F', 81, 250, { abv: 9, x: ['ice', 'orange'], src: 'berechnet: 3 Prosecco : 2 Aperol (11 %, 26 g Zucker) : 1 Soda' }),
  D('lillet', 'alkohol', 'Lillet Wild Berry', 'wine', '#E86A92', 86, 250, { abv: 6, x: ['ice'], src: 'berechnet: 5 cl Lillet (17 %) + 10 cl Wild Berry' }),
  D('sekt', 'alkohol', 'Sekt', 'flute', '#F3E3A0', 86, 100, { abv: 11, x: ['bubbles'], src: `${USDA} (Wein): ca. 86–87 %` }),
  D('wein-weiss', 'alkohol', 'Weißwein', 'wine', '#F1E4A6', 87, 200, { abv: 12, src: `${USDA}: 86,9 %` }),
  D('wein-rose', 'alkohol', 'Rosé', 'wine', '#F4A6B8', 87, 200, { abv: 12, src: `${USDA} (Wein): 86,6 %` }),
  D('wein-rot', 'alkohol', 'Rotwein', 'wine', '#9B1B30', 86, 200, { abv: 13, src: `${USDA}: 86,5 %` }),
  D('gluehwein', 'alkohol', 'Glühwein', 'mug', '#8E1B2E', 80, 200, { abv: 10, x: ['steam', 'orange'], src: 'berechnet: 9–12 % Vol., 7–15 g Zucker/100 ml' }),
  D('gin-tonic', 'alkohol', 'Gin Tonic', 'glass', '#E6F4F1', 84, 250, { abv: 10, x: ['ice', 'lemon', 'bubbles'], src: 'berechnet: 4 cl Gin + 12 cl Tonic (91 %)' }),
  D('shot', 'alkohol', 'Shot (Schnaps)', 'shot', '#F3EBD3', 63, 20, { abv: 40, src: `${USDA} (Spirituosen 40 %): 66,6 g/100 g` }),
  D('shot-likoer', 'alkohol', 'Shot (Likör)', 'shot', '#7CB342', 56, 20, { abv: 20, note: 'z. B. Pfeffi, Feigling', src: 'berechnet: ca. 20 % Vol., 25–30 g Zucker/100 ml' }),

  D('milch', 'andere', 'Milch', 'glass', '#F5F5F0', 89, 250, { src: `${USDA}: Vollmilch 88,1 %, fettarm 89,5 %` }),
  D('buttermilch', 'andere', 'Buttermilch', 'glass', '#F4F1E4', 90, 250, { src: `${USDA}: Buttermilch 90,1 %` }),
  D('smoothie', 'andere', 'Smoothie', 'bottle', '#EC6F8F', 86, 250, { src: 'berechnet aus ca. 12 g Zucker + 1,5 g Ballaststoffe/100 ml' }),
];

/** Defaults before the switch to water content (Nov 2026); entries saved with these get the new values. */
export const OLD_DEFAULT_PCT: Record<string, number> = {
  wasser: 100, sprudel: 100, 'wasser-flasche': 100, 'tee-kamille': 100, 'tee-fenchel': 100, 'tee-frucht': 100, 'tee-kraeuter': 100,
  'tee-gruen': 90, 'tee-schwarz': 90, 'kaffee-schwarz': 80, 'kaffee-milch': 85, americano: 85, latte: 90, cappuccino: 85,
  espresso: 50, kakao: 90, matcha: 90, 'matcha-latte': 90, 'saft-apfel': 90, 'saft-orange': 90, 'schorle-apfel': 100,
  'schorle-rhabarber': 100, 'schorle-johannisbeer': 100, 'schorle-maracuja': 100, 'schorle-traube': 100, cola: 85,
  'cola-zero': 95, fanta: 85, sprite: 85, mate: 80, eistee: 90, bier: -39, radler: -20, 'bier-af': 90, aperol: -63,
  lillet: -47, sekt: -87, 'wein-weiss': -95, 'wein-rose': -95, 'wein-rot': -103, gluehwein: -71, 'gin-tonic': -79,
  shot: -316, 'shot-likoer': -158, milch: 110, smoothie: 80,
};

export const MILK_OPTIONS: MilkOption[] = ([
  { id: 'kuh', name: 'Kuhmilch' },
  { id: 'hafer', name: 'Hafermilch' },
  { id: 'soja', name: 'Sojamilch' },
] satisfies MilkOption[]).map((o: MilkOption) => localize(o, 'milk', ['name']));

export const DEFAULT_QUICK: string[] = ['wasser', 'sprudel', 'tee-kraeuter', 'kaffee-milch', 'latte', 'schorle-apfel', 'bier'];

/* ------------------------------------------------------------------ drink icons */

function mix(hex: string, other: string, t: number): string {
  const p = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex), b = p(other);
  return '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * t).toString(16).padStart(2, '0')).join('');
}

export const safeColor = (c: unknown): string => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#5BC8F5');

const GL = '#E4F0F6';   // glass
const GR = '#F4F9FC';   // glass rim

/** Small flat drink illustration, 48x56. Only fixed shapes and validated colors, never user text. */
export function drinkIconBody(d: IconSpec): string {
  const c = safeColor(d.color);
  const lt = mix(c, '#ffffff', 0.45), dk = mix(c, '#000000', 0.22);
  const x = new Set<string>(d.x || []);
  let s = '';
  const extras = (top: number, left: number, right: number): string => {
    let e = '';
    if (x.has('ice')) e += `<rect x="${left + 4}" y="${top + 3}" width="8" height="8" rx="2" fill="#fff" opacity=".7" transform="rotate(-12 ${left + 8} ${top + 7})"/><rect x="${left + 13}" y="${top + 6}" width="7" height="7" rx="2" fill="#fff" opacity=".6"/>`;
    if (x.has('bubbles')) e += `<circle cx="${left + 6}" cy="${top + 14}" r="1.6" fill="#fff" opacity=".85"/><circle cx="${left + 12}" cy="${top + 22}" r="1.2" fill="#fff" opacity=".8"/><circle cx="${right - 7}" cy="${top + 10}" r="1.4" fill="#fff" opacity=".8"/><circle cx="${right - 10}" cy="${top + 20}" r="1" fill="#fff" opacity=".7"/>`;
    if (x.has('lemon')) e += `<circle cx="${right - 2}" cy="${top - 4}" r="6" fill="#F7E463" stroke="#E5C92E" stroke-width="1.5"/><path d="M${right - 2} ${top - 10}v12M${right - 8} ${top - 4}h12" stroke="#E5C92E" stroke-width="1"/>`;
    if (x.has('orange')) e += `<circle cx="${right - 2}" cy="${top - 4}" r="6" fill="#FFB74D" stroke="#F57C00" stroke-width="1.5"/><path d="M${right - 2} ${top - 10}v12M${right - 8} ${top - 4}h12" stroke="#F57C00" stroke-width="1"/>`;
    if (x.has('straw')) e += `<path d="M${right - 9} ${top + 6}L${right - 2} ${top - 12}l5 -2" stroke="#FF5C7A" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    return e;
  };
  const steam = x.has('steam') ? '<path d="M18 9c-2-3 2-4 0-7M25 9c-2-3 2-4 0-7" stroke="#C9D3DB" stroke-width="2" fill="none" stroke-linecap="round"/>' : '';
  switch (d.shape) {
    case 'mug':
      s = `${steam}<path d="M34 20h3.5a6 6 0 0 1 0 12H34" stroke="${dk}" stroke-width="4" fill="none"/>
        <path d="M7 14h28v26a10 10 0 0 1-10 10h-8A10 10 0 0 1 7 40Z" fill="${c}"/>
        <ellipse cx="21" cy="14" rx="14" ry="3.5" fill="${x.has('foam') ? '#F3E6D8' : lt}"/>
        <path d="M11 22v14" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".35"/>
        ${x.has('orange') ? '<circle cx="31" cy="13" r="5" fill="#FFB74D" stroke="#F57C00" stroke-width="1.4"/>' : ''}`;
      break;
    case 'togo':
      s = `<path d="M11 15h26l-3 35a3 3 0 0 1-3 2.7H17a3 3 0 0 1-3-2.7Z" fill="${c}"/>
        <path d="M12.5 27h23l-.8 10h-21.4Z" fill="#E8D6C3"/>
        <rect x="8" y="9" width="32" height="7" rx="3.5" fill="#F1ECE6"/><rect x="14" y="5" width="20" height="5" rx="2.5" fill="#E0D7CD"/>`;
      break;
    case 'latte':
      s = `<path d="M12 8h24l-2.5 41a3 3 0 0 1-3 2.8H17.5a3 3 0 0 1-3-2.8Z" fill="${GL}"/>
        <path d="M14.2 30h19.6l-1.2 19a2 2 0 0 1-2 1.8H17.4a2 2 0 0 1-2-1.8Z" fill="#F7F1E8"/>
        <path d="M13.6 21h20.8l-.6 9H14.2Z" fill="${c}"/>
        <path d="M13 12h22l-.6 9H13.6Z" fill="#FBF6EF"/>
        <ellipse cx="24" cy="8.5" rx="12" ry="2.4" fill="${GR}"/>`;
      break;
    case 'cappu':
      s = `<ellipse cx="24" cy="48" rx="20" ry="4.5" fill="#E7EDF2"/>
        <path d="M37 26h2.5a5 5 0 0 1 0 10H36" stroke="#DCE4EA" stroke-width="3.5" fill="none"/>
        <path d="M8 22h30v12a12 12 0 0 1-12 12h-6A12 12 0 0 1 8 34Z" fill="#F5F8FA"/>
        <ellipse cx="23" cy="22" rx="15" ry="4" fill="${c}"/>
        <path d="M23 25c-3-2-5-3.5-3-5 1.3-.9 2.4 0 3 .8.6-.8 1.7-1.7 3-.8 2 1.5 0 3-3 5Z" fill="#FBF6EF"/>`;
      break;
    case 'espresso':
      s = `<ellipse cx="24" cy="46" rx="16" ry="4" fill="#E7EDF2"/>
        <path d="M33 31h2a4 4 0 0 1 0 8h-2.5" stroke="#DCE4EA" stroke-width="3" fill="none"/>
        <path d="M13 28h21v8a8 8 0 0 1-8 8h-5a8 8 0 0 1-8-8Z" fill="#F5F8FA"/>
        <ellipse cx="23.5" cy="28" rx="10.5" ry="3" fill="${c}"/><ellipse cx="22" cy="27.6" rx="5" ry="1.2" fill="#B08968" opacity=".7"/>`;
      break;
    case 'bowl':
      s = `<path d="M5 24h38a19 19 0 0 1-19 22A19 19 0 0 1 5 24Z" fill="#EDE3D6"/>
        <ellipse cx="24" cy="24" rx="19" ry="5" fill="${c}"/><ellipse cx="24" cy="23.4" rx="11" ry="2.4" fill="${lt}"/>
        <rect x="16" y="45" width="16" height="5" rx="2" fill="#E0D3C2"/>`;
      break;
    case 'bottle':
      s = `<rect x="19" y="3" width="10" height="5" rx="1.5" fill="#E9EEF2"/>
        <path d="M20 8h8v6c6 3 8 7 8 12v22a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V26c0-5 2-9 8-12Z" fill="${GL}"/>
        <path d="M13.5 24h21v24a2.5 2.5 0 0 1-2.5 2.5H16a2.5 2.5 0 0 1-2.5-2.5Z" fill="${c}"/>
        <rect x="13.5" y="30" width="21" height="9" fill="#fff" opacity=".55"/>`;
      break;
    case 'beer':
      s = `<path d="M34 18h4a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5h-4" stroke="${GL}" stroke-width="4" fill="none"/>
        <path d="M8 12h28v36a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4Z" fill="${GL}"/>
        <path d="M10 18h24v29a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3Z" fill="${c}"/>
        <path d="M7 14c0-4 3-6 6-6 1-3 5-4 8-2 2-2 7-2 9 1 4-1 7 2 6 6v3H7Z" fill="#FFFDF5"/>
        <circle cx="16" cy="30" r="1.3" fill="#fff" opacity=".8"/><circle cx="25" cy="38" r="1.1" fill="#fff" opacity=".7"/><circle cx="20" cy="43" r="1" fill="#fff" opacity=".7"/>`;
      break;
    case 'wine':
      s = `<path d="M10 6h28c0 13-4 22-14 22S10 19 10 6Z" fill="${GL}"/>
        <path d="M11 13h26c-1 9-5 13.5-13 13.5S12 22 11 13Z" fill="${c}"/>
        <rect x="22.5" y="27" width="3" height="18" fill="${GL}"/><ellipse cx="24" cy="47" rx="10" ry="3" fill="${GL}"/>
        ${extras(13, 13, 35)}`;
      return s;
    case 'flute':
      s = `<path d="M15 3h18l-2 25a7 7 0 0 1-14 0Z" fill="${GL}"/>
        <path d="M16 10h16l-1.5 18a6.5 6.5 0 0 1-13 0Z" fill="${c}"/>
        <rect x="22.8" y="34" width="2.4" height="12" fill="${GL}"/><ellipse cx="24" cy="48" rx="8" ry="2.5" fill="${GL}"/>
        ${extras(8, 14, 32)}`;
      return s;
    case 'shot':
      s = `<path d="M13 18h22l-2.5 29a3 3 0 0 1-3 2.7h-11a3 3 0 0 1-3-2.7Z" fill="${GL}"/>
        <path d="M14.4 26h19.2l-1.8 20a2 2 0 0 1-2 1.8H18.2a2 2 0 0 1-2-1.8Z" fill="${c}"/>
        <ellipse cx="24" cy="26" rx="9.6" ry="1.8" fill="${lt}"/>`;
      break;
    case 'can':
      s = `<rect x="12" y="6" width="24" height="44" rx="5" fill="${c}"/>
        <rect x="13" y="5" width="22" height="5" rx="2.5" fill="#D9DEE3"/><rect x="13" y="46" width="22" height="5" rx="2.5" fill="#C9D0D6"/>
        <rect x="12" y="20" width="24" height="12" fill="${mix(c, '#ff2a2a', 0.55)}"/>
        <path d="M16 13v30" stroke="#fff" stroke-width="2" opacity=".3" stroke-linecap="round"/>`;
      break;
    case 'glass':
    default:
      s = `<path d="M9 9h30l-3.3 39a4 4 0 0 1-4 3.6H16.3a4 4 0 0 1-4-3.6Z" fill="${GL}"/>
        <path d="M10.4 17h27.2l-2.7 31a3 3 0 0 1-3 2.7H16.1a3 3 0 0 1-3-2.7Z" fill="${c}"/>
        <ellipse cx="24" cy="17" rx="13.6" ry="2.6" fill="${lt}"/>
        <ellipse cx="24" cy="9" rx="15" ry="2.5" fill="${GR}"/>
        ${extras(17, 11, 37)}`;
      return s;
  }
  return s;
}
/** The whole icon as markup (for the gallery); the app renders drinkIconBody inside its own <svg>. */
export const drinkIcon = (d: IconSpec): string => `<svg class="dicon" viewBox="0 0 48 56" aria-hidden="true">${drinkIconBody(d)}</svg>`;

/* ------------------------------------------------------------------ animals */
// Each animal: `body` = white shapes forming the silhouette (used as a mask, strokes allowed),
// `face(happy)` = details drawn on top. ViewBox 0 0 240 280, ground at ~y 268.
// top/bottom = vertical range the water fills.

const EYES = (lx: number, rx: number, y: number, happy: boolean): string => happy
  ? `<path class="ks" d="M${lx - 8} ${y + 2}q8 -10 16 0M${rx - 8} ${y + 2}q8 -10 16 0"/>`
  : `<ellipse class="k" cx="${lx}" cy="${y}" rx="7" ry="8.5"/><ellipse class="k" cx="${rx}" cy="${y}" rx="7" ry="8.5"/>
     <circle class="wt" cx="${lx + 2.5}" cy="${y - 3}" r="2.6"/><circle class="wt" cx="${rx + 2.5}" cy="${y - 3}" r="2.6"/>`;
const BLUSH = (lx: number, rx: number, y: number): string => `<ellipse class="pk" cx="${lx}" cy="${y}" rx="10" ry="5.5"/><ellipse class="pk" cx="${rx}" cy="${y}" rx="10" ry="5.5"/>`;
const CATNOSE = (x: number, y: number): string => `<path class="nose" d="M${x - 6} ${y}h12l-6 7Z"/><path class="ks thin" d="M${x} ${y + 7}q-5 8 -12 3M${x} ${y + 7}q5 8 12 3"/>`;
const WHISKERS = (x: number, y: number, w = 26): string => `<path class="ks whisk" d="M${x - 24} ${y}l-${w} -6M${x - 24} ${y + 7}l-${w} 2M${x + 24} ${y}l${w} -6M${x + 24} ${y + 7}l${w} 2"/>`;

const catHead = (cy: number): string => `<ellipse cx="120" cy="${cy}" rx="64" ry="54"/>
  <path stroke-width="14" d="M66 ${cy - 12}L71 ${cy - 70}L112 ${cy - 44}Z"/><path stroke-width="14" d="M174 ${cy - 12}L169 ${cy - 70}L128 ${cy - 44}Z"/>`;
const catFace = (cy: number, happy: boolean): string => `
  <path class="pk soft" d="M75 ${cy - 22}L77 ${cy - 58}L101 ${cy - 42}Z"/><path class="pk soft" d="M165 ${cy - 22}L163 ${cy - 58}L139 ${cy - 42}Z"/>
  ${EYES(97, 143, cy + 2, happy)}${BLUSH(80, 160, cy + 24)}${CATNOSE(120, cy + 15)}${WHISKERS(120, cy + 18)}`;

function hedgehogSpikes(): string {
  const pts: string[] = [];
  const n = 15;
  for (let i = 0; i <= n * 2; i++) {
    const a = Math.PI - (i / (n * 2)) * Math.PI * 0.86 - 0.04;
    const outer = i % 2 === 0;
    const rx = outer ? 100 : 80, ry = outer ? 92 : 72;
    pts.push(`${(110 + Math.cos(a) * rx).toFixed(1)} ${(232 - Math.sin(a) * ry).toFixed(1)}`);
  }
  return `<path d="M14 240L${pts.join('L')}L196 236Z"/>`;
}

export const ANIMALS: Animal[] = [
  {
    id: 'katze', name: 'Katze', desc: 'Deine treue Trinkkatze', top: 22, bottom: 272,
    body: `${catHead(100)}<ellipse cx="120" cy="160" rx="54" ry="52"/><ellipse cx="120" cy="208" rx="72" ry="60"/>
      <path fill="none" stroke-width="20" d="M184 244C232 242 238 184 210 162"/>
      <ellipse cx="94" cy="262" rx="22" ry="12"/><ellipse cx="146" cy="262" rx="22" ry="12"/>`,
    face: (h) => `${catFace(100, h)}<path class="ks whisk" d="M88 258v8M98 258v8M140 258v8M150 258v8"/>`,
  },
  {
    id: 'schlafkatze', name: 'Schlafkatze', desc: 'Eingerollt und zufrieden', top: 112, bottom: 272,
    body: `<ellipse cx="142" cy="208" rx="90" ry="58"/><ellipse cx="82" cy="216" rx="54" ry="46"/>
      <path stroke-width="14" d="M38 204L28 152L68 176Z"/><path stroke-width="14" d="M68 174L82 126L106 170Z"/>
      <path fill="none" stroke-width="22" d="M226 222C226 270 140 274 100 264"/>`,
    face: (h) => `<path class="pk soft" d="M42 194L36 164L60 178Z"/><path class="pk soft" d="M76 172L84 142L98 170Z"/>
      <path class="ks" d="M56 220q8 6 16 0M92 220q8 6 16 0"/>${BLUSH(54, 116, 236)}
      <path class="nose" d="M77 228h10l-5 6Z"/>
      ${h ? '<path class="heart" d="M176 122c-6-5-12-9-7-14 3-3 6-1 7 1 1-2 4-4 7-1 5 5-1 9-7 14Z"/><path class="heart" d="M200 96c-4-3.5-8-6-5-9.5 2-2 4-.7 5 .7 1-1.4 3-2.7 5-.7 3 3.5-1 6-5 9.5Z"/>'
        : '<text class="zz" x="150" y="128">z</text><text class="zz big" x="170" y="104">Z</text><text class="zz" x="196" y="84">z</text>'}`,
  },
  {
    id: 'winkekatze', name: 'Winkekatze', desc: 'Bringt Glück und Wasser', top: 22, bottom: 272,
    body: `${catHead(100)}<ellipse cx="120" cy="160" rx="54" ry="52"/><ellipse cx="120" cy="208" rx="72" ry="60"/>
      <path fill="none" stroke-width="26" d="M184 196C214 180 214 150 204 128"/><ellipse cx="204" cy="118" rx="20" ry="22"/>
      <ellipse cx="94" cy="262" rx="22" ry="12"/><ellipse cx="146" cy="262" rx="22" ry="12"/>`,
    face: (h) => `${catFace(100, h)}
      <path class="collar" d="M72 146Q120 176 168 146"/><circle class="bell" cx="120" cy="168" r="10"/><path class="ks thin" d="M113 168h14"/>
      <circle class="pk" cx="204" cy="122" r="7"/><circle class="pk" cx="194" cy="106" r="3.5"/><circle class="pk" cx="204" cy="102" r="3.5"/><circle class="pk" cx="214" cy="106" r="3.5"/>`,
  },
  {
    id: 'kartonkatze', name: 'Kartonkatze', desc: 'If it fits, it sits', top: 46, bottom: 266,
    body: `<ellipse cx="120" cy="130" rx="64" ry="52"/>
      <path stroke-width="14" d="M66 118L71 62L112 88Z"/><path stroke-width="14" d="M174 118L169 62L128 88Z"/>
      <rect x="36" y="160" width="168" height="106" rx="8"/>
      <path d="M36 160L14 130L56 126L72 160Z"/><path d="M204 160L226 130L184 126L168 160Z"/>
      <ellipse cx="90" cy="162" rx="18" ry="11"/><ellipse cx="150" cy="162" rx="18" ry="11"/>`,
    face: (h) => `<path class="pk soft" d="M75 108L77 72L101 88Z"/><path class="pk soft" d="M165 108L163 72L139 88Z"/>
      ${EYES(97, 143, 126, h)}${BLUSH(80, 158, 146)}${CATNOSE(120, 138)}
      <path class="ks whisk" d="M36 172H204M120 172v94M84 158v8M94 158v8M146 158v8M156 158v8"/>
      <path class="ks whisk" d="M60 210h20M60 222h12"/>`,
  },
  {
    id: 'hase', name: 'Hase', desc: 'Hoppelt zum nächsten Glas', top: 12, bottom: 272,
    body: `<ellipse cx="98" cy="62" rx="16" ry="48" transform="rotate(-10 98 62)"/><ellipse cx="142" cy="62" rx="16" ry="48" transform="rotate(10 142 62)"/>
      <ellipse cx="120" cy="134" rx="52" ry="46"/><ellipse cx="120" cy="210" rx="68" ry="58"/>
      <circle cx="190" cy="236" r="18"/><ellipse cx="88" cy="262" rx="26" ry="11"/><ellipse cx="152" cy="262" rx="26" ry="11"/>`,
    face: (h) => `<ellipse class="pk soft" cx="98" cy="66" rx="7" ry="34" transform="rotate(-10 98 66)"/><ellipse class="pk soft" cx="142" cy="66" rx="7" ry="34" transform="rotate(10 142 66)"/>
      ${EYES(100, 140, 132, h)}${BLUSH(84, 156, 152)}
      <ellipse class="nose" cx="120" cy="146" rx="6" ry="4.5"/><path class="ks thin" d="M120 150v5q-5 6 -10 2M120 155q5 6 10 2"/>
      <rect class="tooth" x="115" y="158" width="10" height="8" rx="2"/>`,
  },
  {
    id: 'pinguin', name: 'Pinguin', desc: 'Liebt kaltes Wasser', top: 40, bottom: 272,
    body: `<circle cx="120" cy="94" r="54"/><ellipse cx="120" cy="184" rx="72" ry="80"/>
      <ellipse cx="50" cy="176" rx="15" ry="46" transform="rotate(20 50 176)"/><ellipse cx="190" cy="176" rx="15" ry="46" transform="rotate(-20 190 176)"/>`,
    face: (h) => `<ellipse class="belly" cx="120" cy="196" rx="48" ry="62"/>
      ${EYES(100, 140, 92, h)}${BLUSH(84, 156, 112)}
      <path class="beak" d="M108 104h24l-12 13Z"/>
      <ellipse class="beak" cx="96" cy="266" rx="20" ry="7"/><ellipse class="beak" cx="144" cy="266" rx="20" ry="7"/>`,
  },
  {
    id: 'fuchs', name: 'Fuchs', desc: 'Schlau genug zu trinken', top: 26, bottom: 272,
    body: `<path d="M56 92Q120 64 184 92Q166 150 120 162Q74 150 56 92Z"/>
      <path stroke-width="12" d="M62 98L58 32L108 74Z"/><path stroke-width="12" d="M178 98L182 32L132 74Z"/>
      <ellipse cx="116" cy="208" rx="60" ry="60"/>
      <path d="M150 262C214 266 240 214 226 160C220 140 198 146 200 170C202 206 186 232 150 238Z"/>
      <ellipse cx="94" cy="262" rx="20" ry="10"/><ellipse cx="138" cy="262" rx="20" ry="10"/>`,
    face: (h) => `<path class="pk soft" d="M68 88L66 46L98 74Z"/><path class="pk soft" d="M172 88L174 46L142 74Z"/>
      <path class="belly" d="M58 96Q88 138 120 160Q152 138 182 96Q150 124 120 128Q90 124 58 96Z"/>
      <path class="belly" d="M226 160C220 140 198 146 200 170C204 168 214 160 226 160Z"/>
      ${EYES(98, 142, 108, h)}<ellipse class="k" cx="120" cy="148" rx="7" ry="5"/>${BLUSH(82, 158, 128)}`,
  },
  {
    id: 'panda', name: 'Panda', desc: 'Bambus? Lieber Tee.', top: 36, bottom: 272,
    body: `<circle cx="66" cy="60" r="22"/><circle cx="174" cy="60" r="22"/>
      <ellipse cx="120" cy="106" rx="66" ry="56"/><ellipse cx="120" cy="204" rx="76" ry="64"/>
      <ellipse cx="80" cy="258" rx="26" ry="14"/><ellipse cx="160" cy="258" rx="26" ry="14"/>`,
    face: (h) => `<circle class="patch" cx="66" cy="60" r="22"/><circle class="patch" cx="174" cy="60" r="22"/>
      <ellipse class="patch" cx="92" cy="110" rx="16" ry="21" transform="rotate(28 92 110)"/><ellipse class="patch" cx="148" cy="110" rx="16" ry="21" transform="rotate(-28 148 110)"/>
      ${h ? '<path class="ks wtline" d="M86 110q7 -8 14 0M140 110q7 -8 14 0"/>' : '<circle class="wt" cx="94" cy="108" r="6"/><circle class="wt" cx="146" cy="108" r="6"/><circle class="k" cx="95" cy="109" r="3"/><circle class="k" cx="147" cy="109" r="3"/>'}
      <ellipse class="k" cx="120" cy="128" rx="8" ry="5.5"/><path class="ks thin" d="M120 133q-5 7 -11 3M120 133q5 7 11 3"/>${BLUSH(80, 160, 136)}
      <ellipse class="patch" cx="80" cy="258" rx="26" ry="14"/><ellipse class="patch" cx="160" cy="258" rx="26" ry="14"/>`,
  },
  {
    id: 'igel', name: 'Igel', desc: 'Stachelig, aber durstig', top: 136, bottom: 270,
    body: `${hedgehogSpikes()}<ellipse cx="112" cy="236" rx="96" ry="34"/>
      <path d="M150 196Q206 196 230 234Q206 262 150 262Z"/>
      <ellipse cx="74" cy="266" rx="14" ry="6"/><ellipse cx="150" cy="266" rx="14" ry="6"/>`,
    face: (h) => `<path class="belly" d="M150 200Q204 200 228 234Q204 260 150 260Q132 230 150 200Z"/>
      ${h ? '<path class="ks" d="M178 222q7 -8 14 0"/>' : '<circle class="k" cx="186" cy="222" r="6.5"/><circle class="wt" cx="188" cy="219.5" r="2.2"/>'}
      <circle class="k" cx="230" cy="234" r="7"/><ellipse class="pk" cx="190" cy="242" rx="9" ry="5"/><path class="ks thin" d="M206 244q6 4 12 0"/>
      <path class="ks whisk" d="M60 186l10 12M88 168l6 14M118 160l2 14M40 214l12 8M74 210l6 10M104 196l4 12M134 186l2 12"/>`,
  },
  {
    id: 'ente', name: 'Ente', desc: 'Quak! Noch ein Schluck.', top: 70, bottom: 268,
    body: `<ellipse cx="134" cy="214" rx="88" ry="52"/><path d="M196 196L232 150L224 214Z"/>
      <ellipse cx="96" cy="168" rx="36" ry="44"/><circle cx="92" cy="118" r="46"/>`,
    face: (h) => `<path class="beak" d="M50 122Q22 124 24 138Q40 150 62 138Z"/>
      ${h ? '<path class="ks" d="M74 112q8 -9 16 0"/>' : '<circle class="k" cx="82" cy="110" r="7"/><circle class="wt" cx="84.5" cy="107" r="2.5"/>'}
      <ellipse class="pk" cx="78" cy="136" rx="10" ry="5.5"/>
      <path class="ks whisk" d="M120 206Q160 196 190 214Q164 238 128 228"/>
      <path class="beak" d="M100 262h26l-6 8h-14Z"/><path class="beak" d="M150 262h26l-6 8h-14Z"/>`,
  },
  {
    id: 'wal', name: 'Wal', desc: 'Trinkt am meisten von allen', top: 112, bottom: 266,
    body: `<path d="M18 206C18 140 92 118 152 134C186 144 198 168 204 190L230 156C240 184 238 210 222 224C236 236 240 254 232 262C218 250 200 242 192 238C162 264 98 272 58 260C32 252 18 234 18 206Z"/>
      <ellipse cx="96" cy="246" rx="26" ry="11" transform="rotate(24 96 246)"/>`,
    face: (h) => `<path class="belly" d="M30 230C60 262 130 266 176 244C130 254 70 252 30 230Z"/>
      <path class="spout" d="M74 112c-10-12-4-24 0-30 4 6 10 18 0 30ZM60 100c-12-4-14-12-14-18 6 2 14 6 14 18ZM88 100c12-4 14-12 14-18-6 2-14 6-14 18Z"/>
      ${h ? '<path class="ks" d="M52 190q8 -9 16 0"/>' : '<circle class="k" cx="60" cy="188" r="7"/><circle class="wt" cx="62.5" cy="185" r="2.5"/>'}
      <path class="ks thin" d="M34 210q16 14 36 6"/><ellipse class="pk" cx="78" cy="206" rx="10" ry="5"/>`,
  },
  {
    id: 'eule', name: 'Eule', desc: 'Weise trinkt genug', top: 44, bottom: 272,
    body: `<ellipse cx="120" cy="170" rx="78" ry="98"/>
      <path stroke-width="10" d="M58 112L50 52L84 86Z"/><path stroke-width="10" d="M182 112L190 52L156 86Z"/>`,
    face: (h) => `<circle class="belly strong" cx="90" cy="128" r="28"/><circle class="belly strong" cx="150" cy="128" r="28"/>
      ${h ? '<path class="ks" d="M80 132q10 -11 20 0M140 132q10 -11 20 0"/>' : '<circle class="k" cx="92" cy="130" r="11"/><circle class="k" cx="148" cy="130" r="11"/><circle class="wt" cx="96" cy="126" r="3.5"/><circle class="wt" cx="152" cy="126" r="3.5"/>'}
      <path class="beak" d="M112 150h16l-8 14Z"/>
      <path class="ks whisk" d="M98 192q8 8 16 0M126 192q8 8 16 0M84 212q8 8 16 0M112 212q8 8 16 0M140 212q8 8 16 0M98 232q8 8 16 0M126 232q8 8 16 0"/>
      <path class="ks whisk" d="M48 160Q40 210 70 250M192 160Q200 210 170 250"/>
      <path class="beak" d="M96 264h20l-4 7h-12Z"/><path class="beak" d="M124 264h20l-4 7h-12Z"/>`,
  },
  {
    id: 'wombat', name: 'Wombat', desc: 'Klein, rund, immer durstig', top: 70, bottom: 272,
    body: `<circle cx="72" cy="94" r="17"/><circle cx="168" cy="94" r="17"/>
      <ellipse cx="120" cy="136" rx="68" ry="56"/><ellipse cx="120" cy="214" rx="94" ry="58"/>
      <ellipse cx="74" cy="262" rx="26" ry="11"/><ellipse cx="166" cy="262" rx="26" ry="11"/>`,
    face: (h) => `<circle class="pk soft" cx="72" cy="94" r="8"/><circle class="pk soft" cx="168" cy="94" r="8"/>
      ${h ? '<path class="ks" d="M88 128q8 -9 16 0M136 128q8 -9 16 0"/>' : '<circle class="k" cx="96" cy="126" r="6.5"/><circle class="k" cx="144" cy="126" r="6.5"/><circle class="wt" cx="98" cy="123.5" r="2.2"/><circle class="wt" cx="146" cy="123.5" r="2.2"/>'}
      <path class="k" d="M107 144q13 -5 26 0q3 10 -13 13q-16 -3 -13 -13Z"/>
      <path class="ks thin" d="M120 157v6q-6 6 -12 2M120 163q6 6 12 2"/>${BLUSH(78, 162, 150)}
      <path class="ks whisk" d="M58 262v-8M68 262v-8M156 262v-8M166 262v-8"/>`,
  },
  {
    id: 'erdmaennchen', name: 'Erdmännchen', desc: 'Hält Wache am Wasserglas', top: 26, bottom: 272,
    body: `<ellipse cx="120" cy="66" rx="34" ry="30"/><circle cx="90" cy="54" r="9"/><circle cx="150" cy="54" r="9"/>
      <ellipse cx="120" cy="92" rx="18" ry="14"/>
      <ellipse cx="120" cy="164" rx="42" ry="78"/><ellipse cx="120" cy="226" rx="50" ry="40"/>
      <path fill="none" stroke-width="14" d="M156 252Q206 272 224 236"/>
      <ellipse cx="102" cy="266" rx="18" ry="7"/><ellipse cx="138" cy="266" rx="18" ry="7"/>`,
    face: (h) => `<ellipse class="patch" cx="105" cy="64" rx="10" ry="8" transform="rotate(-15 105 64)"/><ellipse class="patch" cx="135" cy="64" rx="10" ry="8" transform="rotate(15 135 64)"/>
      ${h ? '<path class="ks wtline thin" d="M100 66q5 -6 10 0M130 66q5 -6 10 0"/>' : '<circle class="wt" cx="106" cy="63" r="3"/><circle class="wt" cx="136" cy="63" r="3"/>'}
      <ellipse class="k" cx="120" cy="94" rx="6" ry="4"/><path class="ks thin" d="M120 98v3q-4 4 -8 1M120 101q4 4 8 1"/>
      <ellipse class="pk" cx="98" cy="80" rx="7" ry="4"/><ellipse class="pk" cx="142" cy="80" rx="7" ry="4"/>
      <ellipse class="belly" cx="120" cy="178" rx="24" ry="56"/>
      <path class="ks whisk" d="M90 128q8 14 22 14M150 128q-8 14 -22 14"/>`,
  },
  {
    id: 'koala', name: 'Koala', desc: 'Schläft viel, trinkt mehr', top: 46, bottom: 272,
    body: `<circle cx="58" cy="86" r="36"/><circle cx="182" cy="86" r="36"/>
      <ellipse cx="120" cy="118" rx="66" ry="56"/><ellipse cx="120" cy="210" rx="68" ry="62"/>
      <ellipse cx="86" cy="262" rx="24" ry="11"/><ellipse cx="154" cy="262" rx="24" ry="11"/>`,
    face: (h) => `<circle class="belly" cx="58" cy="88" r="20"/><circle class="belly" cx="182" cy="88" r="20"/>
      ${EYES(92, 148, 112, h)}${BLUSH(76, 164, 140)}
      <ellipse class="k" cx="120" cy="132" rx="15" ry="20"/><ellipse class="wt" cx="115" cy="124" rx="4" ry="6" opacity=".5"/>
      <path class="ks thin" d="M110 160q10 6 20 0"/>`,
  },
  {
    id: 'otter', name: 'Otter', desc: 'Schwimmt am liebsten', top: 40, bottom: 272,
    body: `<circle cx="82" cy="62" r="11"/><circle cx="158" cy="62" r="11"/>
      <ellipse cx="120" cy="92" rx="50" ry="44"/><ellipse cx="120" cy="180" rx="58" ry="82"/>
      <path fill="none" stroke-width="22" d="M160 248Q214 268 228 222"/>
      <ellipse cx="96" cy="266" rx="20" ry="8"/><ellipse cx="144" cy="266" rx="20" ry="8"/>`,
    face: (h) => `<ellipse class="belly" cx="120" cy="110" rx="32" ry="20"/>
      ${EYES(100, 140, 84, h)}
      <ellipse class="k" cx="120" cy="100" rx="9" ry="6"/><path class="ks thin" d="M120 106v4q-6 6 -12 2M120 110q6 6 12 2"/>
      <path class="ks whisk" d="M92 106l-26 -4M92 112l-26 4M148 106l26 -4M148 112l26 4"/>
      <ellipse class="belly" cx="120" cy="196" rx="34" ry="56"/>
      <ellipse class="shell" cx="120" cy="150" rx="18" ry="13"/><path class="ks whisk" d="M110 144l10 14l10 -14M120 140v18"/>
      <ellipse class="paw" cx="100" cy="152" rx="12" ry="9"/><ellipse class="paw" cx="140" cy="152" rx="12" ry="9"/>`,
  },
  {
    id: 'capybara', name: 'Capybara', desc: 'Die Ruhe selbst', top: 86, bottom: 270,
    body: `<ellipse cx="140" cy="206" rx="88" ry="60"/>
      <path d="M30 150Q30 108 74 104Q118 102 122 150L122 196Q80 210 44 190Q28 176 30 150Z"/>
      <ellipse cx="96" cy="108" rx="12" ry="10"/>
      <ellipse cx="80" cy="262" rx="18" ry="9"/><ellipse cx="190" cy="262" rx="18" ry="9"/>`,
    face: (h) => `<circle class="beak" cx="72" cy="96" r="15"/><path class="leaf" d="M72 81q8 -10 18 -6q-6 10 -18 6Z"/>
      ${h ? '<path class="ks" d="M58 140q8 -7 16 0"/>' : '<path class="ks" d="M58 140h16"/>'}
      <ellipse class="k" cx="38" cy="160" rx="4" ry="3"/><path class="ks thin" d="M36 176q10 6 22 2"/>
      <ellipse class="pk" cx="70" cy="160" rx="10" ry="5"/>`,
  },
  {
    id: 'frosch', name: 'Frosch', desc: 'Quakt nach Wasser', top: 80, bottom: 270,
    body: `<circle cx="76" cy="114" r="28"/><circle cx="164" cy="114" r="28"/>
      <ellipse cx="120" cy="160" rx="82" ry="52"/><ellipse cx="120" cy="214" rx="92" ry="54"/>
      <ellipse cx="62" cy="262" rx="30" ry="10"/><ellipse cx="178" cy="262" rx="30" ry="10"/>`,
    face: (h) => `<circle class="belly strong" cx="76" cy="112" r="17"/><circle class="belly strong" cx="164" cy="112" r="17"/>
      ${h ? '<path class="ks" d="M68 114q8 -9 16 0M156 114q8 -9 16 0"/>' : '<circle class="k" cx="78" cy="114" r="8"/><circle class="k" cx="166" cy="114" r="8"/><circle class="wt" cx="81" cy="111" r="2.6"/><circle class="wt" cx="169" cy="111" r="2.6"/>'}
      <path class="ks" d="M88 168q32 22 64 0"/>${BLUSH(70, 170, 160)}
      <ellipse class="belly" cx="120" cy="222" rx="54" ry="34"/>`,
  },
];

ANIMALS.forEach((a) => localize(a, 'animal', ['name', 'desc']));

export const animalById = (id: string): Animal => ANIMALS.find((a) => a.id === id) || ANIMALS[0]!;

const WAVE = 'M0 0Q30 -8 60 0T120 0T180 0T240 0T300 0T360 0T420 0T480 0V420H0Z';

/** Water level (SVG y) for a fill fraction. */
export function levelY(a: Pick<Animal, 'top' | 'bottom'>, frac: number): number {
  const f = Math.max(0, Math.min(1.08, frac));
  if (f <= 0) return a.bottom + 14;
  return a.bottom - (a.bottom - a.top + 12) * f;
}

/** Animal silhouette filled with water. `uid` keeps mask ids unique on a page. */
export function animalSVG(a: Animal, frac: number, uid: number, { happy = false, bubbles = true }: { happy?: boolean; bubbles?: boolean } = {}): string {
  const m = `m-${a.id}-${uid}`;
  const bub = bubbles ? `<g class="bubbles"><circle cx="70" cy="40" r="4"/><circle cx="130" cy="70" r="3"/><circle cx="160" cy="30" r="5"/><circle cx="100" cy="90" r="2.5"/></g>` : '';
  return `<svg class="animal" viewBox="0 0 240 280" role="img" aria-label="${a.name}">
    <defs><mask id="${m}" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="280">
      <g fill="#fff" stroke="#fff" stroke-width="0" stroke-linejoin="round" stroke-linecap="round">${a.body}</g>
    </mask></defs>
    <ellipse class="shadow" cx="120" cy="272" rx="92" ry="7"/>
    <g mask="url(#${m})">
      <rect class="empty" width="240" height="280"/>
      <g class="water" data-top="${a.top}" data-bottom="${a.bottom}" transform="translate(0 ${levelY(a, frac).toFixed(1)})">
        <g class="wv back"><path d="${WAVE}"/></g>
        <g class="wv front"><path d="${WAVE}"/></g>
        ${bub}
      </g>
    </g>
    <g class="face">${a.face(happy)}</g>
  </svg>`;
}
