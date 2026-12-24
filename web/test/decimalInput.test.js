import test from 'node:test';
import assert from 'node:assert/strict';
import { decimalInput, unitsInput, decimalValue, previewCents } from '../src/decimalInput.js';

test('decimal keyboard accepts comma and dot without truncating fractional shares', () => {
  const valid = (field, text) => new RegExp('^' + field.pattern + '$').test(text);
  for (const sep of [',', '.']) {
    const units = '0' + sep + '660938';
    assert.ok(valid(unitsInput(), units));
    assert.equal(decimalValue(units), 0.660938);
    assert.ok(!valid(unitsInput(true), units));
    assert.ok(valid(decimalInput, '86' + sep + '65'));
    assert.equal(previewCents('86' + sep + '65'), 8665);
  }
  for (const bad of ['1,23.4', '86,654', '-1', '1e3']) assert.ok(!valid(decimalInput, bad));
});
