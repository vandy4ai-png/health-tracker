// Fake backend for tests: replaces global.fetch so the real api/client.js runs.

export const USER = {
  id: 1,
  full_name: 'Demo Person',
  email: 'demo@example.com',
  mobile: '9876543210',
}

/** A response with a JSON body. */
export function reply(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

/** A response with no JSON body, such as a 204 or a plain-text server error. */
export function emptyReply(status) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      throw new SyntaxError('Unexpected end of JSON input')
    },
  }
}

export const loggedIn = () => reply(200, USER)
export const loggedOut = () => reply(401, { detail: 'Not logged in' })
export const networkError = () => Promise.reject(new TypeError('Failed to fetch'))

/** An entry in a 422 response, shaped like the ones FastAPI sends. */
export function fieldError(field, msg, type = 'value_error') {
  return { type, loc: ['body', field], msg, input: '' }
}

/** A response the test releases by hand, to observe the state during a request. */
export function deferred() {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { resolve, handler: () => promise }
}

/**
 * Install a fake fetch. Keys look like "POST /api/auth/login"; each value is a
 * function returning a response. Any other request fails the call.
 */
export function mockApi(routes) {
  global.fetch = jest.fn(async (url, options = {}) => {
    const key = `${options.method ?? 'GET'} ${url}`
    if (!routes[key]) throw new Error(`Unexpected request: ${key}`)
    return routes[key](options)
  })
  return global.fetch
}

/** The requests sent to one endpoint, as the options passed to fetch. */
export function requestsTo(method, url) {
  return global.fetch.mock.calls
    .filter(([path, options = {}]) => path === url && (options.method ?? 'GET') === method)
    .map(([, options]) => options)
}
