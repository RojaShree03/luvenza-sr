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
test('unsupported published necklines and sleeves are omitted instead of offering a nonvisual choice', () => {
  const choices = buildDesignChoices([{ _id: 'studio-neck', type: 'neck', name: 'Mandarin collar' }, { _id: 'studio-sleeve', type: 'sleeve', name: 'Flutter sleeve' }]);
  assert.ok(!choices.neck.some(option => option.name === 'Mandarin collar'));
  assert.ok(!choices.sleeve.some(option => option.name === 'Flutter sleeve'));
  assert.ok(choices.neck.every(option => option.visual));
  assert.ok(choices.sleeve.every(option => option.visual));
});
test('local preferences never invent a component identity or additional price', () => {
  const choices = buildDesignChoices([]);
  const persisted = persistedDesignOptions({ fabric: choices.fabric[0], neck: choices.neck[1], length: choices.length[2] }, '');
  assert.deepEqual(persisted.fabric, { name: 'Linen', visual: 'linen' });
  assert.equal(persisted.neck.visual, 'v');
  assert.equal(persisted.length.name, 'Long');
  assert.equal(JSON.stringify(persisted).includes('additionalCost'), false);
  assert.equal(optionVisual('sleeve', 'Long sleeves'), 'long');
  assert.equal(optionVisual('sleeve', 'Puff sleeves'), 'puff');
  assert.equal(optionVisual('sleeve', 'Bell sleeves'), 'bell');
  assert.equal(optionVisual('sleeve', 'Cap sleeves'), 'cap');
  assert.equal(optionVisual('sleeve', 'Fitted sleeves'), 'fitted');
});

test('saved designs retain the selected garment silhouette for SVG reconstruction', () => {
  const choices = buildDesignChoices([]);
  const persisted = persistedDesignOptions({
    fabric: choices.fabric[0],
    sleeve: choices.sleeve.find(option => option.visual === 'bell'),
    silhouette: { name: 'A-line', visual: 'aline' },
    length: choices.length[1]
  }, '');
  assert.deepEqual(persisted.silhouette, { name: 'A-line', visual: 'aline' });
  assert.equal(persisted.sleeve.visual, 'bell');
  assert.equal(persisted.length.visual, 'midi');
});
