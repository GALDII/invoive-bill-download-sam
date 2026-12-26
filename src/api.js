export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const request = async (method, path, body) => {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }
  const data = response.status === 204 ? null : await response.json().catch(() => undefined);
  // A page instead of data means the website is up but its API is not
  if (!response.ok || data === undefined) {
    throw new ApiError(response.status, data?.error || 'The server is not responding. Try again shortly.', data?.fields);
  }
  return data;
};
