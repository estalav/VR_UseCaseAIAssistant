import { demoCatalog } from "@/lib/demo-catalog";
import type { CatalogEntry, MatchResponse, MatchResult, UseCaseInput } from "@/lib/types";

type SapBestMatchRequest = {
  fields: {
    focusArea: string;
    process: string;
    affected: string;
    improvement: string;
    howToImprove: string;
  };
  limit: number;
  threshold: number;
  useAI: boolean;
};

type SapBestMatch = {
  useCaseId?: string;
  useCaseName?: string;
  mappedSolution?: string;
  challenge?: string;
  keyBenefits?: string;
  SimilarityScore?: number;
  explanation?: string | null;
  matchedSolutions?: string;
  fieldSimilarities?: Record<string, { score?: number }>;
  holisticResult?: {
    similarityScore?: number;
    explanation?: string | null;
  };
};

type SapBestMatchResponse = {
  matchingMode: string;
  count: number;
  matches: SapBestMatch[];
};

type SapParseFreeTextResponse = {
  success: boolean;
  extractedFields?: {
    focusArea?: string;
    process?: string;
    affected?: string;
    improvement?: string;
    howToImprove?: string;
  };
  confidence?: {
    overall?: number;
  };
  notes?: string;
};

const DEFAULT_BASE_URL =
  process.env.SAP_SOLUTION_ADVISOR_BASE_URL ??
  "https://sap-solution-advisor-webapp.cfapps.us10.hana.ondemand.com/api";

const DEFAULT_MATCHING_MODE = process.env.SAP_SOLUTION_ADVISOR_MATCHING_MODE ?? "holistic";

const recommendationFromScore = (score: number): MatchResponse["recommendation"] => {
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
      return "enable an existing SAP AI solution";
    case "customize-existing":
      return "customize an existing SAP AI solution";
    default:
      return "build a custom solution";
  }
};

const scoreToPercent = (value?: number) => {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value * 100)));
};

const parseMatchedSolution = (raw: string | undefined) => {
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as {
      name?: string;
      shortDescription?: string;
      description?: string;
      keyBenefits?: string;
    };
  } catch {
    return null;
  }
};

const buildSapRequest = (useCase: UseCaseInput): SapBestMatchRequest => ({
  fields: {
    focusArea: useCase.focusArea,
    process: useCase.processToImprove,
    affected: useCase.affectedRoles,
    improvement: useCase.improvementReason,
    howToImprove: useCase.howToImprove,
  },
  limit: 5,
  threshold: 0.2,
  useAI: true,
});

export const usesDemoCatalog = (catalog?: CatalogEntry[]) => {
  if (!catalog || catalog.length !== demoCatalog.length) {
    return false;
  }

  const currentIds = catalog.map((entry) => entry.id).sort().join("|");
  const demoIds = demoCatalog.map((entry) => entry.id).sort().join("|");

  return currentIds === demoIds;
};

export const parseFreeTextWithSap = async (text: string) => {
  const response = await fetch(`${DEFAULT_BASE_URL}/parse-free-text`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      useAIParsing: true,
    }),
  });

  if (!response.ok) {
    throw new Error(`SAP parse-free-text failed with status ${response.status}.`);
  }

  return (await response.json()) as SapParseFreeTextResponse;
};

export const parseImageWithSap = async (imageBlob: Blob, filename: string) => {
  const formData = new FormData();
  formData.append("image", imageBlob, filename);

  const response = await fetch(`${DEFAULT_BASE_URL}/parse-image`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`SAP parse-image failed with status ${response.status}.`);
  }

  return (await response.json()) as {
    success: boolean;
    text?: string;
    confidence?: number;
  };
};

export const matchWithSapSolutionAdvisor = async (useCase: UseCaseInput): Promise<MatchResponse> => {
  const response = await fetch(
    `${DEFAULT_BASE_URL}/best-matches?matchingMode=${encodeURIComponent(DEFAULT_MATCHING_MODE)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildSapRequest(useCase)),
    },
  );

  if (!response.ok) {
    throw new Error(`SAP best-matches failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as SapBestMatchResponse;
  const topMatches: MatchResult[] = (payload.matches ?? []).slice(0, 5).map((match, index) => {
    const solution = parseMatchedSolution(match.matchedSolutions);
    const score = scoreToPercent(match.SimilarityScore ?? match.holisticResult?.similarityScore);
    const title =
      solution?.name ||
      match.mappedSolution ||
      match.useCaseName ||
      `SAP candidate ${index + 1}`;

    return {
      id: match.useCaseId ?? `${title}-${index}`,
      title,
      category: match.useCaseName || "SAP Solution Advisor",
      summary: solution?.shortDescription || match.challenge || "SAP matching candidate",
      businessValue: solution?.description || match.keyBenefits || "See SAP Solution Advisor result details.",
      score,
      reasoning:
        match.explanation ||
        match.holisticResult?.explanation ||
        "Returned by SAP Solution Advisor best-matches API.",
    };
  });

  const bestScore = topMatches[0]?.score ?? 0;
  const recommendation = recommendationFromScore(bestScore);
  const bestTitle = topMatches[0]?.title;

  return {
    engine: `sap-solution-advisor-api (${payload.matchingMode})`,
    recommendation,
    confidence: bestScore,
    shortAnswer:
      topMatches.length > 0
        ? `SAP Solution Advisor found ${topMatches.length} candidate matches. Best recommendation: ${recommendationLabel(recommendation)}.`
        : "SAP Solution Advisor did not return a strong match for this use case.",
    avatarReply:
      topMatches.length > 0 && bestTitle
        ? `SAP Solution Advisor suggests ${bestTitle} as the closest match at ${bestScore} percent confidence. My recommendation is to ${recommendationLabel(recommendation)}.`
        : "SAP Solution Advisor did not find a meaningful match, so this looks closer to a custom build or a more specialized extension.",
    nextStep:
      topMatches.length > 0
        ? "Review the top SAP matches with the customer and validate whether the process fit is strong enough to enable directly or whether extension work is still needed."
        : "Document the gap and compare it against custom build options, because SAP Solution Advisor did not return a convincing candidate.",
    topMatches,
  };
};
