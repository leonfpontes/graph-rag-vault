// The states every screen shares while the demo loads or when it fails: what is happening, in MB, and
// what to do next. And the scoreboard's empty state, before any result: the command, never a number.
import { Button, Progress } from '@leonfpontes/atlas-ui'
import { ChartColumn, LoaderCircle, OctagonX, RotateCcw } from 'lucide-react'

import type { Download } from '../lib/demo'
import { mb } from '../lib/format'
import { EVAL_COMMAND, NO_EVALUATION } from '../lib/no-scoreboard'
import { CodeBlock } from './CodeBlock'

export function DownloadStatus({
  download,
  what = 'the graph index',
}: {
  download: Download
  what?: string
}) {
  const value = download.total ? Math.round((download.loaded / download.total) * 100) : undefined
  return (
    <div role="status" className="grid max-w-[380px] justify-items-start gap-3">
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-muted-foreground" />
      <h2 className="text-base font-semibold">Loading {what}</h2>
      <Progress
        value={value ?? null}
        aria-label="Index download"
        aria-valuetext={download.total ? `${mb(download.loaded)} of ${mb(download.total)} MB` : undefined}
        className="w-60"
      />
      <p className="n text-[13px] text-muted-foreground">
        {download.total ? `${mb(download.loaded)} of ${mb(download.total)} MB` : `${mb(download.loaded)} MB`}{' '}
        · runs in your browser, no server
      </p>
    </div>
  )
}

/**
 * No scoreboard to show. `missing`: no evaluation has run (no latest.json, the demo's scoreboard is
 * null); otherwise the scoreboard is a rehearsal that did not score the test questions.
 */
export function NoResults({ missing = false, level = 2 }: { missing?: boolean; level?: 2 | 3 }) {
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <div className="grid justify-items-start gap-3 rounded-xl border border-dashed px-6 py-10">
      <ChartColumn aria-hidden="true" className="size-4 text-muted-foreground" />
      <Heading className="text-lg font-semibold">{missing ? NO_EVALUATION : 'No results yet'}</Heading>
      <p className="max-w-[520px] text-sm text-muted-foreground">
        The scoreboard appears after the first run on the test questions. Retrieval metrics cost nothing;
        answer metrics call Claude Haiku 5.5 and stop at the $5 budget.
      </p>
      <CodeBlock className="w-full max-w-[520px]" lines={[EVAL_COMMAND]} />
    </div>
  )
}

export function DemoError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="grid max-w-[420px] justify-items-start gap-3">
      <OctagonX aria-hidden="true" className="size-4 text-destructive" />
      <h2 className="text-base font-semibold">The graph index did not load</h2>
      <p className="text-sm text-muted-foreground">
        {error.message} Reload the page; if it keeps failing, run the demo locally with <code>pnpm demo</code>
        .
      </p>
      <Button variant="outline" onClick={onRetry}>
        <RotateCcw aria-hidden="true" />
        Try again
      </Button>
    </div>
  )
}
