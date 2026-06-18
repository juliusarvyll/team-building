import { apiError, readJson } from "@/lib/api";
import { getSessionState } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { sessionSchema } from "@/lib/schemas";

export async function POST(request: Request) {
  try {
    const input = sessionSchema.parse(await readJson(request));
    const session = await prisma.eventSession.create({
      data: {
        name: input.name,
        teams: {
          create: [
            { name: "Red Circuit", color: "#ef4444", maxMembers: 8 },
            { name: "Blue Signal", color: "#3b82f6", maxMembers: 8 },
          ],
        },
      },
    });

    return Response.json(await getSessionState(session.id), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
