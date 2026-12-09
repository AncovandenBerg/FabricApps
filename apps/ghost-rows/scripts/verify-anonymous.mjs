// Verifies whether the deployed data API serves a read to an anonymous caller.
//
// Why this exists: a successful `rayfin up` only proves the tenant accepted a
// schema carrying an anonymous role. It does not prove the deployed data API
// actually answers an unauthenticated request. Public mode in Ghost Rows stands
// or falls on that, so we check it directly instead of inferring it.
//
// The client below never signs in, so it sends the publishable key and no
// bearer token. That is exactly what a judge's browser does before sign in.
//
// Run with: node scripts/verify-anonymous.mjs

import { readFileSync } from 'node:fs';
import { RayfinClient } from '@microsoft/rayfin-client';
import { browserSession } from '@microsoft/rayfin-auth';
import { dataService } from '@microsoft/rayfin-data';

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
  services: { data: dataService() },
});

try {
  const session = client.auth.getSession?.();
  console.log('signed in:', session?.isAuthenticated ?? false);

  const rows = await client.data.Case.select(['id', 'title', 'status']).execute();
  console.log('RESULT: anonymous read ALLOWED');
  console.log('rows returned:', rows.length);
  console.log(JSON.stringify(rows, null, 2));
} catch (error) {
  console.log('RESULT: anonymous read REFUSED');
  console.log('status:', error?.status ?? error?.statusCode ?? 'unknown');
  console.log('code:', error?.code ?? 'unknown');
  console.log('message:', error?.message ?? String(error));
} finally {
  client.dispose?.();
}
