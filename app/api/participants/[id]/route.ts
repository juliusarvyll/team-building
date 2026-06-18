import { apiError, readJson } from "@/lib/api";
import { getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { idSchema, participantSchema } from "@/lib/schemas";

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/participants/[id]">,
) {
  try {
    const { id } = idSchema.parse(await ctx.params);
    const input = participantSchema
      .omit({ sessionId: true })
      .parse(await readJson(request));
    const participant = await prisma.participant.findUnique({ where: { id } });
    if (!participant) throw new Error("Not found: participant");

    await prisma.participant.update({
      where: { id },
      data: {
        fullName: input.fullName,
        avatarUrl: input.avatarUrl || null,
      },
    });

    return Response.json(await getSessionState(participant.sessionId));
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/participants/[id]">,
) {
  try {
    const { id } = idSchema.parse(await ctx.params);
    const participant = await prisma.participant.findUnique({ where: { id } });
    if (!participant) throw new Error("Not found: participant");

    await prisma.participant.delete({ where: { id } });
    return Response.json(await getSessionState(participant.sessionId));
  } catch (error) {
    return apiError(error);
  }
}
