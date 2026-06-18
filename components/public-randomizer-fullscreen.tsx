"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, School } from "lucide-react";
import confetti from "canvas-confetti";
import { create } from "zustand";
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
    const total = participants.length;
    const assigned = participants.filter((p) => p.assigned).length;
    return { total, assigned, remaining: total - assigned };
  }, [stateQuery.data]);

  return { stateQuery, state: stateQuery.data, updateState, stats };
}

function useAssignmentEngine(state: AppStateDTO | undefined, updateState: (state: AppStateDTO) => void) {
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
        confetti({ particleCount: 300, spread: 80, origin: { y: 0.62 }, colors: ["#0f5132", "#d4af37", "#f2c94c"] });

        selected.forEach((_, index) => {
          setTimeout(() => {
            setRevealingParticipant({ participants: selected, teamId, currentIndex: index });
            if (index > 0) confetti({ particleCount: 200, spread: 70, origin: { y: 0.62 }, colors: ["#0f5132", "#d4af37", "#f2c94c"] });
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
      const count = progress < 0.5 ? 50 : progress < 0.75 ? 35 : 25;
      setFloatingNames(
        Array.from({ length: count }, (_, index) => {
          const participant = available[Math.floor(Math.random() * available.length)];
          return {
            id: Date.now() + index,
            name: participant.fullName,
            teamId,
            x: 5 + Math.random() * 90,
            y: 5 + Math.random() * 90,
            size: 0.7 + Math.random() * 0.6,
            opacity: 0.3 + Math.random() * 0.4,
            blur: Math.random() > 0.6 ? 3 : 0,
          };
        })
      );

      if (progress >= 1) {
        assignment.mutate(teamId);
        return;
      }

      setTimeout(tick, 80 + Math.random() * 300 + progress * 400);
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
  const { state, updateState } = useRandomizerState();
  const assignment = useAssignmentEngine(state, updateState);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [cardWidth, setCardWidth] = useState(0);
  const focusedTeam = state?.teams[focusedIndex];

  const cardRef = useRef<HTMLDivElement>(null);

  const measureCard = (node: HTMLDivElement | null) => {
    if (node) {
      cardRef.current = node;
      setCardWidth(node.offsetWidth);
    }
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!state?.teams) return;
      if (e.key === "ArrowLeft") {
        setFocusedIndex(focusedIndex === 0 ? state.teams.length - 1 : focusedIndex - 1);
      } else if (e.key === "ArrowRight") {
        setFocusedIndex((focusedIndex + 1) % state.teams.length);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [focusedIndex, state?.teams]);

  const getScrollX = () => {
    if (!cardWidth) return 0;
    const gap = 48;
    const screenCenter = typeof window !== 'undefined' ? window.innerWidth / 2 : 0;
    return screenCenter - (cardWidth / 2) - (focusedIndex * (cardWidth + gap));
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {/* Fullscreen Roulette Animation */}
      <AnimatePresence>
        {assignment.rouletteTeamId !== null && assignment.floatingNames.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50"
          >
            <div className="absolute inset-0 bg-background/60 backdrop-blur-md" />
            {assignment.floatingNames.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: item.opacity, scale: item.size }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ 
                  duration: 0.2 + Math.random() * 0.3,
                  delay: Math.random() * 0.15,
                  ease: [0.4, 0.0, 0.2, 1] 
                }}
                className="absolute whitespace-nowrap rounded-2xl glass px-6 py-4 text-2xl font-bold text-primary shadow-2xl z-10"
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                  filter: item.blur ? `blur(${item.blur}px)` : undefined,
                }}
              >
                {item.name}
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {assignment.revealingParticipant && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 backdrop-blur-lg">
            <motion.div key={assignment.revealingParticipant.currentIndex} initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.4, 0.0, 0.2, 1] }} className="text-center">
              <div className="text-7xl font-bold text-primary">{assignment.revealingParticipant.participants[assignment.revealingParticipant.currentIndex]?.fullName}</div>
              <p className="mt-6 text-2xl text-muted">Joining {state?.teams.find(t => t.id === assignment.revealingParticipant?.teamId)?.name}! 🎉</p>
              <p className="mt-2 text-lg text-muted opacity-60">{assignment.revealingParticipant.currentIndex + 1} / {assignment.revealingParticipant.participants.length}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {focusedTeam && (
        <>
          <div className="pointer-events-none fixed inset-0 opacity-15 transition-all duration-1000" style={{ background: `radial-gradient(circle at 50% 50%, ${focusedTeam.color}40 0%, transparent 50%)` }} />
          <div className="pointer-events-none fixed left-1/2 top-1/2 h-[80vh] w-[80vw] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-10 blur-3xl transition-all duration-1000" style={{ background: focusedTeam.color }} />
        </>
      )}

      <div className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center opacity-30">
        <img src="/spup.png" alt="Logo" className="h-[50vh] w-auto object-contain" />
      </div>

      <div className="relative z-20 flex h-screen w-screen items-center overflow-hidden">
        <motion.div
          className="flex items-center gap-12"
          initial={false}
          animate={{ x: getScrollX() }}
          transition={{ type: "spring", stiffness: 300, damping: 35 }}
        >
          {state?.teams.map((team, index) => {
            const isFocused = index === focusedIndex;

            return (
              <div
                key={team.id}
                ref={index === 0 ? measureCard : null}
                className="shrink-0"
                onClick={() => !isFocused && setFocusedIndex(index)}
              >
                <CarouselTeamCard
                  team={team}
                  isFocused={isFocused}
                  isRoulette={assignment.rouletteTeamId !== null}
                  isTarget={assignment.rouletteTeamId === team.id}
                  isBusy={assignment.isAnimating}
                  floatingNames={assignment.floatingNames.filter((item) => item.teamId === team.id)}
                  onAssign={() => assignment.runRoulette(team.id)}
                  onClick={() => {}}
                />
              </div>
            );
          })}
        </motion.div>
      </div>
    </main>
  );
}
