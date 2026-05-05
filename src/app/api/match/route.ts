import { NextResponse } from "next/server";

import { demoCatalog } from "@/lib/demo-catalog";
import { runHeuristicMatch } from "@/lib/matcher";
import { extractFirstJsonObject, getOpenAIClient } from "@/lib/openai";
import { matchWithSapSolutionAdvisor, usesDemoCatalog } from "@/lib/sap-solution-advisor";
import type { CatalogEntry, MatchResponse, UseCaseInput } from "@/lib/types";

type MatchRequest = {
  useCase: UseCaseInput;
  catalog?: CatalogEntry[];
};

const sanitizeCatalog = (catalog?: CatalogEntry[]) =>
  (catalog ?? demoCatalog)
    .filter((entry) => entry.title && entry.summary)
    .slice(0, 60);

export async function POST(request: Request) {
  const { useCase, catalog } = (await request.json()) as MatchRequest;

  const safeCatalog = sanitizeCatalog(catalog);
  const canUseSapApi = usesDemoCatalog(safeCatalog);
  const hasSubstance = Object.values(useCase ?? {}).some((value) => value.trim().length > 0);

  if (!hasSubstance) {
    return NextResponse.json({ error: "Please provide a business use case first." }, { status: 400 });
  }

  if (canUseSapApi) {
    try {
      return NextResponse.json(await matchWithSapSolutionAdvisor(useCase));
    } catch {
      // Fall through to local matching if SAP is unavailable.
    }
  }

  const client = getOpenAIClient();

  if (client == null) {
    return NextResponse.json(runHeuristicMatch(useCase, safeCatalog));
  }

  const response = await client.responses.create({
    model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
    input: [
      {
        role: "system",
        content: `You are an SAP AI solution matching assistant.

Your task is to compare a business use case against candidate SAP AI solutions from SAP Discovery Center and produce a practical recommendation.

Return only JSON with these keys:
- engine
- recommendation
- confidence
- shortAnswer
- avatarReply
- nextStep
- topMatches

Rules:
- recommendation must be one of enable-existing, customize-existing, build-custom
- confidence must be an integer from 0 to 100
- topMatches must be an array of up to 5 objects
- each topMatches object must include id, title, category, summary, businessValue, score, reasoning
- be conservative: only recommend enable-existing when the fit is genuinely strong
- avatarReply should sound natural when spoken aloud in a demo
- if the catalog entries are too weak, say so in nextStep`,
      },
      {
        role: "user",
        content: `Business use case:
${JSON.stringify(useCase, null, 2)}

Candidate SAP AI solutions:
${JSON.stringify(safeCatalog, null, 2)}`,
      },
    ],
  });

  const parsed = extractFirstJsonObject(response.output_text ?? "") as MatchResponse;

  return NextResponse.json(parsed);
}
