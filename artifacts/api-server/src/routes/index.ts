import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./shopify/auth";
import shopifyRouter from "./shopify/index";
import aiRouter from "./ai/index";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/shopify", shopifyRouter);
router.use("/ai", aiRouter);

export default router;
