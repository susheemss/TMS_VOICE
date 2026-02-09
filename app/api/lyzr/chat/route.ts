import { NextResponse } from "next/server";

export const runtime = "nodejs";

type LyzrResponse = {
  message?: string;
  response?: string;
  data?: { response?: string };
};

export async function POST(request: Request) {
  const apiKey = process.env.LYZR_API_KEY ?? "";
  const agentId = process.env.LYZR_AGENT_ID ?? "";
  const userId = process.env.LYZR_USER_ID ?? "";
  if (!apiKey || !agentId || !userId) {
    return NextResponse.json(
      { error: "LYZR credentials are not configured." },
      { status: 500 }
    );
  }

  const body = await request.json();
  const messages = (body.messages as Array<{ role: string; content: string }>) ?? [];
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const message = lastUser?.content ?? "";
  const sessionId = body.sessionId ?? `${agentId}-${userId.replace(/[^a-zA-Z0-9]/g, "")}`;

  const payload = {
    user_id: userId,
    agent_id: agentId,
    session_id: sessionId,
    message
  };

  const response = await fetch("https://agent-prod.studio.lyzr.ai/v3/inference/chat/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey
    },
    body: JSON.stringify(payload)
  });

  const raw = await response.text();
  if (!response.ok) {
    return NextResponse.json({ error: `Lyzr error: ${raw}` }, { status: 500 });
  }

  let parsed: LyzrResponse | null = null;
  try {
    parsed = JSON.parse(raw) as LyzrResponse;
  } catch {
    parsed = null;
  }

  const reply =
    parsed?.response ??
    parsed?.message ??
    parsed?.data?.response ??
    raw;

  return NextResponse.json({ reply });
}
