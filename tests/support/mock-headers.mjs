// `cookies()` backed by the cookie jar of the simulated browser making the current call.
export async function cookies() {
  const jar = globalThis.__portalJar.getStore()
  return {
    get: (name) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name, value, options) => {
      if (options?.maxAge === 0 || value === '') jar.delete(name)
      else jar.set(name, value)
    },
  }
}
