import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { connectDb } from "./config/db.js";
import "./models/index.js"; // load associations
import { apiRouter } from "./routes/index.js";

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));
// Required for SMS gateway providers that POST inbound webhooks as
// application/x-www-form-urlencoded (e.g. Africa's Talking).
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(morgan("dev"));

app.get("/health", (_req, res) => res.json({ status: "ok", service: "blms-backend" }));
app.use("/api", apiRouter);

// JSON error handler — keep the shape consistent for the FE.
app.use((err, _req, res, _next) => {
  // Map multer upload failures to nice 4xx responses.
  if (err && err.name === "MulterError") {
    const map = {
      LIMIT_FILE_SIZE: { status: 413, msg: "File is too large (max 10 MB)" },
      LIMIT_UNEXPECTED_FILE: { status: 400, msg: "Unexpected file field" },
      LIMIT_FILE_COUNT: { status: 400, msg: "Too many files" },
    };
    const m = map[err.code] ?? { status: 400, msg: err.message };
    return res.status(m.status).json({ error: m.msg, code: err.code });
  }

  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message ?? "Internal error" });
});

async function start() {
  try {
    await connectDb();
    console.log("Database connected");
  } catch (err) {
    console.warn("Database not reachable — starting anyway. Configure backend/.env. Reason:", err.message);
  }
  app.listen(env.port, () => {
    console.log(`BLMS backend listening on :${env.port}`);
  });
}

start();
