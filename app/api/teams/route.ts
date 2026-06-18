import { apiError, readJson } from "@/lib/api";
import { getSessionId, getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { teamSchema } from "@/lib/schemas";

export async function POST(request: Request) {
  try {
    const input = teamSchema.parse(await readJson(request));
    const sessionId = await getSessionId(input.sessionId);

    await prisma.team.create({
      data: {
        name: input.name,
        color: input.color,
        maxMembers: input.maxMembers,
        sessionId,
      },
    });

    return Response.json(await getSessionState(sessionId), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
