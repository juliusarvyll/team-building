import { apiError, readJson } from "@/lib/api";
import { getSessionId, getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const sessionId = await getSessionId(body.sessionId);

    await prisma.$transaction(async (tx) => {
      const last = await tx.assignmentHistory.findFirst({
        where: { sessionId, action: "ASSIGNED" },
        orderBy: { createdAt: "desc" },
      });
      if (!last) throw new Error("Nothing to undo");

      await tx.participant.update({
        where: { id: last.participantId },
        data: { assigned: false, teamId: null },
      });
      await tx.assignmentHistory.create({
        data: {
          participantId: last.participantId,
          teamId: last.teamId,
          sessionId,
          action: "UNDO",
        },
      });
      await tx.assignmentHistory.delete({ where: { id: last.id } });
    });

    return Response.json(await getSessionState(sessionId));
  } catch (error) {
    return apiError(error);
  }
}
