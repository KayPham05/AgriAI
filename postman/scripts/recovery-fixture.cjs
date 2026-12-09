'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

// DB-seeded, image-free legacy history: tests API discovery/deletion, NOT R2/inference.
function predictionSeedSql(userId, profileId) {
  const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  assert.ok(guid.test(userId) && guid.test(profileId), 'Only fixture UUIDs may enter seed SQL');
  return `INSERT INTO predictions (id, user_id, agricultural_profile_id, image_path, predicted_plant_disease_id, confidence, created_at)
    SELECT gen_random_uuid(), '${userId}', '${profileId}', '', id, 0.93, now()
    FROM plant_diseases WHERE class_index = 0 RETURNING id;`;
}

function seedComposePrediction(userId, profileId) {
  assert.equal(process.env.CI, 'true', 'Seeding requires disposable CI');
  assert.match(process.env.COMPOSE_PROJECT_NAME || '', /^ci-\d+-\d+$/);
  assert.equal(process.env.COMPOSE_FILE, 'docker-compose.yml:docker-compose.ci.yml');
  assert.ok(process.env.POSTGRES_PASSWORD, 'Disposable DB credentials required');
  const result = spawnSync('docker', ['compose', 'exec', '-T', '-e', 'PGPASSWORD', 'postgres',
    'psql', '-X', '-w', '-U', 'agrivision_user', '-d', 'agrivision_db', '-v', 'ON_ERROR_STOP=1', '-t', '-A',
    '-c', predictionSeedSql(userId, profileId)], {
    env: { ...process.env, PGPASSWORD: process.env.POSTGRES_PASSWORD }, encoding: 'utf8', timeout: 30000,
  });
  assert.equal(result.status, 0, 'Disposable prediction seed failed');
  assert.match(result.stdout, /[0-9a-f-]{36}/i, 'Seed must insert a history row');
}

module.exports = { predictionSeedSql, seedComposePrediction };
