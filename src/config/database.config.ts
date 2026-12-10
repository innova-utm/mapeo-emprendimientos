import { registerAs } from '@nestjs/config';

export const databaseConfig = registerAs('database', () => ({
  host: process.env.DB_HOST ?? 'aws-0-us-east-2.pooler.supabase.com',
  port: Number.parseInt(process.env.DB_PORT ?? '6543', 10),
  username: process.env.DB_USER ?? 'postgres.laxdyqzawxiouajvvrxe',
  password: process.env.DB_PASSWORD ?? '@Dani2022._.',
  database: process.env.DB_NAME ?? 'mapeo',
}));
