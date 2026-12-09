//-----------------------------------------------------------------------
// <copyright company="Microsoft Corporation">
//        Copyright (c) Microsoft Corporation.  All rights reserved.
//        Licensed under the MIT license. See LICENSE file in the project root for full license information.
// </copyright>
//-----------------------------------------------------------------------

import { Game } from './game/Game';
import { SpikeChecks } from './SpikeChecks';

/**
 * The five screens from section 8 of HANDOVER.md.
 *
 * The deployment diagnostics are kept but moved out of the player's way,
 * behind `?diagnostics=1`. They are still needed: the Fabric IQ retest is how
 * we find out if that adapter is ever enabled on this tenant. They are just
 * not something that should appear in a screenshot of a detective game.
 */
function App() {
  const diagnostics =
    typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('diagnostics') === '1';

  if (diagnostics) {
    return (
      <main className="min-h-screen bg-background px-400 py-600 text-foreground">
        <div className="mx-auto w-full max-w-3xl">
          <SpikeChecks />
        </div>
      </main>
    );
  }

  return <Game />;
}

export default App;
