// The words for the time before the first evaluation (no evals/results/latest.json, so the demo's
// scoreboard is null): the pages, the README block and the share and demo stages say so and give the
// command, never a number. No imports, so the end-to-end tests read it too.

/** Where the scoreboard goes before the first evaluation. */
export const NO_EVALUATION = 'No evaluation run yet'

/** The command that writes the scoreboard; a test checks its flags with `pnpm eval`'s own parser. */
export const EVAL_COMMAND = 'pnpm eval --rounds 3 --budget 5'

/** The landing's title when there is no scoreboard sentence (loading, or no evaluation yet). */
export const LANDING_TITLE = 'Graph RAG over a Markdown vault'
