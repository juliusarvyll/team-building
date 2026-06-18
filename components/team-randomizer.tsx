"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Download,
  FileDown,
  History,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  School,
  Shuffle,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Users,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { create } from "zustand";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import { participantSchema, sessionSchema, teamSchema } from "@/lib/schemas";
import type { AppStateDTO, ParticipantDTO, TeamDTO } from "@/lib/types";
import { z } from "zod";

type TeamFormInput = z.input<typeof teamSchema>;
type TeamFormValues = z.output<typeof teamSchema>;
type ParticipantFormInput = z.input<typeof participantSchema>;
type ParticipantFormValues = z.output<typeof participantSchema>;
type SessionFormInput = z.input<typeof sessionSchema>;
type SessionFormValues = z.output<typeof sessionSchema>;

type FloatingName = {
  id: number;
  name: string;
  teamId: number;
  x: number;
  y: number;
  size: number;
  delay: number;
  opacity: number;
  blur: number;
  driftX: number;
  driftY: number;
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

const schoolPalette = ["#0f5132", "#d4af37", "#1b7f45", "#f2c94c", "#0b3d2e", "#5f8f3f"];

function nowMs() {
  return Date.now();
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? "Request failed");
  return payload;
}

function contrastColor(hex: string) {
  const value = hex.replace("#", "");
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#16351f" : "#fffaf0";
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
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
    const assigned = participants.filter((participant) => participant.assigned).length;
    const capacity = teams.reduce((sum, team) => sum + team.maxMembers, 0);
    const filled = teams.reduce((sum, team) => sum + team.members.length, 0);
    return {
      total,
      assigned,
      remaining: total - assigned,
      capacity,
      filled,
      assignmentPercent: total ? Math.round((assigned / total) * 100) : 0,
      capacityPercent: capacity ? Math.round((filled / capacity) * 100) : 0,
    };
  }, [stateQuery.data]);

  return { stateQuery, state: stateQuery.data, updateState, stats, setSelectedSessionId };
}

function useAssignmentEngine(
  state: AppStateDTO | undefined,
  updateState: (state: AppStateDTO) => void,
  setToast: (message: string | null) => void,
) {
  const lastSelected = useUiStore((store) => store.lastSelected);
  const setLastSelected = useUiStore((store) => store.setLastSelected);
  const [rouletteTeamId, setRouletteTeamId] = useState<number | null>(null);
  const [floatingNames, setFloatingNames] = useState<FloatingName[]>([]);
  const [revealingParticipant, setRevealingParticipant] = useState<{
    participant: ParticipantDTO;
    teamId: number;
  } | null>(null);

  const assignment = useMutation({
    mutationFn: (teamId: number) =>
      api<{ selectedId: number; state: AppStateDTO }>("/api/assignments/random", {
        method: "POST",
        body: JSON.stringify({ teamId, sessionId: state?.session.id }),
      }),
    onSuccess: ({ selectedId, state: nextState }, teamId) => {
      const selected = nextState.participants.find(
        (participant) => participant.id === selectedId,
      );
      setFloatingNames([]);
      if (selected) setRevealingParticipant({ participant: selected, teamId });
      confetti({
        particleCount: 170,
        spread: 72,
        origin: { y: 0.62 },
        colors: ["#0f5132", "#d4af37", "#f2c94c", "#ffffff"],
      });

      window.setTimeout(() => {
        updateState(nextState);
        setLastSelected(selected);
        setRouletteTeamId(null);
        setRevealingParticipant(null);
      }, 1500);
    },
    onError: (error) => {
      setRouletteTeamId(null);
      setFloatingNames([]);
      setToast((error as Error).message);
    },
  });

  const runRoulette = (teamId: number) => {
    if (!state || rouletteTeamId || revealingParticipant) return;
    const available = state.participants.filter((participant) => !participant.assigned);
    if (!available.length) {
      setToast("No unassigned participants remain");
      return;
    }

    setToast(null);
    setLastSelected(undefined);
    setRouletteTeamId(teamId);
    const duration = 3900;
    const startedAt = nowMs();
    let timeoutId: ReturnType<typeof setTimeout>;

    const tick = () => {
      const progress = Math.min((nowMs() - startedAt) / duration, 1);
      const count = progress < 0.6 ? 6 : progress < 0.85 ? 4 : 3;
      setFloatingNames(
        Array.from({ length: count }, (_, index) => {
          const participant = available[Math.floor(Math.random() * available.length)];
          return {
            id: nowMs() + index,
            name: participant.fullName,
            teamId,
            x: 12 + Math.random() * 66,
            y: 18 + Math.random() * 54,
            size: 0.88 + Math.random() * 0.24,
            delay: Math.random() * 0.16,
            opacity: 0.42 + Math.random() * 0.45,
            blur: Math.random() > 0.72 ? 1.2 : 0,
            driftX: -10 + Math.random() * 20,
            driftY: -8 + Math.random() * 16,
          };
        }),
      );

      if (progress >= 1) {
        assignment.mutate(teamId);
        return;
      }

      timeoutId = setTimeout(tick, 80 + progress * 360);
    };

    tick();
    return () => clearTimeout(timeoutId);
  };

  return {
    runRoulette,
    rouletteTeamId,
    floatingNames,
    revealingParticipant,
    lastSelected,
    isAnimating: rouletteTeamId !== null || revealingParticipant !== null || assignment.isPending,
  };
}

export function PublicRandomizer() {
  const [toast, setToast] = useState<string | null>(null);
  const { stateQuery, state, updateState, stats } = useRandomizerState();
  const assignment = useAssignmentEngine(state, updateState, setToast);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f8f3e7] text-[#102f1f]">
      <UniversityBackground />
      <section className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1900px] flex-col gap-6 px-4 py-5 sm:px-7 lg:px-10">
        <header className="flex flex-col gap-4 rounded-md border border-[#0f5132]/15 bg-white/70 p-5 backdrop-blur-xl lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-md bg-[#0f5132] text-[#f2c94c]">
              <School size={34} />
            </div>
            <div>
              <p className="text-sm font-black uppercase tracking-[0.2em] text-[#7a651d]">
                St. Paul University Team Building
              </p>
              <h1 className="mt-1 text-4xl font-black tracking-normal text-[#0b3d2e] sm:text-6xl">
                Team Draw Ceremony
              </h1>
            </div>
          </div>
          <div className="min-w-[17rem]">
            <div className="mb-2 flex items-center justify-between text-sm font-black uppercase text-[#6f5b18]">
              <span>Overall Assignment</span>
              <span>{stats.assignmentPercent}%</span>
            </div>
            <ProgressBar value={stats.assignmentPercent} />
          </div>
        </header>

        <section className="grid flex-1 gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {state?.teams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              floatingNames={assignment.floatingNames.filter((item) => item.teamId === team.id)}
              isRoulette={assignment.rouletteTeamId !== null}
              isTarget={assignment.rouletteTeamId === team.id}
              isBusy={assignment.isAnimating || stateQuery.isLoading}
              lastSelected={assignment.lastSelected}
              revealingParticipant={
                assignment.revealingParticipant?.teamId === team.id
                  ? assignment.revealingParticipant.participant
                  : undefined
              }
              onAssign={() => assignment.runRoulette(team.id)}
            />
          ))}
        </section>
      </section>
      <Toast message={toast ?? (stateQuery.error as Error | null)?.message} onClose={() => setToast(null)} />
    </main>
  );
}

export function AdminDashboard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [editingTeam, setEditingTeam] = useState<TeamDTO | null>(null);
  const [editingParticipant, setEditingParticipant] = useState<ParticipantDTO | null>(null);
  const { stateQuery, state, updateState, stats, setSelectedSessionId } =
    useRandomizerState();

  const teamForm = useForm<TeamFormInput, unknown, TeamFormValues>({
    resolver: zodResolver(teamSchema),
    values: editingTeam
      ? {
          name: editingTeam.name,
          color: editingTeam.color,
          maxMembers: editingTeam.maxMembers,
          sessionId: state?.session.id,
        }
      : {
          name: "",
          color: schoolPalette[(state?.teams.length ?? 0) % schoolPalette.length],
          maxMembers: 8,
          sessionId: state?.session.id,
        },
  });

  const participantForm = useForm<
    ParticipantFormInput,
    unknown,
    ParticipantFormValues
  >({
    resolver: zodResolver(participantSchema),
    values: editingParticipant
      ? {
          fullName: editingParticipant.fullName,
          avatarUrl: editingParticipant.avatarUrl ?? "",
          sessionId: state?.session.id,
        }
      : { fullName: "", avatarUrl: "", sessionId: state?.session.id },
  });

  const sessionForm = useForm<SessionFormInput, unknown, SessionFormValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: { name: "" },
  });

  const saveTeam = useMutation({
    mutationFn: async (values: TeamFormValues) => {
      const payload = { ...values, sessionId: state?.session.id };
      return editingTeam
        ? api<AppStateDTO>(`/api/teams/${editingTeam.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : api<AppStateDTO>("/api/teams", {
            method: "POST",
            body: JSON.stringify(payload),
          });
    },
    onSuccess: (nextState) => {
      updateState(nextState);
      setEditingTeam(null);
      teamForm.reset();
      setToast("Team saved");
    },
    onError: (error) => setToast((error as Error).message),
  });

  const deleteTeam = useMutation({
    mutationFn: (teamId: number) =>
      api<AppStateDTO>(`/api/teams/${teamId}`, { method: "DELETE" }),
    onSuccess: (nextState) => {
      updateState(nextState);
      setToast("Team deleted");
    },
    onError: (error) => setToast((error as Error).message),
  });

  const saveParticipant = useMutation({
    mutationFn: (values: ParticipantFormValues) =>
      editingParticipant
        ? api<AppStateDTO>(`/api/participants/${editingParticipant.id}`, {
            method: "PATCH",
            body: JSON.stringify(values),
          })
        : api<AppStateDTO>("/api/participants", {
            method: "POST",
            body: JSON.stringify({ ...values, sessionId: state?.session.id }),
          }),
    onSuccess: (nextState) => {
      updateState(nextState);
      setEditingParticipant(null);
      participantForm.reset({ fullName: "", avatarUrl: "" });
      setToast("Participant saved");
    },
    onError: (error) => setToast((error as Error).message),
  });

  const deleteParticipant = useMutation({
    mutationFn: (participantId: number) =>
      api<AppStateDTO>(`/api/participants/${participantId}`, { method: "DELETE" }),
    onSuccess: (nextState) => {
      updateState(nextState);
      setToast("Participant deleted");
    },
    onError: (error) => setToast((error as Error).message),
  });

  const importParticipants = useMutation({
    mutationFn: (participants: Pick<ParticipantDTO, "fullName" | "avatarUrl">[]) =>
      api<AppStateDTO>("/api/participants", {
        method: "POST",
        body: JSON.stringify({ participants, sessionId: state?.session.id }),
      }),
    onSuccess: (nextState) => {
      updateState(nextState);
      setToast("Participants imported");
    },
    onError: (error) => setToast((error as Error).message),
  });

  const createSession = useMutation({
    mutationFn: (values: SessionFormValues) =>
      api<AppStateDTO>("/api/sessions", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: (nextState) => {
      updateState(nextState);
      sessionForm.reset({ name: "" });
      setToast("Session created");
    },
    onError: (error) => setToast((error as Error).message),
  });

  const simpleAction = useMutation({
    mutationFn: (endpoint: string) =>
      api<AppStateDTO>(endpoint, {
        method: "POST",
        body: JSON.stringify({ sessionId: state?.session.id }),
      }),
    onSuccess: (nextState) => {
      updateState(nextState);
      setToast("Action completed");
    },
    onError: (error) => setToast((error as Error).message),
  });

  const handleImport = async (file?: File) => {
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet);
    const participants = rows
      .map((row) => ({
        fullName:
          row.fullName ??
          row["Full Name"] ??
          row.name ??
          row.Name ??
          Object.values(row)[0] ??
          "",
        avatarUrl: row.avatarUrl ?? row.Avatar ?? row.avatar ?? "",
      }))
      .filter((participant) => participant.fullName.trim());

    importParticipants.mutate(participants);
    if (fileRef.current) fileRef.current.value = "";
  };

  const exportExcel = () => {
    if (!state) return;
    const rows = state.teams.flatMap((team) =>
      team.members.map((member) => ({
        Team: team.name,
        Color: team.color,
        Participant: member.fullName,
        Avatar: member.avatarUrl ?? "",
      })),
    );
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Assignments");
    XLSX.writeFile(book, `${state.session.name}-assignments.xlsx`);
  };

  const exportPdf = () => {
    if (!state) return;
    const doc = new jsPDF();
    let y = 18;
    doc.setFontSize(18);
    doc.text(`${state.session.name} Assignments`, 14, y);
    y += 12;
    state.teams.forEach((team) => {
      doc.setFontSize(13);
      doc.text(`${team.name} (${team.members.length}/${team.maxMembers})`, 14, y);
      y += 8;
      doc.setFontSize(10);
      team.members.forEach((member) => {
        if (y > 280) {
          doc.addPage();
          y = 18;
        }
        doc.text(`- ${member.fullName}`, 18, y);
        y += 6;
      });
      y += 4;
    });
    doc.save(`${state.session.name}-assignments.pdf`);
  };

  const busy =
    stateQuery.isLoading ||
    saveTeam.isPending ||
    saveParticipant.isPending ||
    simpleAction.isPending ||
    importParticipants.isPending;

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f8f3e7] text-[#102f1f]">
      <UniversityBackground />
      <section className="relative z-10 mx-auto grid min-h-screen w-full max-w-[1800px] gap-5 px-4 py-5 lg:grid-cols-[18rem_1fr]">
        <aside className="rounded-md border border-[#0f5132]/20 bg-[#0b3d2e]/90 p-5 text-white backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-md bg-[#d4af37] text-[#0b3d2e]">
              <School size={26} />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-[#f2c94c]">
                Admin
              </p>
              <h1 className="text-2xl font-black">Event Console</h1>
            </div>
          </div>
          <div className="mt-8 grid gap-2 text-sm font-black">
            {["Dashboard", "Teams", "Participants", "Import & Export", "History"].map(
              (item) => (
                <div
                  key={item}
                  className="rounded-md border border-white/10 bg-white/8 px-3 py-2"
                >
                  {item}
                </div>
              ),
            )}
          </div>
        </aside>

        <section className="grid content-start gap-5">
          <header className="flex flex-col gap-4 rounded-md border border-[#0f5132]/15 bg-white/75 p-5 backdrop-blur-xl lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-black uppercase tracking-[0.2em] text-[#7a651d]">
                St. Paul University Team Building
              </p>
              <h2 className="mt-1 text-4xl font-black text-[#0b3d2e]">
                Setup Dashboard
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={state?.session.id ?? ""}
                onChange={(event) => setSelectedSessionId(Number(event.target.value))}
                className="field min-w-52"
              >
                {state?.sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.name}
                  </option>
                ))}
              </select>
              <form
                className="flex gap-2"
                onSubmit={sessionForm.handleSubmit((values) =>
                  createSession.mutate(values),
                )}
              >
                <input
                  {...sessionForm.register("name")}
                  placeholder="New session"
                  className="field w-44"
                />
                <button className="primary-button">
                  <Sparkles size={17} /> Create
                </button>
              </form>
            </div>
          </header>

          <section className="grid gap-3 md:grid-cols-5">
            <Stat label="Total" value={stats.total} icon={<Users size={20} />} />
            <Stat label="Assigned" value={stats.assigned} icon={<BarChart3 size={20} />} />
            <Stat label="Remaining" value={stats.remaining} icon={<Shuffle size={20} />} />
            <Stat label="Capacity" value={`${stats.filled}/${stats.capacity}`} icon={<School size={20} />} />
            <Stat label="Progress" value={`${stats.assignmentPercent}%`} icon={<Sparkles size={20} />} />
          </section>

          <section className="grid gap-5 xl:grid-cols-[24rem_1fr]">
            <div className="grid content-start gap-5">
              <Panel title={editingTeam ? "Edit Team" : "Create Team"}>
                <form
                  className="grid gap-3"
                  onSubmit={teamForm.handleSubmit((values) => saveTeam.mutate(values))}
                >
                  <input {...teamForm.register("name")} placeholder="Team name" className="field" />
                  <div className="grid grid-cols-[1fr_6rem] gap-2">
                    <input
                      {...teamForm.register("color")}
                      type="color"
                      className="h-11 rounded-md border border-[#0f5132]/20 bg-white/60"
                    />
                    <input
                      {...teamForm.register("maxMembers")}
                      type="number"
                      min={1}
                      className="field"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button className="primary-button" disabled={saveTeam.isPending}>
                      <Plus size={18} /> Save
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setEditingTeam(null);
                        teamForm.reset();
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </form>
              </Panel>

              <Panel title={editingParticipant ? "Edit Participant" : "Add Participant"}>
                <form
                  className="grid gap-3"
                  onSubmit={participantForm.handleSubmit((values) =>
                    saveParticipant.mutate(values),
                  )}
                >
                  <input
                    {...participantForm.register("fullName")}
                    placeholder="Full name"
                    className="field"
                  />
                  <input
                    {...participantForm.register("avatarUrl")}
                    placeholder="Avatar URL"
                    className="field"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button className="primary-button">
                      <Users size={18} /> Save
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setEditingParticipant(null);
                        participantForm.reset({ fullName: "", avatarUrl: "" });
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </form>
              </Panel>

              <Panel title="Operations">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(event) => handleImport(event.target.files?.[0])}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button className="secondary-button" onClick={() => fileRef.current?.click()}>
                    <Upload size={17} /> Import
                  </button>
                  <button className="secondary-button" onClick={exportExcel}>
                    <Download size={17} /> Excel
                  </button>
                  <button className="secondary-button" onClick={exportPdf}>
                    <FileDown size={17} /> PDF
                  </button>
                  <button
                    className="secondary-button"
                    onClick={() => simpleAction.mutate("/api/assignments/undo")}
                  >
                    <Undo2 size={17} /> Undo
                  </button>
                  <button
                    className="secondary-button"
                    onClick={() => simpleAction.mutate("/api/assignments/reset")}
                  >
                    <RotateCcw size={17} /> Reset
                  </button>
                  <button
                    className="primary-button"
                    onClick={() => simpleAction.mutate("/api/assignments/autofill")}
                  >
                    <Shuffle size={17} /> Auto-fill
                  </button>
                </div>
              </Panel>
            </div>

            <div className="grid content-start gap-5">
              <Panel title="Teams">
                <div className="overflow-auto">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Color</th>
                        <th>Capacity</th>
                        <th>Members</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state?.teams.map((team) => (
                        <tr key={team.id}>
                          <td className="font-black">{team.name}</td>
                          <td>
                            <span
                              className="inline-flex h-6 w-16 rounded-full border border-black/10"
                              style={{ backgroundColor: team.color }}
                            />
                          </td>
                          <td>{team.maxMembers}</td>
                          <td>{team.members.length}</td>
                          <td>
                            <RowActions
                              onEdit={() => setEditingTeam(team)}
                              onDelete={() => deleteTeam.mutate(team.id)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <Panel title="Participants">
                <div className="overflow-auto">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Status</th>
                        <th>Team</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state?.participants.map((participant) => (
                        <tr key={participant.id}>
                          <td className="font-black">{participant.fullName}</td>
                          <td>
                            <Badge tone={participant.assigned ? "green" : "gold"}>
                              {participant.assigned ? "Assigned" : "Open"}
                            </Badge>
                          </td>
                          <td>
                            {state.teams.find((team) => team.id === participant.teamId)?.name ??
                              "-"}
                          </td>
                          <td>
                            <RowActions
                              onEdit={() => setEditingParticipant(participant)}
                              onDelete={() => deleteParticipant.mutate(participant.id)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <Panel title="Assignment History">
                <div className="grid max-h-72 gap-2 overflow-auto pr-1">
                  {state?.history.length ? (
                    state.history.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-md border border-[#0f5132]/10 bg-white/70 p-3 text-sm"
                      >
                        <div className="flex items-center gap-2 font-black text-[#0b3d2e]">
                          <History size={15} /> {item.action}
                        </div>
                        <p className="mt-1 text-[#395846]">
                          {item.participantName}
                          {item.teamName ? ` to ${item.teamName}` : ""}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm font-semibold text-[#56705f]">
                      Assignment activity will appear here.
                    </p>
                  )}
                </div>
              </Panel>
            </div>
          </section>
        </section>
      </section>
      {busy && <Busy />}
      <Toast message={toast ?? (stateQuery.error as Error | null)?.message} onClose={() => setToast(null)} />
    </main>
  );
}

function UniversityBackground() {
  return (
    <>
      <div className="absolute inset-0 bg-[#f8f3e7]" />
      <div className="absolute inset-0 border-[18px] border-[#0f5132]/5" />
      <motion.div
        className="absolute left-1/2 top-1/2 h-[42rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#d4af37]/25"
        animate={{ rotate: 360, scale: [1, 1.035, 1] }}
        transition={{ duration: 34, repeat: Infinity, ease: "linear" }}
      />
    </>
  );
}

function TeamCard({
  team,
  floatingNames,
  isRoulette,
  isTarget,
  isBusy,
  lastSelected,
  revealingParticipant,
  onAssign,
}: {
  team: TeamDTO;
  floatingNames: FloatingName[];
  isRoulette: boolean;
  isTarget: boolean;
  isBusy: boolean;
  lastSelected?: ParticipantDTO;
  revealingParticipant?: ParticipantDTO;
  onAssign: () => void;
}) {
  const full = team.members.length >= team.maxMembers;
  const progress = Math.round((team.members.length / team.maxMembers) * 100);

  return (
    <motion.article
      layout
      className="relative flex min-h-[32rem] flex-col overflow-hidden rounded-md border border-[#0f5132]/15 bg-white/72 p-4 backdrop-blur-xl"
      animate={isTarget ? { scale: [1, 1.012, 1] } : { scale: 1 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 1.2, repeat: isTarget ? Infinity : 0 }}
    >
      <div className="absolute inset-x-0 top-0 h-2" style={{ backgroundColor: team.color }} />
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-3xl font-black text-[#0b3d2e] sm:text-4xl">
            {team.name}
          </h2>
          <p className="mt-1 text-sm font-black uppercase text-[#7a651d]">
            {team.members.length} of {team.maxMembers} seats filled
          </p>
        </div>
        <div
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-black"
          style={{ backgroundColor: team.color, color: contrastColor(team.color) }}
        >
          {team.members.length}/{team.maxMembers}
        </div>
      </div>

      <div className="relative z-10 mt-4">
        <ProgressBar value={progress} color={team.color} />
      </div>

      <RouletteStage
        team={team}
        floatingNames={floatingNames}
        isTarget={isTarget}
        revealingParticipant={revealingParticipant}
      />

      <div className="relative z-10 mt-4 grid max-h-64 min-h-36 flex-1 content-start gap-2 overflow-auto pr-1">
        <AnimatePresence initial={false}>
          {team.members.map((member) => {
            const selected = lastSelected?.id === member.id;
            return (
              <motion.div
                key={member.id}
                layout
                initial={{ opacity: 0, y: -16, scale: 0.86 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: selected ? [1, 1.12, 1] : 1,
                }}
                exit={{ opacity: 0, scale: 0.85 }}
                className="flex items-center gap-3 rounded-md border border-[#0f5132]/10 bg-white/70 p-2"
              >
                <div
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-black"
                  style={{ backgroundColor: team.color, color: contrastColor(team.color) }}
                >
                  {member.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={member.avatarUrl}
                      alt=""
                      className="h-full w-full rounded-full object-cover"
                    />
                  ) : (
                    initials(member.fullName)
                  )}
                </div>
                <p className="min-w-0 truncate text-lg font-black text-[#102f1f]">
                  {member.fullName}
                </p>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <button
        className="primary-button relative z-10 mt-4 w-full justify-center text-base"
        disabled={full || isBusy || isRoulette}
        onClick={onAssign}
      >
        {isTarget ? <Loader2 className="animate-spin" size={20} /> : <Shuffle size={20} />}
        {full ? "Team Full" : "Assign Random Member"}
      </button>
    </motion.article>
  );
}

function RouletteStage({
  team,
  floatingNames,
  isTarget,
  revealingParticipant,
}: {
  team: TeamDTO;
  floatingNames: FloatingName[];
  isTarget: boolean;
  revealingParticipant?: ParticipantDTO;
}) {
  return (
    <div className="relative z-10 mt-4 h-40 overflow-hidden rounded-md border border-[#0f5132]/10 bg-[#fffaf0]/70">
      <div
        className="absolute inset-0 opacity-50"
        style={{
          backgroundColor: `${team.color}0f`,
        }}
      />
      <AnimatePresence>
        {floatingNames.map((item) => (
          <motion.span
            key={item.id}
            className="pointer-events-none absolute z-10 max-w-[12rem] truncate text-base font-black tracking-normal"
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              color: team.color,
              opacity: item.opacity,
              filter: `blur(${item.blur}px)`,
              transformOrigin: "center",
            }}
            initial={{ opacity: 0, scale: 0.92, x: 0, y: 4 }}
            animate={{
              opacity: [0, item.opacity, 0],
              scale: [0.92, item.size, 0.96],
              x: [0, item.driftX],
              y: [4, item.driftY],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.95, delay: item.delay, ease: "easeInOut" }}
          >
            {item.name}
          </motion.span>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {revealingParticipant && (
          <motion.div
            className="absolute inset-0 z-20 grid place-items-center text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
          >
            <motion.p
              className="relative max-w-[88%] truncate text-3xl font-black sm:text-4xl"
              style={{ color: team.color }}
              initial={{ scale: 0.72, opacity: 0, y: 12 }}
              animate={{ scale: [0.72, 1.12, 1], opacity: 1, y: 0 }}
              transition={{ duration: 0.72, ease: "easeOut" }}
            >
              {revealingParticipant.fullName}
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {!isTarget && !revealingParticipant && (
        <div className="absolute inset-0 grid place-items-center text-sm font-black uppercase tracking-[0.18em] text-[#0f5132]/35">
          Raffle Stage
        </div>
      )}
    </div>
  );
}

function ProgressBar({ value, color = "#0f5132" }: { value: number; color?: string }) {
  return (
    <div className="h-3 overflow-hidden rounded-full bg-[#0f5132]/10">
      <motion.div
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
        animate={{ width: `${value}%` }}
      />
    </div>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
}) {
  return (
    <motion.div
      className="rounded-md border border-[#0f5132]/15 bg-white/75 p-4 backdrop-blur-xl"
      whileHover={{ y: -2 }}
    >
      <div className="flex items-center justify-between text-[#0f5132]">
        <p className="text-sm font-black uppercase text-[#6f5b18]">{label}</p>
        {icon}
      </div>
      <p className="mt-2 text-4xl font-black text-[#0b3d2e]">{value}</p>
    </motion.div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-md border border-[#0f5132]/15 bg-white/78 p-4 backdrop-blur-xl">
      <h2 className="mb-3 text-lg font-black text-[#0b3d2e]">{title}</h2>
      {children}
    </section>
  );
}

function Badge({ tone, children }: { tone: "green" | "gold"; children: React.ReactNode }) {
  return (
    <span
      className={
        tone === "green"
          ? "rounded-full bg-[#0f5132]/12 px-3 py-1 text-xs font-black uppercase text-[#0f5132]"
          : "rounded-full bg-[#d4af37]/20 px-3 py-1 text-xs font-black uppercase text-[#7a651d]"
      }
    >
      {children}
    </span>
  );
}

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex gap-1">
      <button className="icon-button" onClick={onEdit} title="Edit">
        <Pencil size={16} />
      </button>
      <button className="icon-button" onClick={onDelete} title="Delete">
        <Trash2 size={16} />
      </button>
    </div>
  );
}

function Busy() {
  return (
    <div className="fixed right-5 top-5 z-50 flex items-center gap-2 rounded-md border border-[#d4af37]/40 bg-[#0b3d2e]/90 px-3 py-2 text-sm font-black text-white">
      <Loader2 className="animate-spin" size={16} /> Working
    </div>
  );
}

function Toast({ message, onClose }: { message?: string | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.button
          className="fixed bottom-5 left-1/2 z-50 w-[min(92vw,34rem)] -translate-x-1/2 rounded-md border border-[#d4af37]/60 bg-[#0b3d2e] px-4 py-3 text-left text-sm font-black text-white"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          onClick={onClose}
        >
          {message}
        </motion.button>
      )}
    </AnimatePresence>
  );
}
