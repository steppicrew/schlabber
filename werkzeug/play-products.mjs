#!/usr/bin/env node
// Creates or updates the one Play product, "pro" (Schlabber Pro), and activates it. Safe to rerun:
// the product is patched in place, so changing the price or a text here and running it again is the
// whole procedure.
//
//   node werkzeug/play-products.mjs --dry-run   # show what would be sent
//   node werkzeug/play-products.mjs
//
// The price is the German one INCLUDING VAT. Play's conversion takes a net price, so it is converted
// back from that and every other region gets Play's own rounding; Germany is pinned to the cent.
//
// The id is permanent (Play never frees a product id) and must match PRODUCT in ProPlugin.java. It is
// non-consumable because the app acknowledges and never consumes it.
//
// Ported from the beer counter's scripts/play-products.mjs, with the same quirks: the new one-time
// products API only; patching answers on `onetimeproducts`, reading and activating on
// `oneTimeProducts`. Play refuses to create any product until it holds a bundle that declares
// com.android.vending.BILLING — upload such a build to a testing track first. A merchant account
// (payments profile) must be set up in the Play Console as well.
//
// Auth: PLAY_SERVICE_ACCOUNT_JSON in .env, as for play-upload.mjs.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { google } from 'googleapis';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.argv.includes('--dry-run');
const packageName = JSON.parse(readFileSync(resolve(root, 'capacitor.config.json'), 'utf8')).appId;

const PRODUCT = 'pro';
const OPTION = 'pro';
const PRICE_DE = 1.99;
const VAT_DE = 0.19;

/** Per Play language: title and description (max 55 / 200 characters). */
const LISTINGS = {
  'de-DE': ['Schlabber Pro', 'Einmal kaufen, für immer: Export als Tabelle (CSV) und als Bericht (PDF) – und alle künftigen Pro-Funktionen ohne Aufpreis.'],
  'en-US': ['Schlabber Pro', 'Buy once, keep forever: export as a table (CSV) and as a report (PDF) – and every future Pro feature at no extra cost.'],
  'fr-FR': ['Schlabber Pro', 'Un achat, pour toujours : export en tableau (CSV) et en rapport (PDF) – et toutes les futures fonctions Pro sans supplément.'],
  'es-ES': ['Schlabber Pro', 'Compra una vez, para siempre: exporta como tabla (CSV) y como informe (PDF), y todas las futuras funciones Pro sin coste extra.'],
  'it-IT': ['Schlabber Pro', 'Acquista una volta, per sempre: esporta come tabella (CSV) e come report (PDF), e tutte le future funzioni Pro senza costi aggiuntivi.'],
  'nl-NL': ['Schlabber Pro', 'Eén keer kopen, voor altijd: export als tabel (CSV) en als rapport (PDF) – en alle toekomstige Pro-functies zonder meerprijs.'],
  'pl-PL': ['Schlabber Pro', 'Kup raz, na zawsze: eksport jako tabela (CSV) i raport (PDF) – oraz wszystkie przyszłe funkcje Pro bez dopłat.'],
  'pt-PT': ['Schlabber Pro', 'Compre uma vez, para sempre: exportação em tabela (CSV) e em relatório (PDF) – e todas as futuras funções Pro sem custo extra.'],
  'cs-CZ': ['Schlabber Pro', 'Jednou koupit, navždy: export jako tabulka (CSV) a jako zpráva (PDF) – a všechny budoucí funkce Pro bez příplatku.'],
  'sk': ['Schlabber Pro', 'Raz kúpiť, navždy: export ako tabuľka (CSV) a ako správa (PDF) – a všetky budúce funkcie Pro bez príplatku.'],
  'da-DK': ['Schlabber Pro', 'Køb én gang, for altid: eksport som tabel (CSV) og som rapport (PDF) – og alle fremtidige Pro-funktioner uden merpris.'],
  'sv-SE': ['Schlabber Pro', 'Köp en gång, för alltid: export som tabell (CSV) och som rapport (PDF) – och alla framtida Pro-funktioner utan extra kostnad.'],
  'no-NO': ['Schlabber Pro', 'Kjøp én gang, for alltid: eksport som tabell (CSV) og som rapport (PDF) – og alle fremtidige Pro-funksjoner uten tillegg.'],
  'fi-FI': ['Schlabber Pro', 'Osta kerran, ikuisesti: vienti taulukkona (CSV) ja raporttina (PDF) – ja kaikki tulevat Pro-ominaisuudet ilman lisähintaa.'],
  'hu-HU': ['Schlabber Pro', 'Egyszer megveszed, örökre a tiéd: exportálás táblázatként (CSV) és jelentésként (PDF) – és minden jövőbeli Pro funkció felár nélkül.'],
  'ro': ['Schlabber Pro', 'Cumperi o dată, pentru totdeauna: export ca tabel (CSV) și ca raport (PDF) – și toate funcțiile Pro viitoare fără cost suplimentar.'],
  'hr': ['Schlabber Pro', 'Kupi jednom, zauvijek: izvoz kao tablica (CSV) i kao izvješće (PDF) – i sve buduće Pro značajke bez doplate.'],
  'bg': ['Schlabber Pro', 'Купуваш веднъж, завинаги: износ като таблица (CSV) и като отчет (PDF) – и всички бъдещи Pro функции без доплащане.'],
  'el-GR': ['Schlabber Pro', 'Αγοράζεις μία φορά, για πάντα: εξαγωγή ως πίνακας (CSV) και ως αναφορά (PDF) – και όλες οι μελλοντικές λειτουργίες Pro χωρίς επιπλέον κόστος.'],
  'uk': ['Schlabber Pro', 'Купуєш один раз — назавжди: експорт як таблиця (CSV) і як звіт (PDF), а також усі майбутні функції Pro без доплати.'],
  'tr-TR': ['Schlabber Pro', 'Bir kez al, sonsuza dek: tablo (CSV) ve rapor (PDF) olarak dışa aktarma – ve gelecekteki tüm Pro özellikleri ek ücret olmadan.'],
  'ru-RU': ['Schlabber Pro', 'Покупаешь один раз — навсегда: экспорт в таблицу (CSV) и в отчёт (PDF), а также все будущие функции Pro без доплаты.'],
  'ja-JP': ['Schlabber Pro', '一度の購入でずっと使えます：表（CSV）とレポート（PDF）での書き出し、そして今後のすべてのPro機能も追加料金なし。'],
  'zh-CN': ['Schlabber Pro', '一次购买，永久使用：导出为表格（CSV）和报告（PDF），以及今后所有 Pro 功能，无需额外付费。'],
};

for (const [lang, [title, description]] of Object.entries(LISTINGS)) {
  if (title.length > 55 || description.length > 200) throw new Error(`${lang}: title or description too long (${title.length}/${description.length})`);
}

/** Google's Money: whole units plus nanos. */
function money(currencyCode, amount) {
  const units = Math.trunc(amount);
  return { currencyCode, units: String(units), nanos: Math.round((amount - units) * 1e9) };
}

console.log(`Package  ${packageName}`);
console.log(`  ${PRODUCT}  ${PRICE_DE.toFixed(2)} EUR (DE, incl. VAT)  ${Object.keys(LISTINGS).length} languages`);
if (dryRun) { console.log('\nDry run complete.'); process.exit(0); }

// .env as the shell would read it, without expansion beyond $HOME (as in play-upload.mjs).
const env = { ...Object.fromEntries((existsSync(resolve(root, '.env')) ? readFileSync(resolve(root, '.env'), 'utf8') : '')
  .split('\n').map((l) => l.match(/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/)).filter(Boolean)
  .map(([, k, v]) => [k, v.trim().replace(/^["']|["']$/g, '').replace('$HOME', process.env.HOME)])), ...process.env };
const keyFile = env.PLAY_SERVICE_ACCOUNT_JSON;
if (!keyFile || !existsSync(keyFile)) throw new Error('PLAY_SERVICE_ACCOUNT_JSON missing or not found (see .env.example)');

const auth = new google.auth.GoogleAuth({ keyFile, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
const client = await auth.getClient();
const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}`;

async function api(url, method = 'GET', data) {
  try { return (await client.request({ url, method, data })).data; }
  catch (error) { throw new Error(`${method} ${url.replace(base, '')}: ${error.response?.data?.error?.message ?? error.message}`); }
}

const net = Math.round((PRICE_DE / (1 + VAT_DE)) * 100) / 100;
const converted = await api(`${base}/pricing:convertRegionPrices`, 'POST', { price: money('EUR', net) });
const regions = Object.entries(converted.convertedRegionPrices)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([regionCode, region]) => ({ regionCode, price: regionCode === 'DE' ? money('EUR', PRICE_DE) : region.price, availability: 'AVAILABLE' }));
const others = converted.convertedOtherRegionsPrice;

const product = {
  packageName,
  productId: PRODUCT,
  listings: Object.entries(LISTINGS).map(([languageCode, [title, description]]) => ({ languageCode, title, description })),
  purchaseOptions: [{
    purchaseOptionId: OPTION,
    // legacy-compatible so BillingClient's plain one-time flow can buy it
    buyOption: { legacyCompatible: true, multiQuantityEnabled: false },
    regionalPricingAndAvailabilityConfigs: regions,
    newRegionsConfig: { usdPrice: others.usdPrice, eurPrice: others.eurPrice, availability: 'AVAILABLE' },
  }],
};
const query = new URLSearchParams({ allowMissing: 'true', updateMask: 'listings,purchaseOptions', 'regionsVersion.version': converted.regionVersion.version });
await api(`${base}/onetimeproducts/${PRODUCT}?${query}`, 'PATCH', product);
await api(`${base}/oneTimeProducts/${PRODUCT}/purchaseOptions:batchUpdateStates`, 'POST', {
  requests: [{ activatePurchaseOptionRequest: { packageName, productId: PRODUCT, purchaseOptionId: OPTION } }],
});
const state = await api(`${base}/oneTimeProducts/${PRODUCT}`);
for (const o of state.purchaseOptions ?? []) {
  console.log(`  ${PRODUCT}/${o.purchaseOptionId}: ${o.state ?? '?'}, ${o.regionalPricingAndAvailabilityConfigs?.length ?? 0} regions, DE ${PRICE_DE.toFixed(2)} EUR`);
}
