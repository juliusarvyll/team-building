import { apiError, readJson } from "@/lib/api";
import { getSessionId, getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { assignmentSchema } from "@/lib/schemas";

export async function POST(request: Request) {
  try {
    const input = assignmentSchema.parse(await readJson(request));
    const sessionId = await getSessionId(input.sessionId);

    const selected = await prisma.$transaction(async (tx) => {
      const team = await tx.team.findUnique({
        where: { id: input.teamId },
        include: { _count: { select: { participants: true } } },
      });
      if (!team || team.sessionId !== sessionId) throw new Error("Not found: team");
      if (team._count.participants >= team.maxMembers) {
        throw new Error("This team has reached maximum capacity");
      }

      const available = await tx.participant.findMany({
        where: { sessionId, assigned: false },
      });
      if (!available.length) throw new Error("No unassigned participants remain");

      const slotsAvailable = team.maxMembers - team._count.participants;
      const toAssign = Math.min(slotsAvailable, available.length);
      const selectedParticipants = [];

      for (let i = 0; i < toAssign; i++) {
        const randomIndex = Math.floor(Math.random() * available.length);
        const participant = available.splice(randomIndex, 1)[0];
        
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
        
        selectedParticipants.push(participant);
      }

      return selectedParticipants;
    });

    return Response.json({
      selectedIds: selected.map(p => p.id),
      state: await getSessionState(sessionId),
    });
  } catch (error) {
    return apiError(error);
  }
}
