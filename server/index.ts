import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { resolve } from "node:path";
import type {
  ActionRequest,
  HealthResponse,
  PrototypeChatRequest,
  SettingsPayload
} from "../shared/types";
import {
  loadSettings,
  sanitizeSettings,
  saveSettings
} from "./config-store";
import { generateAssistantResponse } from "./providers";
import { generatePrototypeChat } from "./prototype-chat";

dotenv.config({ path: resolve(process.cwd(), ".env") });
dotenv.config({ path: resolve(process.cwd(), ".env.local"), override: true });

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", async (_request, response) => {
  const settings = await loadSettings();
  const payload: HealthResponse = {
    ok: true,
    provider: settings.provider,
    model: settings.model,
    apiKeyConfigured: Boolean(settings.apiKey)
  };

  response.json(payload);
});

app.get("/api/settings", async (_request, response) => {
  const settings = await loadSettings();
  response.json(sanitizeSettings(settings));
});

app.post("/api/settings", async (request, response) => {
  const payload = request.body as SettingsPayload;

  if (!payload.provider || !payload.model) {
    response.status(400).json({ error: "provider and model are required" });
    return;
  }

  const next = await saveSettings(payload);
  response.json(sanitizeSettings(next));
});

app.post("/api/action", async (request, response) => {
  const payload = request.body as ActionRequest;

  if (!payload.action || !payload.contextText?.trim()) {
    response.status(400).json({ error: "action and contextText are required" });
    return;
  }

  const settings = await loadSettings();
  const result = await generateAssistantResponse(payload, settings);
  response.json(result);
});

app.post("/api/prototype-chat", async (request, response) => {
  const payload = request.body as PrototypeChatRequest;

  if (!payload.prompt?.trim()) {
    response.status(400).json({ error: "prompt is required" });
    return;
  }

  const settings = await loadSettings();
  const result = await generatePrototypeChat(payload, settings);
  response.json(result);
});

app.use(
  (
    error: unknown,
    _request: express.Request,
    response: express.Response,
    _next: express.NextFunction
  ) => {
    const message =
      error instanceof Error ? error.message : "Unknown server error.";
    response.status(500).json({ error: message });
  }
);

const port = 3011;
app.listen(port, () => {
  console.log(`Counsel Flow API listening on http://127.0.0.1:${port}`);
});
