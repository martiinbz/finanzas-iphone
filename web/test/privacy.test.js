import test from 'node:test';
import assert from 'node:assert/strict';
import { euro, signed, number, isPrivate, togglePrivacy } from '../src/privacy.js';
import { euro as original } from '../src/core.js';

test('private display masks monetary values without changing exported data', () => {
  const before = euro(12345);
  togglePrivacy();
  assert.ok(isPrivate());
  assert.equal(euro(12345), '•••• €');
  assert.equal(signed(-12345), '•••• €');
  assert.equal(number(12345), '••••');
  assert.equal(original(12345), before);
  togglePrivacy();
  assert.equal(euro(12345), before);
});
