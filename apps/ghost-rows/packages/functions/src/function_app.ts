import {
  UserDataFunctions,
  type RayfinContext,
  type SqlQueryResult,
  type WithSql,
} from '@microsoft/fabric-user-data-functions';
import type { UniversalAppSchema } from '@rayfin-app/shared';

import {
  ANALYST_COST,
  narrateAnalyst,
  planAnalyst,
  validateAnalystChoice,
  validateAnalystRows,
} from './analyst.js';
import { narrate } from './narrate.js';
import { plan } from './planner.js';
import { validateChoice } from './templates.js';

/**
 * Ghost Rows server-side game logic.
 *
 * Three rules from section 9 shape every function here, and all three are
 * enforced rather than trusted:
 *
 * 1. `ledger.CaseSolution` never leaves the server. Only `judge` reads it, and
 *    it returns a boolean, never the answer.
 * 2. The question budget is counted and decremented on the server, before any
 *    work is done, with a conditional UPDATE so two concurrent questions
 *    cannot both pass the check.
 * 3. Parameterized queries only. The model picks a template id; the SQL text is
 *    fixed at author time in `templates.ts`.
 */

type AppSchema = UniversalAppSchema;
type Ctx = RayfinContext<AppSchema> & WithSql;

const QUESTION_BUDGET = 12;

const udf = new UserDataFunctions();

/** Positional SQL rows are awkward to read; evidence should be self-describing. */
function toObjects(result: SqlQueryResult): Record<string, unknown>[] {
  return result.rows.map((row) => {
    const object: Record<string, unknown> = {};
    result.columns.forEach((column, index) => {
      object[column.name] = row[index];
    });
    return object;
  });
}

/** Resolves the player's open session and the ledger key for its case. */
async function loadSession(
  ctx: Ctx,
  sessionId: string
): Promise<{ caseId: string; ledgerCaseId: string; questionsLeft: number }> {
  const result = await ctx.sql.query(
    `SELECT TOP (1) s.case_id, s.questions_left, c.seed
     FROM dbo.Sessions s
     JOIN dbo.Cases c ON CAST(c.id AS NVARCHAR(50)) = s.case_id
     WHERE CAST(s.id AS NVARCHAR(50)) = @session_id
       AND s.owner_id = @owner_id AND s.status = 'open'`,
    { session_id: sessionId, owner_id: ctx.user.id }
  );
  const rows = toObjects(result);
  if (rows.length === 0) {
    throw new Error('No open session found. Start a case first.');
  }
  const row = rows[0];
  return {
    caseId: String(row.case_id),
    // The ledger is keyed by seed, not by the Case row's UUID.
    ledgerCaseId: `case-${String(row.seed)}`,
    questionsLeft: Number(row.questions_left),
  };
}

/**
 * Charges the budget before any work happens.
 *
 * One conditional UPDATE, not a read followed by a write. Two questions asked
 * at the same moment would both pass a separate check and both proceed; here
 * the second one affects zero rows and is refused. Rule 2 says the budget is
 * enforced on the server, and that has to mean under concurrency too.
 */
async function chargeBudget(ctx: Ctx, sessionId: string, cost: number): Promise<number> {
  const charged = await ctx.sql.execute(
    `UPDATE dbo.Sessions SET questions_left = questions_left - @cost
     WHERE CAST(id AS NVARCHAR(50)) = @session_id
       AND owner_id = @owner_id AND status = 'open' AND questions_left >= @cost`,
    { session_id: sessionId, owner_id: ctx.user.id, cost }
  );
  if (charged.rowsAffected === 0) {
    throw new Error('You are out of questions for this case.');
  }
  const after = await ctx.sql.query(
    `SELECT TOP (1) questions_left FROM dbo.Sessions
     WHERE CAST(id AS NVARCHAR(50)) = @session_id`,
    { session_id: sessionId }
  );
  return Number(toObjects(after)[0]?.questions_left ?? 0);
}

export interface NewCaseResult {
  sessionId: string;
  caseId: string;
  title: string;
  story: string;
  suspectList: string;
  questionsLeft: number;
}

udf.func(
  'newCase',
  async (caseId: string, ctx: Ctx): Promise<NewCaseResult> => {
    const caseRows = toObjects(
      await ctx.sql.query(
        `SELECT TOP (1) CAST(id AS NVARCHAR(50)) AS id, title, story, suspect_list
         FROM dbo.Cases WHERE CAST(id AS NVARCHAR(50)) = @case_id AND status = 'open'`,
        { case_id: caseId }
      )
    );
    if (caseRows.length === 0) {
      throw new Error('That case is not available.');
    }
    const theCase = caseRows[0];

    // Resuming is the expected behaviour, not an error: a player who reloads
    // the page must not get a fresh budget.
    const existing = toObjects(
      await ctx.sql.query(
        `SELECT TOP (1) CAST(id AS NVARCHAR(50)) AS id, questions_left
         FROM dbo.Sessions
         WHERE case_id = @case_id AND owner_id = @owner_id AND status = 'open'`,
        { case_id: caseId, owner_id: ctx.user.id }
      )
    );

    let sessionId: string;
    let questionsLeft: number;
    if (existing.length > 0) {
      sessionId = String(existing[0].id);
      questionsLeft = Number(existing[0].questions_left);
    } else {
      sessionId = crypto.randomUUID();
      questionsLeft = QUESTION_BUDGET;
      await ctx.sql.execute(
        `INSERT INTO dbo.Sessions
           (id, case_id, owner_id, questions_left, status, score, started_at)
         VALUES (@id, @case_id, @owner_id, @questions_left, 'open', 0, SYSUTCDATETIME())`,
        {
          id: sessionId,
          case_id: caseId,
          owner_id: ctx.user.id,
          questions_left: QUESTION_BUDGET,
        }
      );
    }

    return {
      sessionId,
      caseId,
      title: String(theCase.title),
      story: String(theCase.story),
      suspectList: String(theCase.suspect_list),
      questionsLeft,
    };
  },
  []
);

export interface AskResult {
  questionId: string;
  answer: string;
  templateId: string;
  paramsJson: string;
  evidenceRows: Record<string, unknown>[];
  questionsLeft: number;
}

udf.func(
  'ask',
  async (sessionId: string, question: string, ctx: Ctx): Promise<AskResult> => {
    const trimmed = (question ?? '').trim();
    if (trimmed.length < 3 || trimmed.length > 500) {
      throw new Error('Ask a question between 3 and 500 characters.');
    }

    const session = await loadSession(ctx, sessionId);

    // Rule 2: charge before planning, so a failed or slow planner cannot be
    // retried for free. This ordering is the rule, and it does not change when
    // the planner becomes a model call.
    const questionsLeft = await chargeBudget(ctx, sessionId, 1);

    // The planner's output is treated as untrusted, exactly as the model's
    // will be. Section 7 requires server-side validation of the template id
    // and every parameter, and that happens below regardless of who chose.
    const planned = plan(trimmed);
    const { template, params } = validateChoice(
      planned.templateId,
      planned.params,
      session.ledgerCaseId
    );

    const evidence = toObjects(await ctx.sql.query(template.sql, params));
    const answer = narrate(template.id, evidence, planned.rationale);

    // The column is bounded, so truncate deliberately and say so rather than
    // letting the insert fail or silently lose evidence.
    const paramsForDisplay = { ...params };
    delete (paramsForDisplay as Record<string, unknown>).case_id;
    const paramsJson = JSON.stringify(paramsForDisplay).slice(0, 1000);
    let evidenceJson = JSON.stringify(evidence);
    if (evidenceJson.length > 4000) {
      evidenceJson = JSON.stringify({
        truncated: true,
        shown: evidence.slice(0, 10),
      }).slice(0, 4000);
    }

    const questionId = crypto.randomUUID();
    await ctx.sql.execute(
      `INSERT INTO dbo.Questions
         (id, session_id, owner_id, text, answer, template_id, params_json,
          evidence_rows_json, mode, status, asked_at)
       VALUES (@id, @session_id, @owner_id, @text, @answer, @template_id,
               @params_json, @evidence_rows_json, 'ask', 'answered',
               SYSUTCDATETIME())`,
      {
        id: questionId,
        session_id: sessionId,
        owner_id: ctx.user.id,
        text: trimmed,
        answer: answer.slice(0, 4000),
        template_id: template.id,
        params_json: paramsJson,
        evidence_rows_json: evidenceJson,
      }
    );

    return {
      questionId,
      answer,
      templateId: template.id,
      paramsJson,
      evidenceRows: evidence,
      questionsLeft,
    };
  },
  []
);

export interface AskAnalystResult {
  questionId: string;
  templateId: string;
  paramsJson: string;
  /** The text the browser runs through the `ledger` connector. */
  dax: string;
  questionsLeft: number;
}

/**
 * First half of the analyst move: pay, then hand the browser a query.
 *
 * A semantic model is not reachable from a function, so the browser runs the
 * DAX. What this function guarantees is the order: the budget is charged
 * before the player is given anything to run. It cannot guarantee that no
 * other route to the model exists. See `docs/analyst-design.md`, section 5.
 */
udf.func(
  'askAnalyst',
  async (sessionId: string, question: string, ctx: Ctx): Promise<AskAnalystResult> => {
    const trimmed = (question ?? '').trim();
    if (trimmed.length < 3 || trimmed.length > 500) {
      throw new Error('Ask a question between 3 and 500 characters.');
    }

    // Plan and validate before charging. A question that names nobody has no
    // answer to give, and charging for it would be charging for an error.
    const planned = planAnalyst(trimmed);
    const { template, params, dax } = validateAnalystChoice(
      planned.templateId,
      planned.params
    );

    await loadSession(ctx, sessionId);
    const questionsLeft = await chargeBudget(ctx, sessionId, ANALYST_COST);

    const questionId = crypto.randomUUID();
    const paramsJson = JSON.stringify(params);
    try {
      await ctx.sql.execute(
        `INSERT INTO dbo.Questions
           (id, session_id, owner_id, text, answer, template_id, params_json,
            evidence_rows_json, mode, status, asked_at)
         VALUES (@id, @session_id, @owner_id, @text, '', @template_id,
                 @params_json, '[]', 'analyst', 'paid', SYSUTCDATETIME())`,
        {
          id: questionId,
          session_id: sessionId,
          owner_id: ctx.user.id,
          text: trimmed,
          template_id: template.id,
          params_json: paramsJson,
        }
      );
    } catch (error) {
      // Paid, but there is nothing to show for it. Give it back rather than
      // leave the player two questions short with no record of why.
      await ctx.sql.execute(
        `UPDATE dbo.Sessions SET questions_left = questions_left + @cost
         WHERE CAST(id AS NVARCHAR(50)) = @session_id
           AND owner_id = @owner_id AND status = 'open'`,
        { session_id: sessionId, owner_id: ctx.user.id, cost: ANALYST_COST }
      );
      throw error;
    }

    return { questionId, templateId: template.id, paramsJson, dax, questionsLeft };
  },
  []
);

export interface RecordAnalystResult {
  answer: string;
  evidenceRows: Record<string, unknown>[];
  /** True when the questions were returned instead of an answer recorded. */
  refunded: boolean;
  questionsLeft: number;
}

/** A refund is for a real outage, not a way round the price. */
const MAX_REFUNDS_PER_SESSION = 2;

/**
 * Second half of the analyst move: record what the browser got, or refund.
 *
 * Both outcomes are one conditional UPDATE on `status = 'paid'`, so a question
 * is answered once or refunded once and never both, however many times this is
 * called and however many calls race. Repeating a call that already succeeded
 * returns the stored answer and changes nothing.
 *
 * The rows are the client's word. They are validated for shape and kept to the
 * expected columns, and they cannot raise a score, which depends only on the
 * questions used and a correct accusation. The client can equally claim a
 * failure to get a refund while keeping the answer; that is capped by
 * `MAX_REFUNDS_PER_SESSION` and is no worse than the browser route that
 * already exists, which is why rule 2 is documented as weakened here.
 */
udf.func(
  'recordAnalyst',
  async (
    sessionId: string,
    questionId: string,
    failed: boolean,
    rows: { [k: string]: unknown }[],
    ctx: Ctx
  ): Promise<RecordAnalystResult> => {
    const found = toObjects(
      await ctx.sql.query(
        `SELECT TOP (1) text, template_id, params_json, answer, evidence_rows_json,
                status
         FROM dbo.Questions
         WHERE CAST(id AS NVARCHAR(50)) = @question_id
           AND session_id = @session_id AND owner_id = @owner_id
           AND mode = 'analyst'`,
        { question_id: questionId, session_id: sessionId, owner_id: ctx.user.id }
      )
    );
    if (found.length === 0) {
      throw new Error('That analyst question was not found.');
    }
    const stored = found[0];

    const leftNow = async (): Promise<number> =>
      Number(
        toObjects(
          await ctx.sql.query(
            `SELECT TOP (1) questions_left FROM dbo.Sessions
             WHERE CAST(id AS NVARCHAR(50)) = @session_id`,
            { session_id: sessionId }
          )
        )[0]?.questions_left ?? 0
      );

    const replay = async (): Promise<RecordAnalystResult> => {
      const status = String(stored.status);
      let evidence: Record<string, unknown>[] = [];
      try {
        const parsed = JSON.parse(String(stored.evidence_rows_json));
        if (Array.isArray(parsed)) evidence = parsed;
      } catch {
        evidence = [];
      }
      return {
        answer: String(stored.answer),
        evidenceRows: evidence,
        refunded: status === 'refunded',
        questionsLeft: await leftNow(),
      };
    };

    if (String(stored.status) !== 'paid') {
      return replay();
    }

    if (failed) {
      const refundsSoFar = Number(
        toObjects(
          await ctx.sql.query(
            `SELECT COUNT(*) AS n FROM dbo.Questions
             WHERE session_id = @session_id AND owner_id = @owner_id
               AND status = 'refunded'`,
            { session_id: sessionId, owner_id: ctx.user.id }
          )
        )[0]?.n ?? 0
      );
      if (refundsSoFar >= MAX_REFUNDS_PER_SESSION) {
        throw new Error(
          'The analyst could not be reached again, and refunds for this case '
          + 'are used up. Try the question again.'
        );
      }
      const marked = await ctx.sql.execute(
        `UPDATE dbo.Questions
         SET status = 'refunded',
             answer = 'The analyst could not be reached, so your 2 questions were returned.'
         WHERE CAST(id AS NVARCHAR(50)) = @question_id
           AND owner_id = @owner_id AND status = 'paid'`,
        { question_id: questionId, owner_id: ctx.user.id }
      );
      if (marked.rowsAffected === 1) {
        await ctx.sql.execute(
          `UPDATE dbo.Sessions SET questions_left = questions_left + @cost
           WHERE CAST(id AS NVARCHAR(50)) = @session_id
             AND owner_id = @owner_id AND status = 'open'`,
          { session_id: sessionId, owner_id: ctx.user.id, cost: ANALYST_COST }
        );
      }
      return {
        answer: 'The analyst could not be reached, so your 2 questions were returned.',
        evidenceRows: [],
        refunded: true,
        questionsLeft: await leftNow(),
      };
    }

    const { template } = validateAnalystChoice(
      String(stored.template_id),
      JSON.parse(String(stored.params_json))
    );
    const evidence = validateAnalystRows(template, rows);
    const rationale = planAnalyst(String(stored.text)).rationale;
    const answer = narrateAnalyst(template.id, evidence, rationale);

    let evidenceJson = JSON.stringify(evidence);
    if (evidenceJson.length > 4000) {
      evidenceJson = JSON.stringify({ truncated: true, shown: evidence.slice(0, 6) }).slice(0, 4000);
    }

    const claimed = await ctx.sql.execute(
      `UPDATE dbo.Questions
       SET answer = @answer, evidence_rows_json = @evidence, status = 'answered'
       WHERE CAST(id AS NVARCHAR(50)) = @question_id
         AND owner_id = @owner_id AND status = 'paid'`,
      {
        question_id: questionId,
        owner_id: ctx.user.id,
        answer: answer.slice(0, 4000),
        evidence: evidenceJson,
      }
    );
    if (claimed.rowsAffected === 0) {
      // Lost a race with another call for the same question. Report what won.
      const again = toObjects(
        await ctx.sql.query(
          `SELECT TOP (1) answer, evidence_rows_json, status FROM dbo.Questions
           WHERE CAST(id AS NVARCHAR(50)) = @question_id AND owner_id = @owner_id`,
          { question_id: questionId, owner_id: ctx.user.id }
        )
      );
      stored.answer = again[0]?.answer ?? '';
      stored.evidence_rows_json = again[0]?.evidence_rows_json ?? '[]';
      stored.status = again[0]?.status ?? 'answered';
      return replay();
    }

    return {
      answer,
      evidenceRows: evidence,
      refunded: false,
      questionsLeft: await leftNow(),
    };
  },
  []
);
export interface JudgeResult {
  correct: boolean;
  score: number;
  methodExplanation: string;
  questionsUsed: number;
}

udf.func(
  'judge',
  async (
    sessionId: string,
    suspectId: string,
    methodCode: string,
    ctx: Ctx
  ): Promise<JudgeResult> => {
    if (!/^EMP\d{1,6}$/.test(suspectId ?? '')) {
      throw new Error('Pick a suspect from the list.');
    }
    const methods = ['SPLIT', 'SHARED_IBAN', 'BENFORD', 'GHOST_VENDOR'];
    if (!methods.includes(methodCode)) {
      throw new Error('Pick one of the four methods.');
    }

    const session = await loadSession(ctx, sessionId);

    // One accusation per session, enforced by closing the session in the same
    // conditional update that authorises the accusation.
    const closed = await ctx.sql.execute(
      `UPDATE dbo.Sessions SET status = 'accused'
       WHERE CAST(id AS NVARCHAR(50)) = @session_id
         AND owner_id = @owner_id AND status = 'open'`,
      { session_id: sessionId, owner_id: ctx.user.id }
    );
    if (closed.rowsAffected === 0) {
      throw new Error('You have already accused someone in this case.');
    }

    // The only read of the solution anywhere in the app.
    const solution = toObjects(
      await ctx.sql.query(
        `SELECT TOP (1) culprit_id, method_code FROM ledger.CaseSolution
         WHERE case_id = @case_id`,
        { case_id: session.ledgerCaseId }
      )
    );
    if (solution.length === 0) {
      throw new Error('This case has no recorded solution.');
    }

    const correct =
      String(solution[0].culprit_id) === suspectId
      && String(solution[0].method_code) === methodCode;

    const used = QUESTION_BUDGET - session.questionsLeft;
    // Fewer questions scores higher, and only a correct accusation scores.
    const score = correct ? Math.max(10, 100 - used * 5) : 0;

    await ctx.sql.execute(
      `INSERT INTO dbo.Accusations
         (id, session_id, owner_id, suspect_id, method_code, correct, submitted_at)
       VALUES (@id, @session_id, @owner_id, @suspect_id, @method_code, @correct,
               SYSUTCDATETIME())`,
      {
        id: crypto.randomUUID(),
        session_id: sessionId,
        owner_id: ctx.user.id,
        suspect_id: suspectId,
        method_code: methodCode,
        correct: correct ? 1 : 0,
      }
    );
    await ctx.sql.execute(
      `UPDATE dbo.Sessions SET score = @score
       WHERE CAST(id AS NVARCHAR(50)) = @session_id`,
      { session_id: sessionId, score }
    );

    // Returns whether the accusation was right, and what the real method was
    // called. It never returns the culprit, so a wrong guess cannot be turned
    // into a correct one by reading the response.
    const explanations: Record<string, string> = {
      SPLIT:
        'Invoice splitting: several invoices just under one approver limit, '
        + 'so no single invoice needed a second signature.',
      SHARED_IBAN:
        'A supplier paid into a bank account that also belongs to a member '
        + 'of staff.',
      BENFORD:
        'Fabricated amounts: the leading digits do not follow the pattern '
        + 'natural spending produces.',
      GHOST_VENDOR:
        'A supplier created recently, with no purchase orders, paid by a '
        + 'single approver.',
    };

    return {
      correct,
      score,
      methodExplanation: correct
        ? explanations[methodCode]
        : 'That was not what happened here.',
      questionsUsed: used,
    };
  },
  []
);
