import { Router } from "express";
import { authRouter } from "./auth.js";
import { profileRouter } from "./profile.js";
import { verificationRouter } from "./verification.js";
import { titlesRouter } from "./titles.js";
import { transfersRouter } from "./transfers.js";
import { subdivisionsRouter } from "./subdivisions.js";
import { searchRouter } from "./search.js";
import { statsRouter } from "./stats.js";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/profile", profileRouter);
apiRouter.use("/verify", verificationRouter);
apiRouter.use("/titles", titlesRouter);
apiRouter.use("/transfers", transfersRouter);
apiRouter.use("/subdivisions", subdivisionsRouter);
apiRouter.use("/search", searchRouter);
apiRouter.use("/stats", statsRouter);
