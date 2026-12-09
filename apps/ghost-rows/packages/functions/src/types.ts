/**
 * Function schema types for RayfinClient.
 *
 * AUTO-GENERATED — do not edit manually.
 * Re-generated automatically when function source files change.
 *
 * If this file is not updating automatically, run:
 *   rayfin dev functions apply
 *
 * The schema is a closed object type: only the function names listed
 * below are accepted by RayfinClient.functions.<name>.invoke(...).
 * Adding, renaming, or changing the signature of a udf.func() call
 * regenerates this file and surfaces type errors at every consumer.
 *
 * IMPORTANT: This file must NOT import any Node.js packages — it is
 * resolved by the frontend app's TypeScript compiler.
 */

export type AppFunctionsSchema = {
  newCase: {
    input: { caseId: string };
    output: { sessionId: string; caseId: string; title: string; story: string; suspectList: string; questionsLeft: number };
  };
  ask: {
    input: { sessionId: string; question: string };
    output: { questionId: string; answer: string; templateId: string; paramsJson: string; evidenceRows: { [k: string]: unknown }[]; questionsLeft: number };
  };
  askAnalyst: {
    input: { sessionId: string; question: string };
    output: { questionId: string; templateId: string; paramsJson: string; dax: string; questionsLeft: number };
  };
  recordAnalyst: {
    input: { sessionId: string; questionId: string; failed: boolean; rows: { [k: string]: unknown }[] };
    output: { answer: string; evidenceRows: { [k: string]: unknown }[]; refunded: boolean; questionsLeft: number };
  };
  judge: {
    input: { sessionId: string; suspectId: string; methodCode: string };
    output: { correct: boolean; score: number; methodExplanation: string; questionsUsed: number };
  };
};
