// Verifies whether an AUTHENTICATED caller can invoke a deployed function.
//
// Companion to verify-function.mjs, which proved an anonymous caller gets 403.
// This one supplies a delegated Entra token so we can tell the two cases apart:
// a function nobody can run, versus a function only signed in callers can run.
// The difference decides whether public mode in HANDOVER.md section 3 survives.
//
// rayfin.yml sets services.auth.fabric.externalEntraExchange: true, which is
// what lets a CLI or agent exchange a delegated Entra token for a Rayfin
// session.
//
// The token is fetched here and never printed, logged, or passed as an
// argument.
//
// Usage: node scripts/verify-function-authed.mjs [audience]

import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { RayfinClient } from '@microsoft/rayfin-client';
import { suppliedToken } from '@microsoft/rayfin-client';
import { functionsService } from '@microsoft/rayfin-functions';

function loadEnv(path) {
  const vars = {};
  for (const line of readFileSync(path, 'utf-8').split('\n')) {
    const match = line.match(/^([^#=]+)=(.+)$/);
    if (match) vars[match[1].trim()] = match[2].trim();
  }
  return vars;
}

const audience = process.argv[2] ?? 'https://analysis.windows.net/powerbi/api';

function getToken() {
  const raw = execFileSync(
    'az',
    ['account', 'get-access-token', '--resource', audience, '-o', 'json'],
    { encoding: 'utf-8', shell: true, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return JSON.parse(raw).accessToken;
}

let token;
try {
  token = getToken();
  console.log('token acquired for audience:', audience);
} catch {
  console.log('RESULT: could not acquire a token for', audience);
  process.exit(1);
}

const env = loadEnv('packages/frontend/.env.local');

const client = RayfinClient.create({
  baseUrl: env['VITE_RAYFIN_API_URL'],
  publishableKey: env['VITE_RAYFIN_PUBLISHABLE_KEY'],
  auth: suppliedToken({ accessToken: () => token }),
  services: { functions: functionsService() },
});

try {
  const result = await client.functions.helloWorld.invoke({
    firstName: 'Ghost',
    lastName: 'Rows',
  });
  console.log('RESULT: authenticated invocation SUCCEEDED');
  console.log('returned:', JSON.stringify(result));
} catch (error) {
  console.log('RESULT: authenticated invocation FAILED');
  console.log('status:', error?.status ?? error?.statusCode ?? 'unknown');
  console.log('message:', error?.message ?? String(error));
} finally {
  client.dispose?.();
}
