import { Router, Request, Response } from "express";
import crypto from "crypto";
import { db, shopifySessionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../../lib/logger";

const router = Router();

const SHOPIFY_API_KEY = process.env.SHOPIFY_API_KEY ?? "";
const SHOPIFY_API_SECRET = process.env.SHOPIFY_API_SECRET ?? "";
const SCOPES = "read_themes,write_themes,read_files,write_files";

function getRedirectUri(req: Request): string {
  const host =
    process.env.REPLIT_DOMAINS?.split(",")[0] ??
    req.get("host") ??
    "localhost";
  return `https://${host}/api/auth/callback`;
}

router.get("/", (req: Request, res: Response) => {
  const shop = req.query.shop as string;
  if (!shop) {
    res.status(400).json({ error: "Missing shop parameter" });
    return;
  }

  const nonce = crypto.randomBytes(16).toString("hex");
  req.session.nonce = nonce;
  req.session.shop = shop;

  const redirectUri = getRedirectUri(req);
  const authUrl =
    `https://${shop}/admin/oauth/authorize` +
    `?client_id=${SHOPIFY_API_KEY}` +
    `&scope=${encodeURIComponent(SCOPES)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${nonce}`;

  res.redirect(authUrl);
});

router.get("/callback", async (req: Request, res: Response) => {
  const { code, hmac, shop, state } = req.query as Record<string, string>;
  const sessionNonce = req.session.nonce;

  if (state !== sessionNonce) {
    res.status(403).json({ error: "Invalid state" });
    return;
  }

  const params = Object.entries(req.query)
    .filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");

  const digest = crypto
    .createHmac("sha256", SHOPIFY_API_SECRET)
    .update(params)
    .digest("hex");

  if (digest !== hmac) {
    res.status(403).json({ error: "HMAC verification failed" });
    return;
  }

  try {
    const redirectUri = getRedirectUri(req);
    const tokenRes = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: SHOPIFY_API_KEY,
        client_secret: SHOPIFY_API_SECRET,
        code,
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      access_token: string;
      scope: string;
    };

    const shopInfoRes = await fetch(
      `https://${shop}/admin/api/2024-01/shop.json`,
      {
        headers: { "X-Shopify-Access-Token": tokenData.access_token },
      },
    );
    const shopInfo = (await shopInfoRes.json()) as {
      shop: { name: string };
    };

    await db
      .insert(shopifySessionsTable)
      .values({
        shop,
        accessToken: tokenData.access_token,
        scope: tokenData.scope,
        shopName: shopInfo.shop?.name ?? shop,
      })
      .onConflictDoUpdate({
        target: shopifySessionsTable.shop,
        set: {
          accessToken: tokenData.access_token,
          scope: tokenData.scope,
          shopName: shopInfo.shop?.name ?? shop,
          updatedAt: new Date(),
        },
      });

    req.session.shop = shop;

    const appHost =
      process.env.REPLIT_DOMAINS?.split(",")[0] ??
      req.get("host") ??
      "localhost";
    res.redirect(`https://${appHost}/`);
  } catch (err) {
    logger.error({ err }, "OAuth callback error");
    res.status(500).json({ error: "OAuth failed" });
  }
});

export default router;
