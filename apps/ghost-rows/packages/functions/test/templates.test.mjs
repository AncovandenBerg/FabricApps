/**
 * Proves M3's gate: "invalid LLM output rejected".
 *
 * These run against the compiled output with no network and no API key, which
 * is the point. Whether the template choice comes from a model or from the
 * keyword planner, it arrives as untrusted input and goes through
 * `validateChoice`. Everything a model could plausibly get wrong, or an
 * attacker could try to smuggle through a model, is rejected here.
 *
 * Run: npm run -w @rayfin-app/functions test
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TEMPLATES, validateChoice, toolDefinitions } from '../dist/templates.js';

const CASE = 'case-42';

describe('validateChoice rejects bad template ids', () => {
  for (const bad of [
    'drop_everything',
    '',
    'TOP_VENDORS_BY_SPEND', // case matters: the allow-list is exact
    'top_vendors_by_spend; DROP TABLE ledger.Invoice',
    null,
    undefined,
    42,
    { id: 'top_vendors_by_spend' },
  ]) {
    it(`rejects ${JSON.stringify(bad)}`, () => {
      assert.throws(() => validateChoice(bad, {}, CASE), /Unknown query template/);
    });
  }
});

describe('validateChoice rejects parameters the template does not declare', () => {
  it('refuses an extra parameter rather than ignoring it', () => {
    assert.throws(
      () => validateChoice('iban_matches', { limit: 5 }, CASE),
      /does not take a parameter called limit/
    );
  });

  it('refuses a smuggled case_id', () => {
    // The case always comes from the session on the server. A model that
    // offered one would be trying to read another player's case.
    assert.throws(
      () => validateChoice('spend_by_month', { case_id: 'case-99' }, CASE),
      /does not take a parameter called case_id/
    );
  });
});

describe('validateChoice rejects malformed identifiers', () => {
  for (const bad of [
    "VEN0001'; DROP TABLE ledger.Invoice --",
    'VEN0001 OR 1=1',
    '../../etc/passwd',
    'EMP0001',
    'VEN',
    'VEN12345678',
    '',
    123,
  ]) {
    it(`rejects vendor_id ${JSON.stringify(bad)}`, () => {
      assert.throws(
        () => validateChoice('vendor_details', { vendor_id: bad }, CASE),
        /vendor_id must look like/
      );
    });
  }

  it('treats an explicit null as absent, not as a malformed value', () => {
    // Deliberate: optional parameters are declared `type: [x, "null"]` in the
    // tool schema, because `strict` requires every property to be listed as
    // required. So null is exactly how a model says "not provided", and for a
    // required parameter that is a missing-argument error, not a format one.
    assert.throws(
      () => validateChoice('vendor_details', { vendor_id: null }, CASE),
      /needs vendor_id/
    );
  });

  it('accepts a well formed vendor id', () => {
    const { params } = validateChoice('vendor_details', { vendor_id: 'VEN0123' }, CASE);
    assert.equal(params.vendor_id, 'VEN0123');
  });
});

describe('validateChoice bounds numbers', () => {
  for (const bad of [0, -1, 999, 2.5, 'lots', Number.NaN]) {
    it(`rejects limit ${JSON.stringify(bad)}`, () => {
      assert.throws(() => validateChoice('top_vendors_by_spend', { limit: bad }, CASE));
    });
  }

  it('reads null on an optional number as "use the default"', () => {
    const { params } = validateChoice('top_vendors_by_spend', { limit: null }, CASE);
    assert.equal(typeof params.limit, 'number');
    assert.ok(params.limit > 0);
  });

  it('accepts a numeric string, because a model may quote a number', () => {
    const { params } = validateChoice('top_vendors_by_spend', { limit: '5' }, CASE);
    assert.equal(params.limit, 5);
  });

  it('falls back to a bound when an optional number is absent', () => {
    const { params } = validateChoice('top_vendors_by_spend', {}, CASE);
    assert.equal(typeof params.limit, 'number');
  });
});

describe('validateChoice checks dates', () => {
  for (const bad of ['yesterday', '2026-13-45', '01-01-2026', '2026/01/01', 20260101]) {
    it(`rejects since ${JSON.stringify(bad)}`, () => {
      assert.throws(() => validateChoice('new_vendors_since', { since: bad }, CASE));
    });
  }

  it('accepts an ISO date', () => {
    const { params } = validateChoice('new_vendors_since', { since: '2026-05-01' }, CASE);
    assert.equal(params.since, '2026-05-01');
  });
});

describe('validateChoice requires what the template needs', () => {
  it('refuses a vendor template with no vendor', () => {
    assert.throws(
      () => validateChoice('invoices_by_vendor', {}, CASE),
      /needs vendor_id/
    );
  });
});

describe('every template is safe by construction', () => {
  it('always scopes to the session case, never the caller', () => {
    for (const template of TEMPLATES) {
      const params = Object.fromEntries(
        template.params.map((p) => [
          p.name,
          p.name.endsWith('_id') ? 'VEN0001' : p.name === 'since' ? '2026-05-01' : 5,
        ])
      );
      const result = validateChoice(template.id, params, CASE);
      assert.equal(result.params.case_id, CASE, `${template.id} lost its case scope`);
    }
  });

  it('never interpolates a value into the SQL text', () => {
    for (const template of TEMPLATES) {
      // Every binding is an @name. If a template ever concatenates, this is
      // the test that should fail.
      assert.ok(
        template.sql.includes('@case_id'),
        `${template.id} is not scoped by a bound case_id`
      );
      for (const param of template.params) {
        assert.ok(
          template.sql.includes(`@${param.name}`),
          `${template.id} declares ${param.name} but never binds it`
        );
      }
    }
  });

  it('casts every non-string parameter, because the bridge sends strings', () => {
    // Regression guard for a bug that reached a live playthrough. The Rayfin
    // SQL bridge binds values as strings. Most of SQL Server converts them
    // implicitly, but TOP does not: it fails the whole statement, and the
    // player sees an opaque SqlExecutionFailed. Three templates were broken
    // and the only thing they shared was `TOP (@limit)`.
    //
    // Asserting on every numeric and date parameter rather than just TOP,
    // because the next one to get this wrong will not be TOP.
    for (const template of TEMPLATES) {
      for (const param of template.params) {
        const type = param.schema.type;
        const isDate = param.schema.format === 'date';
        if (type !== 'integer' && !isDate) continue;
        const expected = isDate
          ? `CAST(@${param.name} AS DATE)`
          : `CAST(@${param.name} AS INT)`;
        assert.ok(
          template.sql.includes(expected),
          `${template.id} binds ${param.name} without ${expected}. `
            + 'The bridge sends it as a string.'
        );
      }
    }
  });

  it('exposes one tool per template with a closed schema', () => {
    const tools = toolDefinitions();
    assert.equal(tools.length, TEMPLATES.length);
    for (const tool of tools) {
      assert.equal(tool.strict, true, `${tool.name} is not strict`);
      assert.equal(
        tool.input_schema.additionalProperties,
        false,
        `${tool.name} allows extra properties`
      );
    }
  });
});
