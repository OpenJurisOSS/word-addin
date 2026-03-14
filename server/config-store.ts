import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  PublicRuntimeSettings,
  RuntimeSettings,
  SettingsPayload
} from "../shared/types";

const dataDir = resolve(process.cwd(), "data");
const settingsPath = resolve(dataDir, "runtime-config.json");

function parseNumber(value: string | undefined, fallback: number): number {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }

  return value.toLowerCase() === "true";
}

function envDefaults(): RuntimeSettings {
  return {
    provider:
      (process.env.LEXDRAFT_PROVIDER as RuntimeSettings["provider"]) ?? "demo",
    model: process.env.LEXDRAFT_MODEL ?? "gpt-4.1-mini",
    baseUrl: process.env.LEXDRAFT_BASE_URL ?? "https://api.openai.com/v1",
    apiKey: process.env.LEXDRAFT_API_KEY ?? "",
    temperature: parseNumber(process.env.LEXDRAFT_TEMPERATURE, 0.2),
    maxContextChars: parseNumber(process.env.LEXDRAFT_MAX_CONTEXT_CHARS, 18000),
    trackEditsByDefault: parseBoolean(process.env.LEXDRAFT_TRACK_EDITS, true)
  };
}

export async function loadSettings(): Promise<RuntimeSettings> {
  const defaults = envDefaults();

  try {
    const raw = await readFile(settingsPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<RuntimeSettings>;

    return {
      ...defaults,
      ...parsed,
      apiKey: parsed.apiKey ?? defaults.apiKey
    };
  } catch {
    return defaults;
  }
}

export async function saveSettings(
  payload: SettingsPayload
): Promise<RuntimeSettings> {
  const current = await loadSettings();

  const next: RuntimeSettings = {
    ...current,
    ...payload,
    apiKey: payload.apiKey !== undefined ? payload.apiKey : current.apiKey
  };

  await mkdir(dataDir, { recursive: true });
  await writeFile(settingsPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

export function sanitizeSettings(
  settings: RuntimeSettings
): PublicRuntimeSettings {
  return {
    provider: settings.provider,
    model: settings.model,
    baseUrl: settings.baseUrl,
    temperature: settings.temperature,
    maxContextChars: settings.maxContextChars,
    trackEditsByDefault: settings.trackEditsByDefault,
    apiKeyConfigured: Boolean(settings.apiKey)
  };
}
