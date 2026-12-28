import { z } from 'zod';

const url = z.string().url();
const flag = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  SUPABASE_URL: url,
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  IMAGEKIT_PUBLIC_KEY: z.string().min(1),
  IMAGEKIT_PRIVATE_KEY: z.string().min(1),
  IMAGEKIT_URL_ENDPOINT: url,
  FRONTEND_URL: url.default('http://localhost:3001'),
  DISABLE_CORS: flag,
  // How many proxies stand in front of the server. Wrong values let clients fake their IP address.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export type Config = {
  production: boolean;
  port: number;
  logLevel: string;
  /** The web app's address, or "any" for local development. */
  allowedOrigin: string;
  trustedProxies: number;
  supabase: { url: string; anonKey: string; serviceRoleKey: string };
  imageKit: { publicKey: string; privateKey: string; urlEndpoint: string };
};

/** Reads the settings once, so a missing one stops the start instead of a later request. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    // Names and reasons only. The values may be secrets.
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Fix these settings in .env:\n${problems.join('\n')}`);
  }

  const settings = parsed.data;
  const production = settings.NODE_ENV === 'production';
  if (production && settings.DISABLE_CORS) throw new Error('DISABLE_CORS is for local development only.');

  return {
    production,
    port: settings.PORT,
    logLevel: settings.LOG_LEVEL,
    allowedOrigin: settings.DISABLE_CORS ? 'any' : new URL(settings.FRONTEND_URL).origin,
    trustedProxies: settings.TRUST_PROXY,
    supabase: {
      url: settings.SUPABASE_URL,
      anonKey: settings.SUPABASE_ANON_KEY,
      serviceRoleKey: settings.SUPABASE_SERVICE_ROLE_KEY,
    },
    imageKit: {
      publicKey: settings.IMAGEKIT_PUBLIC_KEY,
      privateKey: settings.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: settings.IMAGEKIT_URL_ENDPOINT,
    },
  };
}
