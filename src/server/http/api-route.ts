import type { NextApiRequest, NextApiResponse } from 'next';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly field?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ApiMethod = 'GET' | 'POST' | 'PATCH';
type ApiHandler = (request: NextApiRequest) => Promise<unknown>;

// Cloud deployment: add API authentication and per-route authorization before exposing these routes.
export const apiRoutes = (handlers: Partial<Record<ApiMethod, ApiHandler>>) => {
  const allowedMethods = Object.keys(handlers);
  return async (request: NextApiRequest, response: NextApiResponse) => {
    response.setHeader('Cache-Control', 'no-store');
    const method = request.method as ApiMethod;
    const run = allowedMethods.includes(method) ? handlers[method] : undefined;
    if (!run) {
      response.setHeader('Allow', allowedMethods.join(', '));
      return response.status(405).json({
        error: { code: 'METHOD_NOT_ALLOWED', message: `Use ${allowedMethods.join(' or ')} for this endpoint.` },
      });
    }
    try {
      if (method !== 'GET' && request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the request body as application/json.');
      }
      const result = await run(request);
      return response.status(method === 'POST' ? 201 : 200).json(result);
    } catch (error) {
      if (error instanceof ApiError) {
        return response.status(error.status).json({
          error: { code: error.code, message: error.message, field: error.field },
        });
      }
      console.error('Request failed', { method, path: request.url?.split('?')[0], error });
      return response.status(500).json({
        error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' },
      });
    }
  };
};

export const apiRoute = (method: ApiMethod, run: ApiHandler) => {
  return apiRoutes({ [method]: run });
};
