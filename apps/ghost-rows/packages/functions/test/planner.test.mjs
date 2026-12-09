/**
 * The keyword planner routes a plain English question to a template.
 *
 * These are the questions a player actually types. When the model replaces the
 * planner, this file becomes the regression set it has to beat: a routing
 * change that breaks these is a worse game, whoever made the choice.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { plan } from '../dist/planner.js';
import { validateChoice } from '../dist/templates.js';

const CASE = 'case-42';

const ROUTES = [
  ['Who do we pay the most?', 'top_vendors_by_spend'],
  ['Which supplier has the highest spend?', 'top_vendors_by_spend'],
  ['Is anyone splitting invoices?', 'invoices_near_limit'],
  ['Show me invoices just under an approval limit', 'invoices_near_limit'],
  ['Does any supplier share a bank account with an employee?', 'iban_matches'],
  ['Check the IBANs', 'iban_matches'],
  ['Who approved the most invoices?', 'approvals_by_approver'],
  ['Which suppliers have no purchase order?', 'vendors_without_po'],
  // Reported from a live playthrough. This phrasing matched nothing and fell
  // through to the default, costing a real question.
  ['Are there any missing purchase orders?', 'vendors_without_po'],
  ['Show me invoices with missing POs', 'vendors_without_po'],
  ['Which vendors never had a purchase order raised?', 'vendors_without_po'],
  ['Show me new suppliers', 'new_vendors_since'],
  ['What does spend look like by month?', 'spend_by_month'],
  ['Tell me about VEN0123', 'vendor_details'],
  ['List invoices from VEN0044', 'invoices_by_vendor'],
  ['Do the amounts for VEN0007 follow Benford?', 'first_digit_distribution'],
  // Naming a supplier turns the approver question into the separating one.
  ['Who approved VEN0382 invoices?', 'approvers_for_vendor'],
  ['Who signs off VEN0211?', 'approvers_for_vendor'],
];

describe('the planner routes real questions', () => {
  for (const [question, expected] of ROUTES) {
    it(`"${question}" -> ${expected}`, () => {
      assert.equal(plan(question).templateId, expected);
    });
  }
});

describe('the planner always produces something runnable', () => {
  it('falls back when a supplier question names no supplier', () => {
    const planned = plan('Tell me about that supplier');
    assert.equal(planned.templateId, 'top_vendors_by_spend');
    assert.match(planned.rationale, /did not name one/);
  });

  it('falls back rather than refusing an unrecognised question', () => {
    const planned = plan('what is the weather like');
    assert.ok(planned.templateId);
    assert.doesNotThrow(() =>
      validateChoice(planned.templateId, planned.params, CASE)
    );
  });

  it('admits when it did not understand, instead of inventing a reason', () => {
    // The fallback used to inherit the default rule's rationale, so an
    // unrecognised question came back claiming the player had asked where the
    // money goes. Misreporting someone's own question is the one thing this
    // game cannot do.
    const planned = plan('what is the weather like');
    assert.match(planned.rationale, /did not recognise/i);
    assert.doesNotMatch(planned.rationale, /You asked where the money goes/);
  });

  it('does not claim to have understood a near miss', () => {
    for (const question of [
      'is anything odd going on',
      'what should I look at',
      'help',
    ]) {
      assert.match(
        plan(question).rationale,
        /did not recognise/i,
        `"${question}" produced a confident rationale it had not earned`
      );
    }
  });

  it('produces a choice that always survives validation', () => {
    // The planner is untrusted like the model, so anything it emits must pass
    // the same gate. This is the contract between the two modules.
    const questions = [
      ...ROUTES.map(([q]) => q),
      '',
      'VEN0001',
      'invoices for VEN999999 limit 500',
      'new suppliers since 2026-05-01',
      'split invoices at least 3 times',
    ];
    for (const question of questions) {
      const planned = plan(question);
      assert.doesNotThrow(
        () => validateChoice(planned.templateId, planned.params, CASE),
        `planner produced an invalid choice for "${question}"`
      );
    }
  });

  it('extracts a date when one is given', () => {
    const planned = plan('new suppliers since 2026-03-15');
    assert.equal(planned.templateId, 'new_vendors_since');
    assert.equal(planned.params.since, '2026-03-15');
  });

  it('uppercases a lowercase vendor id', () => {
    assert.equal(plan('tell me about ven0123').params.vendor_id, 'VEN0123');
  });

  it('always explains itself', () => {
    for (const [question] of ROUTES) {
      assert.ok(plan(question).rationale.length > 20);
    }
  });
});
