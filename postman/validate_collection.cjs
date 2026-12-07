'use strict';

const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const collectionPath = path.join(__dirname, 'AgriVision-API.postman_collection.json');
const environmentPath = path.join(__dirname, 'AgriVision-Local.postman_environment.json');
const manifestPath = path.join(repoRoot, 'backend', 'tests', 'AgriVision.ApiTests', 'Contracts', 'api_manifest.json');

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

const rawCollection = fs.readFileSync(collectionPath, 'utf8');
const rawEnvironment = fs.readFileSync(environmentPath, 'utf8');
const collection = JSON.parse(rawCollection);
const environment = JSON.parse(rawEnvironment);
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const collectionVars = new Set((collection.variable || []).map((v) => v.key));
const envVars = new Set((environment.values || []).map((v) => v.key));

const usedVars = new Set([...rawCollection.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map((m) => m[1]));
const missingInCollection = [...usedVars].filter((v) => !collectionVars.has(v));
const missingInEnv = [...usedVars].filter((v) => !envVars.has(v));
const genericIdVars = [...usedVars].filter((v) => v.toLowerCase() === 'id');

if (missingInCollection.length > 0) {
  fail(`Variables used in collection but missing in collection.variable: ${missingInCollection.join(', ')}`);
}
if (missingInEnv.length > 0) {
  fail(`Variables used in collection but missing in AgriVision-Local.postman_environment.json: ${missingInEnv.join(', ')}`);
}
if (genericIdVars.length > 0) {
  fail(`Generic {{id}} variable is forbidden; use explicit semantic ID names: ${genericIdVars.join(', ')}`);
}

// Normalize a route template so manifest routes and Postman routes can be compared 1-to-1.
function normalizeRoute(route) {
  return route
    .split('?')[0]
    .replace(/\{\{base_url\}\}/g, '')
    .replace(/\{\{[a-zA-Z0-9_]+\}\}/g, '{param}')
    .replace(/\{[^}]+\}/g, '{param}')
    .replace(/\/+$/, '')
    .toLowerCase();
}

const coveredRoutes = new Set();
let totalRequests = 0;
let validBodies = 0;
let validScripts = 0;

for (const folder of collection.item || []) {
  for (const item of folder.item || []) {
    totalRequests += 1;
    const req = item.request;
    if (!req || !req.method || !req.url || !req.url.raw) {
      fail(`Malformed request entry: ${item.name}`);
    }
    const normalized = `${req.method.toUpperCase()} ${normalizeRoute(req.url.raw)}`;
    coveredRoutes.add(normalized);

    if (req.body && req.body.mode === 'raw') {
      try {
        JSON.parse(req.body.raw);
        validBodies += 1;
      } catch (err) {
        fail(`Invalid JSON body in "${item.name}": ${err.message}`);
      }
    }

    for (const ev of item.event || []) {
      const code = (ev.script && Array.isArray(ev.script.exec)) ? ev.script.exec.join('\n') : '';
      try {
        // Syntax check only; does not execute script.
        new Function(code);
        validScripts += 1;
      } catch (err) {
        fail(`Invalid JavaScript in "${item.name}" (${ev.listen}): ${err.message}`);
      }
    }
  }
}

const missingRoutes = [];
for (const entry of manifest) {
  const key = `${String(entry.method).toUpperCase()} ${normalizeRoute(String(entry.route))}`;
  if (!coveredRoutes.has(key)) {
    missingRoutes.push(`${entry.method} ${entry.route}`);
  }
}

if (missingRoutes.length > 0) {
  fail(`Collection is missing ${missingRoutes.length} route(s) from api_manifest.json:\n  - ${missingRoutes.join('\n  - ')}`);
}

if (!rawCollection.includes('Cây ăn trái') || !rawCollection.includes('Khác')) {
  fail('Expected valid Vietnamese PlantCategory values ("Cây ăn trái", "Khác") in collection.');
}

console.log(
  `Postman collection OK: ${totalRequests} requests covering all ${manifest.length} manifest routes ` +
  `(${validBodies} JSON bodies, ${validScripts} JS scripts, ${usedVars.size} variables).`
);
