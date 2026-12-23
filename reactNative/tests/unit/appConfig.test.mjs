import assert from 'node:assert/strict';
import test from 'node:test';

import configure from '../../app.config.js';

test('only the normalized staging origin gets the staging label', (t) => {
  const original = process.env.EXPO_PUBLIC_API_URL;
  t.after(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = original;
  });
  const config = { name: 'AgriVision' };
  process.env.EXPO_PUBLIC_API_URL = ' https://staging.tomari.id.vn///\r\n';
  assert.equal(configure({ config }).name, 'AgriVision Staging');
  process.env.EXPO_PUBLIC_API_URL = 'https://staging.tomari.id.vn.example.org/';
  assert.equal(configure({ config }).name, config.name);
});
