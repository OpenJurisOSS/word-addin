import type { ActionRequest } from "../shared/types";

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

function actionInstructions(action: ActionRequest["action"]): string {
  switch (action) {
    case "improve":
      return "Polish the drafting while preserving the original commercial meaning and structure.";
    case "redline":
      return "Rewrite the text as a tighter legal draft and explain the material changes.";
    case "review":
      return "Review the text like a contracts lawyer. Surface drafting gaps, negotiation risks, and missing mechanics.";
    case "summarize":
      return "Summarize the key obligations, business points, and legal issues in concise prose.";
    case "clause":
      return "Draft a clean standalone clause that can be inserted into the document.";
    case "custom":
      return "Follow the user's instruction exactly while staying concise, practical, and document-focused.";
  }
}

export function buildMessages(request: ActionRequest, maxChars: number) {
  const documentContext = truncateContext(request.contextText.trim(), maxChars);
  const selection = request.selectionText?.trim() || "No current selection.";
  const userInstruction =
    request.instruction.trim() || "Use best judgment for the selected task.";

  return [
    {
      role: "system",
      content: [
        "You are a senior legal drafting assistant operating inside a Microsoft Word add-in.",
        "Return only valid JSON.",
        "Use this exact schema:",
        "{\"summary\":\"string\",\"outputText\":\"string\",\"rationale\":[\"string\"],\"reviewFindings\":[{\"title\":\"string\",\"severity\":\"high|medium|low\",\"analysis\":\"string\",\"suggestedFix\":\"string\",\"anchor\":\"string\"}]}",
        "The outputText field should contain plain text with no markdown fences.",
        "Rationale should contain 2 to 5 short drafting notes.",
        "reviewFindings can be empty when not applicable."
      ].join(" ")
    },
    {
      role: "user",
      content: [
        `Action: ${request.action}`,
        `Action guidance: ${actionInstructions(request.action)}`,
        `User instruction: ${userInstruction}`,
        `Selection text:\n${selection}`,
        `Document title: ${request.documentTitle || "Untitled document"}`,
        "Document context:",
        documentContext
      ].join("\n\n")
    }
  ];
}
