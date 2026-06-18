import { Router, Request, Response } from "express";
import { db, shopifySessionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../../lib/logger";

export const router = Router();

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

router.get("/status", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    const apiKey = process.env.SHOPIFY_API_KEY ?? "";
    const appHost =
      process.env.REPLIT_DOMAINS?.split(",")[0] ??
      req.get("host") ??
      "localhost";

    if (!shopSession) {
      res.json({
        connected: false,
        shop: null,
        shopName: null,
        requiresAuth: true,
        authUrl: `https://${appHost}/api/auth?shop=YOUR_STORE.myshopify.com`,
      });
      return;
    }

    res.json({
      connected: true,
      shop: shopSession.shop,
      shopName: shopSession.shopName,
      requiresAuth: false,
      authUrl: null,
    });
  } catch (err) {
    logger.error({ err }, "Error getting shopify status");
    res.status(500).json({ error: "Failed to get status" });
  }
});

router.get("/themes", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    if (!shopSession) {
      res.status(401).json({ error: "Not connected to Shopify" });
      return;
    }

    const data = (await shopifyFetch(
      shopSession.shop,
      shopSession.accessToken,
      "/themes.json",
    )) as { themes: Array<{ id: number; name: string; role: string; created_at: string; updated_at: string }> };

    const themes = (data.themes ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      role: t.role,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    }));

    res.json(themes);
  } catch (err) {
    logger.error({ err }, "Error listing themes");
    res.status(500).json({ error: "Failed to list themes" });
  }
});

router.get(
  "/themes/:themeId/files",
  async (req: Request, res: Response) => {
    try {
      const shopSession = await getShopSession(req);
      if (!shopSession) {
        res.status(401).json({ error: "Not connected to Shopify" });
        return;
      }

      const { themeId } = req.params;
      const data = (await shopifyFetch(
        shopSession.shop,
        shopSession.accessToken,
        `/themes/${themeId}/assets.json`,
      )) as { assets: Array<{ key: string; size?: number; updated_at?: string }> };

      const files = (data.assets ?? []).map((f) => ({
        key: f.key,
        size: f.size,
        updatedAt: f.updated_at,
      }));

      res.json(files);
    } catch (err) {
      logger.error({ err }, "Error listing theme files");
      res.status(500).json({ error: "Failed to list theme files" });
    }
  },
);

router.post("/file", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    if (!shopSession) {
      res.status(401).json({ error: "Not connected to Shopify" });
      return;
    }

    const { themeId, key } = req.body as { themeId: string; key: string };
    const data = (await shopifyFetch(
      shopSession.shop,
      shopSession.accessToken,
      `/themes/${themeId}/assets.json?asset[key]=${encodeURIComponent(key)}`,
    )) as { asset: { key: string; value?: string; attachment?: string } };

    res.json({
      key: data.asset.key,
      value: data.asset.value ?? data.asset.attachment ?? "",
    });
  } catch (err) {
    logger.error({ err }, "Error getting theme file");
    res.status(500).json({ error: "Failed to get theme file" });
  }
});

router.put("/file", async (req: Request, res: Response) => {
  try {
    const shopSession = await getShopSession(req);
    if (!shopSession) {
      res.status(401).json({ error: "Not connected to Shopify" });
      return;
    }

    const { themeId, key, value } = req.body as {
      themeId: string;
      key: string;
      value: string;
    };

    const data = (await shopifyFetch(
      shopSession.shop,
      shopSession.accessToken,
      `/themes/${themeId}/assets.json`,
      {
        method: "PUT",
        body: JSON.stringify({ asset: { key, value } }),
      },
    )) as { asset: { key: string; value?: string } };

    res.json({ key: data.asset.key, value: data.asset.value ?? value });
  } catch (err) {
    logger.error({ err }, "Error updating theme file");
    res.status(500).json({ error: "Failed to update theme file" });
  }
});

export default router;
