import { Router } from "express";
import { KinService } from "../services/KinService.js";
import { requireAuth } from "../middleware/auth.js";

export const kinRouter = Router();

kinRouter.use(requireAuth);

kinRouter.get("/", async (req, res, next) => {
  try { res.json(await KinService.listMine(req.auth.walletAddress)); }
  catch (err) { next(err); }
});

kinRouter.post("/", async (req, res, next) => {
  try {
    const row = await KinService.add({
      ownerWallet: req.auth.walletAddress,
      payload: req.body,
    });
    res.status(201).json(row);
  } catch (err) { next(err); }
});

kinRouter.get("/:id", async (req, res, next) => {
  try {
    const row = await KinService.getById({
      ownerWallet: req.auth.walletAddress,
      id: req.params.id,
    });
    res.json(row);
  } catch (err) { next(err); }
});

kinRouter.delete("/:id", async (req, res, next) => {
  try {
    const result = await KinService.remove({
      ownerWallet: req.auth.walletAddress,
      id: req.params.id,
    });
    res.json(result);
  } catch (err) { next(err); }
});
