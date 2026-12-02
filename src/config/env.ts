import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value.trim();
}

const required = ['MONGODB_URI', 'JWT_SECRET', 'FRONTEND_URL', 'ADMIN_EMAIL', 'COOKIE_SECRET'];

required.forEach(requireEnv);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parseInt(process.env.PORT || '4000', 10),
  mongodbUri: requireEnv('MONGODB_URI'),
  jwtSecret: requireEnv('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  frontendUrl: requireEnv('FRONTEND_URL'),
  adminEmail: requireEnv('ADMIN_EMAIL'),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  cookieSecret: requireEnv('COOKIE_SECRET'),
};

export type Env = typeof env;
