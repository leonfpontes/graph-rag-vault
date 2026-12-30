// Q1 (QA): the build with no scoreboard yet (a fresh evaluation, or a fork that has not run it).
// https://trello.com/c/fGshnvYp: the build failed with ENOENT; now it serves `null` as the scoreboard.
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { evalData, evalDataFiles, NO_SCOREBOARD, REPO_ROOT } from '../build-plugins.ts'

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
