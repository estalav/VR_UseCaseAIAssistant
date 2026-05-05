import { NextResponse } from "next/server";

import { extractFirstJsonObject, getOpenAIClient } from "@/lib/openai";
import { parseFreeTextWithSap, parseImageWithSap } from "@/lib/sap-solution-advisor";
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
  const { imageDataUrl } = (await request.json()) as { imageDataUrl?: string };

  if (!imageDataUrl) {
    return NextResponse.json({ error: "Missing imageDataUrl." }, { status: 400 });
  }

  if (client == null) {
    try {
      const [header, encoded] = imageDataUrl.split(",", 2);
      const mimeMatch = header.match(/data:(.*?);base64/);
      const mimeType = mimeMatch?.[1] ?? "image/jpeg";
      const imageBuffer = Buffer.from(encoded, "base64");
      const imageBlob = new Blob([imageBuffer], { type: mimeType });
      const sapImage = await parseImageWithSap(imageBlob, "use-case-image");
      const sapFields = await parseFreeTextWithSap(sapImage.text ?? "");

      return NextResponse.json({
        useCase: {
          ...emptyUseCase,
          processToImprove: sapFields.extractedFields?.process ?? "",
          improvementReason: sapFields.extractedFields?.improvement ?? "",
          affectedRoles: sapFields.extractedFields?.affected ?? "",
          howToImprove: sapFields.extractedFields?.howToImprove ?? "",
          focusArea: sapFields.extractedFields?.focusArea ?? "",
          freeformBrief: sapImage.text ?? "",
        } satisfies UseCaseInput,
      });
    } catch {
      return NextResponse.json(
        {
          error:
            "Image extraction could not be completed with SAP parsing fallback. Add OPENAI_API_KEY or retry with a clearer image.",
        },
        { status: 400 },
      );
    }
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
