import "express-session";

declare module "express-session" {
  interface SessionData {
    shop: string;
    nonce: string;
  }
}
