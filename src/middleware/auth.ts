import { Request, Response, NextFunction } from 'express';
import { verifyToken, TokenPayload } from '../utils/generateToken';
import { AuthenticationError } from '../utils/validators';

export interface AuthedRequest extends Request {
  user?: TokenPayload;
}

export function authRequired(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  let token: string | undefined;

  if (header && header.startsWith('Bearer ')) {
    token = header.slice(7);
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token as string;
  }

  if (!token) {
    next(new AuthenticationError('Authentication required'));
    return;
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    next(new AuthenticationError('Invalid or expired token'));
  }
}

export function requireRole(role: 'ADMIN' | 'CUSTOMER') {
  return (req: AuthedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AuthenticationError('Authentication required'));
      return;
    }
    if (req.user.role !== role) {
      next(new AuthenticationError('Not authorized'));
      return;
    }
    next();
  };
}
