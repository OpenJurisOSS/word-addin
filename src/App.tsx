import { startTransition, useEffect, useRef, useState } from "react";
import type {
  HealthResponse,
  PrototypeChatResponse,
  PrototypeComposerMode,
  PrototypeEditSuggestion,
  PublicRuntimeSettings
} from "../shared/types";
import { runPrototypeChat, getHealth, getSettings, saveSettings } from "./lib/api";
import { computeWordDiff } from "./lib/diff";
import {
  appendToDocument,
  clearSelection,
  getDocumentSnapshot,
  jumpToAnchorText,
  replaceSelection
} from "./lib/word";

type HostMode = "loading" | "word" | "browser";
type AppTab = "assistant" | "prompt-library" | "actions" | "playbooks";

interface ThreadUserItem {
  id: string;
  kind: "user";
  prompt: string;
  createdAt: number;
  selectionText: string;
  selectionWords: number;
}

interface ThreadStatusItem {
  id: string;
  kind: "status";
  text: string;
}

interface ThreadResponseItem {
  id: string;
  kind: "response";
  response: PrototypeChatResponse;
  visibleSuggestionCount: number;
  expandedAll: boolean;
  expandedSuggestionIds: string[];
  appliedSuggestionIds: string[];
  dismissedSuggestionIds: string[];
}

type ThreadItem = ThreadUserItem | ThreadStatusItem | ThreadResponseItem;

interface ConversationThread {
  id: string;
  title: string;
  items: ThreadItem[];
  createdAt: number;
}

interface PromptPreset {
  id: string;
  title: string;
  blurb: string;
  prompt: string;
  mode: PrototypeComposerMode;
  runNow?: boolean;
}

interface EnginePreset {
  id: "prototype" | "cheap-live" | "balanced-live";
  title: string;
  blurb: string;
  note: string;
  provider: PublicRuntimeSettings["provider"];
  model: string;
  baseUrl: string;
}

const OPENAI_BASE_URL = "https://api.openai.com/v1";

const ENGINE_PRESETS: EnginePreset[] = [
  {
    id: "prototype",
    title: "Local Prototype",
    blurb: "Built-in Legora-style scenario engine with deterministic demo flows.",
    note: "Fastest. No live model cost.",
    provider: "demo",
    model: "prototype-engine",
    baseUrl: OPENAI_BASE_URL
  },
  {
    id: "cheap-live",
    title: "GPT-4o mini",
    blurb: "Lowest-cost live model for quick drafting, Q&A, and smoke tests.",
    note: "Cheap live tier.",
    provider: "openai-compatible",
    model: "gpt-4o-mini",
    baseUrl: OPENAI_BASE_URL
  },
  {
    id: "balanced-live",
    title: "GPT-4.1 mini",
    blurb: "Stronger instruction following and drafting quality at a moderate step-up in cost.",
    note: "Better quality per run.",
    provider: "openai-compatible",
    model: "gpt-4.1-mini",
    baseUrl: OPENAI_BASE_URL
  }
];

const DEFAULT_BROWSER_DOCUMENT = `Transaction Agreement

Surviving Provisions means Clauses 1 (Definitions and Interpretation), 4 (Conditions), 16 (Announcements), 17 (Confidentiality), 18 (Fees, Costs and Expenses), 19 (Entire Agreement), 21 (Variations), 22 (Waivers and Remedies), and 31 (Governing Law and Jurisdiction).

Without prejudice to Clause 4.19, in the event that, during the Interim Period, there is an Equity Shortfall in excess of $1,000,000,000 and such Equity Shortfall is not cured within 40 Business Days of the expiry of the Investor Cure Period, Seller may serve notice on the Investor terminating this Agreement.

To the knowledge of the Seller Entities, all Disclosed Information is in all material respects true and accurate as at the date of this Agreement.

Nothing in this Schedule 6 shall have the effect of limiting or restricting any liability of a Seller Entity or Fenix in respect of a Relevant Claim arising as a result of fraud.`;

const DEFAULT_BROWSER_SELECTION =
  `Surviving Provisions means Clauses 1 (Definitions and Interpretation), 4 (Conditions), 16 (Announcements), 17 (Confidentiality), 18 (Fees, Costs and Expenses), 19 (Entire Agreement), 21 (Variations), 22 (Waivers and Remedies), and 31 (Governing Law and Jurisdiction).`;

const LANDING_SHORTCUTS: PromptPreset[] = [
  {
    id: "landing-actions",
    title: "Actions",
    blurb: "Pick an action and run it on your document.",
    prompt: "Please implement the changes.",
    mode: "edits"
  },
  {
    id: "landing-library",
    title: "Prompt Library",
    blurb: "Explore and reuse prompts from the library.",
    prompt: "What are the key liabilities for Fenix?",
    mode: "answer"
  }
];

const PROMPT_LIBRARY: PromptPreset[] = [
  {
    id: "prompt-1",
    title: "Clause risk summary",
    blurb: "Summarize the legal and commercial risk in the highlighted text.",
    prompt: "Summarize the key obligations and negotiation risks in the selected clause.",
    mode: "answer"
  },
  {
    id: "prompt-2",
    title: "Seller exposure",
    blurb: "Focus on liability, caps, baskets, and carve-outs.",
    prompt: "Highlight potential financial liabilities for the seller.",
    mode: "answer"
  },
  {
    id: "prompt-3",
    title: "Implement edits",
    blurb: "Generate a reviewable redline-style suggestion set.",
    prompt: "Please implement the changes.",
    mode: "edits"
  },
  {
    id: "prompt-4",
    title: "Fenix-friendly pass",
    blurb: "Shift leverage toward Fenix across a broader clause set.",
    prompt: "Please update warranties reps and indemnities and covs to be more advantageous to fenix.",
    mode: "edits"
  }
];

const ACTION_LIBRARY: PromptPreset[] = [
  {
    id: "action-1",
    title: "Improve Writing",
    blurb: "Turn the current selection into a cleaner legal draft.",
    prompt: "Improve the highlighted text while keeping the legal meaning intact.",
    mode: "edits",
    runNow: true
  },
  {
    id: "action-2",
    title: "Review Liability",
    blurb: "Surface the key liability themes and risk buckets.",
    prompt: "What are the key liabilities for Fenix?",
    mode: "answer",
    runNow: true
  },
  {
    id: "action-3",
    title: "Seller Financial Risk",
    blurb: "Return a focused seller-exposure answer with a table.",
    prompt: "Highlight potential financial liabilities for the seller.",
    mode: "answer",
    runNow: true
  },
  {
    id: "action-4",
    title: "Generate Edit Pack",
    blurb: "Create a wider batch of suggestions for the current draft.",
    prompt: "Please update warranties reps and indemnities and covs to be more advantageous to fenix.",
    mode: "edits",
    runNow: true
  }
];

const PLAYBOOK_LIBRARY: PromptPreset[] = [
  {
    id: "playbook-1",
    title: "Fenix Seller-Side Tightening",
    blurb: "Qualify warranties, shorten survival, and reinforce seller-friendly limits.",
    prompt: "Please update warranties reps and indemnities and covs to be more advantageous to fenix.",
    mode: "edits"
  },
  {
    id: "playbook-2",
    title: "Liability Map",
    blurb: "Walk the agreement and summarize the major liability buckets.",
    prompt: "What are the key liabilities for Fenix?",
    mode: "answer"
  },
  {
    id: "playbook-3",
    title: "Seller Exposure Highlight",
    blurb: "Zoom in on the selected text and pull out cash-risk implications.",
    prompt: "Highlight potential financial liabilities for the seller.",
    mode: "answer"
  }
];

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createThread(title = "New conversation"): ConversationThread {
  return {
    id: createId("thread"),
    title,
    items: [],
    createdAt: Date.now()
  };
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function countWords(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function shorten(text: string, maxLength: number) {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, maxLength - 3)}...`;
}

function isAbortError(error: unknown) {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function threadTitleFromPrompt(prompt: string) {
  return shorten(prompt, 34) || "Untitled thread";
}

function getEnginePresetId(
  runtime: Pick<PublicRuntimeSettings, "provider" | "model"> | null
) {
  if (!runtime) {
    return "prototype";
  }

  return (
    ENGINE_PRESETS.find(
      (preset) =>
        preset.provider === runtime.provider && preset.model === runtime.model
    )?.id ?? "prototype"
  );
}

export function App() {
  const initialThread = useRef(createThread());
  const [hostMode, setHostMode] = useState<HostMode>("loading");
  const [activeTab, setActiveTab] = useState<AppTab>("assistant");
  const [threads, setThreads] = useState<ConversationThread[]>(() => [
    initialThread.current
  ]);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    initialThread.current.id
  );
  const [selectionText, setSelectionText] = useState("");
  const [documentText, setDocumentText] = useState("");
  const [mockSelectionText, setMockSelectionText] = useState(DEFAULT_BROWSER_SELECTION);
  const [mockDocumentText, setMockDocumentText] = useState(DEFAULT_BROWSER_DOCUMENT);
  const [selectionChipDismissed, setSelectionChipDismissed] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [composerMode, setComposerMode] =
    useState<PrototypeComposerMode>("auto");
  const [trackEdits, setTrackEdits] = useState(true);
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [settings, setSettings] = useState<PublicRuntimeSettings | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const activeThread =
    threads.find((thread) => thread.id === activeThreadId) ?? threads[0];
  const liveSelection = hostMode === "word" ? selectionText : mockSelectionText;
  const liveDocument = hostMode === "word" ? documentText : mockDocumentText;
  const promptSelection = selectionChipDismissed ? "" : liveSelection.trim();
  const activeEngineId = getEnginePresetId(settings);
  const threadScrollSignal =
    activeThread?.items
      .map((item) =>
        item.kind === "response"
          ? `${item.id}:${item.visibleSuggestionCount}:${item.response.kind}`
          : `${item.kind}:${item.id}`
      )
      .join("|") ?? "landing";

  useEffect(() => {
    setSelectionChipDismissed(false);
  }, [liveSelection]);

  useEffect(() => {
    if (activeTab !== "assistant") {
      return undefined;
    }

    const frameId = window.requestAnimationFrame(() => {
      threadEndRef.current?.scrollIntoView({
        behavior: busy ? "auto" : "smooth",
        block: "end"
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [activeTab, activeThreadId, threadScrollSignal, busy]);

  useEffect(() => {
    async function loadRuntimeState() {
      try {
        const [nextHealth, nextSettings] = await Promise.all([
          getHealth(),
          getSettings()
        ]);
        applyRuntimeSettings(nextSettings);
        setHealth(nextHealth);
      } catch (nextError) {
        const message =
          nextError instanceof Error
            ? nextError.message
            : "Could not load local runtime settings.";
        setError(message);
      }
    }

    void loadRuntimeState();
  }, []);

  async function syncFromWord() {
    try {
      const snapshot = await getDocumentSnapshot();
      setSelectionText(snapshot.selectionText);
      setDocumentText(snapshot.documentText);
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : "Failed to sync Word.";
      setError(message);
    }
  }

  function applyRuntimeSettings(nextSettings: PublicRuntimeSettings) {
    setSettings(nextSettings);
    setHealth({
      ok: true,
      provider: nextSettings.provider,
      model: nextSettings.model,
      apiKeyConfigured: nextSettings.apiKeyConfigured
    });
    setTrackEdits(nextSettings.trackEditsByDefault);
  }

  async function persistRuntimeSettings(
    partial: Partial<PublicRuntimeSettings>,
    successMessage: string
  ) {
    const current = settings;
    if (!current) {
      setError("Runtime settings have not loaded yet.");
      return;
    }

    setSettingsBusy(true);
    setError("");

    try {
      const nextSettings = await saveSettings({
        provider: partial.provider ?? current.provider,
        model: partial.model ?? current.model,
        baseUrl: partial.baseUrl ?? current.baseUrl,
        temperature: partial.temperature ?? current.temperature,
        maxContextChars: partial.maxContextChars ?? current.maxContextChars,
        trackEditsByDefault:
          partial.trackEditsByDefault ?? current.trackEditsByDefault
      });

      applyRuntimeSettings(nextSettings);
      setNotice(successMessage);
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : "Could not save runtime settings.";
      setError(message);
    } finally {
      setSettingsBusy(false);
    }
  }

  function handleTrackEditsToggle(nextValue: boolean) {
    setTrackEdits(nextValue);

    void persistRuntimeSettings(
      { trackEditsByDefault: nextValue },
      nextValue
        ? "Track changes will stay enabled for write-back."
        : "Track changes will stay off for write-back."
    );
  }

  function handleEnginePresetSelect(preset: EnginePreset) {
    if (preset.provider !== "demo" && !settings?.apiKeyConfigured) {
      setError("Configure an API key before switching to a live model.");
      return;
    }

    void persistRuntimeSettings(
      {
        provider: preset.provider,
        model: preset.model,
        baseUrl: preset.baseUrl
      },
      `Switched assistant engine to ${preset.title}.`
    );
  }

  useEffect(() => {
    if (typeof Office === "undefined") {
      setHostMode("browser");
      return;
    }

    Office.onReady()
      .then((info) => {
        if (info.host === Office.HostType.Word) {
          setHostMode("word");
          void syncFromWord();
          return;
        }

        setHostMode("browser");
      })
      .catch(() => {
        setHostMode("browser");
      });
  }, []);

  useEffect(() => {
    if (hostMode !== "word" || typeof Office === "undefined") {
      return undefined;
    }

    const handler = () => {
      void syncFromWord();
    };

    Office.context.document.addHandlerAsync(
      Office.EventType.DocumentSelectionChanged,
      handler
    );

    return () => {
      Office.context.document.removeHandlerAsync(
        Office.EventType.DocumentSelectionChanged,
        { handler }
      );
    };
  }, [hostMode]);

  useEffect(() => {
    if (hostMode !== "word") {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      void syncFromWord();
    }, 1200);

    const onFocus = () => {
      void syncFromWord();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [hostMode]);

  function updateThread(
    threadId: string,
    updater: (thread: ConversationThread) => ConversationThread
  ) {
    startTransition(() => {
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadId ? updater(thread) : thread
        )
      );
    });
  }

  function appendThreadItem(threadId: string, item: ThreadItem) {
    updateThread(threadId, (thread) => ({
      ...thread,
      items: [...thread.items, item]
    }));
  }

  function replaceThreadItem(
    threadId: string,
    itemId: string,
    updater: (item: ThreadItem) => ThreadItem
  ) {
    updateThread(threadId, (thread) => ({
      ...thread,
      items: thread.items.map((item) => (item.id === itemId ? updater(item) : item))
    }));
  }

  function removeThreadItem(threadId: string, itemId: string) {
    updateThread(threadId, (thread) => ({
      ...thread,
      items: thread.items.filter((item) => item.id !== itemId)
    }));
  }

  function updateThreadTitleIfNeeded(threadId: string, prompt: string) {
    updateThread(threadId, (thread) => ({
      ...thread,
      title:
        thread.title === "New conversation"
          ? threadTitleFromPrompt(prompt)
          : thread.title
    }));
  }

  function createNewThread() {
    const thread = createThread();
    startTransition(() => {
      setThreads((current) => [...current, thread]);
      setActiveThreadId(thread.id);
    });
    setActiveTab("assistant");
    setHistoryOpen(false);
    setClearConfirmOpen(false);
    setComposerText("");
    setNotice("");
    setError("");
  }

  function clearTransientStatus(threadId: string, statusId: string) {
    removeThreadItem(threadId, statusId);
    setBusy(false);
    abortRef.current = null;
  }

  async function submitPrompt(
    promptOverride?: string,
    modeOverride?: PrototypeComposerMode
  ) {
    if (busy) {
      return;
    }

    const prompt = (promptOverride ?? composerText).trim();
    if (!prompt) {
      setError("Enter a prompt or click one of the preset actions first.");
      return;
    }

    const threadId = activeThread.id;
    const userItem: ThreadUserItem = {
      id: createId("user"),
      kind: "user",
      prompt,
      createdAt: Date.now(),
      selectionText: promptSelection,
      selectionWords: countWords(promptSelection)
    };

    setActiveTab("assistant");
    setError("");
    setNotice("");
    setComposerText("");
    appendThreadItem(threadId, userItem);
    updateThreadTitleIfNeeded(threadId, prompt);

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const statusId = createId("status");
    appendThreadItem(threadId, {
      id: statusId,
      kind: "status",
      text: "Understanding instruction..."
    });

    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await runPrototypeChat(
        {
          prompt,
          mode: modeOverride ?? composerMode,
          selectionText: promptSelection,
          documentText: liveDocument,
          documentTitle: hostMode === "word" ? "Word Document" : "Browser Sandbox"
        },
        controller.signal
      );

      if (requestId !== requestIdRef.current) {
        return;
      }

      for (const [index, status] of response.statusPlan.entries()) {
        replaceThreadItem(threadId, statusId, () => ({
          id: statusId,
          kind: "status",
          text: status
        }));
        await sleep(index === response.statusPlan.length - 1 ? 260 : 480);
        if (requestId !== requestIdRef.current) {
          return;
        }
      }

      const revealSteps =
        response.kind === "edits" && response.suggestions?.length
          ? response.suggestionRevealSteps?.filter(
              (step) => step > 0 && step <= response.suggestions!.length
            ) ?? [response.suggestions.length]
          : [];

      const responseItem: ThreadResponseItem = {
        id: createId("response"),
        kind: "response",
        response,
        visibleSuggestionCount:
          revealSteps.length > 0 ? revealSteps[0] : response.suggestions?.length ?? 0,
        expandedAll: (response.suggestions?.length ?? 0) <= 4,
        expandedSuggestionIds: [],
        appliedSuggestionIds: [],
        dismissedSuggestionIds: []
      };

      replaceThreadItem(threadId, statusId, () => responseItem);

      if (response.warning) {
        setNotice(response.warning);
      }

      if (revealSteps.length > 1) {
        for (const step of revealSteps.slice(1)) {
          await sleep(520);
          if (requestId !== requestIdRef.current) {
            return;
          }

          replaceThreadItem(threadId, responseItem.id, (item) => {
            if (item.kind !== "response") {
              return item;
            }

            return {
              ...item,
              visibleSuggestionCount: step
            };
          });
        }
      }
    } catch (nextError) {
      if (isAbortError(nextError)) {
        setNotice("Request cancelled.");
      } else {
        const message =
          nextError instanceof Error ? nextError.message : "Request failed.";
        setError(message);
      }
      clearTransientStatus(threadId, statusId);
      return;
    }

    setBusy(false);
    abortRef.current = null;
  }

  function stopCurrentRun() {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  }

  function clearActiveThread() {
    if (!activeThread) {
      setClearConfirmOpen(false);
      return;
    }

    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);

    startTransition(() => {
      setThreads((current) =>
        current.map((thread) =>
          thread.id === activeThread.id
            ? {
                ...thread,
                title: "New conversation",
                items: []
              }
            : thread
        )
      );
    });

    setActiveTab("assistant");
    setClearConfirmOpen(false);
    setComposerText("");
    setNotice("Current conversation cleared.");
    setError("");
  }

  async function handleClearSelection() {
    setError("");

    try {
      if (hostMode === "word") {
        await clearSelection();
        await syncFromWord();
      } else {
        setMockSelectionText("");
      }
      setSelectionChipDismissed(false);
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : "Failed to clear the current selection.";
      setError(message);
    }
  }

  async function handleJumpToAnchor(anchorText: string) {
    setError("");

    try {
      if (hostMode === "word") {
        await jumpToAnchorText(anchorText);
        await syncFromWord();
        setNotice("Jumped to the referenced text in Word.");
      } else {
        setNotice(`Browser sandbox cannot jump inside Word. Anchor text: ${anchorText}`);
      }
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : "Could not jump to the referenced text.";
      setError(message);
    }
  }

  function applyInBrowser(text: string, replaceCurrentSelection: boolean) {
    if (replaceCurrentSelection && promptSelection) {
      const index = mockDocumentText.indexOf(promptSelection);
      if (index >= 0) {
        const nextDocument =
          mockDocumentText.slice(0, index) +
          text +
          mockDocumentText.slice(index + promptSelection.length);
        setMockDocumentText(nextDocument);
        setMockSelectionText(text);
        return;
      }
    }

    const nextDocument = `${mockDocumentText}\n\n${text}`.trim();
    setMockDocumentText(nextDocument);
  }

  async function writeSuggestionToDocument(
    suggestion: PrototypeEditSuggestion,
    replaceCurrentSelection: boolean
  ) {
    const payload = replaceCurrentSelection
      ? suggestion.after
      : `${suggestion.title}\n${suggestion.after}`;

    if (hostMode === "word") {
      if (replaceCurrentSelection && promptSelection) {
        await replaceSelection(payload, trackEdits);
      } else {
        await appendToDocument(payload, trackEdits);
      }
      await syncFromWord();
      return;
    }

    applyInBrowser(payload, replaceCurrentSelection);
  }

  async function handleApplySuggestion(
    itemId: string,
    suggestion: PrototypeEditSuggestion,
    replaceCurrentSelection: boolean
  ) {
    setBusy(true);
    setError("");

    try {
      await writeSuggestionToDocument(suggestion, replaceCurrentSelection);
      replaceThreadItem(activeThread.id, itemId, (item) => {
        if (item.kind !== "response") {
          return item;
        }

        return {
          ...item,
          appliedSuggestionIds: [...new Set([...item.appliedSuggestionIds, suggestion.id])]
        };
      });

      setNotice(
        replaceCurrentSelection
          ? "Applied the suggestion to the current selection."
          : "Appended the suggestion to the end of the document."
      );
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : "Failed to write the suggestion back to the document.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyAll(item: ThreadResponseItem) {
    if (!item.response.suggestions?.length) {
      return;
    }

    const visible = item.response.suggestions
      .slice(0, item.visibleSuggestionCount)
      .filter((suggestion) => !item.dismissedSuggestionIds.includes(suggestion.id));

    if (!visible.length) {
      setNotice("There are no visible suggestions left to apply.");
      return;
    }

    const replaceCurrentSelection =
      visible.length === 1 && Boolean(promptSelection.trim());
    const bundle = replaceCurrentSelection
      ? visible[0].after
      : visible.map((suggestion) => `${suggestion.title}\n${suggestion.after}`).join("\n\n");

    setBusy(true);
    setError("");

    try {
      if (hostMode === "word") {
        if (replaceCurrentSelection) {
          await replaceSelection(bundle, trackEdits);
        } else {
          await appendToDocument(bundle, trackEdits);
        }
        await syncFromWord();
      } else {
        applyInBrowser(bundle, replaceCurrentSelection);
      }

      replaceThreadItem(activeThread.id, item.id, (current) => {
        if (current.kind !== "response") {
          return current;
        }

        return {
          ...current,
          appliedSuggestionIds: [
            ...new Set([
              ...current.appliedSuggestionIds,
              ...visible.map((suggestion) => suggestion.id)
            ])
          ]
        };
      });

      setNotice(
        replaceCurrentSelection
          ? "Applied the visible edit set to the current selection."
          : "Appended the visible edit set to the end of the document."
      );
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : "Failed to apply the suggestion set.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  function handleDismissSuggestion(itemId: string, suggestionId: string) {
    replaceThreadItem(activeThread.id, itemId, (item) => {
      if (item.kind !== "response") {
        return item;
      }

      return {
        ...item,
        dismissedSuggestionIds: [...new Set([...item.dismissedSuggestionIds, suggestionId])]
      };
    });
  }

  function handleDismissAll(item: ThreadResponseItem) {
    if (!item.response.suggestions?.length) {
      return;
    }

    const visibleIds = item.response.suggestions
      .slice(0, item.visibleSuggestionCount)
      .map((suggestion) => suggestion.id);

    replaceThreadItem(activeThread.id, item.id, (current) => {
      if (current.kind !== "response") {
        return current;
      }

      return {
        ...current,
        dismissedSuggestionIds: [
          ...new Set([...current.dismissedSuggestionIds, ...visibleIds])
        ]
      };
    });
  }

  function toggleExpandAll(itemId: string) {
    replaceThreadItem(activeThread.id, itemId, (item) => {
      if (item.kind !== "response") {
        return item;
      }

      return {
        ...item,
        expandedAll: !item.expandedAll
      };
    });
  }

  function toggleSuggestionExpanded(itemId: string, suggestionId: string) {
    replaceThreadItem(activeThread.id, itemId, (item) => {
      if (item.kind !== "response") {
        return item;
      }

      const expanded = item.expandedSuggestionIds.includes(suggestionId)
        ? item.expandedSuggestionIds.filter((id) => id !== suggestionId)
        : [...item.expandedSuggestionIds, suggestionId];

      return {
        ...item,
        expandedSuggestionIds: expanded
      };
    });
  }

  function handlePreset(preset: PromptPreset) {
    setActiveTab("assistant");
    setComposerMode(preset.mode);
    if (preset.runNow) {
      void submitPrompt(preset.prompt, preset.mode);
      return;
    }

    setComposerText(preset.prompt);
  }

  function renderUserItem(item: ThreadUserItem) {
    return (
      <article key={item.id} className="thread-item user-item">
        <div className="message-composer-card">
          {item.selectionText ? (
            <div className="message-selection">
              <strong>{item.selectionWords} words highlighted</strong>
              <p>{shorten(item.selectionText, 180)}</p>
            </div>
          ) : null}
          <div className="message-bubble">{item.prompt}</div>
        </div>
      </article>
    );
  }

  function renderStatusItem(item: ThreadStatusItem) {
    return (
      <article key={item.id} className="thread-item status-item">
        <div className="assistant-dot">?</div>
        <p>{item.text}</p>
      </article>
    );
  }

  function renderSuggestionCard(
    item: ThreadResponseItem,
    suggestion: PrototypeEditSuggestion
  ) {
    const diff = computeWordDiff(suggestion.before, suggestion.after);
    const isApplied = item.appliedSuggestionIds.includes(suggestion.id);
    const isDismissed = item.dismissedSuggestionIds.includes(suggestion.id);
    const isExpanded =
      item.expandedAll ||
      item.expandedSuggestionIds.includes(suggestion.id) ||
      item.response.suggestions?.length === 1;

    return (
      <article
        key={suggestion.id}
        className={`suggestion-card ${
          isApplied ? "suggestion-card-applied" : isDismissed ? "suggestion-card-dismissed" : ""
        }`}
      >
        <button
          className="suggestion-row"
          onClick={() => toggleSuggestionExpanded(item.id, suggestion.id)}
          type="button"
        >
          <span className="suggestion-index">{suggestion.id}</span>
          <span className="suggestion-row-text">
            <strong>{suggestion.title}</strong>
            <small>{suggestion.category}</small>
          </span>
          <span className="suggestion-chevron">{isExpanded ? "-" : "+"}</span>
        </button>

        {isExpanded ? (
          <div className="suggestion-body">
            <p className="suggestion-summary">{suggestion.summary}</p>
            <p className="suggestion-rationale">{suggestion.rationale}</p>

            <div className="diff-card">
              <div className="diff-meta">
                <span>Anchor hint: {suggestion.anchorHint}</span>
                <button
                  className="mini-button"
                  onClick={() => setNotice(`Anchor hint: ${suggestion.anchorHint}`)}
                  type="button"
                >
                  Preview
                </button>
              </div>
              <div className="diff-inline">
                {diff.map((part, index) => (
                  <span key={`${suggestion.id}-${index}`} className={`diff-token diff-${part.type}`}>
                    {part.text}{" "}
                  </span>
                ))}
              </div>
            </div>

            <div className="suggestion-actions">
              <button
                className="dismiss-button"
                onClick={() => handleDismissSuggestion(item.id, suggestion.id)}
                disabled={isApplied || isDismissed}
                type="button"
              >
                Dismiss
              </button>
              <button
                className="apply-button"
                onClick={() =>
                  void handleApplySuggestion(
                    item.id,
                    suggestion,
                    item.response.suggestions?.length === 1 && Boolean(promptSelection)
                  )
                }
                disabled={isApplied || isDismissed || busy}
                type="button"
              >
                {isApplied ? "Applied" : "Apply"}
              </button>
            </div>
          </div>
        ) : null}
      </article>
    );
  }

  function renderResponseItem(item: ThreadResponseItem) {
    const response = item.response;
    const visibleSuggestions =
      response.suggestions?.slice(0, item.visibleSuggestionCount) ?? [];

    return (
      <article key={item.id} className="thread-item response-item">
        <div className="assistant-head">
          <div className="assistant-dot">?</div>
          <div className="assistant-card">
            {response.intro ? <p className="assistant-intro">{response.intro}</p> : null}

            {response.answerTitle ? <h3>{response.answerTitle}</h3> : null}

            {response.answerSections?.map((section) => (
              <section key={section.title} className="answer-section">
                <h4>
                  {section.title}
                  {section.citations?.length ? (
                    <span className="citation-row">
                      {section.citations.map((citation) => (
                        <button
                          key={`${section.title}-${citation.label}-${citation.anchorText}`}
                          className="citation-pill"
                          onClick={() => void handleJumpToAnchor(citation.anchorText)}
                          type="button"
                        >
                          {citation.label}
                        </button>
                      ))}
                    </span>
                  ) : null}
                </h4>
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </section>
            ))}

            {response.table ? (
              <div className="table-shell">
                <table>
                  <thead>
                    <tr>
                      {response.table.columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {response.table.rows.map((row) => (
                      <tr key={row.join("-")}>
                        {row.map((cell) => (
                          <td key={cell}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {response.kind === "edits" ? (
              <section className="edit-stack">
                <div className="edit-stack-head">
                  <div>
                    <h4>Edit suggestions</h4>
                    <p>
                      {item.visibleSuggestionCount} available
                      {response.suggestions && item.visibleSuggestionCount < response.suggestions.length
                        ? " ... still generating"
                        : ""}
                    </p>
                  </div>
                  <div className="batch-actions">
                    <button
                      className="mini-button"
                      onClick={() => toggleExpandAll(item.id)}
                      type="button"
                    >
                      {item.expandedAll ? "Collapse all" : "Expand all"}
                    </button>
                  </div>
                </div>

                {visibleSuggestions.length ? (
                  <>
                    <div className="batch-toolbar">
                      <button
                        className="dismiss-button"
                        onClick={() => handleDismissAll(item)}
                        type="button"
                      >
                        Dismiss all
                      </button>
                      <button
                        className="apply-button"
                        onClick={() => void handleApplyAll(item)}
                        disabled={busy}
                        type="button"
                      >
                        Apply all
                      </button>
                    </div>
                    <div className="suggestions-list">
                      {visibleSuggestions.map((suggestion) =>
                        renderSuggestionCard(item, suggestion)
                      )}
                    </div>
                  </>
                ) : null}
              </section>
            ) : null}

            {response.followUps.length ? (
              <div className="follow-up-block">
                <h4>Follow-up with</h4>
                <div className="follow-up-list">
                  {response.followUps.map((followUp) => (
                    <button
                      key={followUp}
                      className="follow-up-button"
                      onClick={() => void submitPrompt(followUp, "answer")}
                      type="button"
                    >
                      {followUp}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </article>
    );
  }

  function renderAssistantView() {
    if (!activeThread || !activeThread.items.length) {
      return (
        <div className="landing-view">
          <div className="greeting">
            <h2>Hello Yurong,</h2>
            <p>What can I do for you?</p>
          </div>

          <div className="landing-cards">
            {LANDING_SHORTCUTS.map((preset) => (
              <button
                key={preset.id}
                className="landing-card"
                onClick={() => handlePreset(preset)}
                type="button"
              >
                <span className="landing-icon">
                  {preset.title === "Actions" ? "!" : "="}
                </span>
                <strong>{preset.title}</strong>
                <small>{preset.blurb}</small>
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="thread-list">
        {activeThread.items.map((item) => {
          if (item.kind === "user") {
            return renderUserItem(item);
          }

          if (item.kind === "status") {
            return renderStatusItem(item);
          }

          return renderResponseItem(item);
        })}
        <div ref={threadEndRef} className="thread-end-marker" />
      </div>
    );
  }

  function renderPresetList(title: string, subtitle: string, presets: PromptPreset[]) {
    return (
      <section className="module-panel">
        <div className="module-header">
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <div className="module-list">
          {presets.map((preset) => (
            <article key={preset.id} className="module-card">
              <div>
                <strong>{preset.title}</strong>
                <p>{preset.blurb}</p>
              </div>
              <div className="module-actions">
                <button className="ghost-button" onClick={() => handlePreset(preset)} type="button">
                  {preset.runNow ? "Run" : "Use prompt"}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  function renderActiveTab() {
    if (activeTab === "assistant") {
      return renderAssistantView();
    }

    if (activeTab === "prompt-library") {
      return renderPresetList(
        "Prompt Library",
        "Reusable prompts that match the main Legora-style flows from the analysis.",
        PROMPT_LIBRARY
      );
    }

    if (activeTab === "actions") {
      return renderPresetList(
        "Actions",
        "One-click actions that run immediately against the current selection or draft.",
        ACTION_LIBRARY
      );
    }

    return renderPresetList(
      "Playbooks",
      "Multi-step drafting workflows packaged as reusable starting points.",
      PLAYBOOK_LIBRARY
    );
  }

  return (
    <main className="prototype-shell">
      <section className="taskpane-shell">
        <header className="taskpane-header">
          <div className="brand-lockup">
            <strong>Counsel Flow</strong>
          </div>
          <div className="header-actions">
            <button className="header-icon" onClick={createNewThread} type="button">
              +
            </button>
            <button
              className="header-icon"
              onClick={() => setHistoryOpen((current) => !current)}
              type="button"
            >
              H
            </button>
            <button className="avatar-chip" type="button">
              YL
            </button>
            <button
              className="header-icon"
              onClick={() => setNotice("Close the task pane from Word when you want to dismiss it.")}
              type="button"
            >
              x
            </button>
          </div>
        </header>

        <section className="thread-shell">{renderActiveTab()}</section>

        {promptSelection ? (
          <section className="selection-chip-shell">
            <div className="selection-chip">
              <div className="selection-copy">
                <div className="selection-topline">
                  <strong>{countWords(promptSelection)} words highlighted</strong>
                  <div className="selection-actions">
                    <button
                      className="improve-button"
                      onClick={() =>
                        void submitPrompt(
                          "Improve the highlighted text while keeping the legal meaning intact.",
                          "edits"
                        )
                      }
                      type="button"
                    >
                      Improve writing
                    </button>
                    <button
                      className="selection-clear"
                      onClick={() => void handleClearSelection()}
                      type="button"
                    >
                      x
                    </button>
                  </div>
                </div>
                <p>{shorten(promptSelection, 220)}</p>
              </div>
            </div>
          </section>
        ) : null}

        <footer className="composer-shell">
          {notice ? <div className="banner banner-info">{notice}</div> : null}
          {error ? <div className="banner banner-error">{error}</div> : null}

          <div className="composer-box">
            <button
              className="composer-attachment"
              onClick={() =>
                setNotice("Attachment handling is not wired in this prototype yet.")
              }
              type="button"
            >
              +
            </button>
            <textarea
              className="composer-input"
              placeholder="Ask anything..."
              value={composerText}
              onChange={(event) => setComposerText(event.target.value)}
            />
            <div className="composer-controls">
              <select
                className="mode-select"
                value={composerMode}
                onChange={(event) =>
                  setComposerMode(event.target.value as PrototypeComposerMode)
                }
              >
                <option value="auto">Auto</option>
                <option value="answer">Answer</option>
                <option value="edits">Edits</option>
              </select>
              <button
                className={`send-button ${busy ? "send-button-stop" : ""}`}
                onClick={() => {
                  if (busy) {
                    stopCurrentRun();
                    return;
                  }
                  void submitPrompt();
                }}
                type="button"
              >
                {busy ? "[]" : "^"}
              </button>
            </div>
          </div>

          <nav className="bottom-nav">
            <button
              className={activeTab === "assistant" ? "nav-item active" : "nav-item"}
              onClick={() => setActiveTab("assistant")}
              type="button"
            >
              <span>A</span>
              <small>Assistant</small>
            </button>
            <button
              className={activeTab === "prompt-library" ? "nav-item active" : "nav-item"}
              onClick={() => setActiveTab("prompt-library")}
              type="button"
            >
              <span>P</span>
              <small>Prompt library</small>
            </button>
            <button
              className={activeTab === "actions" ? "nav-item active" : "nav-item"}
              onClick={() => setActiveTab("actions")}
              type="button"
            >
              <span>!</span>
              <small>Actions</small>
            </button>
            <button
              className={activeTab === "playbooks" ? "nav-item active" : "nav-item"}
              onClick={() => setActiveTab("playbooks")}
              type="button"
            >
              <span>=</span>
              <small>Playbooks</small>
            </button>
          </nav>
        </footer>
      </section>

      <button
        className="settings-toggle"
        onClick={() => setSettingsOpen((current) => !current)}
        type="button"
      >
        {settingsOpen ? "x" : "S"}
      </button>

      {historyOpen ? (
        <aside className="drawer history-drawer">
          <div className="drawer-head">
            <strong>History</strong>
            <button className="header-icon" onClick={() => setHistoryOpen(false)} type="button">
              x
            </button>
          </div>
          <div className="drawer-body">
            {threads
              .slice()
              .reverse()
              .map((thread) => (
                <button
                  key={thread.id}
                  className={
                    thread.id === activeThreadId ? "history-row active" : "history-row"
                  }
                  onClick={() => {
                    setActiveThreadId(thread.id);
                    setActiveTab("assistant");
                    setHistoryOpen(false);
                  }}
                  type="button"
                >
                  <strong>{thread.title}</strong>
                  <small>{thread.items.length} item(s)</small>
                </button>
              ))}
          </div>
        </aside>
      ) : null}

      {settingsOpen ? (
        <aside className="drawer settings-drawer">
          <div className="drawer-head">
            <strong>Workspace Controls</strong>
            <button className="header-icon" onClick={() => setSettingsOpen(false)} type="button">
              x
            </button>
          </div>
          <div className="drawer-body">
            <section className="drawer-section">
              <h4>Assistant engine</h4>
              <p className="drawer-copy">
                Switch between the built-in prototype flow and two live OpenAI
                model tiers.
              </p>
              <div className="engine-grid">
                {ENGINE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    className={
                      preset.id === activeEngineId
                        ? "engine-card engine-card-active"
                        : "engine-card"
                    }
                    onClick={() => handleEnginePresetSelect(preset)}
                    disabled={settingsBusy}
                    type="button"
                  >
                    <div className="engine-card-head">
                      <strong>{preset.title}</strong>
                      <span className="engine-badge">{preset.note}</span>
                    </div>
                    <p>{preset.blurb}</p>
                  </button>
                ))}
              </div>
              <div className="stat-line">
                <span>API key</span>
                <strong>
                  {settings?.apiKeyConfigured ? "Configured" : "Missing"}
                </strong>
              </div>
            </section>

            <section className="drawer-section">
              <h4>Environment</h4>
              <div className="stat-line">
                <span>Host</span>
                <strong>
                  {hostMode === "word"
                    ? "Connected to Word"
                    : hostMode === "browser"
                      ? "Browser sandbox"
                      : "Loading"}
                </strong>
              </div>
              <div className="stat-line">
                <span>Provider</span>
                <strong>{health?.provider ?? settings?.provider ?? "demo"}</strong>
              </div>
              <div className="stat-line">
                <span>Model</span>
                <strong>{health?.model ?? settings?.model ?? "prototype-engine"}</strong>
              </div>
              <label className="toggle-line">
                <input
                  checked={trackEdits}
                  disabled={settingsBusy}
                  onChange={(event) => handleTrackEditsToggle(event.target.checked)}
                  type="checkbox"
                />
                <span>Track changes when writing back</span>
              </label>
              <button className="ghost-button full-width" onClick={() => void syncFromWord()} type="button">
                Sync document
              </button>
            </section>

            <section className="drawer-section">
              <h4>Live context</h4>
              <div className="stat-line">
                <span>Selection</span>
                <strong>{countWords(promptSelection)} words</strong>
              </div>
              <p className="drawer-copy">{shorten(promptSelection || "No active selection", 180)}</p>
              <div className="stat-line">
                <span>Document</span>
                <strong>{countWords(liveDocument)} words</strong>
              </div>
              <p className="drawer-copy">
                {shorten(liveDocument || "No document content available yet", 180)}
              </p>
            </section>

            <section className="drawer-section">
              <h4>Conversation</h4>
              <p className="drawer-copy">
                Remove all messages from the current thread and reset it to a blank
                conversation.
              </p>
              <button
                className="danger-button full-width"
                disabled={!activeThread?.items.length && !busy}
                onClick={() => setClearConfirmOpen(true)}
                type="button"
              >
                Clear current conversation
              </button>
            </section>

            {hostMode === "browser" ? (
              <section className="drawer-section">
                <h4>Browser sandbox</h4>
                <label className="field-stack">
                  <span>Document</span>
                  <textarea
                    className="drawer-editor"
                    value={mockDocumentText}
                    onChange={(event) => setMockDocumentText(event.target.value)}
                  />
                </label>
                <label className="field-stack">
                  <span>Selection</span>
                  <textarea
                    className="drawer-editor small"
                    value={mockSelectionText}
                    onChange={(event) => setMockSelectionText(event.target.value)}
                  />
                </label>
              </section>
            ) : null}
          </div>
        </aside>
      ) : null}

      {clearConfirmOpen ? (
        <div className="modal-backdrop" role="presentation">
          <div
            aria-labelledby="clear-conversation-title"
            aria-modal="true"
            className="confirm-modal"
            role="dialog"
          >
            <strong id="clear-conversation-title">Clear current conversation?</strong>
            <p>
              This removes all messages in the active thread. The thread will stay
              available, but its content will be reset.
            </p>
            <div className="confirm-actions">
              <button
                className="ghost-button"
                onClick={() => setClearConfirmOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="danger-button"
                onClick={clearActiveThread}
                type="button"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
