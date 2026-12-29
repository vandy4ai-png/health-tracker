// Single place for talking to the backend.
export async function apiRequest(path, { body, headers, ...options } = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  // 204 has no body by definition.
  if (response.status === 204) return null

  let data = null
  let unreadable = false
  try {
    data = await response.json()
  } catch {
    unreadable = true
  }

  if (!response.ok) {
    const detail = data?.detail
    const message = typeof detail === 'string' ? detail : `Request failed (${response.status})`
    throw apiError(message, response.status, detail)
  }

  if (unreadable) throw apiError('Unexpected response from the server', response.status)

  return data
}

function apiError(message, status, detail) {
  const error = new Error(message)
  error.status = status
  error.detail = detail
  return error
}
