import type {
  ActionRequest,
  ActionResponse,
  ReviewFinding
} from "../shared/types";
import { runPlaybook } from "./review-playbook";

const draftingReplacements: Array<[RegExp, string]> = [
  [/\bas soon as possible\b/gi, "promptly"],
  [/\bmake sure\b/gi, "ensure"],
  [/\btry to\b/gi, "use reasonable efforts to"],
  [/\bin order to\b/gi, "to"],
  [/\bany and all\b/gi, "all"],
  [/\bwill\b/g, "shall"]
];

const clauseLibrary = [
  {
    keys: ["confidential", "nda"],
    text: `Confidential Information means all non-public information disclosed by a party in connection with this Agreement that is designated as confidential or that reasonably should be understood to be confidential given the nature of the information and the circumstances of disclosure. The receiving party shall use the Confidential Information solely to perform this Agreement, shall protect it using at least reasonable care, and shall not disclose it except to its employees, contractors, or advisers who need to know it and are bound by confidentiality obligations no less protective than those in this clause. These obligations will survive for three years after termination of this Agreement, except that trade secrets must be protected for so long as they remain trade secrets under applicable law.`
  },
  {
    keys: ["termination", "exit"],
    text: `Either party may terminate this Agreement for convenience on thirty days' prior written notice. Either party may terminate this Agreement immediately on written notice if the other party materially breaches this Agreement and fails to cure that breach within fifteen days after receiving notice. Upon termination or expiry, each party shall promptly return or destroy the other party's Confidential Information, except as required by law or routine backup retention policies.`
  },
  {
    keys: ["liability", "cap", "damages"],
    text: `Except for liability arising from a party's fraud, wilful misconduct, breach of confidentiality, or amounts expressly payable under this Agreement, each party's aggregate liability arising out of or in connection with this Agreement shall not exceed the fees paid or payable under this Agreement in the twelve months preceding the event giving rise to the claim. Neither party shall be liable for any indirect, incidental, special, consequential, or punitive damages, or for any loss of profits, revenue, or data, whether in contract, tort, or otherwise, even if advised of the possibility of such damages.`
  },
  {
    keys: ["governing law", "jurisdiction"],
    text: `This Agreement and any non-contractual obligations arising out of or in connection with it shall be governed by and construed in accordance with the laws of England and Wales, excluding its conflict-of-law rules. The courts of England and Wales shall have exclusive jurisdiction to settle any dispute arising out of or in connection with this Agreement.`
  },
  {
    keys: ["data", "privacy", "processing"],
    text: `To the extent either party processes personal data under this Agreement, the parties shall comply with applicable data protection laws and shall execute any additional data processing terms reasonably required to reflect their respective roles. Each party shall implement appropriate technical and organisational measures to protect personal data against accidental or unlawful destruction, loss, alteration, unauthorised disclosure, or access.`
  }
];

function sentenceSplit(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function trimLines(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

function improveDraft(text: string): { text: string; changes: string[] } {
  let next = trimLines(text);
  const changes: string[] = [];

  for (const [pattern, replacement] of draftingReplacements) {
    if (pattern.test(next)) {
      next = next.replace(pattern, replacement);
      changes.push(`Replaced "${pattern.source.replaceAll("\\b", "")}" phrasing with tighter drafting.`);
    }
  }

  if (!changes.length) {
    changes.push("Normalized spacing and preserved the original drafting structure.");
  }

  return { text: next, changes };
}

function draftClause(instruction: string): string {
  const lower = instruction.toLowerCase();
  const selected =
    clauseLibrary.find((entry) =>
      entry.keys.some((key) => lower.includes(key))
    ) ?? clauseLibrary[0];

  return selected.text;
}

function summarizeText(text: string): string {
  const sentences = sentenceSplit(text);
  return sentences.slice(0, 3).join(" ");
}

function buildReviewMemo(findings: ReviewFinding[]): string {
  if (!findings.length) {
    return "No obvious issues were found by the local demo review heuristics. A lawyer should still validate commercial positions, defined terms, and deal-specific risks.";
  }

  return findings
    .map(
      (finding, index) =>
        `${index + 1}. ${finding.title} (${finding.severity})\n${finding.analysis}\nSuggested fix: ${finding.suggestedFix}`
    )
    .join("\n\n");
}

export async function generateDemoResponse(
  request: ActionRequest
): Promise<ActionResponse> {
  const sourceText = request.contextText.trim() || request.selectionText?.trim() || "";
  const improved = improveDraft(sourceText);
  const reviewFindings =
    request.action === "review" ? await runPlaybook(sourceText) : [];

  switch (request.action) {
    case "improve":
      return {
        provider: "demo",
        model: "local-demo-engine",
        summary: "Polished the selected drafting while preserving structure and core meaning.",
        outputText: improved.text,
        rationale: improved.changes.slice(0, 4),
        reviewFindings: [],
        rawMode: "demo"
      };
    case "redline":
      return {
        provider: "demo",
        model: "local-demo-engine",
        summary: "Prepared a tighter draft with more formal contract language.",
        outputText: improved.text,
        rationale: [
          "Shifted casual wording toward formal drafting conventions.",
          "Reduced soft language where a firmer obligation was clearer.",
          ...improved.changes.slice(0, 2)
        ],
        reviewFindings: [],
        rawMode: "demo"
      };
    case "summarize":
      return {
        provider: "demo",
        model: "local-demo-engine",
        summary: "Generated a concise business and legal summary from the available text.",
        outputText: summarizeText(sourceText),
        rationale: [
          "Focused on the first operative sentences in the current context.",
          "Kept the summary short enough for a matter-update style note."
        ],
        reviewFindings: [],
        rawMode: "demo"
      };
    case "review":
      return {
        provider: "demo",
        model: "local-demo-engine",
        summary:
          reviewFindings.length > 0
            ? `Found ${reviewFindings.length} playbook issue(s) in the draft.`
            : "No obvious playbook issues were found in demo mode.",
        outputText: buildReviewMemo(reviewFindings),
        rationale: [
          "Applied the local review playbook from data/review-playbook.json.",
          "Flagged only pattern-based issues, so deal-specific judgment may still be missing."
        ],
        reviewFindings,
        rawMode: "demo"
      };
    case "clause":
      return {
        provider: "demo",
        model: "local-demo-engine",
        summary: "Drafted a reusable clause from the built-in local clause library.",
        outputText: draftClause(request.instruction || sourceText),
        rationale: [
          "Selected the closest clause template based on the instruction keywords.",
          "Clause text is meant as a drafting starting point, not a final negotiated position."
        ],
        reviewFindings: [],
        rawMode: "demo"
      };
    case "custom":
      return {
        provider: "demo",
        model: "local-demo-engine",
        summary: "Demo mode answered the custom instruction using local heuristics.",
        outputText:
          sourceText.length > 0
            ? `${improved.text}\n\n[Demo note] For richer answers, switch the provider to OpenAI-compatible or Ollama in Settings.`
            : "Add some selected text or document content, then rerun the custom instruction.",
        rationale: [
          "Used the available text as the response basis in local demo mode.",
          "Custom reasoning is intentionally shallow without an external or local model."
        ],
        reviewFindings: [],
        rawMode: "demo"
      };
  }
}
