import type {
  PrototypeAnswerSection,
  PrototypeChatRequest,
  PrototypeChatResponse,
  PrototypeEditSuggestion,
  RuntimeSettings
} from "../shared/types";
import { generateLivePrototypeChat } from "./prototype-live";

type PrototypeIntent =
  | "initial-analysis"
  | "targeted-edit"
  | "document-edits"
  | "liability-summary"
  | "financial-liabilities"
  | "generic-answer";

function hasAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function countWords(text: string) {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function suggest(
  id: string,
  title: string,
  summary: string,
  rationale: string,
  category: string,
  anchorHint: string,
  before: string,
  after: string
): PrototypeEditSuggestion {
  return {
    id,
    title,
    summary,
    rationale,
    category,
    anchorHint,
    before,
    after
  };
}

function inferIntent(request: PrototypeChatRequest): PrototypeIntent {
  const prompt = request.prompt.toLowerCase();

  if (
    request.mode === "edits" ||
    hasAny(prompt, [
      "please implement the changes",
      "implement the changes",
      "improve writing",
      "rewrite the highlighted",
      "redline"
    ])
  ) {
    if (
      hasAny(prompt, [
        "warranties",
        "representations",
        "indemnities",
        "covenants",
        "covs"
      ])
    ) {
      return "document-edits";
    }

    return "targeted-edit";
  }

  if (
    hasAny(prompt, [
      "update warranties",
      "warranties reps and indemnities",
      "more advantageous to fenix"
    ]) &&
    hasAny(prompt, ["warranties", "reps", "indemnities", "covs", "covenants"])
  ) {
    return "document-edits";
  }

  if (hasAny(prompt, ["key liabilities", "liabilities for fenix"])) {
    return "liability-summary";
  }

  if (
    hasAny(prompt, [
      "financial liabilities for the seller",
      "highlight potential financial liabilities",
      "financial risk",
      "seller liability"
    ])
  ) {
    return "financial-liabilities";
  }

  if (
    hasAny(prompt, [
      "more advantageous to fenix",
      "update all terms",
      "review this selection"
    ])
  ) {
    return "initial-analysis";
  }

  return "generic-answer";
}

function buildInitialSections(selectionText: string): PrototypeAnswerSection[] {
  const selected = selectionText.trim() || "the selected clause";

  return [
    {
      title: "What the request means in practice",
      citations: [
        {
          label: "1",
          anchorText:
            selectionText.trim() ||
            "Surviving Provisions means Clauses 1 (Definitions and Interpretation)"
        }
      ],
      body: [
        `The selected text is ${selected.length > 180 ? "a clause excerpt" : `"${selected}"`}, and making it "more advantageous to Fenix" is not a single drafting move. It could mean narrowing survival, widening disclosures, softening warranties, or tightening liability limitations.`,
        "Before changing the wording directly, the safer approach is to identify which protections currently benefit the Investor and which protections also protect Fenix after termination."
      ]
    },
    {
      title: "Clauses that are likely worth narrowing",
      citations: [
        {
          label: "2",
          anchorText:
            "Surviving Provisions means Clauses 1 (Definitions and Interpretation)"
        },
        {
          label: "3",
          anchorText:
            "To the knowledge of the Seller Entities, all Disclosed Information is in all material respects true and accurate"
        },
        {
          label: "4",
          anchorText:
            "the business, operations, assets, liabilities, condition, prospects, or results of operations of the Fenix Group"
        }
      ],
      body: [
        "Surviving Provisions can often be narrowed by removing items that primarily preserve the investor's post-termination remedies.",
        "A disclosure definition can often be moved back toward a fair disclosure standard so that a reasonable buyer diligence test protects the seller more broadly.",
        "Material adverse effect drafting can often be softened by removing expansive comparator language or by increasing qualifiers around disproportionate impact."
      ]
    },
    {
      title: "Practical drafting direction for Fenix",
      citations: [
        {
          label: "5",
          anchorText:
            "Without prejudice to Clause 4.19, in the event that, during the Interim Period, there is an Equity Shortfall"
        }
      ],
      body: [
        "Add awareness or knowledge qualifiers where the warranty is currently unqualified.",
        "Shorten lookback periods, tighten baskets and thresholds, and preserve W&I insurance as the primary practical recourse where possible.",
        "Keep a clean audit trail of each proposed change rather than rewriting the whole clause in one opaque step."
      ]
    }
  ];
}

function buildLiabilitySections(): PrototypeAnswerSection[] {
  return [
    {
      title: "1. Fenix Warranties (Schedule 5)",
      citations: [
        {
          label: "1",
          anchorText:
            "To the knowledge of the Seller Entities, all Disclosed Information is in all material respects true and accurate"
        },
        {
          label: "2",
          anchorText:
            "each of the Business Warranties shall be deemed repeated on Completion"
        }
      ],
      body: [
        "Fenix gives extensive warranties to the Investor Entities, divided broadly into fundamental warranties and business warranties.",
        "The video draft suggests many of those business warranties have been softened by materiality qualifiers and awareness qualifiers on repetition, which helps reduce exposure but does not eliminate it."
      ]
    },
    {
      title: "2. Tax Covenant and Tax Warranties",
      citations: [
        {
          label: "3",
          anchorText:
            "the Tax Liability arises or is increased as a result of any change in the rates of Tax"
        },
        {
          label: "4",
          anchorText:
            "Tax Claims within 7 years"
        }
      ],
      body: [
        "The most material financial risk remains around pre-Completion tax exposure. The Seller covenant structure means tax matters can still generate significant liability even where some other claims are capped tightly.",
        "Longer survival periods for tax claims materially increase the commercial relevance of tax drafting and disclosure."
      ]
    },
    {
      title: "3. Disclosure and Compliance Risk",
      citations: [
        {
          label: "5",
          anchorText:
            "all Disclosed Information is in all material respects true, accurate and not misleading"
        },
        {
          label: "6",
          anchorText:
            "Applicable Law"
        }
      ],
      body: [
        "Disclosure accuracy, non-misleading statements, and compliance with applicable laws remain high-value issues because a breach can trigger warranty claims or termination mechanics.",
        "The prototype suggestions in the video focus on narrowing the standard and qualifying it by knowledge where possible."
      ]
    },
    {
      title: "4. Limitation-on-Liability Protections",
      citations: [
        {
          label: "7",
          anchorText:
            "De minimis threshold"
        },
        {
          label: "8",
          anchorText:
            "W&I Insurance"
        }
      ],
      body: [
        "The strongest protections visible in the video are the de minimis threshold, aggregate basket, claim caps, time limits, and W&I insurance positioning.",
        "Fraud remains carved out, which means fraudulent misrepresentation or fraudulent breach still sits outside the normal cap structure."
      ]
    },
    {
      title: "5. Bottom-line assessment",
      citations: [
        {
          label: "9",
          anchorText:
            "Nothing in this Schedule 6 shall have the effect of limiting or restricting any liability"
        }
      ],
      body: [
        "On paper Fenix still gives a large warranty package, but the practical exposure is mitigated by qualifiers, caps, claim periods, and insurance recourse.",
        "The riskiest areas are tax, disclosure accuracy, and any uncapped fraud-related exposure."
      ]
    }
  ];
}

function buildFinancialSections(): PrototypeAnswerSection[] {
  return [
    {
      title: "Potential Financial Liabilities for the Seller",
      citations: [
        {
          label: "19",
          anchorText: "De minimis threshold"
        },
        {
          label: "20",
          anchorText: "Basket threshold"
        },
        {
          label: "21",
          anchorText: "Maximum aggregate liability for Claims"
        }
      ],
      body: [
        "Based on the selected text and surrounding provisions, the main financial exposures are warranty claims, tax warranty claims, tax covenant claims, other relevant claims, and uncapped fraud exposure.",
        "The highlighted passage matters because it sits inside the limitation and carve-out mechanics that determine how much of the seller's exposure is actually capped."
      ]
    },
    {
      title: "How to read the risk",
      citations: [
        {
          label: "22",
          anchorText: "Maximum aggregate liability for all Relevant Claims"
        },
        {
          label: "23",
          anchorText: "Time limits"
        },
        {
          label: "24",
          anchorText: "Other Relevant Claims"
        },
        {
          label: "25",
          anchorText: "Fraud"
        }
      ],
      body: [
        "Where a claim falls within the standard claim bucket, the seller's cash exposure is usually constrained by baskets, caps, and time limits.",
        "Tax claims are commercially more sensitive because they usually survive longer and can reach the cash consideration, subject to negotiated exclusions.",
        "Fraud is the major carve-out because it is typically uncapped and not limited by the ordinary claims regime."
      ]
    }
  ];
}

function targetedSuggestion(): PrototypeEditSuggestion[] {
  return [
    suggest(
      "threshold-period-party-updates",
      "Threshold, Period, Party Updates",
      "Reduces the equity shortfall threshold, shortens the cure period, and adds Fenix as an additional party with termination rights.",
      "This mirrors the single-clause targeted edit flow shown in the video: one compact, reviewable suggestion with a concrete commercial shift in Fenix's favor.",
      "Conditions precedent",
      "Clause 5.5 / Equity Shortfall",
      "Without prejudice to Clause 4.19, in the event that, during the Interim Period, there is an Equity Shortfall in excess of $1,000,000,000 and such Equity Shortfall is not cured within 40 Business Days of the expiry of the Investor Cure Period, Seller may serve notice on the Investor terminating this Agreement.",
      "Without prejudice to Clause 4.19, in the event that, during the Interim Period, there is an Equity Shortfall in excess of $500,000,000 and such Equity Shortfall is not cured within 20 Business Days of the expiry of the Investor Cure Period, Seller or Fenix may serve notice on the Investor terminating this Agreement."
    )
  ];
}

function documentWideSuggestions(): PrototypeEditSuggestion[] {
  return [
    suggest("1", "Enhanced Disclosure Standard", "Restores a fair-disclosure style standard and adds a reasonable buyer diligence test.", "Broadens the seller-friendly disclosure baseline so disclosed items are less likely to be recharacterized as unknown later.", "Disclosure", "Definition of Disclosed", "Disclosed means information included or provided in the Disclosed Information with sufficient detail to identify the nature and scope of the matter disclosed.", "Disclosed means information included or provided in the Disclosed Information and a matter shall be treated as fairly disclosed if a reasonable buyer carrying out reasonable due diligence would have been aware of it from a review of the Disclosed Information."),
    suggest("2", "Removed 'prospects'", "Removes 'prospects' from the MAE-style condition set affecting the Fenix Group.", "Eliminates a forward-looking concept that is often used opportunistically against the seller.", "Material adverse effect", "Definition of Material Adverse Effect", "the business, operations, assets, liabilities, condition, prospects, or results of operations of the Fenix Group", "the business, operations, assets, liabilities, condition, or results of operations of the Fenix Group"),
    suggest("3", "Disproportionate Impact Language", "Softens comparator wording around disproportionate impact.", "Narrows the range of external comparators and makes it harder to trigger the carve-back.", "Material adverse effect", "Comparator language", "events shall be taken into account only to the extent of any materially disproportionate impact on the Fenix Group compared to other companies of a similar size operating in the same industries", "events shall be taken into account only to the extent of any disproportionate impact on the Fenix Group compared to other companies operating in the same industries"),
    suggest("4", "Surviving Provisions Updated", "Trims the list of surviving clauses to preserve fewer post-termination obligations.", "Reduces the investor's ability to rely on broad survival language after termination.", "Termination", "Surviving Provisions", "Surviving Provisions means Clauses 1, 4, 16, 17, 18, 19, 21, 22 and 31.", "Surviving Provisions means Clauses 1, 17, 18, 19 and 31."),
    suggest("5", "Added Awareness Qualifier", "Adds an awareness qualifier to warranties repeated at Completion.", "Prevents strict repetition of unqualified business warranties at Completion.", "Warranties", "Repetition on Completion", "each of the Business Warranties shall be deemed repeated on Completion by reference to the facts and circumstances then existing", "each of the Business Warranties shall be deemed repeated on Completion by reference to the facts and circumstances then existing and, where not already qualified, only so far as Fenix is aware"),
    suggest("6", "Added Awareness Qualifier", "Softens the incorporation-status representation for each Fenix company.", "Converts a hard statement into an awareness-qualified statement.", "Corporate warranties", "Incorporation status", "each Fenix Company is duly organised, validly incorporated, in existence and duly registered", "so far as Fenix is aware, each Fenix Company is duly organised, validly incorporated, in existence and duly registered"),
    suggest("7", "Added awareness qualifier", "Introduces seller-awareness language to a repetition mechanic.", "Reduces strict liability on repeated statements at Completion.", "Warranties", "Repeated warranties", "the Business Warranties shall be repeated in all material respects on Completion", "the Business Warranties shall be repeated in all material respects on Completion, so far as Fenix is aware"),
    suggest("8", "Expanded Disclosure Warranty", "Qualifies disclosure accuracy with knowledge and excludes forecasts and opinions.", "Moves the warranty toward factual statements rather than forecasts or management estimates.", "Disclosure", "Disclosure warranty", "all Disclosed Information is in all material respects true and accurate as at the date of this Agreement", "to the knowledge of the Seller Entities, all Disclosed Information is in all material respects true, accurate and not misleading as at the date of this Agreement, provided that no warranty is given as to forecasts, estimates, projections, statements of intent or statements of opinion"),
    suggest("9", "Disclosure Standard Updated", "Tightens the trigger from 'could reasonably be material' to 'would reasonably be expected to be material'.", "Raises the practical threshold for a disclosure breach.", "Disclosure", "Material disclosure threshold", "could reasonably be material", "would reasonably be expected to be material"),
    suggest("10", "Added Knowledge Qualifier", "Adds a knowledge qualifier to an unusual-contract representation.", "Softens strict liability where the issue depends on operational awareness.", "Contracts", "Material contract representation", "no Fenix Company is party to any Contract which is of an unusual or exceptional nature", "so far as Fenix is aware, no Fenix Company is party to any material Contract which is of an unusual or exceptional nature"),
    suggest("11", "Compliance Warranty Update", "Adds materiality language to the applicable law warranty.", "Keeps minor technical issues from escalating into warranty claims.", "Compliance", "Applicable law warranty", "no Fenix Company has contravened any Applicable Law", "no Fenix Company has materially contravened any Applicable Law"),
    suggest("12", "Compliance Warranty Updated", "Changes an outcome trigger from 'may' to a more objective standard.", "Reduces speculative liability around possible sanctions or penalties.", "Compliance", "Sanctions and fines", "has resulted or may result in any fine, penalty or other liability", "has resulted or would reasonably be expected to result in any material fine, penalty or other liability"),
    suggest("13", "Added materiality qualifiers", "Adds materiality limits to investigations and enforcement proceedings.", "Narrows exposure to significant rather than trivial breaches or inquiries.", "Compliance", "Investigations and proceedings", "there are no investigations or enforcement proceedings", "so far as Fenix is aware, there are no material investigations or enforcement proceedings"),
    suggest("14", "Added Knowledge Qualifier", "Adds knowledge and materiality qualifiers to disclosure and violations language.", "Moves the representation closer to known, material issues only.", "Disclosure", "Disclosures and violations", "no Fenix Company has made any disclosures or violated any Applicable Laws", "so far as Fenix is aware, no Fenix Company has made any material disclosures or materially violated any Applicable Laws"),
    suggest("15", "Added knowledge qualifier", "Qualifies the statement about third-party claims and notices.", "Prevents a hidden absolute warranty where only internal awareness is realistic.", "Claims", "Claims awareness", "no claim has been threatened or notified", "so far as Fenix is aware, no material claim has been threatened or notified"),
    suggest("16", "Added knowledge qualifier", "Adds a knowledge qualifier and materiality limitation to contract status.", "Softens a potentially absolute contract warranty.", "Contracts", "Contract status", "no Fenix Company is party to any Contract outside the Ordinary Course of Business", "so far as Fenix is aware, no Fenix Company is party to any material Contract outside the Ordinary Course of Business"),
    suggest("17", "Awareness Qualifier Added", "Reduces the lookback period for material contract breaches from three years to two years.", "Shortens historical exposure and adds seller awareness language.", "Contracts", "Material contract breaches", "in the past three years has been in material breach of its terms", "so far as Fenix is aware, in the past two years has not been in material breach of its terms"),
    suggest("18", "Liability Qualifier Updates", "Adds awareness and materiality limits to contingent and deferred liabilities.", "Reduces exposure to remote or immaterial liabilities.", "Liabilities", "Contingent liabilities", "there are no contingent or deferred liabilities in respect of any such matters", "so far as Fenix is aware, there are no material contingent or deferred liabilities in respect of any such matters"),
    suggest("19", "Added awareness qualifiers", "Adds awareness language to customer and supplier dispute warranties.", "Recognises that not every commercial dispute is centrally tracked in real time.", "Commercial operations", "Disputes", "there are no disputes with any customer or supplier", "so far as Fenix is aware, there are no material disputes with any customer or supplier"),
    suggest("20", "Added awareness qualifier", "Adds awareness language to employment claims language.", "Limits exposure to known employment matters rather than all theoretical claims.", "Employment", "Employment claims", "there are no employment claims or disputes", "so far as Fenix is aware, there are no material employment claims or disputes"),
    suggest("21", "Softened Consultant Classification Warranty", "Qualifies the consultant classification statement and narrows the standard.", "Addresses a commonly risky absolute statement in scaling businesses.", "Employment", "Consultant classification", "all consultants have at all times been properly classified", "so far as Fenix is aware, all material consultants have been properly classified in all material respects"),
    suggest("22", "Awareness Qualifiers Added", "Adds awareness qualifiers to IP ownership and use statements.", "Moves the risk to known, material issues rather than absolute perfection.", "Intellectual property", "IP use", "the Fenix Group owns or has valid rights to use all Intellectual Property necessary", "so far as Fenix is aware, the Fenix Group owns or has valid rights to use all material Intellectual Property necessary"),
    suggest("23", "Infringement Qualifier Added", "Adds a qualifier to third-party infringement claims.", "Avoids absolute no-infringement knowledge statements.", "Intellectual property", "Infringement", "no Intellectual Property has infringed any third-party right", "so far as Fenix is aware, no material Intellectual Property infringes any third-party right"),
    suggest("24", "Added Knowledge Qualifier", "Qualifies the statement about open-source use and restrictions.", "Softens a technical compliance warranty that is hard to verify absolutely.", "Technology", "Open source", "no Open Source Software has been used in a manner requiring source disclosure", "so far as Fenix is aware, no Open Source Software has been used in a manner requiring source disclosure"),
    suggest("25", "Added Knowledge Qualifier", "Adds seller knowledge to cybersecurity incident history.", "Prevents strict liability for unknown historic incidents.", "Technology", "Cyber incidents", "the Fenix Group has not suffered any cyber incident", "so far as Fenix is aware, the Fenix Group has not suffered any material cyber incident"),
    suggest("26", "Qualified AI Tools Statement", "Introduces awareness and materiality language around AI tooling usage.", "This matches the kind of modern tech risk qualifier that appears in the video list.", "Technology", "AI tools", "no AI tools have been used in product development", "so far as Fenix is aware, no AI tools have been used in product development in a manner that creates a material issue"),
    suggest("27", "Added Knowledge Qualifier", "Qualifies data protection compliance with a knowledge standard.", "Keeps immaterial or unknown historic issues from breaching a broad warranty.", "Privacy", "Data protection", "the Fenix Group has complied with all Data Protection Laws", "so far as Fenix is aware, the Fenix Group has complied in all material respects with Data Protection Laws"),
    suggest("28", "Added awareness qualifier", "Adds awareness language to anti-bribery compliance.", "Converts a hard statement into a known-material-risk statement.", "Compliance", "Anti-bribery", "no member of the Fenix Group has breached Anti-Bribery Laws", "so far as Fenix is aware, no member of the Fenix Group has materially breached Anti-Bribery Laws"),
    suggest("29", "Added Awareness Qualifier", "Adds awareness language to sanctions and AML compliance.", "Softens absolute compliance wording in a risk-heavy area.", "Compliance", "Sanctions and AML", "no member of the Fenix Group has breached Sanctions or Anti-Money Laundering Laws", "so far as Fenix is aware, no member of the Fenix Group has materially breached Sanctions or Anti-Money Laundering Laws"),
    suggest("30", "Thresholds Specified", "Adds clearer thresholds to the limitations regime.", "Makes smaller claims less likely to become actionable.", "Liability limits", "Thresholds", "Claims shall be recoverable in accordance with Schedule 6", "Claims shall only be recoverable once the applicable individual threshold and aggregate basket have been exceeded"),
    suggest("31", "Warranty Claim Period", "Shortens the non-tax warranty claim period.", "Reduces tail risk for standard warranty exposure.", "Liability limits", "Claim periods", "Warranty Claims may be notified within 24 months of Completion", "Warranty Claims may be notified within 18 months of Completion"),
    suggest("32", "Limitation Period Updated", "Reduces the period for non-tax relevant claims while keeping tax claims longer.", "Aligns survival with the commercial significance of each claim type.", "Liability limits", "Time limits", "all other Relevant Claims may be brought within 18 months", "all other Relevant Claims may be brought within 12 months"),
    suggest("33", "Added Liability Limitations", "Adds express aggregation and recourse language around claims.", "Improves the practical operation of caps and prevents duplicated recovery paths.", "Liability limits", "Aggregation and recourse", "the Investor may pursue any claim available at law", "the Investor's recourse for Claims shall be subject to the agreed caps, baskets and W&I insurance structure"),
    suggest("34", "Tax Provision Amendment", "Amends the tax covenant mechanics to align exposure with negotiated exclusions.", "Narrows tax exposure by tying liability back to expressly preserved risk areas.", "Tax", "Tax covenant", "the Seller shall be liable for any Tax Liability arising in connection with events occurring on or before Completion", "the Seller shall be liable only for Tax Liability arising in connection with events occurring on or before Completion except to the extent already provided for, reserved or otherwise excluded"),
    suggest("35", "Insert tax change carve-out", "Adds a carve-out for post-Completion law and rate changes.", "Prevents the seller from carrying tax risk created solely by later legal change.", "Tax", "Post-Completion tax change", "the Tax Liability arises or is increased", "the Tax Liability arises or is increased as a result of any change in rates of Tax or change in Applicable Law announced and taking effect after Completion")
  ];
}

function buildAnswerResponse(
  settings: RuntimeSettings,
  answerTitle: string,
  answerSections: PrototypeAnswerSection[],
  followUps: string[],
  statusPlan: string[],
  intro: string,
  table?: PrototypeChatResponse["table"]
): PrototypeChatResponse {
  return {
    provider: settings.provider,
    model: settings.model,
    kind: "answer",
    intro,
    statusPlan,
    answerTitle,
    answerSections,
    table,
    followUps,
    rawMode: "demo",
    warning:
      settings.provider !== "demo"
        ? "Prototype mode is using the built-in local scenario engine for Legora-style responses."
        : undefined
  };
}

function buildEditResponse(
  settings: RuntimeSettings,
  intro: string,
  suggestions: PrototypeEditSuggestion[],
  followUps: string[],
  suggestionRevealSteps: number[]
): PrototypeChatResponse {
  return {
    provider: settings.provider,
    model: settings.model,
    kind: "edits",
    intro,
    statusPlan: ["Gathering document information...", "Creating edits..."],
    suggestions,
    suggestionRevealSteps,
    followUps,
    rawMode: "demo",
    warning:
      settings.provider !== "demo"
        ? "Prototype mode is using the built-in local scenario engine for Legora-style edit suggestions."
        : undefined
  };
}

function generateScenarioPrototypeChat(
  request: PrototypeChatRequest,
  settings: RuntimeSettings
): PrototypeChatResponse {
  const intent = inferIntent(request);
  const selectionWords = countWords(request.selectionText ?? "");

  switch (intent) {
    case "initial-analysis":
      return buildAnswerResponse(
        settings,
        "How to make the selected terms more advantageous to Fenix",
        buildInitialSections(request.selectionText ?? ""),
        [
          "Can you provide a summary of the key changes to the exclusivity clause?",
          "What are the potential risks of the current limitation of liability provisions?"
        ],
        ["Understanding instruction..."],
        selectionWords > 0
          ? `I reviewed the highlighted ${selectionWords}-word passage and focused on the parts that are most likely to shift leverage toward Fenix.`
          : "I reviewed the current clause context and focused on the parts that are most likely to shift leverage toward Fenix."
      );
    case "targeted-edit":
      return buildEditResponse(
        settings,
        "I'll implement the changes across the selected clause and keep the output reviewable before anything is written back.",
        targetedSuggestion(),
        [
          "Can you highlight the specific clauses that need changes?",
          "What are the potential risks of these changes for Fenix?"
        ],
        [1]
      );
    case "document-edits":
      return buildEditResponse(
        settings,
        "I'll implement changes across the warranties, representations, indemnities, and covenants to make them more advantageous to Fenix. This involves extensive edits across many sections of the document.",
        documentWideSuggestions(),
        [
          "Can you summarize the key changes made to the warranties and representations?",
          "What are the implications of these changes for Fenix's liability?"
        ],
        [4, 27, 35]
      );
    case "liability-summary":
      return buildAnswerResponse(
        settings,
        "Key Liabilities for Fenix Under This Agreement",
        buildLiabilitySections(),
        [
          "What are the specific risks associated with the warranties provided by Fenix?",
          "Can you summarize the key obligations Fenix has during the Interim Period?"
        ],
        ["Gathering document information...", "Understanding instruction..."],
        "Based on my review of the Transaction Agreement, the following are the key liabilities and risk areas for Fenix."
      );
    case "financial-liabilities":
      return buildAnswerResponse(
        settings,
        "Potential Financial Liabilities for the Seller",
        buildFinancialSections(),
        [
          "Can you summarize the cap structure for claims?",
          "Which items here are most likely to remain uncapped?"
        ],
        ["Gathering document information..."],
        "Based on the selected text and surrounding provisions, these are the financial liabilities that matter most for the seller.",
        {
          columns: ["Risk Area", "Maximum Exposure", "Time Limit"],
          rows: [
            ["Warranty Claims (non-tax)", "$1.00 (W&I policy primary recourse)", "18 months"],
            ["Tax Warranty Claims", "Cash Consideration", "7 years"],
            ["Tax Covenant Claims", "Cash Consideration (subject to exclusions)", "7 years"],
            ["Other Relevant Claims", "Cash Consideration", "12 months"],
            ["Fraud", "Unlimited", "No limit"]
          ]
        }
      );
    case "generic-answer":
    default:
      return buildAnswerResponse(
        settings,
        "Document-focused answer",
        [
          {
            title: "Suggested next step",
            body: [
              "This prototype works best when you either ask a document question or give an explicit edit instruction tied to the current selection or the broader draft.",
              "Try asking for liabilities, requesting a summary of a clause, or instructing the assistant to implement edits across a named clause set."
            ]
          }
        ],
        [
          "Summarize the key obligations in the selected clause.",
          "Please implement the changes.",
          "What are the key liabilities for Fenix?"
        ],
        ["Understanding instruction..."],
        "I can answer questions about the draft or generate reviewable edit suggestions."
      );
  }
}

export async function generatePrototypeChat(
  request: PrototypeChatRequest,
  settings: RuntimeSettings
): Promise<PrototypeChatResponse> {
  if (settings.provider === "demo") {
    return generateScenarioPrototypeChat(request, settings);
  }

  try {
    return await generateLivePrototypeChat(request, settings);
  } catch (error) {
    const fallback = generateScenarioPrototypeChat(request, settings);
    const message =
      error instanceof Error ? error.message : "Unknown live model error.";

    return {
      ...fallback,
      warning: `Live model call failed and the add-in fell back to the built-in prototype engine. ${message}`
    };
  }
}
