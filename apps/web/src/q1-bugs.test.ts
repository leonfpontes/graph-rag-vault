// Q1 (QA): the build with no scoreboard yet (a fresh evaluation, or a fork that has not run it).
// https://trello.com/c/fGshnvYp: the build failed with ENOENT; now it serves `null` as the scoreboard.
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { evalData, evalDataFiles, NO_SCOREBOARD, REPO_ROOT } from '../build-plugins.ts'
import { EVAL_COMMAND, NO_EVALUATION } from './lib/no-scoreboard'

/** A copy of the repository's evaluation files with no evals/results/latest.json. */
function rootWithoutScoreboard(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'q1-empty-'))
  mkdirSync(path.join(root, 'evals', 'results'), { recursive: true })
  for (const file of ['evals/questions.yaml', 'evals/results/answers.json'])
    cpSync(path.join(REPO_ROOT, file), path.join(root, file))
  return root
}

describe('the build with no evals/results/latest.json', () => {
  it('still emits the app data, so the app can show an empty scoreboard', () => {
    const root = rootWithoutScoreboard()
    const files = evalDataFiles(root)
    expect(files['latest.json']).toBe('null')
    expect(NO_SCOREBOARD).toBe('null')
    expect(files['answers.json']).toBe(readFileSync(path.join(root, 'evals/results/answers.json'), 'utf8'))

    // the build writes data/latest.json with it (the app reads null: "No evaluation run yet")…
    const emitFile = vi.fn()
    ;(evalData(root).generateBundle as unknown as (this: unknown) => void).call({ emitFile })
    const emitted = Object.fromEntries(emitFile.mock.calls.map(([f]) => [f.fileName, f.source]))
    expect(Object.keys(emitted).sort()).toEqual([
      'data/answers.json',
      'data/latest.json',
      'data/questions.json',
    ])
    expect(emitted['data/latest.json']).toBe('null')

    // …and pnpm dev serves the same, never a 404 (a 404 is the error state: a broken deploy)
    let middleware!: (req: { url?: string }, res: unknown, next: () => void) => void
    const hook = evalData(root).configureServer as unknown as (server: unknown) => void
    hook({ middlewares: { use: (fn: typeof middleware) => (middleware = fn) } })
    const res = { setHeader: vi.fn(), end: vi.fn() }
    const next = vi.fn()
    middleware({ url: '/data/latest.json' }, res, next)
    expect(res.end).toHaveBeenCalledWith('null')
    expect(next).not.toHaveBeenCalled()
  })
})

/**
 * Runs the script as it is, at its place in a copy of the repository (it finds the root from there),
 * with or without a scoreboard. The copy has no build, so a script that gets past its guard stops at
 * the server. Returns the run and what the root holds afterwards.
 */
function runScript(script: string, scoreboard: boolean) {
  const root = rootWithoutScoreboard()
  const modules = path.join(root, 'node_modules')
  try {
    // The guard only asks whether the file is there.
    if (scoreboard) writeFileSync(path.join(root, 'evals', 'results', 'latest.json'), '{}')
    const copy = path.join(root, 'apps', 'web', 'scripts', `${script}.mjs`)
    mkdirSync(path.dirname(copy), { recursive: true })
    cpSync(path.join(REPO_ROOT, 'apps', 'web', 'scripts', `${script}.mjs`), copy)
    symlinkSync(path.join(REPO_ROOT, 'node_modules'), modules)
    const run = spawnSync(process.execPath, [copy], { cwd: root, encoding: 'utf8', timeout: 30_000 })
    return { run, entries: readdirSync(root).sort() }
  } finally {
    if (existsSync(modules)) unlinkSync(modules)
    rmSync(root, { recursive: true, force: true })
  }
}

const STOP = `${NO_EVALUATION}: run ${EVAL_COMMAND} first (it writes evals/results/latest.json).`

// pnpm share-images and pnpm record-demo draw the scoreboard: with no latest.json they stop before
// anything else, say which command writes it and exit 1, so `pnpm build && …` never ends green.
describe.each(['share-images', 'record-demo'])('pnpm %s and evals/results/latest.json', (script) => {
  it('with no latest.json, stops first, with the command that writes it, exits 1 and writes nothing', () => {
    const { run, entries } = runScript(script, false)
    expect(run.stderr).toContain(STOP)
    expect(run.status).toBe(1)
    expect(entries).toEqual(['apps', 'evals', 'node_modules'])
  }, 60_000)

  it('with latest.json, goes past that guard (here to the server, which needs pnpm build)', () => {
    const { run } = runScript(script, true)
    expect(run.stderr).not.toContain(NO_EVALUATION)
    expect(run.stderr).toMatch(/The server stopped \(\d+\)\. Run pnpm build first\./)
  }, 60_000)
})
