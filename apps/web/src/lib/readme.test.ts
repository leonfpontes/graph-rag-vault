// The README is the first page people read: its scoreboard is written from evals/results/latest.json,
// never by hand, its quickstart is the landing page's, and its cover, GIF and video exist. This fails
// when the README falls behind the scoreboard; `pnpm readme` (UPDATE_README=1) rewrites the block.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { QUICKSTART_COMMANDS, type RecordedQuestion, type Scoreboard } from '@graph-rag/client'
import { parseEvalArgs } from '@graph-rag/evals'
import { describe, expect, it } from 'vitest'

import { questionsJson, REPO_ROOT } from '../../build-plugins.ts'
import { EVAL_COMMAND, NO_EVALUATION } from './no-scoreboard'
import { END, scoreboardBlock, searchLine, START, withScoreboard } from './readme'

const root = REPO_ROOT
const at = (p: string) => path.join(root, p)
const file = at('README.md')
// Before the first evaluation there is no latest.json: the block then says so (scoreboardBlock(null)).
const has = existsSync(at('evals/results/latest.json'))
const sb = has ? (JSON.parse(readFileSync(at('evals/results/latest.json'), 'utf8')) as Scoreboard) : null
const questions = JSON.parse(
  questionsJson(readFileSync(at('evals/questions.yaml'), 'utf8')),
) as RecordedQuestion[]
const tuned = questions.filter((q) => q.split !== 'test').length

// The block is written as Prettier formats it (pnpm format:check keeps the README so).
const expected = (readme: string) => withScoreboard(readme, scoreboardBlock(sb, tuned))

// The rest of the README holds with or without a scoreboard: as it is, and as `pnpm readme` writes it
// before the first evaluation (then `pnpm check` still passes).
const READMES = [
  ['the README', () => readFileSync(file, 'utf8')],
  [
    'the README before the first evaluation',
    () => withScoreboard(readFileSync(file, 'utf8'), scoreboardBlock(null, tuned)),
  ],
] as const

describe('README', () => {
  // With no latest.json, `pnpm readme` writes the block that says so; a README that still shows an
  // earlier scoreboard is left as it is until then.
  it.runIf(has || process.env.UPDATE_README)(
    'has the scoreboard of latest.json, up to date (pnpm readme when this fails)',
    () => {
      const readme = readFileSync(file, 'utf8')
      expect(readme).toContain(START)
      expect(readme).toContain(END)
      const fresh = expected(readme)
      if (process.env.UPDATE_README) writeFileSync(file, fresh)
      else expect(readme).toBe(fresh)
    },
  )

  it('before the first evaluation, says so and gives the commands, with no number of its own', () => {
    const block = scoreboardBlock(null, tuned)
    expect(block.startsWith(`${START}\n`)).toBe(true)
    expect(block.endsWith(`\n${END}`)).toBe(true)
    expect(block).toContain(
      `**${NO_EVALUATION}.** The scoreboard appears after the first run on the test questions`,
    )
    expect(block).toContain(`\`\`\`bash\n${EVAL_COMMAND}\npnpm readme\n\`\`\``)
    expect(block.replace(/```bash[\s\S]*?```/, '')).not.toMatch(/\d/)
    // Only that: no other line, so nothing claims a check, a cost or a result of a run not made yet.
    expect(
      block
        .replace(/```bash[\s\S]*?```/, '')
        .split('\n')
        .filter(Boolean),
    ).toEqual([
      START,
      `**${NO_EVALUATION}.** The scoreboard appears after the first run on the test questions; then \`pnpm readme\` writes it here:`,
      END,
    ])
    // It takes the place of the block in the README, as Prettier keeps it (pnpm format:check).
    const readme = withScoreboard(readFileSync(file, 'utf8'), block)
    expect(readme).toContain(block)
    expect(readme).not.toMatch(/held-out|never used for tuning/)
    // (Prettier's own command: the web tests resolve the browser build of prettier, which has no config.)
    const prettier = path.join(root, 'node_modules/prettier/bin/prettier.cjs')
    const formatted = execFileSync(process.execPath, [prettier, '--stdin-filepath', file], {
      input: readme,
      encoding: 'utf8',
      timeout: 20_000,
    })
    expect(readme).toBe(formatted)
  }, 30_000)

  it('gives commands that run: the official evaluation, then pnpm readme', () => {
    expect(EVAL_COMMAND.startsWith('pnpm eval ')).toBe(true)
    expect(parseEvalArgs(EVAL_COMMAND.split(' ').slice(2))).toMatchObject({
      splits: ['test'],
      rehearsal: false,
      rounds: 3,
      budgetUsd: 5,
    })
    const scripts = (
      JSON.parse(readFileSync(at('package.json'), 'utf8')) as { scripts: Record<string, string> }
    ).scripts
    expect(scripts.eval).toContain('eval-cli.js')
    expect(scripts.readme).toContain('UPDATE_README=1')
  })

  it.runIf(has)('says the search verdict with the tie rule, and what the graph adds to vectors', () => {
    const board = sb!
    expect(searchLine(board)).toBe(
      'hybrid and graph only tie (2 points apart, under the 5-point tie line). Against vectors only, hybrid is +18 points, most of it on multi-hop questions (79% against 50%); against the strongest embedding model we tried for vectors only (arctic-embed-xs, 78%), +13.',
    )
    const win = {
      ...board,
      verdict: { ...board.verdict, outcomeVsBestOther: 'win' as const, pointsVsBestOther: 7 },
    }
    expect(searchLine(win)).toMatch(/^hybrid is 7 points above graph only\./)
    const loss = {
      ...board,
      verdict: { ...board.verdict, outcomeVsBestOther: 'loss' as const, pointsVsBestOther: -9 },
    }
    expect(searchLine(loss)).toMatch(/^graph only is 9 points above hybrid\./)
    expect(searchLine(loss)).not.toMatch(/\b(wins?|beats?|better)\b/)
  })

  it.each(READMES)('%s, has the problem, the diagram and the quickstart of the landing page', (_, read) => {
    const readme = read()
    expect(readme).toMatch(/^## The problem$/m)
    expect(readme).toMatch(/```mermaid\nflowchart/)
    const quick = /## Quickstart[\s\S]*?```bash\n([\s\S]*?)```/.exec(readme)![1]!.trim().split('\n')
    expect(quick).toEqual([...QUICKSTART_COMMANDS])
  })

  // The judge check is part of the scoreboard block: only latest.json brings it.
  it.runIf(has)('has the judge check of latest.json', () => {
    const readme = readFileSync(file, 'utf8')
    expect(readme).toContain('Checked by a person (Leonardo Pontes)')
    expect(readme).toContain('Agreement between two automatic judges')
  })

  it.each(READMES)(
    '%s, shows the cover in the reader’s theme, the GIF and the video, and they exist',
    (_, read) => {
      const readme = read()
      expect(readme).toContain('<source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.png">')
      expect(readme).toContain('src="docs/cover-light.png"')
      for (const f of [
        'docs/cover-light.png',
        'docs/cover-dark.png',
        'docs/media/graph-rag-demo.gif',
        'docs/media/graph-rag-demo.mp4',
        'docs/media/graph-rag-demo.en.vtt',
      ]) {
        expect(readme, f).toContain(f)
        expect(existsSync(at(f)), f).toBe(true)
      }
    },
  )

  it.each(READMES)('%s, ends with the footer of Atlas and Crew', (_, read) => {
    const readme = read().trimEnd()
    expect(readme).toMatch(
      /## License\n\n\[MIT\]\(LICENSE\)\. Built by \[Leonardo Pontes\]\(https:\/\/www\.linkedin\.com\/in\/leonardo-fonseca-pontes-465740103\/\)\.\nTarnwick Cycles and everyone in its vault are fictional\.$/,
    )
  })
})
