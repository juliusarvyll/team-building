import { apiError, readJson } from "@/lib/api";
import { getSessionId, getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const sessionId = await getSessionId(body.sessionId);

    await prisma.$transaction(async (tx) => {
      const teams = await tx.team.findMany({
        where: { sessionId },
        include: { _count: { select: { participants: true } } },
        orderBy: { createdAt: "asc" },
      });
      const participants = shuffle(
        await tx.participant.findMany({ where: { sessionId, assigned: false } }),
      );

      for (const participant of participants) {
        const openTeams = teams.filter(
          (team) => team._count.participants < team.maxMembers,
        );
        if (!openTeams.length) break;

        openTeams.sort((a, b) => a._count.participants - b._count.participants);
        const team = openTeams[0];
        team._count.participants += 1;

        await tx.participant.update({
          where: { id: participant.id },
          data: { assigned: true, teamId: team.id },
        });
        await tx.assignmentHistory.create({
          data: {
            participantId: participant.id,
            teamId: team.id,
            sessionId,
            action: "ASSIGNED",
          },
        });
      }
    });

    return Response.json(await getSessionState(sessionId));
  } catch (error) {
    return apiError(error);
  }
}
