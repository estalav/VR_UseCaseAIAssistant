import { NextResponse } from "next/server";

import { extractFirstJsonObject, getOpenAIClient } from "@/lib/openai";
import type { UseCaseInput } from "@/lib/types";

const emptyUseCase: UseCaseInput = {
  processToImprove: "",
  improvementReason: "",
  affectedRoles: "",
  howToImprove: "",
  focusArea: "",
  freeformBrief: "",
};

export async function POST(request: Request) {
  const client = getOpenAIClient();

  if (client == null) {
    return NextResponse.json(
      {
        error:
          "Image extraction requires OPENAI_API_KEY. Add it locally or in Vercel to enable screenshot parsing.",
      },
      { status: 400 },
    );
  }

  const { imageDataUrl } = (await request.json()) as { imageDataUrl?: string };

  if (!imageDataUrl) {
    return NextResponse.json({ error: "Missing imageDataUrl." }, { status: 400 });
  }

  const response = await client.responses.create({
    model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
    input: [
      {
        role: "system",
        content:
          "You extract enterprise business-use-case templates into JSON. Return only JSON. If a field is missing, use an empty string.",
      },
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text:
              'Read this business use case image and return JSON with the keys processToImprove, improvementReason, affectedRoles, howToImprove, focusArea, freeformBrief. freeformBrief should be a concise one-paragraph summary.',
          },
          {
            type: "input_image",
            image_url: imageDataUrl,
            detail: "high",
          },
        ],
      },
    ],
  });

  const parsed = extractFirstJsonObject(response.output_text ?? "");

  return NextResponse.json({
    useCase: {
      ...emptyUseCase,
      ...parsed,
    } satisfies UseCaseInput,
  });
}
