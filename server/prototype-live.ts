import type {
  PrototypeAnswerSection,
  PrototypeChatRequest,
  PrototypeChatResponse,
  PrototypeCitation,
  PrototypeEditSuggestion,
  PrototypeResponseKind,
  RuntimeSettings
} from "../shared/types";

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

function truncateContext(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }

  const headLength = Math.floor(maxChars * 0.7);
  const tailLength = maxChars - headLength;
  const removed = text.length - maxChars;

  return [
    text.slice(0, headLength).trimEnd(),
    "",
    `[Context truncated: ${removed} characters omitted]`,
    "",
    text.slice(-tailLength).trimStart()
  ].join("\n");
}

function ensureTrailingPath(baseUrl: string): string {
  return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

function formatOpenAiError(status: number, raw: string): string {
  try {
    const parsed = JSON.parse(raw) as {
      error?: {
        message?: string;
        type?: string;
        code?: string;
      };
    };

    const message = normalizeString(parsed.error?.message);
    const code = normalizeString(parsed.error?.code);

    if (status === 429 && code === "insufficient_quota") {
      return "OpenAI live model is unavailable because this API account has no remaining quota or billing is not enabled. Add API credits or enable billing, then retry.";
    }

    if (message) {
      return code ? `${message} (code: ${code})` : message;
    }
  } catch {
    // Ignore JSON parse failure and fall back to the raw payload.
  }

  return raw.trim()
    ? `OpenAI-compatible request failed with ${status}. ${raw.trim()}`
    : `OpenAI-compatible request failed with ${status}.`;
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

function inferRequestedKind(request: PrototypeChatRequest): PrototypeResponseKind {
  const prompt = request.prompt.toLowerCase();

  if (
    request.mode === "edits" ||
    /implement|improve|rewrite|redline|update|draft/i.test(prompt)
  ) {
    return "edits";
  }

  return "answer";
}

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeStringArray(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeCitations(value: unknown): PrototypeCitation[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const citations = value
    .map((entry, index) => {
      const label = normalizeString(
        typeof entry === "object" && entry ? (entry as { label?: unknown }).label : "",
        String(index + 1)
      );
      const anchorText = normalizeString(
        typeof entry === "object" && entry
          ? (entry as { anchorText?: unknown }).anchorText
          : ""
      );

      if (!anchorText) {
        return null;
      }

      return {
        label: label || String(index + 1),
        anchorText
      };
    })
    .filter((entry): entry is PrototypeCitation => Boolean(entry))
    .slice(0, 6);

  return citations.length ? citations : undefined;
}

function sanitizeSections(value: unknown): PrototypeAnswerSection[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const sections: PrototypeAnswerSection[] = [];

  for (const [index, entry] of value.entries()) {
    if (!entry || typeof entry !== "object") {
      continue;
    }

    const title = normalizeString(
      (entry as { title?: unknown }).title,
      `Section ${index + 1}`
    );
    const body = normalizeStringArray(
      (entry as { body?: unknown }).body,
      4
    );

    if (!title || !body.length) {
      continue;
    }

    const citations = sanitizeCitations(
      (entry as { citations?: unknown }).citations
    );

    sections.push({
      title,
      body,
      ...(citations ? { citations } : {})
    });
  }

  const limited = sections.slice(0, 5);
  return limited.length ? limited : undefined;
}

function sanitizeTable(
  value: unknown
): PrototypeChatResponse["table"] | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const columns = normalizeStringArray(
    (value as { columns?: unknown }).columns,
    4
  );
  if (columns.length < 2) {
    return undefined;
  }

  const rows = Array.isArray((value as { rows?: unknown }).rows)
    ? ((value as { rows?: unknown }).rows as unknown[])
        .map((row) => {
          if (!Array.isArray(row)) {
            return null;
          }

          const cells = row
            .filter((cell): cell is string => typeof cell === "string")
            .map((cell) => cell.trim());

          return cells.length === columns.length ? cells : null;
        })
        .filter((row): row is string[] => Boolean(row))
        .slice(0, 5)
    : [];

  return rows.length ? { columns, rows } : undefined;
}

function slugify(value: string, index: number): string {
  const compact = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return compact || `suggestion-${index + 1}`;
}

function sanitizeSuggestions(
  value: unknown,
  request: PrototypeChatRequest
): PrototypeEditSuggestion[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const suggestions = value
    .map((entry, index) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }

      const title = normalizeString(
        (entry as { title?: unknown }).title,
        `Suggestion ${index + 1}`
      );
      const after = normalizeString((entry as { after?: unknown }).after);
      if (!after) {
        return null;
      }

      return {
        id: slugify(
          normalizeString((entry as { id?: unknown }).id, title),
          index
        ),
        title,
        summary: normalizeString(
          (entry as { summary?: unknown }).summary,
          "Proposed revision."
        ),
        rationale: normalizeString(
          (entry as { rationale?: unknown }).rationale,
          "This change improves the drafting and aligns it with the instruction."
        ),
        category: normalizeString(
          (entry as { category?: unknown }).category,
          "Drafting"
        ),
        anchorHint: normalizeString(
          (entry as { anchorHint?: unknown }).anchorHint,
          request.selectionText?.trim() || "Current selection"
        ),
        before: normalizeString(
          (entry as { before?: unknown }).before,
          request.selectionText?.trim() || "Current wording unavailable."
        ),
        after
      };
    })
    .filter((entry): entry is PrototypeEditSuggestion => Boolean(entry))
    .slice(0, 8);

  return suggestions.length ? suggestions : undefined;
}

function sanitizeRevealSteps(
  value: unknown,
  suggestionCount: number
): number[] | undefined {
  if (!suggestionCount) {
    return undefined;
  }

  const valid = Array.isArray(value)
    ? value
        .filter((step): step is number => typeof step === "number" && Number.isFinite(step))
        .map((step) => Math.max(1, Math.min(suggestionCount, Math.round(step))))
        .filter((step, index, array) => array.indexOf(step) === index)
        .sort((left, right) => left - right)
    : [];

  if (valid.length) {
    return valid;
  }

  return suggestionCount > 4 ? [4, suggestionCount] : [suggestionCount];
}

function defaultIntro(kind: PrototypeResponseKind): string {
  return kind === "edits"
    ? "I reviewed the request and generated a set of edit suggestions you can review before applying."
    : "I reviewed the current instruction and document context and prepared a document-focused answer.";
}

function defaultStatusPlan(kind: PrototypeResponseKind): string[] {
  return kind === "edits"
    ? ["Gathering document information...", "Creating edits..."]
    : ["Gathering document information...", "Drafting response..."];
}

function defaultFollowUps(kind: PrototypeResponseKind): string[] {
  return kind === "edits"
    ? [
        "Can you tighten these edits further?",
        "Which of these changes carries the most negotiation risk?"
      ]
    : [
        "Can you turn this into concrete edits?",
        "Which clauses should I review next?"
      ];
}

function buildMessages(
  request: PrototypeChatRequest,
  settings: RuntimeSettings
): ChatMessage[] {
  const selection = request.selectionText?.trim() || "No current selection.";
  const documentContext = truncateContext(
    (request.documentText || request.selectionText || "").trim() ||
      "No document context was provided.",
    settings.maxContextChars
  );

  return [
    {
      role: "system",
      content: [
        "You are a senior legal drafting assistant operating inside a Microsoft Word add-in.",
        "Return only one valid JSON object and do not use markdown fences.",
        "Use this exact schema:",
        "{\"kind\":\"answer|edits\",\"intro\":\"string\",\"statusPlan\":[\"string\"],\"answerTitle\":\"string\",\"answerSections\":[{\"title\":\"string\",\"body\":[\"string\"],\"citations\":[{\"label\":\"string\",\"anchorText\":\"string\"}]}],\"table\":{\"columns\":[\"string\"],\"rows\":[[\"string\"]]},\"suggestions\":[{\"id\":\"string\",\"title\":\"string\",\"summary\":\"string\",\"rationale\":\"string\",\"category\":\"string\",\"anchorHint\":\"string\",\"before\":\"string\",\"after\":\"string\"}],\"suggestionRevealSteps\":[1],\"followUps\":[\"string\"]}",
        "Rules:",
        "Always include kind, intro, statusPlan, and followUps.",
        "For answer mode, include 2 to 5 answerSections and keep each body paragraph short.",
        "For edits mode, include 1 to 8 suggestions with concrete before and after text.",
        "Citations are optional, but if used the anchorText must be an exact snippet from the selection or document context so the client can jump to it.",
        "Only include a table when it materially improves the answer.",
        "If the source text is missing, say so rather than inventing document facts."
      ].join(" ")
    },
    {
      role: "user",
      content: [
        `Requested mode: ${request.mode}`,
        `User prompt: ${request.prompt.trim()}`,
        `Document title: ${request.documentTitle || "Untitled document"}`,
        `Selection text:\n${selection}`,
        "Document context:",
        documentContext
      ].join("\n\n")
    }
  ];
}

async function callOpenAiCompatible(
  settings: RuntimeSettings,
  messages: ChatMessage[]
): Promise<string> {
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
    throw new Error(formatOpenAiError(response.status, await response.text()));
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ text?: string }>;
      };
    }>;
  };

  const content = data.choices?.[0]?.message?.content;
  return typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content.map((part) => part.text ?? "").join("")
      : "";
}

async function callOllama(
  settings: RuntimeSettings,
  messages: ChatMessage[]
): Promise<string> {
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

  return data.message?.content ?? "";
}

function normalizePrototypeResponse(
  raw: string,
  request: PrototypeChatRequest,
  settings: RuntimeSettings
): PrototypeChatResponse {
  const candidate = extractJson(raw);
  if (!candidate) {
    throw new Error("Live model response was not valid JSON.");
  }

  const parsed = JSON.parse(candidate) as Partial<PrototypeChatResponse>;
  const kind =
    parsed.kind === "answer" || parsed.kind === "edits"
      ? parsed.kind
      : inferRequestedKind(request);

  const suggestions = sanitizeSuggestions(parsed.suggestions, request);
  const answerSections = sanitizeSections(parsed.answerSections);

  if (kind === "edits" && !suggestions?.length) {
    throw new Error("Live model did not return any usable edit suggestions.");
  }

  if (kind === "answer" && !answerSections?.length) {
    throw new Error("Live model did not return any usable answer sections.");
  }

  return {
    provider: settings.provider,
    model: settings.model,
    kind,
    intro: normalizeString(parsed.intro, defaultIntro(kind)),
    statusPlan:
      normalizeStringArray(parsed.statusPlan, 3).length > 0
        ? normalizeStringArray(parsed.statusPlan, 3)
        : defaultStatusPlan(kind),
    answerTitle:
      kind === "answer"
        ? normalizeString(parsed.answerTitle, "Document-focused answer")
        : undefined,
    answerSections: kind === "answer" ? answerSections : undefined,
    table: kind === "answer" ? sanitizeTable(parsed.table) : undefined,
    suggestions: kind === "edits" ? suggestions : undefined,
    suggestionRevealSteps:
      kind === "edits"
        ? sanitizeRevealSteps(parsed.suggestionRevealSteps, suggestions?.length ?? 0)
        : undefined,
    followUps: (() => {
      const followUps = normalizeStringArray(parsed.followUps, 3);
      return followUps.length ? followUps : defaultFollowUps(kind);
    })(),
    rawMode: "llm"
  };
}

export async function generateLivePrototypeChat(
  request: PrototypeChatRequest,
  settings: RuntimeSettings
): Promise<PrototypeChatResponse> {
  const messages = buildMessages(request, settings);
  const raw =
    settings.provider === "ollama"
      ? await callOllama(settings, messages)
      : await callOpenAiCompatible(settings, messages);

  return normalizePrototypeResponse(raw, request, settings);
}
