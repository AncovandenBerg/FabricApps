//-----------------------------------------------------------------------
// <copyright company="Microsoft Corporation">
//        Copyright (c) Microsoft Corporation.  All rights reserved.
//        Licensed under the MIT license. See LICENSE file in the project root for full license information.
// </copyright>
//-----------------------------------------------------------------------

import { createRoot } from 'react-dom/client';

import { Root } from './Root';
import { MockRoot } from './MockRoot';
import { isMockMode } from './game/mockGame';
import { bootstrapAuth } from './services/rayfin-auth.service';

import './global.css';

if (isMockMode) {
  // Dev-only `?mock=1`: no sign-in, no backend, canned answers.
  createRoot(document.getElementById('root')!).render(<MockRoot />);
} else {
  const rayfinAuthService = await bootstrapAuth();
  createRoot(document.getElementById('root')!).render(
    <Root rayfinAuthService={rayfinAuthService} />
  );
}
