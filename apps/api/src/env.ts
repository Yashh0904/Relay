import "dotenv/config";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const PORT = Number(process.env.PORT) || 5000;
export const DATABASE_URL = requireEnv("DATABASE_URL");

export const CLERK_SECRET_KEY = requireEnv("CLERK_SECRET_KEY");

export const FRONTEND_URL = requireEnv("FRONTEND_URL");