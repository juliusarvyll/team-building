import { apiError, readJson } from "@/lib/api";
import { getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { idSchema, teamSchema } from "@/lib/schemas";

export async function PATCH(request: Request, ctx: RouteContext<"/api/teams/[id]">) {
  try {
    const { id } = idSchema.parse(await ctx.params);
    const input = teamSchema.omit({ sessionId: true }).parse(await readJson(request));
    const team = await prisma.team.findUnique({
      where: { id },
      include: { participants: true },
    });

    if (!team) throw new Error("Not found: team");
    if (input.maxMembers < team.participants.length) {
      throw new Error("Capacity cannot be lower than current member count");
    }

    await prisma.team.update({
      where: { id },
      data: input,
    });

    return Response.json(await getSessionState(team.sessionId));
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/teams/[id]">,
) {
  try {
    const { id } = idSchema.parse(await ctx.params);
    const team = await prisma.team.findUnique({ where: { id } });
    if (!team) throw new Error("Not found: team");

    await prisma.$transaction([
      prisma.participant.updateMany({
        where: { teamId: id },
        data: { teamId: null, assigned: false },
      }),
      prisma.team.delete({ where: { id } }),
    ]);

    return Response.json(await getSessionState(team.sessionId));
  } catch (error) {
    return apiError(error);
  }
}
