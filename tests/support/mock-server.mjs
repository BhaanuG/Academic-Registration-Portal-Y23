export const NextResponse = { json: (body, init = {}) => ({ status: init.status || 200, body, headers: init.headers }) }
export const after = (fn) => {
  Promise.resolve().then(fn)
}
