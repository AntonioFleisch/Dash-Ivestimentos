import "server-only";

export function validateAuthEnv(env: Record<string, string | undefined>): {
  appPassword: string;
  sessionSecret: string;
} {
  const { APP_PASSWORD: appPassword, SESSION_SECRET: sessionSecret } = env;
  if (!appPassword || Array.from(appPassword).length < 20) {
    throw new Error("APP_PASSWORD deve ter pelo menos 20 caracteres.");
  }
  if (!sessionSecret || Array.from(sessionSecret).length < 32) {
    throw new Error("SESSION_SECRET deve ter pelo menos 32 caracteres.");
  }
  return { appPassword, sessionSecret };
}

export function getAuthEnv() {
  return validateAuthEnv(process.env);
}
