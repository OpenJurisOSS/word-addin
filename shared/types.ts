export type AssistantAction =
  | "improve"
  | "redline"
  | "review"
  | "summarize"
  | "clause"
  | "custom";

export type ContextScope = "selection" | "document";
export type ProviderType = "demo" | "openai-compatible" | "ollama";
export type Severity = "high" | "medium" | "low";

export interface RuntimeSettings {
  provider: ProviderType;
  model: string;
  baseUrl: string;
  apiKey: string;
  temperature: number;
  maxContextChars: number;
  trackEditsByDefault: boolean;
}

export interface PublicRuntimeSettings
  extends Omit<RuntimeSettings, "apiKey"> {
  apiKeyConfigured: boolean;
}

export interface ActionRequest {
  action: AssistantAction;
  instruction: string;
  scope: ContextScope;
  contextText: string;
  selectionText?: string;
  documentText?: string;
  documentTitle?: string;
}

export interface ReviewFinding {
  title: string;
  severity: Severity;
  analysis: string;
  suggestedFix: string;
  anchor: string;
}

export interface ActionResponse {
  provider: ProviderType;
  model: string;
  summary: string;
  outputText: string;
  rationale: string[];
  reviewFindings: ReviewFinding[];
  warning?: string;
  rawMode?: "demo" | "llm";
}

export interface HealthResponse {
  ok: true;
  provider: ProviderType;
  model: string;
  apiKeyConfigured: boolean;
}

export interface SettingsPayload {
  provider: ProviderType;
  model: string;
  baseUrl: string;
  apiKey?: string;
  temperature: number;
  maxContextChars: number;
  trackEditsByDefault: boolean;
}

export interface DocumentSnapshot {
  selectionText: string;
  documentText: string;
  changeTrackingMode: string;
}

export type PrototypeComposerMode = "auto" | "answer" | "edits";
export type PrototypeResponseKind = "answer" | "edits";

export interface PrototypeChatRequest {
  prompt: string;
  mode: PrototypeComposerMode;
  selectionText?: string;
  documentText?: string;
  documentTitle?: string;
}

export interface PrototypeCitation {
  label: string;
  anchorText: string;
}

export interface PrototypeAnswerSection {
  title: string;
  body: string[];
  citations?: PrototypeCitation[];
}

export interface PrototypeTable {
  columns: string[];
  rows: string[][];
}

export interface PrototypeEditSuggestion {
  id: string;
  title: string;
  summary: string;
  rationale: string;
  category: string;
  anchorHint: string;
  before: string;
  after: string;
}

export interface PrototypeChatResponse {
  provider: ProviderType;
  model: string;
  kind: PrototypeResponseKind;
  intro: string;
  statusPlan: string[];
  answerTitle?: string;
  answerSections?: PrototypeAnswerSection[];
  table?: PrototypeTable;
  suggestions?: PrototypeEditSuggestion[];
  suggestionRevealSteps?: number[];
  followUps: string[];
  warning?: string;
  rawMode?: "demo" | "llm";
}
