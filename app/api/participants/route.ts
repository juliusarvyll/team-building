import { apiError, readJson } from "@/lib/api";
import { getSessionId, getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { participantImportSchema, participantSchema } from "@/lib/schemas";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const isBulk = Array.isArray(body.participants);
    const input = isBulk
      ? participantImportSchema.parse(body)
      : participantSchema.parse(body);
    const sessionId = await getSessionId(input.sessionId);

    if (isBulk && "participants" in input) {
      await prisma.participant.createMany({
        data: input.participants.map((participant) => ({
          fullName: participant.fullName,
          avatarUrl: participant.avatarUrl || null,
          sessionId,
        })),
      });
    } else if (!("participants" in input)) {
      await prisma.participant.create({
        data: {
          fullName: input.fullName,
          avatarUrl: input.avatarUrl || null,
          sessionId,
        },
      });
    }

    return Response.json(await getSessionState(sessionId), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
