"use client";

import { useMemo, useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import confetti from "canvas-confetti";
import { create } from "zustand";
import { LandingHeader } from "./landing-header";
import { CarouselTeamCard } from "./carousel-team-card";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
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
          }, index * 1000);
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
            x: 10 + Math.random() * 80,
            y: 10 + Math.random() * 80,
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
  const [focusedIndex, setFocusedIndex] = useState(0);

  const focusedTeam = state?.teams[focusedIndex];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!state?.teams) return;
      if (e.key === "ArrowLeft" && focusedIndex > 0) {
        setFocusedIndex(focusedIndex - 1);
      } else if (e.key === "ArrowRight" && focusedIndex < state.teams.length - 1) {
        setFocusedIndex(focusedIndex + 1);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!state?.teams) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) return; // Only horizontal scroll
      
      e.preventDefault();
      
      if (e.deltaX > 20 && focusedIndex < state.teams.length - 1) {
        setFocusedIndex(focusedIndex + 1);
      } else if (e.deltaX < -20 && focusedIndex > 0) {
        setFocusedIndex(focusedIndex - 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("wheel", handleWheel);
    };
  }, [focusedIndex, state?.teams]);

  return (
    <main className="relative min-h-screen">
      <AnimatePresence>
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

      {focusedTeam && (
        <>
          <div
            className="pointer-events-none fixed inset-0 opacity-15 transition-all duration-1000"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${focusedTeam.color}40 0%, transparent 50%)`,
            }}
          />
          <div
            className="pointer-events-none fixed left-1/2 top-1/2 h-[80vh] w-[80vw] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-10 blur-3xl transition-all duration-1000"
            style={{
              background: focusedTeam.color,
            }}
          />
        </>
      )}

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1920px] flex-col gap-6 px-4 py-6 sm:px-8 lg:px-12">
        <LandingHeader stats={stats} />

        <div className="relative flex flex-1 items-center justify-center overflow-hidden">
          {/* Dimmed overlay for non-focused cards */}
          <div className="absolute inset-0 bg-background/30 backdrop-blur-sm" />

          {focusedIndex > 0 && (
            <Button
              variant="secondary"
              size="icon"
              className="absolute left-8 z-20 h-16 w-16 rounded-full shadow-xl"
              onClick={() => setFocusedIndex(focusedIndex - 1)}
            >
              <ChevronLeft className="h-8 w-8" />
            </Button>
          )}

          {state?.teams && focusedIndex < state.teams.length - 1 && (
            <Button
              variant="secondary"
              size="icon"
              className="absolute right-8 z-20 h-16 w-16 rounded-full shadow-xl"
              onClick={() => setFocusedIndex(focusedIndex + 1)}
            >
              <ChevronRight className="h-8 w-8" />
            </Button>
          )}

          <div className="relative z-10 flex items-center">
            <motion.div 
              className="flex items-center"
              animate={{
                x: `calc(50vw - ${focusedIndex * 100}vw - 50vw)`,
              }}
              transition={{ 
                type: "spring",
                stiffness: 300,
                damping: 30,
              }}
            >
              {state?.teams.map((team, index) => (
                <div
                  key={team.id}
                  className="flex items-center justify-center"
                  style={{ width: "100vw" }}
                >
                  <CarouselTeamCard
                    team={team}
                    isFocused={index === focusedIndex}
                    isRoulette={assignment.rouletteTeamId !== null}
                    isTarget={assignment.rouletteTeamId === team.id}
                    isBusy={assignment.isAnimating || stateQuery.isLoading}
                    floatingNames={assignment.floatingNames.filter((item) => item.teamId === team.id)}
                    onAssign={() => assignment.runRoulette(team.id)}
                    onClick={() => setFocusedIndex(index)}
                  />
                </div>
              ))}
            </motion.div>
          </div>
        </div>

        <div className="flex justify-center gap-2 pb-4">
          {state?.teams.map((_, index) => (
            <button
              key={index}
              onClick={() => setFocusedIndex(index)}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                index === focusedIndex ? "w-8 bg-primary" : "w-2 bg-primary/30"
              )}
            />
          ))}
        </div>
      </div>
    </main>
  );
}
