import type {
  ActionRequest,
  ActionResponse,
  ProviderType,
  ReviewFinding,
  RuntimeSettings
} from "../shared/types";
import { generateDemoResponse } from "./demo";
import { buildMessages } from "./prompts";
import { runPlaybook } from "./review-playbook";

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

function normalizeSeverity(value: unknown): ReviewFinding["severity"] {
  return value === "high" || value === "medium" || value === "low"
    ? value
    : "medium";
}

function summaryFromText(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 180) || "Response ready.";
}

function extractJson(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");

  if (start >= 0 && end > start) {
    return raw.slice(start, end + 1);
  }

  return null;
}

function normalizeResponse(
  raw: string,
  provider: ProviderType,
  model: string
): ActionResponse {
  const candidate = extractJson(raw);

  if (!candidate) {
    return {
      provider,
      model,
      summary: summaryFromText(raw),
      outputText: raw.trim(),
      rationale: [],
      reviewFindings: [],
      rawMode: "llm"
    };
  }

  try {
    const parsed = JSON.parse(candidate) as Partial<ActionResponse>;
    return {
      provider,
      model,
      summary: typeof parsed.summary === "string" ? parsed.summary : "",
      outputText:
        typeof parsed.outputText === "string" ? parsed.outputText.trim() : "",
      rationale: Array.isArray(parsed.rationale)
        ? parsed.rationale.filter((item): item is string => typeof item === "string")
        : [],
      reviewFindings: Array.isArray(parsed.reviewFindings)
        ? parsed.reviewFindings
            .map((finding) => ({
              title:
                typeof finding?.title === "string"
                  ? finding.title
                  : "Review finding",
              severity: normalizeSeverity(finding?.severity),
              analysis:
                typeof finding?.analysis === "string"
                  ? finding.analysis
                  : "Potential issue identified.",
              suggestedFix:
                typeof finding?.suggestedFix === "string"
                  ? finding.suggestedFix
                  : "Review this point and tighten the drafting.",
              anchor:
                typeof finding?.anchor === "string"
                  ? finding.anchor
                  : "document"
            }))
            .slice(0, 12)
        : [],
      rawMode: "llm"
    };
  } catch {
    return {
      provider,
      model,
      summary: summaryFromText(raw),
      outputText: raw.trim(),
      rationale: [],
      reviewFindings: [],
      rawMode: "llm"
    };
  }
}

function mergeFindings(
  primary: ReviewFinding[],
  playbook: ReviewFinding[]
): ReviewFinding[] {
  const seen = new Set<string>();
  const merged: ReviewFinding[] = [];

  for (const finding of [...primary, ...playbook]) {
    const key = `${finding.title}-${finding.anchor}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(finding);
    }
  }

  return merged;
}

function ensureTrailingPath(baseUrl: string): string {
  return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

async function callOpenAiCompatible(
  settings: RuntimeSettings,
  messages: ChatMessage[]
): Promise<ActionResponse> {
  if (!settings.apiKey) {
    throw new Error("API key is missing for the OpenAI-compatible provider.");
  }

  const baseUrl = ensureTrailingPath(settings.baseUrl);
  const payload: Record<string, unknown> = {
    model: settings.model,
    messages,
    temperature: settings.temperature
  };

  if (baseUrl.includes("api.openai.com")) {
    payload.response_format = { type: "json_object" };
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`OpenAI-compatible request failed with ${response.status}.`);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
    }>;
  };

  const content = data.choices?.[0]?.message?.content;
  const raw =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content.map((part) => part.text ?? "").join("")
        : "";

  return normalizeResponse(raw, "openai-compatible", settings.model);
}

async function callOllama(
  settings: RuntimeSettings,
  messages: ChatMessage[]
): Promise<ActionResponse> {
  const baseUrl = ensureTrailingPath(settings.baseUrl || "http://127.0.0.1:11434");
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: settings.model,
      messages,
      stream: false,
      format: "json",
      options: {
        temperature: settings.temperature
      }
    })
  });

  if (!response.ok) {
    throw new Error(`Ollama request failed with ${response.status}.`);
  }

  const data = (await response.json()) as {
    message?: {
      content?: string;
    };
  };

  return normalizeResponse(data.message?.content ?? "", "ollama", settings.model);
}

export async function generateAssistantResponse(
  request: ActionRequest,
  settings: RuntimeSettings
): Promise<ActionResponse> {
  if (settings.provider === "demo") {
    return generateDemoResponse(request);
  }

  const messages = buildMessages(request, settings.maxContextChars) as ChatMessage[];

  try {
    const baseResponse =
      settings.provider === "ollama"
        ? await callOllama(settings, messages)
        : await callOpenAiCompatible(settings, messages);

    if (request.action !== "review") {
      return baseResponse;
    }

    const playbookFindings = await runPlaybook(request.contextText);
    return {
      ...baseResponse,
      reviewFindings: mergeFindings(
        baseResponse.reviewFindings,
        playbookFindings
      )
    };
  } catch (error) {
    const fallback = await generateDemoResponse(request);
    const message =
      error instanceof Error ? error.message : "Unknown provider error.";

    return {
      ...fallback,
      warning: `Model call failed and the add-in fell back to demo mode. ${message}`
    };
  }
}
