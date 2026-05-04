export type UseCaseInput = {
  processToImprove: string;
  improvementReason: string;
  affectedRoles: string;
  howToImprove: string;
  focusArea: string;
  freeformBrief: string;
};

export type CatalogEntry = {
  id: string;
  title: string;
  category: string;
  summary: string;
  businessValue: string;
  source?: string;
};

export type MatchResult = {
  id: string;
  title: string;
  category: string;
  summary: string;
  businessValue: string;
  score: number;
  reasoning: string;
};

export type MatchResponse = {
  engine: string;
  recommendation: "enable-existing" | "customize-existing" | "build-custom";
  confidence: number;
  shortAnswer: string;
  avatarReply: string;
  nextStep: string;
  topMatches: MatchResult[];
};
