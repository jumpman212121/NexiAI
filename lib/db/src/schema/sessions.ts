import { pgTable, text, timestamp, json } from "drizzle-orm/pg-core";

export const shopifySessionsTable = pgTable("shopify_sessions", {
  shop: text("shop").primaryKey(),
  accessToken: text("access_token").notNull(),
  shopName: text("shop_name"),
  scope: text("scope"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type ShopifySession = typeof shopifySessionsTable.$inferSelect;
export type InsertShopifySession = typeof shopifySessionsTable.$inferInsert;
