/**
 * Proves the analyst move's safety properties, with no network and no model.
 *
 * The DAX itself is proven against the live semantic model by
 * `scripts/verify-analyst.mjs`. What can be proven here is everything around it:
 * that nothing a player types reaches the DAX text, that bad input is rejected,
 * and that the narration reports without accusing.
 *
 * Run: npm run -w @rayfin-app/functions test
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ANALYST_COST,
  ANALYST_TEMPLATES,
  narrateAnalyst,
  planAnalyst,
  validateAnalystChoice,
  validateAnalystRows,
} from '../dist/analyst.js';

const VENDOR = 'VEN0382';
const EMPLOYEE = 'EMP0021';

function paramFor(template, value) {
  return { [template.param.name]: value };
}

describe('the analyst costs two questions', () => {
  it('is 2, as decided on 08.12.2026', () => assert.equal(ANALYST_COST, 2));
});

describe('every template has one placeholder, inside a string literal', () => {
  for (const template of ANALYST_TEMPLATES) {
    it(template.id, () => {
      const parts = template.dax.split('@@ID@@');
      assert.equal(parts.length, 2, 'exactly one placeholder');
      assert.ok(parts[0].endsWith('"'), 'opens a string literal');
      assert.ok(parts[1].startsWith('"'), 'closes a string literal');
    });
  }
});

describe('the id is the only thing that changes', () => {
  for (const template of ANALYST_TEMPLATES) {
    it(`${template.id}: two ids produce DAX that differs only by the id`, () => {
      const good = template.param.name === 'vendor_id'
        ? ['VEN0000', 'VEN9999']
        : ['EMP0000', 'EMP9999'];
      const a = validateAnalystChoice(template.id, paramFor(template, good[0])).dax;
      const b = validateAnalystChoice(template.id, paramFor(template, good[1])).dax;
      assert.equal(a.split(good[0]).join('#'), b.split(good[1]).join('#'));
    });
  }
});

describe('hostile ids never reach the DAX', () => {
  const hostile = [
    'VEN0382"; EVALUATE Invoice //',
    'VEN0382") --',
    'VEN038',
    'VEN03822',
    'ven0382',
    ' VEN0382',
    'VEN0382\n',
    'EMP0021',
    '',
    '$&',
    "VEN0382'",
    '\u0000',
    'VEN０３８２',
  ];
  for (const bad of hostile) {
    it(JSON.stringify(bad), () => {
      assert.throws(
        () => validateAnalystChoice('vendor_vs_peers', { vendor_id: bad }),
        /must look like/
      );
    });
  }
  it('rejects a vendor id for an approver template, and the reverse', () => {
    assert.throws(() => validateAnalystChoice('approver_vs_peers', { employee_id: VENDOR }));
    assert.throws(() => validateAnalystChoice('vendor_vs_peers', { vendor_id: EMPLOYEE }));
  });
  it('rejects a parameter the template does not declare', () => {
    assert.throws(
      () => validateAnalystChoice('vendor_vs_peers', { vendor_id: VENDOR, extra: 'x' }),
      /does not take a parameter/
    );
  });
  it('rejects unknown, empty and non string template ids', () => {
    for (const bad of ['ask', '', 'VENDOR_VS_PEERS', undefined, null, 7, {}]) {
      assert.throws(() => validateAnalystChoice(bad, { vendor_id: VENDOR }), /Unknown analyst template/);
    }
  });
  it('a valid id gives DAX with no stray quote or bracket from the value', () => {
    const { dax } = validateAnalystChoice('vendor_vs_peers', { vendor_id: VENDOR });
    assert.ok(dax.includes(`"${VENDOR}"`));
    assert.ok(!dax.includes('@@'));
  });
});

describe('the analyst never reads or names the solution', () => {
  it('no template mentions the solution table or a method code', () => {
    for (const template of ANALYST_TEMPLATES) {
      assert.ok(!/solution/i.test(template.dax), template.id);
      assert.ok(!/SPLIT|SHARED_IBAN|BENFORD|GHOST_VENDOR/.test(template.dax), template.id);
    }
  });
  it('every template reads only tables of the ledger model', () => {
    const allowed = new Set(['Invoice', 'Approval', 'Employee']);
    for (const template of ANALYST_TEMPLATES) {
      const tables = new Set(
        [...template.dax.matchAll(/\b([A-Z][A-Za-z]+)\[/g)].map((m) => m[1])
      );
      for (const table of tables) assert.ok(allowed.has(table), `${template.id} reads ${table}`);
    }
  });
});

describe('planAnalyst', () => {
  it('rejects a question that names nobody, before anything is charged', () => {
    assert.throws(() => planAnalyst('is anyone suspicious?'), /No questions were spent/);
    assert.throws(() => planAnalyst(''), /No questions were spent/);
  });
  it('routes a supplier to the supplier comparison', () => {
    const p = planAnalyst(`how normal is ${VENDOR}?`);
    assert.equal(p.templateId, 'vendor_vs_peers');
    assert.deepEqual(p.params, { vendor_id: VENDOR });
  });
  it('routes an employee to the approver comparison', () => {
    const p = planAnalyst(`is ${EMPLOYEE} unusual?`);
    assert.equal(p.templateId, 'approver_vs_peers');
    assert.deepEqual(p.params, { employee_id: EMPLOYEE });
  });
  it('routes timing words to the season template', () => {
    assert.equal(planAnalyst(`does ${VENDOR} spike in december?`).templateId, 'vendor_season');
  });
  it('prefers the supplier when both are named', () => {
    assert.equal(planAnalyst(`${EMPLOYEE} and ${VENDOR}`).templateId, 'vendor_vs_peers');
  });
  it('upper cases the id it found', () => {
    assert.equal(planAnalyst('ven0382 vs peers').params.vendor_id, VENDOR);
  });
  it('always plans something validateAnalystChoice accepts', () => {
    for (const q of [`${VENDOR}`, `${EMPLOYEE}`, `month ${VENDOR}`, `how is ven0211`]) {
      const p = planAnalyst(q);
      validateAnalystChoice(p.templateId, p.params);
    }
  });
});

describe('validateAnalystRows', () => {
  const vendor = ANALYST_TEMPLATES.find((t) => t.id === 'vendor_vs_peers');
  const row = { signal: 'no_po_share', value: 0.1, peer_median: 0.12, percentile: 0.4 };

  it('keeps only the expected columns', () => {
    const [out] = validateAnalystRows(vendor, [{ ...row, secret: 'x', admin: true }]);
    assert.deepEqual(Object.keys(out), ['signal', 'value', 'peer_median', 'percentile']);
  });
  it('treats missing numbers as null', () => {
    const [out] = validateAnalystRows(vendor, [{ signal: 'benford_chi_square' }]);
    assert.equal(out.value, null);
  });
  it('rejects non rows, empty, oversized and badly typed input', () => {
    for (const bad of [null, 'x', {}, [], new Array(13).fill(row), [null], [[1]]]) {
      assert.throws(() => validateAnalystRows(vendor, bad));
    }
    assert.throws(() => validateAnalystRows(vendor, [{ ...row, value: NaN }]));
    assert.throws(() => validateAnalystRows(vendor, [{ ...row, value: Infinity }]));
    assert.throws(() => validateAnalystRows(vendor, [{ ...row, signal: 'x'.repeat(61) }]));
    assert.throws(() => validateAnalystRows(vendor, [{ ...row, value: {} }]));
  });
});

describe('narrateAnalyst reports and does not accuse', () => {
  const vendor = [
    { signal: 'no_po_share', value: 1, peer_median: 0.12, percentile: 0.99 },
    { signal: 'benford_chi_square', value: null, peer_median: 7.6, percentile: null },
  ];
  it('states each figure from the rows and says it is not a verdict', () => {
    const text = narrateAnalyst('vendor_vs_peers', vendor, 'Because.');
    assert.match(text, /100%/);
    assert.match(text, /99%/);
    assert.match(text, /not enough invoices/);
    assert.match(text, /unusual, not guilty/);
  });
  it('never says guilty, culprit, fraud or suspect about the subject', () => {
    const text = narrateAnalyst('vendor_vs_peers', vendor, 'Because.');
    assert.ok(!/culprit|fraudster|is the fraud|you should accuse/i.test(text));
  });
  it('describes season without naming a month as proof', () => {
    const rows = [
      { month: 1, vendor_share: 0.05, all_share: 0.08 },
      { month: 12, vendor_share: 0.4, all_share: 0.12 },
    ];
    const text = narrateAnalyst('vendor_season', rows, 'Because.');
    assert.match(text, /month 12/);
    assert.match(text, /40%/);
  });
});

describe('narrateAnalyst does not round a position up to everyone', () => {
  it('reads a 99.5th percentile as 99%, never 100%', () => {
    const text = narrateAnalyst(
      'vendor_vs_peers',
      [{ signal: 'near_limit_share', value: 1, peer_median: 0, percentile: 0.995 }],
      'Because.'
    );
    assert.match(text, /Higher than 99% of its peers/);
    assert.doesNotMatch(text, /Higher than 100%/);
  });
  it('keeps a round percentile exact despite floating point', () => {
    const text = narrateAnalyst(
      'vendor_vs_peers',
      [{ signal: 'no_po_share', value: 0.5, peer_median: 0.1, percentile: 0.29 }],
      'Because.'
    );
    assert.match(text, /Higher than 29% of its peers/);
  });
});
