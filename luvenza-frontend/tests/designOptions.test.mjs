import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildDesignChoices, persistedDesignOptions, optionVisual } from '../src/data/designOptions.mjs';

const require = createRequire(import.meta.url);
const { schemaForCategory } = require('../../luvenza-backend/config/customizationSchema.js');
const dress = schemaForCategory('dress');

test('published component identity is retained while synthetic fixtures are excluded', () => {
  const components = [{ _id: 'published', name: 'Soft Linen', type: 'fabric', isAvailable: true }, { _id: 'fixture', name: 'Integration fabric 123', type: 'fabric' }, { _id: 'demo', name: 'Demo Satin', type: 'fabric' }];
  const choices = buildDesignChoices(components, {}, dress);
  assert.equal(choices.fabric[0].componentId, 'published');
  assert.equal(choices.fabric[0].visual, 'linen');
  assert.ok(!choices.fabric.some(option => /integration|demo/i.test(option.name)));
  assert.ok(choices.fabric.some(option => option.name === 'Cotton'));
});

test('catalogue colours win and persisted choices carry exact visual values', () => {
  const choices = buildDesignChoices([], { colors: [{ name: 'Rosewood', hex: '#ad727d' }] }, dress);
  const persisted = persistedDesignOptions({ color: choices.color[0], neck: choices.neck[1] }, ' close fit ');
  assert.equal(persisted.color.hex, '#ad727d');
  assert.equal(persisted.color.name, 'Rosewood');
  assert.equal(persisted.neck.visual, 'v');
  assert.equal(persisted.notes, 'close fit');
  assert.equal(persisted.schemaVersion, 2);
});

test('all 14 necklines and 14 sleeve styles are available to dresses', () => {
  const choices = buildDesignChoices([], {}, dress);
  assert.equal(choices.neck.length, 14);
  assert.equal(choices.sleeve.length, 14);
  assert.equal(choices.silhouette.length, 13);
  assert.ok(choices.backNeck.some(item => item.visual === 'deepv'));
});

test('category rules omit necklines and sleeves from trousers and restrict silhouettes', () => {
  const choices = buildDesignChoices([], {}, schemaForCategory('trousers'));
  assert.equal(choices.neck, undefined);
  assert.equal(choices.sleeve, undefined);
  assert.deepEqual(choices.silhouette.map(item => item.visual), ['straight', 'relaxed', 'fitted', 'flared']);
});

test('product fabric availability narrows choices without inventing prices', () => {
  const choices = buildDesignChoices([], { supportedFabrics: ['cotton', 'linen'] }, dress);
  assert.deepEqual(choices.fabric.map(item => item.visual), ['linen', 'cotton']);
  const persisted = persistedDesignOptions({ fabric: choices.fabric[0], silhouette: choices.silhouette[0] }, '');
  assert.equal(JSON.stringify(persisted).includes('additionalCost'), false);
  assert.equal(optionVisual('sleeve', 'Puff sleeves'), 'puff');
});

test('saved choices keep the selected garment silhouette for reconstruction', () => {
  const choices = buildDesignChoices([], {}, dress);
  const persisted = persistedDesignOptions({ fabric: choices.fabric[0], sleeve: choices.sleeve.find(item => item.visual === 'bell'), silhouette: choices.silhouette.find(item => item.visual === 'aline') }, '');
  assert.deepEqual(persisted.silhouette, { name: 'A-line', visual: 'aline' });
  assert.equal(persisted.sleeve.visual, 'bell');
});
