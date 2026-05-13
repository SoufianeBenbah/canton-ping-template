import express, { type Request, type Response, type NextFunction } from "express";
import { createPing, exercisePong, getOperatorParty, listActivePings } from "./ledger";

const PORT = Number(process.env.PORT ?? 8080);

const app = express();
app.use(express.json());

app.get("/healthz", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/pings", async (_req, res, next) => {
  try {
    const actor = await getOperatorParty();
    const pings = await listActivePings(actor);
    res.json(pings);
  } catch (err) {
    next(err);
  }
});

app.post("/api/pings", async (req, res, next) => {
  try {
    const actor = await getOperatorParty();
    const responder = typeof req.body?.responder === "string" ? req.body.responder : actor;
    const { updateId } = await createPing(actor, responder);
    res.status(202).json({ updateId, initiator: actor, responder });
  } catch (err) {
    next(err);
  }
});

app.post("/api/pings/:contractId/pong", async (req, res, next) => {
  try {
    const actor = await getOperatorParty();
    const { updateId } = await exercisePong(actor, req.params.contractId);
    res.json({ updateId });
  } catch (err) {
    next(err);
  }
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[error]", err.message);
  res.status(500).json({ error: err.message });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`canton-ping-backend listening on :${PORT}`);
});
