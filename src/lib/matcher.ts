import { demoCatalog } from "@/lib/demo-catalog";
import type { CatalogEntry, MatchResponse, MatchResult, UseCaseInput } from "@/lib/types";

const tokenize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2);

const unique = (items: string[]) => [...new Set(items)];

const keywordScore = (useCase: UseCaseInput, entry: CatalogEntry) => {
  const needText = [
    useCase.focusArea,
    useCase.processToImprove,
    useCase.improvementReason,
    useCase.howToImprove,
    useCase.affectedRoles,
    useCase.freeformBrief,
  ].join(" ");

  const needTokens = unique(tokenize(needText));
  const entryTokens = unique(
    tokenize([entry.title, entry.category, entry.summary, entry.businessValue].join(" ")),
  );

  if (!needTokens.length || !entryTokens.length) {
    return 0;
  }

  const hits = needTokens.filter((token) => entryTokens.includes(token));
  const weightedHits = hits.reduce((total, token) => {
    if (["receivable", "receivables", "cash", "match", "matching", "payment", "payments"].includes(token)) {
      return total + 1.5;
    }

    return total + 1;
  }, 0);

  return Math.min(100, Math.round((weightedHits / needTokens.length) * 140));
};

const buildRecommendation = (score: number): MatchResponse["recommendation"] => {
  if (score >= 82) {
    return "enable-existing";
  }

  if (score >= 58) {
    return "customize-existing";
  }

  return "build-custom";
};

const recommendationLabel = (recommendation: MatchResponse["recommendation"]) => {
  switch (recommendation) {
    case "enable-existing":
      return "Enable an existing SAP AI solution";
    case "customize-existing":
      return "Customize or extend an existing SAP AI solution";
    default:
      return "Build a custom solution";
  }
};

export const runHeuristicMatch = (
  useCase: UseCaseInput,
  catalog: CatalogEntry[] = demoCatalog,
): MatchResponse => {
  const ranked: MatchResult[] = catalog
    .map((entry) => {
      const score = keywordScore(useCase, entry);

      return {
        ...entry,
        score,
        reasoning:
          score >= 80
            ? "Strong overlap between the business need, finance focus, and the solution summary."
            : score >= 58
              ? "There is partial overlap, but this likely needs tailoring around data, workflow, or industry context."
              : "The overlap is limited, so a custom flow or deeper SAP customization is more likely.",
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);

  const bestScore = ranked[0]?.score ?? 0;
  const recommendation = buildRecommendation(bestScore);

  return {
    engine: "demo-heuristic",
    recommendation,
    confidence: bestScore,
    shortAnswer: `${recommendationLabel(recommendation)} based on the strongest current match.`,
    avatarReply:
      ranked[0] == null
        ? "I could not find a meaningful match yet. Import the SAP AI catalog CSV and I can compare your use case again."
        : `The closest current match is ${ranked[0].title} with a confidence of ${ranked[0].score} percent. My recommendation is to ${recommendationLabel(recommendation).toLowerCase()}.`,
    nextStep:
      recommendation === "enable-existing"
        ? "Validate licensing, availability, and process fit in SAP Discovery Center before demoing it to the customer."
        : recommendation === "customize-existing"
          ? "Review the top SAP option first, then define the gaps that need extension or customer-specific workflow logic."
          : "Keep the top SAP references for inspiration, but frame this as a custom build unless a better catalog match appears.",
    topMatches: ranked,
  };
};
