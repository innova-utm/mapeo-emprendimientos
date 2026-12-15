import { registerAs } from '@nestjs/config';

export const databaseConfig = registerAs('database', () => ({
  host: process.env.DB_HOST ?? '',
  port: Number.parseInt(process.env.DB_PORT ?? '0.0.0.0', 10),
  username: process.env.DB_USER ?? '',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME ?? '',
  ssl: process.env.DB_SSl ?? 'true',
}));
