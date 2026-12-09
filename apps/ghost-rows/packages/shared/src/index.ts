/**
 * Browser-safe contracts shared by the data registration package and frontend.
 *
 * Keep each record shape aligned with its decorated runtime entity in
 * `@rayfin-app/data`. This package must stay isomorphic, so do not import the
 * decorated classes here.
 *
 * These are game state only. The ledger and the case solution are not entities
 * and have no contract here, because nothing in the browser may read them.
 */

export interface CaseRecord {
  id: string;
  seed: number;
  title: string;
  story: string;
  suspect_list: string;
  status: string;
}

export interface SessionRecord {
  id: string;
  case_id: string;
  owner_id: string;
  questions_left: number;
  status: string;
  score: number;
  started_at: Date;
}

export interface QuestionRecord {
  id: string;
  session_id: string;
  owner_id: string;
  text: string;
  answer: string;
  template_id: string;
  params_json: string;
  evidence_rows_json: string;
  mode: string;
  status: string;
  asked_at: Date;
}

export interface EvidenceCardRecord {
  id: string;
  session_id: string;
  question_id: string;
  owner_id: string;
  title: string;
  note?: string;
}

export interface CardLinkRecord {
  id: string;
  owner_id: string;
  from_card_id: string;
  to_card_id: string;
  label: string;
}

export interface AccusationRecord {
  id: string;
  session_id: string;
  owner_id: string;
  suspect_id: string;
  method_code: string;
  correct: boolean;
  submitted_at: Date;
}

export type UniversalAppSchema = {
  Case: CaseRecord;
  Session: SessionRecord;
  Question: QuestionRecord;
  EvidenceCard: EvidenceCardRecord;
  CardLink: CardLinkRecord;
  Accusation: AccusationRecord;
};

/**
 * Compile-time guard for rule 1.
 *
 * Anything named here must never become an entity: the answer, and the seven
 * ledger tables. They live in the `ledger` schema and are read only by
 * functions through `ctx.sql`. Adding one of these to `UniversalAppSchema`
 * would put it in the GraphQL schema and hand it to the browser.
 *
 * Making this a type means `npm run typecheck` fails the moment someone adds
 * one, rather than it being a rule people have to remember. There is no
 * runtime cost: this disappears at compile time.
 */
type NeverExposed =
  | 'CaseSolution'
  | 'Department'
  | 'Employee'
  | 'Vendor'
  | 'PurchaseOrder'
  | 'Invoice'
  | 'Approval'
  | 'Payment';

type LeakedToTheBrowser = Extract<keyof UniversalAppSchema, NeverExposed>;

/**
 * Resolves only when `T` is `never`; anything else fails the constraint.
 *
 * The obvious version of this guard, `const x: LeakedToTheBrowser[] = []`,
 * does not work: an empty array is assignable to every array type, so it
 * compiles happily while an entity is leaking. This was written that way
 * first, tested by deliberately adding `CaseSolution` to the schema, and found
 * to pass. A guard that cannot fail is worse than no guard, because it reads
 * like protection.
 */
type AssertNever<T extends never> = T;

export type RuleOneHolds = AssertNever<LeakedToTheBrowser>;
