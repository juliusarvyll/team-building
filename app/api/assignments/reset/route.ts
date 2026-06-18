import { apiError, readJson } from "@/lib/api";
import { getSessionId, getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const sessionId = await getSessionId(body.sessionId);

    await prisma.$transaction([
      prisma.participant.updateMany({
        where: { sessionId },
        data: { assigned: false, teamId: null },
      }),
      prisma.assignmentHistory.deleteMany({ where: { sessionId } }),
    ]);

    return Response.json(await getSessionState(sessionId));
  } catch (error) {
    return apiError(error);
  }
}
