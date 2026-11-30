import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDesignChoices, persistedDesignOptions, optionVisual } from '../src/data/designOptions.mjs';

test('published component identity is retained while synthetic fixtures are excluded', () => {
  const choices = buildDesignChoices([{ _id: 'published', name: 'Soft Linen', type: 'fabric', isAvailable: true }, { _id: 'fixture', name: 'Integration fabric 123', type: 'fabric' }, { _id: 'demo', name: 'Demo Satin', type: 'fabric' }, { _id: 'demo-description', name: 'Studio Silk', description: 'Demo component', type: 'fabric' }]);
  assert.equal(choices.fabric.length, 1);
  assert.equal(choices.fabric[0].componentId, 'published');
  assert.equal(choices.fabric[0].name, 'Soft Linen');
  assert.equal(choices.fabric[0].visual, 'linen');
});
test('catalogue colours use exact published colour values in the preview and persisted choice', () => {
  const choices = buildDesignChoices([], { colors: [{ name: 'Rosewood', hex: '#ad727d' }] });
  const persisted = persistedDesignOptions({ color: choices.color[0] }, '  close fit  ');
  assert.equal(persisted.color.hex, '#ad727d');
  assert.equal(persisted.color.name, 'Rosewood');
  assert.equal(persisted.notes, 'close fit');
  assert.equal('componentId' in persisted.color, false);
  assert.ok(choices.color.some(choice => choice.name === 'Sage'));
  assert.ok(choices.color.length > 1);
});
test('photo colour wins when it shares a name with the design palette', () => {
  const choices = buildDesignChoices([], { colors: [{ name: 'Burgundy', hex: '#5b2032' }] });
  assert.equal(choices.color.filter(item => item.name.toLowerCase() === 'burgundy').length, 1);
  assert.equal(choices.color[0].hex, '#5b2032');
});
test('unsupported published necklines and sleeves are retained without a fictitious preview mapping', () => {
  const choices = buildDesignChoices([{ _id: 'studio-neck', type: 'neck', name: 'Mandarin collar' }, { _id: 'studio-sleeve', type: 'sleeve', name: 'Flutter sleeve' }]);
  assert.equal(choices.neck[0].visual, undefined);
  assert.equal(choices.sleeve[0].visual, undefined);
  const saved = persistedDesignOptions({ neck: choices.neck[0], sleeve: choices.sleeve[0] }, '');
  assert.deepEqual(saved.neck, { name: 'Mandarin collar', componentId: 'studio-neck' });
  assert.deepEqual(saved.sleeve, { name: 'Flutter sleeve', componentId: 'studio-sleeve' });
});
test('local preferences never invent a component identity or additional price', () => {
  const choices = buildDesignChoices([]);
  const persisted = persistedDesignOptions({ fabric: choices.fabric[0], neck: choices.neck[1], length: choices.length[2] }, '');
  assert.deepEqual(persisted.fabric, { name: 'Linen', visual: 'linen' });
  assert.equal(persisted.neck.visual, 'v');
  assert.equal(persisted.length.name, 'Long');
  assert.equal(JSON.stringify(persisted).includes('additionalCost'), false);
  assert.equal(optionVisual('sleeve', 'Long sleeves'), 'long');
});
