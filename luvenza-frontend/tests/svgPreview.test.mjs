import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { schemaForCategory } = require('../../luvenza-backend/config/customizationSchema.js');

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(frontend, 'node_modules', '.cache', `garment-preview-${randomUUID()}.mjs`);
let GarmentPreview;

async function render(choices, extra = {}) {
  if (!GarmentPreview) {
    await fs.mkdir(path.dirname(output), { recursive: true });
    await build({ entryPoints: [path.join(frontend, 'src/components/GarmentPreview.jsx')], outfile: output, bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', logLevel: 'silent' });
    GarmentPreview = (await import(pathToFileURL(output).href)).default;
  }
  return renderToStaticMarkup(createElement(GarmentPreview, { category: 'dress', choices, ...extra }));
}

test('SVG preview renders unique geometry for sleeve, neckline and silhouette choices', async () => {
  try {
    const base = { sleeveLength: { visual: 'short' } };
    const round = await render({ ...base, neck: { visual: 'round' }, sleeve: { visual: 'short' }, silhouette: { visual: 'aline' } });
    const sweetheart = await render({ ...base, neck: { visual: 'sweetheart' }, sleeve: { visual: 'puff' }, silhouette: { visual: 'mermaid' } });
    assert.match(round, /<svg[^>]+role="img"/);
    assert.match(round, /data-preview-neck="round"/);
    assert.match(sweetheart, /data-preview-neck="sweetheart"/);
    assert.match(sweetheart, /data-preview-sleeve="puff"/);
    assert.notEqual(round, sweetheart);
    const back = await render({ backNeck: { visual: 'deepv' } }, { view: 'back' });
    assert.match(back, /data-preview-view="back"/);
    assert.match(back, /data-preview-neck="deepv"/);
    assert.notEqual(back, round);
  } finally { await fs.rm(output, { force: true }); }
});

test('fabric, pattern and measurements change the rendered garment', async () => {
  try {
    const first = await render({ fabric: { visual: 'linen' }, pattern: { visual: 'stripes' } });
    const second = await render({ fabric: { visual: 'velvet' }, pattern: { visual: 'dots' } }, { measurements: { bust: 110, waist: 90, hip: 115, unit: 'cm' } });
    assert.match(first, /data-preview-fabric="linen"/);
    assert.match(second, /data-preview-pattern="dots"/);
    assert.notEqual(first, second);
  } finally { await fs.rm(output, { force: true }); }
});

test('legacy string values retain Antique Gold, three-quarter sleeves and neckline visuals', async () => {
  try {
    const antique = await render({ color: 'Antique Gold', sleeve: 'Three-Quarter Sleeves', neck: 'V-Neck', backNeck: 'Deep V' });
    assert.match(antique, /data-preview-color="#b08d57"/);
    assert.match(antique, /data-preview-sleeve="threequarter"/);
    assert.match(antique, /data-preview-sleeve-length="threequarter"/);
    assert.match(antique, /data-preview-neck="v"/);
    const back = await render({ backNeck: 'Deep V' }, { view: 'back' });
    assert.match(back, /data-preview-neck="deepv"/);
  } finally { await fs.rm(output, { force: true }); }
});

test('named garment families receive their intended default silhouettes and lengths', async () => {
  try {
    const kurti = await render({}, { category: 'top', productName: 'Sage Straight Kurti' });
    const frock = await render({}, { category: 'dress', productName: 'A-Line Frock' });
    const gown = await render({}, { category: 'dress', productName: 'Evening Gown' });
    const shirt = await render({}, { category: 'top', productName: 'Cotton Shirt' });
    assert.match(kurti, /data-preview-silhouette="straight"/);
    assert.match(kurti, /data-preview-length="long"/);
    assert.match(frock, /data-preview-silhouette="aline"/);
    assert.match(gown, /data-preview-silhouette="flared"/);
    assert.match(gown, /data-preview-length="long"/);
    assert.match(shirt, /data-preview-silhouette="straight"/);
  } finally { await fs.rm(output, { force: true }); }
});

test('every applicable published choice changes the illustrated garment', async () => {
  const visual = markup => markup.replace(/\sdata-preview-[\w-]+="[^"]*"/g, '').replace(/\saria-label="[^"]*"/g, '');
  try {
    for (const category of ['dress', 'top', 'trousers', 'co-ord']) {
      const schema = schemaForCategory(category);
      for (const { key } of schema.fields) {
        if (key === 'sleeveLength') continue;
        const choices = schema.options[key];
        const extra = { category, ...(key === 'backNeck' ? { view: 'back' } : {}) };
        const baseline = visual(await render({ [key]: choices[0] }, extra));
        for (const option of choices.slice(1)) {
          const variant = visual(await render({ [key]: option }, extra));
          assert.notEqual(variant, baseline, `${category} ${key}: ${option.name} has no SVG visual effect`);
        }
      }
    }
    const base = { sleeve: { name: 'Fitted sleeves', visual: 'fitted' } };
    const short = visual(await render({ ...base, sleeveLength: { name: 'Short', visual: 'short' } }));
    for (const [name, visualName] of [['Three-quarter', 'threequarter'], ['Full', 'full']]) {
      assert.notEqual(visual(await render({ ...base, sleeveLength: { name, visual: visualName } })), short);
    }
  } finally { await fs.rm(output, { force: true }); }
});
