/**
 * The only module that reads the environment.
 * Fails loudly at startup; exposes one endpoint per provisioned service.
 *
 * Node 20.12+ loads .env natively; no dotenv dependency needed.
 * A missing .env is fine in production, where the host injects variables.
 */
import { resolve } from "node:path";

try {
  process.loadEnvFile();
} catch {
  // no .env file — fall through to the process environment
}

const SERVICE_ENV = {
  otpRequest: "APPLINK_OTP_REQUEST_URL",
  otpVerify: "APPLINK_OTP_VERIFY_URL",
  smsSend: "APPLINK_SMS_SEND_URL",
  subscriptionSend: "APPLINK_SUBSCRIPTION_SEND_URL",
  subscriptionQueryBase: "APPLINK_SUBSCRIPTION_QUERY_BASE_URL",
  subscriptionChargingInfo: "APPLINK_SUBSCRIPTION_CHARGING_INFO_URL",
  caasDebit: "APPLINK_CAAS_DEBIT_URL",
  caasOtpVerify: "APPLINK_CAAS_OTP_VERIFY_URL",
  caasBalance: "APPLINK_CAAS_BALANCE_URL",
} as const;

export type ServiceName = keyof typeof SERVICE_ENV;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. ` +
        `Copy .env.example to .env and fill in the Applink credentials.`,
    );
  }
  return value;
}

function endpoint(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value.replace(/\/+$/, "") : undefined;
}

const endpoints: Partial<Record<ServiceName, string>> = {};
for (const [service, envVar] of Object.entries(SERVICE_ENV) as [ServiceName, string][]) {
  const url = endpoint(envVar);
  if (url) endpoints[service] = url;
}

const applinkMode = (process.env.APPLINK_MODE ?? "mock") as "live" | "mock" | "simulator";
const simulatorFlag = process.env.SIMULATOR_ENABLED !== "false";

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  mode: applinkMode,
  applicationId: requireEnv("APPLINK_APP_ID"),
  password: requireEnv("APPLINK_PASSWORD"),
  jwtSecret: requireEnv("JWT_SECRET"),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  openrouterApiKey: process.env.OPENROUTER_API_KEY ?? "",
  openrouterEvalApiKey: process.env.OPENROUTER_EVAL_API_KEY ?? "",
  openrouterBaseUrl: process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
  openrouterModels: (
    process.env.OPENROUTER_MODELS ??
    "nvidia/nemotron-3.5-super-vl:free,nvidia/nemotron-3.5-lightning:free,nvidia/nemotron-3-ultra-550b-a55b:free,google/gemma-4-31b-it:free,google/gemma-4-26b-a4b-it:free,baidu/ernie-5.5-flash-preview:free"
  )
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean),
  openrouterSiteUrl: process.env.OPENROUTER_SITE_URL ?? "http://localhost:5173",
  openrouterAppName: process.env.OPENROUTER_APP_NAME ?? "PitchMirror",
  simulatorEnabled: applinkMode !== "live" && simulatorFlag,
  videoDir: resolve(process.env.VIDEO_DIR ?? resolve(process.cwd(), "data", "videos")),
  videoRetentionDays: (() => {
    const days = Number(process.env.VIDEO_RETENTION_DAYS ?? 90);
    return Number.isFinite(days) && days > 0 ? days : 90;
  })(),
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID ?? "",
  endpoints,
} as const;

/** Throws a local error naming the variable instead of calling an unprovisioned API. */
export function requireEndpoint(service: ServiceName): string {
  const url = endpoints[service];
  if (!url) {
    throw new Error(
      `Applink service "${service}" is not configured (${SERVICE_ENV[service]} is unset). ` +
        `An unset endpoint means the API was not provisioned for this application.`,
    );
  }
  return url;
}

export function enabledServices(): ServiceName[] {
  return (Object.keys(endpoints) as ServiceName[]).sort();
}

// Charging is two calls; one URL without the other is a half-built flow.
const hasDebit = Boolean(endpoints.caasDebit);
const hasVerify = Boolean(endpoints.caasOtpVerify);
if (hasDebit !== hasVerify) {
  throw new Error(
    "Configure both APPLINK_CAAS_DEBIT_URL and APPLINK_CAAS_OTP_VERIFY_URL, or neither. " +
      "A charge you can start but never complete leaves subscribers holding an OTP.",
  );
}

export function describeConfig(): Record<string, unknown> {
  return {
    mode: config.mode,
    applicationId: config.applicationId,
    password: "***redacted***",
    enabledServices: enabledServices(),
  };
}
