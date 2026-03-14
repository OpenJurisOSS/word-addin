import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { ReviewFinding, Severity } from "../shared/types";

interface ReviewRule {
  id: string;
  title: string;
  severity: Severity;
  type: "missingAnyPattern" | "containsPattern";
  patterns: string[];
  analysis: string;
  suggestedFix: string;
}

const playbookPath = resolve(process.cwd(), "data", "review-playbook.json");

function compilePattern(pattern: string): RegExp {
  return new RegExp(pattern, "i");
}

export async function loadPlaybook(): Promise<ReviewRule[]> {
  const raw = await readFile(playbookPath, "utf8");
  return JSON.parse(raw) as ReviewRule[];
}

export async function runPlaybook(text: string): Promise<ReviewFinding[]> {
  const rules = await loadPlaybook();
  const findings: ReviewFinding[] = [];

  for (const rule of rules) {
    const match = rule.patterns
      .map((pattern) => compilePattern(pattern).exec(text))
      .find(Boolean);

    if (rule.type === "missingAnyPattern") {
      if (!match) {
        findings.push({
          title: rule.title,
          severity: rule.severity,
          analysis: rule.analysis,
          suggestedFix: rule.suggestedFix,
          anchor: rule.id
        });
      }
      continue;
    }

    if (match?.[0]) {
      findings.push({
        title: rule.title,
        severity: rule.severity,
        analysis: rule.analysis,
        suggestedFix: rule.suggestedFix,
        anchor: match[0]
      });
    }
  }

  return findings;
}
