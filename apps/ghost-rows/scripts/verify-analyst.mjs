// Checks the analyst DAX against the live semantic model.
//
// There is no local DAX engine, so a unit test cannot prove these queries.
// This runs each template through the Power BI executeQueries API as the signed
// in `az` user, and compares every number with the pandas reference in
// notebooks/ghost_rows/queries.py. Same call that verified the model on
// 08.12.2026.
//
// Usage: node scripts/verify-analyst.mjs [seed] [id ...]
// Needs: az login, the built functions package, and Python with the generator.

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { validateAnalystChoice } from '../packages/functions/dist/analyst.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seed = process.argv[2] ?? '42';
const ids = process.argv.length > 3
  ? process.argv.slice(3)
  : ['VEN0382', 'VEN0211', 'EMP0021'];
const MODEL = process.env.GHOST_ROWS_MODEL_ID ?? '461ba852-11d6-4e1e-8422-ec54ce393911';
const TOLERANCE = 1e-6;

const token = execFileSync(
  'az',
  ['account', 'get-access-token', '--resource',
    'https://analysis.windows.net/powerbi/api', '--query', 'accessToken', '-o', 'tsv'],
  { encoding: 'utf8', shell: true }
).trim();

const reference = JSON.parse(
  execFileSync('python', ['analyst_reference.py', seed, ...ids], {
    cwd: path.join(root, 'notebooks'),
    encoding: 'utf8',
  })
);

async function run(dax) {
  const response = await fetch(
    `https://api.powerbi.com/v1.0/myorg/datasets/${MODEL}/executeQueries`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ queries: [{ query: dax }] }),
    }
  );
  const body = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(body).slice(0, 800));
  return body.results[0].tables[0].rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k.replace(/^.*\[|\]$/g, ''), v])
    )
  );
}

function close(a, b) {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= TOLERANCE * Math.max(1, Math.abs(b));
}

let failures = 0;
for (const [label, expected] of Object.entries(reference)) {
  const [templateId, id] = label.split(':');
  const param = id.startsWith('VEN') ? 'vendor_id' : 'employee_id';
  const { dax } = validateAnalystChoice(templateId, { [param]: id });
  const started = Date.now();
  let rows;
  try {
    rows = await run(dax);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${label}: ${error.message}`);
    continue;
  }
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const key = templateId === 'vendor_season' ? 'month' : 'signal';
  let bad = 0;
  for (const want of expected) {
    const got = rows.find((r) => String(r[key]) === String(want[key]));
    if (!got) { bad += 1; console.log(`  missing ${key}=${want[key]}`); continue; }
    for (const [column, value] of Object.entries(want)) {
      if (column === key) continue;
      const actual = got[column] ?? null;
      const wanted = value ?? null;
      if (!close(actual, wanted)) {
        bad += 1;
        console.log(`  ${want[key]}.${column}: model ${actual}, reference ${wanted}`);
      }
    }
  }
  if (bad) failures += 1;
  console.log(`${bad ? 'FAIL' : 'ok  '} ${label} (${seconds}s, ${rows.length} rows)`);
}
process.exit(failures ? 1 : 0);
