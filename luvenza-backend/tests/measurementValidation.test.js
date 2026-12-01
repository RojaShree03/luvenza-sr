'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateMeasurementInput, validateProfileName } = require('../controllers/measurementController');

test('measurement API accepts valid centimetre and inch values', () => {
    assert.equal(validateMeasurementInput({ bust: 90, waist: 72, unit: 'cm' }), null);
    assert.equal(validateMeasurementInput({ bust: 35.4, waist: 28.3, unit: 'inches' }), null);
});

test('measurement API rejects missing units, empty values, unsupported keys and out-of-range values', () => {
    assert.match(validateMeasurementInput({ bust: 90 }), /Choose cm or inches/);
    assert.match(validateMeasurementInput({ unit: 'cm', bust: '' }), /at least one measurement/);
    assert.match(validateMeasurementInput({ unit: 'cm', bust: 'abc' }), /Invalid bust/);
    assert.match(validateMeasurementInput({ unit: 'cm', bust: 181 }), /between 50 and 180 cm/);
    assert.match(validateMeasurementInput({ unit: 'cm', bust: 90, unsupported: 1 }), /Invalid unsupported/);
});

test('profile names are required, trimmed for length checks and bounded', () => {
    assert.match(validateProfileName('  '), /required/);
    assert.match(validateProfileName('x'.repeat(101)), /100 characters/);
    assert.equal(validateProfileName('  Everyday fit  '), null);
});
