import { Router, Request, Response } from "express";
import OpenAI from "openai";
import { db, shopifySessionsTable, designChangesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { logger } from "../../lib/logger";

export const router = Router();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

async function getShopSession(req: Request) {
  const shop = req.session.shop as
    | string
    | undefined;
  if (!shop) return null;
  const sessions = await db
    .select()
    .from(shopifySessionsTable)
    .where(eq(shopifySessionsTable.shop, shop))
    .limit(1);
  return sessions[0] ?? null;
}

async function shopifyFetch(
  shop: string,
  token: string,
  path: string,
  options: RequestInit = {},
) {
  const url = `https://${shop}/admin/api/2024-01${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "X-Shopify-Access-Token": token,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Shopify API error ${res.status}: ${text}`);
  }
  return res.json();
}

async function getActiveTheme(shop: string, token: string) {
  const data = (await shopifyFetch(shop, token, "/themes.json")) as {
    themes: Array<{ id: number; name: string; role: string }>;
  };
  return (
    data.themes?.find((t) => t.role === "main") ??
    data.themes?.[0] ??
    null
  );
}

async function getThemeCSS(
  shop: string,
  token: string,
  themeId: number,
): Promise<string> {
  try {
    const assetsData = (await shopifyFetch(
      shop,
      token,
      `/themes/${themeId}/assets.json`,
    )) as { assets: Array<{ key: string }> };

    const cssAssets = assetsData.assets
      ?.filter((a) => a.key.endsWith(".css") || a.key.includes("theme"))
      .slice(0, 3);

    const cssContents: string[] = [];
    for (const asset of cssAssets ?? []) {
      try {
        const fileData = (await shopifyFetch(
          shop,
          token,
          `/themes/${themeId}/assets.json?asset[key]=${encodeURIComponent(asset.key)}`,
        )) as { asset: { key: string; value?: string } };
        if (fileData.asset?.value) {
          cssContents.push(`/* ${asset.key} */\n${fileData.asset.value.slice(0, 2000)}`);
        }
      } catch (_) {
        // skip unreadable assets
      }
    }

    return cssContents.join("\n\n").slice(0, 8000);
  } catch (err) {
    logger.error({ err }, "Error fetching theme CSS");
    return "";
  }
}

router.post("/analyze", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    const { themeId, screenshotUrl } = req.body as {
      themeId?: string;
      screenshotUrl?: string;
    };

    let themeContext = "No theme connected.";
    let shopContext = "";

    if (shopSession) {
      const activeTheme = themeId
        ? { id: parseInt(themeId), name: "Selected Theme" }
        : await getActiveTheme(shopSession.shop, shopSession.accessToken);

      if (activeTheme) {
        const css = await getThemeCSS(
          shopSession.shop,
          shopSession.accessToken,
          activeTheme.id,
        );
        themeContext = `Store: ${shopSession.shop}\nTheme: ${activeTheme.name}\n\nCSS Sample:\n${css}`;
        shopContext = `Shop: ${shopSession.shopName ?? shopSession.shop}`;
      }
    }

    const messages: OpenAI.ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: `You are a world-class ecommerce UI/UX designer and conversion rate optimization expert. 
Analyze the Shopify store design and provide specific, actionable improvement suggestions.
Return your response as a JSON object with this exact structure:
{
  "summary": "brief overall assessment",
  "overallScore": <number 1-100>,
  "suggestions": [
    {
      "category": "<one of: Typography, Color, Layout, Navigation, CTA, Images, Mobile, Performance, Trust>",
      "title": "short title",
      "description": "specific actionable advice",
      "priority": "<high|medium|low>",
      "fileKey": "<theme file key if applicable, or null>",
      "suggestedChange": "<CSS or Liquid snippet if applicable, or null>"
    }
  ]
}
Provide 5-8 suggestions. Be specific and reference actual CSS properties or Shopify Liquid patterns.`,
      },
      {
        role: "user",
        content: screenshotUrl
          ? [
              {
                type: "text" as const,
                text: `Analyze this Shopify store design.\n${shopContext}\n${themeContext}`,
              },
              {
                type: "image_url" as const,
                image_url: { url: screenshotUrl },
              },
            ]
          : `Analyze this Shopify store design based on the theme code.\n${themeContext}`,
      },
    ];

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages,
      response_format: { type: "json_object" },
      max_tokens: 2000,
    });

    const content = completion.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(content) as {
      summary: string;
      overallScore: number;
      suggestions: Array<{
        category: string;
        title: string;
        description: string;
        priority: string;
        fileKey: string | null;
        suggestedChange: string | null;
      }>;
    };

    if (shopSession) {
      await db.insert(designChangesTable).values({
        shop: shopSession.shop,
        prompt: "Design analysis",
        response: parsed.summary,
        changesApplied: 0,
        type: "analyze",
      });
    }

    res.json({
      summary: parsed.summary ?? "Analysis complete.",
      overallScore: parsed.overallScore ?? 70,
      suggestions: parsed.suggestions ?? [],
    });
  } catch (err) {
    logger.error({ err }, "Error analyzing design");
    res.status(500).json({ error: "Failed to analyze design" });
  }
});

router.post("/chat", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    const { themeId, prompt, history = [] } = req.body as {
      themeId?: string;
      prompt: string;
      history?: Array<{ role: string; content: string }>;
    };

    let activeThemeId = themeId ? parseInt(themeId) : null;
    let themeContext = "";
    let appliedChanges: Array<{
      fileKey: string;
      description: string;
      applied: boolean;
    }> = [];

    if (shopSession) {
      if (!activeThemeId) {
        const activeTheme = await getActiveTheme(
          shopSession.shop,
          shopSession.accessToken,
        );
        activeThemeId = activeTheme?.id ?? null;
      }

      if (activeThemeId) {
        const css = await getThemeCSS(
          shopSession.shop,
          shopSession.accessToken,
          activeThemeId,
        );
        themeContext = `Current theme CSS (excerpt):\n${css}`;
      }
    }

    const systemPrompt = `You are an expert Shopify theme developer and designer. 
The user wants to make design changes to their Shopify store.
${themeContext}

When the user asks for a design change:
1. Explain what you'll do
2. If you can provide CSS/Liquid code, provide it as a JSON object in your response
3. Format your response as JSON:
{
  "message": "explanation of what was done",
  "changesApplied": [
    {
      "fileKey": "assets/theme.css",
      "description": "what changed",
      "applied": true,
      "code": "/* CSS to add or replace */"
    }
  ],
  "requiresManualAction": false,
  "manualInstructions": null
}

If you cannot automatically apply the change (e.g., it requires Shopify theme customizer settings), set requiresManualAction to true and provide manual instructions.
Keep CSS changes focused and minimal. Always wrap CSS in comments explaining the change.`;

    const messages: OpenAI.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...history.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: prompt },
    ];

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages,
      response_format: { type: "json_object" },
      max_tokens: 2000,
    });

    const content = completion.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(content) as {
      message: string;
      changesApplied: Array<{
        fileKey: string;
        description: string;
        applied: boolean;
        code?: string;
      }>;
      requiresManualAction: boolean;
      manualInstructions: string | null;
    };

    if (shopSession && activeThemeId && parsed.changesApplied?.length > 0) {
      for (const change of parsed.changesApplied) {
        if (change.code && change.fileKey) {
          try {
            const existingData = (await shopifyFetch(
              shopSession.shop,
              shopSession.accessToken,
              `/themes/${activeThemeId}/assets.json?asset[key]=${encodeURIComponent(change.fileKey)}`,
            )) as { asset: { key: string; value?: string } };

            const existingValue = existingData.asset?.value ?? "";
            const newValue = existingValue + "\n\n" + change.code;

            await shopifyFetch(
              shopSession.shop,
              shopSession.accessToken,
              `/themes/${activeThemeId}/assets.json`,
              {
                method: "PUT",
                body: JSON.stringify({
                  asset: { key: change.fileKey, value: newValue },
                }),
              },
            );

            appliedChanges.push({
              fileKey: change.fileKey,
              description: change.description,
              applied: true,
            });
          } catch (err) {
            logger.error({ err, fileKey: change.fileKey }, "Failed to apply change");
            appliedChanges.push({
              fileKey: change.fileKey,
              description: change.description,
              applied: false,
            });
          }
        } else {
          appliedChanges.push({
            fileKey: change.fileKey ?? "unknown",
            description: change.description,
            applied: false,
          });
        }
      }
    } else {
      appliedChanges = (parsed.changesApplied ?? []).map((c) => ({
        fileKey: c.fileKey ?? "unknown",
        description: c.description,
        applied: false,
      }));
    }

    if (shopSession) {
      await db.insert(designChangesTable).values({
        shop: shopSession.shop,
        prompt,
        response: parsed.message,
        changesApplied: appliedChanges.filter((c) => c.applied).length,
        type: "chat",
      });
    }

    res.json({
      message: parsed.message,
      changesApplied: appliedChanges,
      requiresManualAction: parsed.requiresManualAction ?? false,
      manualInstructions: parsed.manualInstructions ?? null,
    });
  } catch (err) {
    logger.error({ err }, "Error in design chat");
    res.status(500).json({ error: "Failed to process design request" });
  }
});

router.post("/clone", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    const { themeId, imageBase64, imageUrl, targetSection } = req.body as {
      themeId?: string;
      imageBase64: string;
      imageUrl?: string;
      targetSection?: string;
    };

    let activeThemeId = themeId ? parseInt(themeId) : null;

    if (shopSession && !activeThemeId) {
      const activeTheme = await getActiveTheme(
        shopSession.shop,
        shopSession.accessToken,
      );
      activeThemeId = activeTheme?.id ?? null;
    }

    const imageContent = imageUrl
      ? { type: "image_url" as const, image_url: { url: imageUrl } }
      : {
          type: "image_url" as const,
          image_url: {
            url: `data:image/jpeg;base64,${imageBase64}`,
          },
        };

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are an expert Shopify theme developer. Analyze the provided screenshot of a website design and generate Shopify-compatible CSS and Liquid code to replicate that design style.

Return a JSON response:
{
  "analysis": "description of the design you analyzed and what you're replicating",
  "cssGenerated": "/* Complete CSS to replicate the design */",
  "changesApplied": [
    {
      "fileKey": "assets/custom-clone.css",
      "description": "what this CSS does",
      "applied": true
    }
  ]
}

Focus on: color palette, typography, spacing, layout patterns, button styles, header design, and overall visual feel.
Generate clean, well-commented CSS that a Shopify merchant can apply to their theme.
${targetSection ? `Focus specifically on replicating the: ${targetSection}` : "Replicate the overall page design style."}`,
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Analyze this website design and generate CSS to replicate it for my Shopify store.",
            },
            imageContent,
          ],
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 3000,
    });

    const content = completion.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(content) as {
      analysis: string;
      cssGenerated: string | null;
      changesApplied: Array<{
        fileKey: string;
        description: string;
        applied: boolean;
      }>;
    };

    let appliedChanges = parsed.changesApplied ?? [];

    if (shopSession && activeThemeId && parsed.cssGenerated) {
      try {
        await shopifyFetch(
          shopSession.shop,
          shopSession.accessToken,
          `/themes/${activeThemeId}/assets.json`,
          {
            method: "PUT",
            body: JSON.stringify({
              asset: {
                key: "assets/design-agent-clone.css",
                value: parsed.cssGenerated,
              },
            }),
          },
        );

        appliedChanges = [
          {
            fileKey: "assets/design-agent-clone.css",
            description: "Cloned design CSS file created",
            applied: true,
          },
        ];
      } catch (err) {
        logger.error({ err }, "Failed to apply cloned CSS to theme");
        appliedChanges = [
          {
            fileKey: "assets/design-agent-clone.css",
            description: "CSS generated but could not be applied automatically",
            applied: false,
          },
        ];
      }
    }

    if (shopSession) {
      await db.insert(designChangesTable).values({
        shop: shopSession.shop,
        prompt: `Clone design from uploaded image${targetSection ? ` (${targetSection})` : ""}`,
        response: parsed.analysis,
        changesApplied: appliedChanges.filter((c) => c.applied).length,
        type: "clone",
      });
    }

    res.json({
      analysis: parsed.analysis,
      changesApplied: appliedChanges,
      cssGenerated: parsed.cssGenerated ?? null,
    });
  } catch (err) {
    logger.error({ err }, "Error cloning design");
    res.status(500).json({ error: "Failed to clone design" });
  }
});

router.get("/history", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    if (!shopSession) {
      res.json([]);
      return;
    }

    const history = await db
      .select()
      .from(designChangesTable)
      .where(eq(designChangesTable.shop, shopSession.shop))
      .orderBy(desc(designChangesTable.createdAt))
      .limit(50);

    res.json(
      history.map((h) => ({
        id: h.id,
        shop: h.shop,
        prompt: h.prompt,
        response: h.response,
        changesApplied: h.changesApplied,
        createdAt: h.createdAt.toISOString(),
        type: h.type,
      })),
    );
  } catch (err) {
    logger.error({ err }, "Error getting history");
    res.status(500).json({ error: "Failed to get history" });
  }
});

export default router;
