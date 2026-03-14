import type {
  ActionRequest,
  ActionResponse,
  HealthResponse,
  PrototypeChatRequest,
  PrototypeChatResponse,
  PublicRuntimeSettings,
  SettingsPayload
} from "../../shared/types";

async function requestJson<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json"
    },
    ...init
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(payload?.error || `Request failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health");
}

export function getSettings(): Promise<PublicRuntimeSettings> {
  return requestJson<PublicRuntimeSettings>("/api/settings");
}

export function saveSettings(
  payload: SettingsPayload
): Promise<PublicRuntimeSettings> {
  return requestJson<PublicRuntimeSettings>("/api/settings", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function runAssistantAction(
  payload: ActionRequest
): Promise<ActionResponse> {
  return requestJson<ActionResponse>("/api/action", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function runPrototypeChat(
  payload: PrototypeChatRequest,
  signal?: AbortSignal
): Promise<PrototypeChatResponse> {
  return requestJson<PrototypeChatResponse>("/api/prototype-chat", {
    method: "POST",
    body: JSON.stringify(payload),
    signal
  });
}
