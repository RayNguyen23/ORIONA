/**
 * Server URL read from .env.
 * Set EXPO_PUBLIC_ORIONA_API_URL in .env (see .env.example).
 */
const orionaApiUrl = process.env.EXPO_PUBLIC_ORIONA_API_URL ?? 'http://localhost:3001';

export const env = {
  orionaApiUrl,
} as const;
