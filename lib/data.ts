import { prisma } from "@/lib/prisma";
import type { AppStateDTO } from "@/lib/types";

const DEFAULT_TEAMS = [
  { name: "Solar Flare", color: "#f97316", maxMembers: 8 },
  { name: "Aqua Pulse", color: "#06b6d4", maxMembers: 8 },
  { name: "Neon Grove", color: "#22c55e", maxMembers: 8 },
  { name: "Violet Orbit", color: "#a855f7", maxMembers: 8 },
];

export async function ensureDefaultSession() {
  const existing = await prisma.eventSession.findFirst({
    orderBy: { createdAt: "asc" },
  });

  if (existing) return existing;

  return prisma.eventSession.create({
    data: {
      name: "Main Event",
      teams: {
        create: DEFAULT_TEAMS,
      },
    },
  });
}

export async function getSessionState(sessionId?: number): Promise<AppStateDTO> {
  const fallback = await ensureDefaultSession();
  const session =
    sessionId && sessionId !== fallback.id
      ? await prisma.eventSession.findUnique({ where: { id: sessionId } })
      : fallback;

  const activeSession = session ?? fallback;

  const [sessions, teams, participants, history] = await Promise.all([
    prisma.eventSession.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.team.findMany({
      where: { sessionId: activeSession.id },
      include: {
        participants: { orderBy: { fullName: "asc" } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.participant.findMany({
      where: { sessionId: activeSession.id },
      orderBy: [{ assigned: "asc" }, { fullName: "asc" }],
    }),
    prisma.assignmentHistory.findMany({
      where: { sessionId: activeSession.id },
      include: { participant: true, team: true },
      orderBy: { createdAt: "desc" },
      take: 18,
    }),
  ]);

  return {
    session: { id: activeSession.id, name: activeSession.name },
    sessions: sessions.map((item) => ({ id: item.id, name: item.name })),
    teams: teams.map((team) => ({
      id: team.id,
      name: team.name,
      color: team.color,
      maxMembers: team.maxMembers,
      members: team.participants.map((participant) => ({
        id: participant.id,
        fullName: participant.fullName,
        avatarUrl: participant.avatarUrl,
        assigned: participant.assigned,
        teamId: participant.teamId,
        createdAt: participant.createdAt.toISOString(),
      })),
    })),
    participants: participants.map((participant) => ({
      id: participant.id,
      fullName: participant.fullName,
      avatarUrl: participant.avatarUrl,
      assigned: participant.assigned,
      teamId: participant.teamId,
      createdAt: participant.createdAt.toISOString(),
    })),
    history: history.map((item) => ({
      id: item.id,
      action: item.action,
      participantName: item.participant.fullName,
      teamName: item.team?.name ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

export async function getSessionId(input?: number) {
  if (!input) {
    return (await ensureDefaultSession()).id;
  }

  const session = await prisma.eventSession.findUnique({ where: { id: input } });
  return session ? session.id : (await ensureDefaultSession()).id;
}
