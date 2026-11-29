import { readFileSync } from "node:fs";
import { z } from "zod";

/**
 * Validation stricte des variables d'environnement au demarrage (GEN-02 applique
 * a la configuration elle-meme : on ne fait jamais confiance a une valeur non
 * verifiee, meme venant de l'environnement de deploiement).
 *
 * Si une variable obligatoire manque ou est mal formee, l'application refuse
 * de demarrer plutot que de tourner dans un etat de securite indetermine.
 */

/**
 * API-10 : en production, les secrets sensibles sont montes en Docker secret
 * (fichier sous /run/secrets/, jamais en variable d'environnement en clair -
 * visible sinon via `docker inspect` ou /proc/<pid>/environ). Cette fonction
 * lit `<NAME>_FILE` en priorite (chemin vers le secret) et retombe sur
 * `<NAME>` directement pour le developpement local (.env classique).
 */
function readSecret(name: string): string | undefined {
  const filePath = process.env[`${name}_FILE`];
  if (filePath) {
    try {
      return readFileSync(filePath, "utf8").trim();
    } catch (error) {
      console.error(`Impossible de lire le secret ${name} depuis ${filePath} :`, error);
      return undefined;
    }
  }
  return process.env[name];
}

const SECRET_NAMES = [
  "DATABASE_URL",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
  "FILE_ENCRYPTION_KEY",
  "AUDIT_LOG_SIGNING_KEY",
  "STORAGE_SECRET_ACCESS_KEY",
  "SMTP_PASSWORD",
] as const;

function resolveEnvWithSecrets(): NodeJS.ProcessEnv {
  const resolved = { ...process.env };
  for (const name of SECRET_NAMES) {
    const value = readSecret(name);
    if (value !== undefined) resolved[name] = value;
  }
  return resolved;
}
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url(),
  APP_NAME: z.string().min(1),
  DEFAULT_LOCALE: z.string().default("fr"),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET doit faire au moins 32 caracteres"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET doit faire au moins 32 caracteres"),
  JWT_ACCESS_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(7),

  FILE_ENCRYPTION_KEY: z.string().min(32),
  AUDIT_LOG_SIGNING_KEY: z.string().min(32),

  STORAGE_ENDPOINT: z.string().url(),
  STORAGE_PUBLIC_HOSTNAME: z.string().default("localhost"),
  STORAGE_REGION: z.string().default("us-east-1"),
  STORAGE_BUCKET: z.string().min(1),
  STORAGE_ACCESS_KEY_ID: z.string().min(1),
  STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
  STORAGE_FORCE_PATH_STYLE: z
    .string()
    .default("true")
    .transform((v) => v === "true"),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  SMTP_FROM: z.string().min(1),

  ACCOUNT_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(30),
  ACCOUNT_DEFAULT_EXPIRY_DAYS: z.coerce.number().int().positive().default(365),

  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/**
 * Lazy + memoised: evite d'echouer au chargement de modules qui importent env.ts
 * sans jamais l'utiliser (ex: en environnement de test unitaire isole), tout en
 * validant strictement des la premiere utilisation reelle.
 */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(resolveEnvWithSecrets());
  if (!parsed.success) {
    console.error("Configuration invalide :", parsed.error.flatten().fieldErrors);
    throw new Error("Variables d'environnement invalides - arret de l'application.");
  }
  cached = parsed.data;
  return cached;
}
