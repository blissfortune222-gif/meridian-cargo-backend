import { Request, Response, NextFunction } from 'express';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Not found' });
}

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  const name = err.name || 'Error';
  let status = 500;

  switch (name) {
    case 'ValidationError':
      status = 400;
      break;
    case 'AuthenticationError':
      status = 401;
      break;
    case 'ForbiddenError':
      status = 403;
      break;
    case 'NotFoundError':
      status = 404;
      break;
    case 'ConflictError':
      status = 409;
      break;
    default:
      status = 500;
  }

  if (status >= 500) {
    console.error('[error]', err);
  }

  res.status(status).json({
    error: name,
    message: status >= 500 ? 'Internal server error' : err.message,
  });
}

export class GraphQLErrorWithCode extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = code;
    this.code = code;
  }
}
