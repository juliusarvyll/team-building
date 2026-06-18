"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { create } from "zustand";
import { LandingHeader } from "./landing-header";
import { ModernTeamCard } from "./modern-team-card";
import type { AppStateDTO, ParticipantDTO } from "@/lib/types";

type FloatingName = {
  id: number;
  name: string;
  teamId: number;
  x: number;
  y: number;
  size: number;
  opacity: number;
  blur: number;
};

type UiStore = {
  selectedSessionId?: number;
  setSelectedSessionId: (id: number) => void;
  lastSelected?: ParticipantDTO;
  setLastSelected: (participant?: ParticipantDTO) => void;
};

const useUiStore = create<UiStore>((set) => ({
  selectedSessionId: undefined,
  setSelectedSessionId: (id) => set({ selectedSessionId: id }),
  lastSelected: undefined,
  setLastSelected: (participant) => set({ lastSelected: participant }),
}));

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? "Request failed");
  return payload;
}

function useRandomizerState() {
  const queryClient = useQueryClient();
  const selectedSessionId = useUiStore((state) => state.selectedSessionId);
  const setSelectedSessionId = useUiStore((state) => state.setSelectedSessionId);

  const stateQuery = useQuery({
    queryKey: ["bootstrap", selectedSessionId],
    queryFn: async () => {
      const suffix = selectedSessionId ? `?sessionId=${selectedSessionId}` : "";
      return api<AppStateDTO>(`/api/bootstrap${suffix}`);
    },
  });

  const updateState = (nextState: AppStateDTO) => {
    queryClient.setQueryData(["bootstrap", nextState.session.id], nextState);
    queryClient.setQueryData(["bootstrap", undefined], nextState);
    setSelectedSessionId(nextState.session.id);
  };

  const stats = useMemo(() => {
    const participants = stateQuery.data?.participants ?? [];
    const teams = stateQuery.data?.teams ?? [];
    const total = participants.length;
    const assigned = participants.filter((p) => p.assigned).length;
    return {
      total,
      assigned,
      remaining: total - assigned,
      assignmentPercent: total ? Math.round((assigned / total) * 100) : 0,
    };
  }, [stateQuery.data]);

  return { stateQuery, state: stateQuery.data, updateState, stats };
}

function useAssignmentEngine(
  state: AppStateDTO | undefined,
  updateState: (state: AppStateDTO) => void
) {
  const setLastSelected = useUiStore((store) => store.setLastSelected);
  const [rouletteTeamId, setRouletteTeamId] = useState<number | null>(null);
  const [floatingNames, setFloatingNames] = useState<FloatingName[]>([]);
  const [revealingParticipant, setRevealingParticipant] = useState<{
    participants: ParticipantDTO[];
    teamId: number;
    currentIndex: number;
  } | null>(null);

  const assignment = useMutation({
    mutationFn: (teamId: number) =>
      api<{ selectedIds: number[]; state: AppStateDTO }>("/api/assignments/random", {
        method: "POST",
        body: JSON.stringify({ teamId, sessionId: state?.session.id }),
      }),
    onSuccess: ({ selectedIds, state: nextState }, teamId) => {
      const selected = nextState.participants.filter(p => selectedIds.includes(p.id));
      setFloatingNames([]);
      if (selected.length > 0) {
        setRevealingParticipant({ participants: selected, teamId, currentIndex: 0 });
        confetti({
          particleCount: 170,
          spread: 72,
          origin: { y: 0.62 },
          colors: ["#0f5132", "#d4af37", "#f2c94c"],
        });

        // Show each name for 1 second
        selected.forEach((_, index) => {
          setTimeout(() => {
            setRevealingParticipant({ participants: selected, teamId, currentIndex: index });
            if (index > 0) {
              confetti({
                particleCount: 100,
                spread: 60,
                origin: { y: 0.62 },
                colors: ["#0f5132", "#d4af37", "#f2c94c"],
              });
            }
          }, index * 2000);
        });

        setTimeout(() => {
          updateState(nextState);
          setLastSelected(selected[selected.length - 1]);
          setRouletteTeamId(null);
          setRevealingParticipant(null);
        }, selected.length * 1000 + 500);
      }
    },
  });

  const runRoulette = (teamId: number) => {
    if (!state || rouletteTeamId || revealingParticipant) return;
    const available = state.participants.filter((p) => !p.assigned);
    if (!available.length) return;

    setLastSelected(undefined);
    setRouletteTeamId(teamId);
    const duration = 3900;
    const startedAt = Date.now();

    const tick = () => {
      const progress = Math.min((Date.now() - startedAt) / duration, 1);
      const count = progress < 0.5 ? 12 : progress < 0.75 ? 8 : 5;
      setFloatingNames(
        Array.from({ length: count }, (_, index) => {
          const participant = available[Math.floor(Math.random() * available.length)];
          return {
            id: Date.now() + index,
            name: participant.fullName,
            teamId,
            x: 5 + Math.random() * 90,
            y: 5 + Math.random() * 90,
            size: 0.8 + Math.random() * 0.4,
            opacity: 0.5 + Math.random() * 0.5,
            blur: Math.random() > 0.7 ? 2.5 : 0,
          };
        })
      );

      if (progress >= 1) {
        assignment.mutate(teamId);
        return;
      }

      setTimeout(tick, 100 + progress * 350);
    };

    tick();
  };

  return {
    runRoulette,
    rouletteTeamId,
    floatingNames,
    revealingParticipant,
    isAnimating: rouletteTeamId !== null || revealingParticipant !== null,
  };
}

export function PublicRandomizer() {
  const { stateQuery, state, updateState, stats } = useRandomizerState();
  const assignment = useAssignmentEngine(state, updateState);

  return (
    <main className="relative min-h-screen">
      {/* Full-Page Roulette Overlay */}
      <AnimatePresence>
        {assignment.floatingNames.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-background/70 backdrop-blur-md"
          >
            {assignment.floatingNames.map((item) => (
              <motion.div
                key={item.id}
                initial={{ 
                  opacity: 0,
                  scale: 0.8,
                }}
                animate={{
                  opacity: item.opacity,
                  scale: item.size,
                }}
                exit={{ 
                  opacity: 0,
                  scale: 0.8,
                }}
                transition={{ 
                  duration: 0.3,
                  ease: [0.4, 0.0, 0.2, 1]
                }}
                className="absolute whitespace-nowrap rounded-2xl glass px-6 py-4 text-2xl font-bold text-primary shadow-2xl"
                style={{ 
                  left: `${item.x}vw`,
                  top: `${item.y}vh`,
                  filter: item.blur ? `blur(${item.blur}px)` : undefined,
                }}
              >
                {item.name}
              </motion.div>
            ))}
          </motion.div>
        )}

        {/* Reveal Overlay */}
        {assignment.revealingParticipant && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 backdrop-blur-lg"
          >
            <motion.div
              key={assignment.revealingParticipant.currentIndex}
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: -20 }}
              transition={{ duration: 0.5, ease: [0.4, 0.0, 0.2, 1] }}
              className="text-center"
            >
              <div className="text-7xl font-bold text-primary">
                {assignment.revealingParticipant.participants[assignment.revealingParticipant.currentIndex]?.fullName}
              </div>
              <p className="mt-6 text-2xl text-muted">
                Joining {state?.teams.find(t => t.id === assignment.revealingParticipant?.teamId)?.name}! 🎉
              </p>
              <p className="mt-2 text-lg text-muted opacity-60">
                {assignment.revealingParticipant.currentIndex + 1} / {assignment.revealingParticipant.participants.length}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1920px] flex-col gap-6 px-4 py-6 sm:px-8 lg:px-12">
        <LandingHeader stats={stats} />

        <section className="grid flex-1 auto-rows-fr gap-6 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {state?.teams.map((team) => (
            <ModernTeamCard
              key={team.id}
              team={team}
              isRoulette={assignment.rouletteTeamId !== null}
              isTarget={assignment.rouletteTeamId === team.id}
              isBusy={assignment.isAnimating || stateQuery.isLoading}
              onAssign={() => assignment.runRoulette(team.id)}
            />
          ))}
        </section>
      </div>
    </main>
  );
}
