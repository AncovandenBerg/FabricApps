//-----------------------------------------------------------------------
// <copyright company="Microsoft Corporation">
//        Copyright (c) Microsoft Corporation.  All rights reserved.
//        Licensed under the MIT license. See LICENSE file in the project root for full license information.
// </copyright>
//-----------------------------------------------------------------------

import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

const CASE = {
  id: 'case-uuid',
  title: 'The 400 Suppliers',
  story: 'Somewhere in this ledger, one person has been taking money.',
  suspect_list: JSON.stringify([
    { employee_id: 'EMP0001', name: 'Marieke Jansen', role: 'Manager' },
    { employee_id: 'EMP0002', name: 'Koen van den Broek', role: 'Director' },
  ]),
  status: 'open',
};

// The game loads the open case on mount. There is no Rayfin backend in a unit
// test, so the client is stubbed. These tests cover what the briefing shows
// and what it refuses to offer before a session exists; the deployed app is
// what proves the data path, per app-validation.
vi.mock('@/lib/rayfin-client', () => ({
  getRayfinClient: vi.fn(async () => ({
    data: {
      Case: { select: () => ({ execute: async () => [CASE] }) },
    },
  })),
}));

import App from '@/App';
import { AuthContext, type AuthContextValue } from '@/hooks/auth.context';

const authenticated: AuthContextValue = {
  session: { user: null, isAuthenticated: true, isAnonymous: false },
  isAuthenticated: true,
  isLoading: false,
  canSignIn: true,
  signIn: vi.fn(),
  isSigningIn: false,
  signInError: null,
  config: { kind: 'ready' },
  error: null,
};

function renderApp() {
  return render(
    <AuthContext.Provider value={authenticated}>
      <App />
    </AuthContext.Provider>
  );
}

describe('App', () => {
  it('renders without throwing', () => {
    expect(() => renderApp()).not.toThrow();
  });

  it('opens on the case file, not mid-game', async () => {
    renderApp();
    expect(
      await screen.findByRole('heading', { name: 'The 400 Suppliers' })
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Rules' })).toBeVisible();
  });

  it('names the suspects', async () => {
    renderApp();
    expect(await screen.findByText('Marieke Jansen')).toBeVisible();
    expect(screen.getByText('Koen van den Broek')).toBeVisible();
  });

  it('states the two limits before anything can be spent', async () => {
    // Twelve questions and one accusation are the game, not difficulty
    // settings. A player who finds out by hitting the limit lost to the
    // interface rather than the case.
    renderApp();
    expect(await screen.findByText(/Twelve questions/)).toBeVisible();
    expect(screen.getByText(/One accusation/)).toBeVisible();
  });

  it('offers no way to ask or accuse before the case is started', async () => {
    renderApp();
    await screen.findByRole('button', { name: /Start the case/i });
    expect(screen.queryByRole('button', { name: /^Ask$/ })).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Make the accusation/i })
    ).toBeNull();
  });

  it('states that the data is synthetic', async () => {
    // Required by section 6, and easy to delete by accident in a redesign.
    renderApp();
    expect(await screen.findByText(/Synthetic data only/)).toBeVisible();
  });

  it('keeps the deployment diagnostics out of the game', async () => {
    renderApp();
    await screen.findByRole('heading', { name: 'The 400 Suppliers' });
    expect(
      screen.queryByRole('heading', { name: 'Deployment checks' })
    ).toBeNull();
  });
});
