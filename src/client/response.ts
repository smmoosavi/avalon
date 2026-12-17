export class InvalidTokenError extends Error {}

/** Keep plain HTTP failures readable before tRPC tries to parse them as JSON. */
export function checkApiResponse(response: Response): Response {
  if (response.status === 401) {
    throw new InvalidTokenError('Unauthorized. Open the latest token URL printed in the terminal to connect.')
  }
  if (response.status === 403) {
    throw new Error('Access denied. Open the app using the URL printed in the terminal.')
  }
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(response.ok
      ? 'The server returned an unexpected response.'
      : `The server could not complete the request (HTTP ${response.status}).`)
  }
  return response
}
