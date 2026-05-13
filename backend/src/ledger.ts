import { randomUUID } from "node:crypto";
import { getLedgerApiToken } from "./auth";

const LEDGER_API_URL =
  process.env.LEDGER_API_URL ?? "http://participant.validator.svc.cluster.local:7575";
const USER_ID = process.env.APPLICATION_ID ?? "canton-ping";

// Canton 3.x templateId reference form: "#<package-name>:<Module>:<Template>".
// The "#" prefix tells the participant to resolve the package by name from its vetted DARs.
const PING_TEMPLATE_ID = "#canton-ping:Ping:Ping";

export type PingPayload = {
  initiator: string;
  responder: string;
  count: number;
};

export type ActivePing = {
  contractId: string;
  payload: PingPayload;
};

let cachedOperatorParty: string | null = null;

async function ledgerFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getLedgerApiToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(`${LEDGER_API_URL}${path}`, { ...init, headers });
}

async function expectOk(response: Response, context: string): Promise<unknown> {
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${context} failed: ${response.status} ${body}`);
  }
  return response.json();
}

export async function getOperatorParty(): Promise<string> {
  if (cachedOperatorParty) return cachedOperatorParty;

  const response = await ledgerFetch("/v2/parties", { method: "GET" });
  const data = (await expectOk(response, "GET /v2/parties")) as {
    partyDetails?: Array<{ party: string; isLocal?: boolean }>;
  };

  const parties = data.partyDetails ?? [];
  const local = parties.find((p) => p.isLocal !== false) ?? parties[0];
  if (!local) {
    throw new Error("No parties allocated on this participant");
  }

  cachedOperatorParty = local.party;
  return local.party;
}

async function getLedgerEndOffset(): Promise<number> {
  const response = await ledgerFetch("/v2/state/ledger-end", { method: "GET" });
  const data = (await expectOk(response, "GET /v2/state/ledger-end")) as { offset?: number };
  return data.offset ?? 0;
}

function buildJsCommands(actor: string, command: unknown) {
  return {
    commands: [command],
    userId: USER_ID,
    commandId: randomUUID(),
    actAs: [actor],
    readAs: [actor],
  };
}

async function submitAndWait(
  actor: string,
  command: unknown,
): Promise<{ updateId: string; completionOffset: number }> {
  const response = await ledgerFetch("/v2/commands/submit-and-wait", {
    method: "POST",
    body: JSON.stringify(buildJsCommands(actor, command)),
  });
  return (await expectOk(response, "submit-and-wait")) as {
    updateId: string;
    completionOffset: number;
  };
}

export async function createPing(actor: string, responder: string, count = 0): Promise<{ updateId: string }> {
  const command = {
    CreateCommand: {
      templateId: PING_TEMPLATE_ID,
      createArguments: {
        initiator: actor,
        responder,
        count,
      },
    },
  };
  const { updateId } = await submitAndWait(actor, command);
  return { updateId };
}

export async function exercisePong(actor: string, contractId: string): Promise<{ updateId: string }> {
  const command = {
    ExerciseCommand: {
      templateId: PING_TEMPLATE_ID,
      contractId,
      choice: "Pong",
      choiceArgument: {},
    },
  };
  const { updateId } = await submitAndWait(actor, command);
  return { updateId };
}

export async function listActivePings(actor: string): Promise<ActivePing[]> {
  const activeAtOffset = await getLedgerEndOffset();
  const body = {
    eventFormat: {
      filtersByParty: {
        [actor]: {
          cumulative: [
            {
              identifierFilter: {
                TemplateFilter: {
                  value: {
                    templateId: PING_TEMPLATE_ID,
                    includeCreatedEventBlob: false,
                  },
                },
              },
            },
          ],
        },
      },
      verbose: false,
    },
    verbose: false,
    activeAtOffset,
  };

  const response = await ledgerFetch("/v2/state/active-contracts", {
    method: "POST",
    body: JSON.stringify(body),
  });

  type CreatedEvent = { contractId: string; createArgument: PingPayload };
  const data = (await expectOk(response, "active-contracts")) as Array<{
    contractEntry?: { JsActiveContract?: { createdEvent?: CreatedEvent } };
  }>;

  return data
    .map((entry) => entry.contractEntry?.JsActiveContract?.createdEvent)
    .filter((e): e is CreatedEvent => Boolean(e))
    .map((e) => ({ contractId: e.contractId, payload: e.createArgument }));
}
