// Lets `node --env-file=.env --test tests/` work: Node 22 treats a directory as one file to run, so this
// runs each test file in its own process (each has its own throwaway database) and reports the result.
// `npm test` runs the files directly.
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { readdirSync } from 'node:fs'

const dir = new URL('./', import.meta.url)
for (const file of readdirSync(dir).filter((f) => f.endsWith('.test.mjs'))) {
  test(file, () => {
    const { NODE_TEST_CONTEXT, ...env } = process.env // set inside a test run: it would stop the child from running its tests
    const run = spawnSync(process.execPath, ['--test', new URL(file, dir).pathname], { env, encoding: 'utf8' })
    if (run.status !== 0) throw new Error(`${file} failed:\n${run.stdout}\n${run.stderr}`)
  })
}
