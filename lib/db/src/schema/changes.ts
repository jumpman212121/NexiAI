import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";

export const designChangesTable = pgTable("design_changes", {
  id: serial("id").primaryKey(),
  shop: text("shop").notNull(),
  prompt: text("prompt").notNull(),
  response: text("response").notNull(),
  changesApplied: integer("changes_applied").notNull().default(0),
  type: text("type").notNull().default("chat"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DesignChange = typeof designChangesTable.$inferSelect;
export type InsertDesignChange = typeof designChangesTable.$inferInsert;
