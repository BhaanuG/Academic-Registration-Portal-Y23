// Module-resolution hooks that let the route handlers run outside Next: `@/` aliases,
// extension-less imports, and stand-ins for `next/headers` and `next/server`.
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../..')
const tryExt = (p) => [p, `${p}.js`, `${p}.jsx`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile())
const url = (file) => pathToFileURL(file).href

export async function resolve(specifier, context, next) {
  if (specifier === 'next/headers') return { url: url(path.join(here, 'mock-headers.mjs')), shortCircuit: true }
  if (specifier === 'next/server') return { url: url(path.join(here, 'mock-server.mjs')), shortCircuit: true }
  if (specifier.startsWith('@/')) {
    const target = tryExt(path.join(root, 'src', specifier.slice(2)))
    if (target) return { url: url(target), shortCircuit: true }
  } else if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const target = tryExt(path.resolve(path.dirname(new URL(context.parentURL).pathname), specifier))
    if (target) return { url: url(target), shortCircuit: true }
  }
  return next(specifier, context)
}
