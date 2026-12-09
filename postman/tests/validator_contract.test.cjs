'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

test('validator rejects a renamed link endpoint property in a modified collection', () => {
  const root = path.resolve(__dirname, '../..');
  const collection = JSON.parse(fs.readFileSync(path.join(root, 'postman/AgriVision-API.postman_collection.json'), 'utf8'));
  const item = collection.item.flatMap(folder => folder.item).find(item => item.name === 'POST /api/admin/plant-diseases');
  const body = JSON.parse(item.request.body.raw);
  body.wrongPlantId = body.plantId;
  delete body.plantId;
  item.request.body.raw = JSON.stringify(body);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'agrivision-validator-'));
  const target = path.join(directory, 'mutated.json');
  try {
    fs.writeFileSync(target, JSON.stringify(collection));
    const result = spawnSync(process.execPath, [path.join(root, 'postman/validate_collection.cjs')], {
      encoding: 'utf8', env: { ...process.env, POSTMAN_COLLECTION_PATH: target }, timeout: 30000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /request properties must match backend DTO/);
  } finally {
    fs.unlinkSync(target);
    fs.rmdirSync(directory);
  }
});
