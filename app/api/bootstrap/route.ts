import { getSessionState } from "@/lib/data";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("sessionId");
  const state = await getSessionState(sessionId ? Number(sessionId) : undefined);
  return Response.json(state);
}
