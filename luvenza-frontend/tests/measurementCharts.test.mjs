import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZES, standardMeasurements, convertMeasurements, convertValue, validateMeasurements, measurementPayload, formatMeasurement, measurementSummary } from '../src/data/measurementCharts.mjs';

test('each supported size fills category-specific body measurements without inventing height or garment lengths', () => {
  for (const size of SIZES) {
    const top = standardMeasurements('tops', size);
    const bottom = standardMeasurements('bottoms', size);
    const dress = standardMeasurements('one-pieces', size);
    assert.ok(top.bust > 0 && top.waist > 0);
    assert.equal(top.hip, '');
    assert.equal(bottom.bust, '');
    assert.ok(bottom.waist > 0 && bottom.hip > 0);
    assert.ok(dress.bust > 0 && dress.waist > 0 && dress.hip > 0);
    for (const key of ['height', 'shoulder', 'sleeveLength', 'dressLength']) assert.equal(dress[key], '');
  }
});

test('centimetre and inch conversions preserve body measurements within displayed precision', () => {
  assert.equal(convertValue(2.54, 'cm', 'inches'), 1);
  assert.equal(convertValue(1, 'inches', 'cm'), 2.54);
  const original = standardMeasurements('one-pieces', 'M');
  const inches = convertMeasurements(original, 'cm', 'inches');
  const roundTrip = convertMeasurements(inches, 'inches', 'cm');
  for (const key of ['bust', 'waist', 'hip']) assert.ok(Math.abs(original[key] - roundTrip[key]) < 0.02);
  assert.equal(roundTrip.height, '');
  assert.equal(inches.sleeveLength, '');
});

test('measurements validate category requirements and physical ranges in either unit', () => {
  assert.deepEqual(validateMeasurements(standardMeasurements('tops', 'M'), 'tops', 'cm'), {});
  assert.deepEqual(validateMeasurements(standardMeasurements('bottoms', 'M', 'inches'), 'bottoms', 'inches'), {});
  assert.ok(validateMeasurements({ waist: 72, hip: 96 }, 'one-pieces').bust);
  assert.ok(validateMeasurements({ bust: 90, waist: 72, hip: 96, height: -1 }, 'one-pieces').height);
  assert.ok(validateMeasurements({ bust: 'abc', waist: 72 }, 'tops').bust);
  assert.ok(validateMeasurements({ waist: 999, hip: 96 }, 'bottoms').waist);
});

test('the API payload includes only known provided values and keeps the selected unit', () => {
  const payload = measurementPayload({ bust: '90', waist: '72', hip: '', height: '', unsupported: 'value' }, 'cm');
  assert.deepEqual(payload, { bust: 90, waist: 72, unit: 'cm' });
});

test('unknown historical units are never inferred or converted', () => {
  assert.equal(formatMeasurement(35, undefined), '35 (unit not recorded)');
  assert.equal(formatMeasurement(35, undefined, true), '35 (unit not recorded)');
  assert.deepEqual(convertMeasurements({ bust: 35, waist: 28 }, undefined, 'cm'), {
    bust: 35, waist: 28, hip: '', shoulder: '', armhole: '', sleeveLength: '', dressLength: '', height: ''
  });
  assert.match(measurementSummary({ bust: 35 }), /unit not recorded/);
});

test('confirmed legacy units preserve raw values and ordinary unit changes convert once', () => {
  const confirmed = measurementPayload({ bust: 35, waist: 28 }, 'inches');
  assert.deepEqual(confirmed, { bust: 35, waist: 28, unit: 'inches' });
  assert.equal(convertValue(35, 'inches', 'inches'), 35);
  assert.equal(convertValue(35, 'inches', 'cm'), 88.9);
});
