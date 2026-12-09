// Verifies that a deployed Rayfin function actually executes.
//
// Why this exists: `rayfin up` reporting functions: "success" proves the
// function deployed, not that it runs. Rayfin has no CLI invoke for functions,
// so the only way to prove execution is to call one through the client. M0 of
// HANDOVER.md gates on functions running in our region, so we check it rather
// than assume it.
//
// Run with: node scripts/verify-function.mjs

import { readFileSync } from 'node:fs';
import { RayfinClient } from '@microsoft/rayfin-client';
import { browserSession } from '@microsoft/rayfin-auth';
import { functionsService } from '@microsoft/rayfin-functions';

function loadEnv(path) {
  const vars = {};
  for (const line of readFileSync(path, 'utf-8').split('\n')) {
    const match = line.match(/^([^#=]+)=(.+)$/);
    if (match) vars[match[1].trim()] = match[2].trim();
  }
  return vars;
}

const env = loadEnv('packages/frontend/.env.local');

const client = RayfinClient.create({
  baseUrl: env['VITE_RAYFIN_API_URL'],
  publishableKey: env['VITE_RAYFIN_PUBLISHABLE_KEY'],
  auth: browserSession({ storage: false }),
  services: { functions: functionsService() },
});

try {
  const result = await client.functions.helloWorld.invoke({
    firstName: 'Ghost',
    lastName: 'Rows',
  });
  console.log('RESULT: function EXECUTED');
  console.log('returned:', JSON.stringify(result));
} catch (error) {
  console.log('RESULT: function invocation FAILED');
  console.log('status:', error?.status ?? error?.statusCode ?? 'unknown');
  console.log('code:', error?.code ?? 'unknown');
  console.log('message:', error?.message ?? String(error));
} finally {
  client.dispose?.();
}
