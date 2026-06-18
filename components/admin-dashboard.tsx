"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { create } from "zustand";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Upload,
  Download,
  RotateCcw,
  Undo2,
  School,
  BarChart3,
  Sparkles,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "./ui/card";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import { PremiumBackground } from "./premium-background";
import { participantSchema, teamSchema } from "@/lib/schemas";
import type { AppStateDTO, ParticipantDTO, TeamDTO } from "@/lib/types";
import { z } from "zod";

type TeamFormInput = z.input<typeof teamSchema>;
type TeamFormValues = z.output<typeof teamSchema>;
type ParticipantFormInput = z.input<typeof participantSchema>;
type ParticipantFormValues = z.output<typeof participantSchema>;

const schoolPalette = [
  { name: "Red", value: "#ef4444" },
  { name: "Green", value: "#22c55e" },
  { name: "Blue", value: "#3b82f6" },
  { name: "Yellow", value: "#eab308" },
  { name: "Pink", value: "#ec4899" },
  { name: "Purple", value: "#a855f7" },
  { name: "Gray", value: "#6b7280" },
  { name: "Maroon", value: "#881337" },
  { name: "Orange", value: "#f97316" },
  { name: "Brown", value: "#92400e" },
];

type UiStore = {
  selectedSessionId?: number;
  setSelectedSessionId: (id: number) => void;
};

const useUiStore = create<UiStore>((set) => ({
  selectedSessionId: undefined,
  setSelectedSessionId: (id) => set({ selectedSessionId: id }),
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
      teamsCount: teams.length,
      assignmentPercent: total ? Math.round((assigned / total) * 100) : 0,
    };
  }, [stateQuery.data]);

  return { stateQuery, state: stateQuery.data, updateState, stats, setSelectedSessionId };
}

export function AdminDashboard() {
  const [editingTeam, setEditingTeam] = useState<TeamDTO | null>(null);
  const [editingParticipant, setEditingParticipant] = useState<ParticipantDTO | null>(null);
  const [importText, setImportText] = useState("");
  const [showImport, setShowImport] = useState(false);
  const { stateQuery, state, updateState, stats } = useRandomizerState();

  const teamForm = useForm<TeamFormInput, unknown, TeamFormValues>({
    resolver: zodResolver(teamSchema),
    defaultValues: {
      name: "",
      color: schoolPalette[0].value,
      maxMembers: 8,
      sessionId: state?.session.id,
    },
  });

  const participantForm = useForm<ParticipantFormInput, unknown, ParticipantFormValues>({
    resolver: zodResolver(participantSchema),
    defaultValues: {
      fullName: "",
      avatarUrl: "",
      sessionId: state?.session.id,
    },
  });

  useEffect(() => {
    if (editingTeam) {
      teamForm.reset({
        name: editingTeam.name,
        color: editingTeam.color,
        maxMembers: editingTeam.maxMembers,
        sessionId: state?.session.id,
      });
    }
  }, [editingTeam, state?.session.id, teamForm]);

  useEffect(() => {
    if (editingParticipant) {
      participantForm.reset({
        fullName: editingParticipant.fullName,
        avatarUrl: editingParticipant.avatarUrl ?? "",
        sessionId: state?.session.id,
      });
    }
  }, [editingParticipant, state?.session.id, participantForm]);

  const saveTeam = useMutation({
    mutationFn: async (values: TeamFormValues) =>
      editingTeam?.id
        ? api<AppStateDTO>(`/api/teams/${editingTeam.id}`, { method: "PATCH", body: JSON.stringify({ ...values, sessionId: state?.session.id }) })
        : api<AppStateDTO>("/api/teams", { method: "POST", body: JSON.stringify({ ...values, sessionId: state?.session.id }) }),
    onSuccess: (nextState) => {
      updateState(nextState);
      setEditingTeam(null);
      teamForm.reset();
    },
  });

  const deleteTeam = useMutation({
    mutationFn: (teamId: number) => api<AppStateDTO>(`/api/teams/${teamId}`, { method: "DELETE" }),
    onSuccess: updateState,
  });

  const saveParticipant = useMutation({
    mutationFn: (values: ParticipantFormValues) =>
      editingParticipant?.id
        ? api<AppStateDTO>(`/api/participants/${editingParticipant.id}`, { method: "PATCH", body: JSON.stringify({ ...values, sessionId: state?.session.id }) })
        : api<AppStateDTO>("/api/participants", { method: "POST", body: JSON.stringify({ ...values, sessionId: state?.session.id }) }),
    onSuccess: (nextState) => {
      updateState(nextState);
      setEditingParticipant(null);
      participantForm.reset({ fullName: "", avatarUrl: "" });
    },
  });

  const deleteParticipant = useMutation({
    mutationFn: (participantId: number) => api<AppStateDTO>(`/api/participants/${participantId}`, { method: "DELETE" }),
    onSuccess: updateState,
  });

  const resetAssignments = useMutation({
    mutationFn: () => api<AppStateDTO>("/api/assignments/reset", { method: "POST", body: JSON.stringify({ sessionId: state?.session.id }) }),
    onSuccess: updateState,
  });

  const autoFill = useMutation({
    mutationFn: () => api<AppStateDTO>("/api/assignments/autofill", { method: "POST", body: JSON.stringify({ sessionId: state?.session.id }) }),
    onSuccess: updateState,
  });

  const handleImport = () => {
    const names = importText
      .split(/[\n]+/)
      .map(n => n.trim())
      .filter(n => n.length > 0);
    
    if (names.length === 0) return;

    const participants = names.map(fullName => ({ fullName, avatarUrl: "" }));
    
    api<AppStateDTO>("/api/participants", {
      method: "POST",
      body: JSON.stringify({ participants, sessionId: state?.session.id }),
    }).then(nextState => {
      updateState(nextState);
      setImportText("");
      setShowImport(false);
    });
  };

  return (
    <>
      <PremiumBackground />
      <div className="relative min-h-screen">
        <div className="relative z-10 mx-auto max-w-[1920px] px-4 py-6 sm:px-8 lg:px-12">
          {/* Header */}
          <header className="glass mb-6 rounded-2xl p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary shadow-lg">
                  <School className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-primary">Admin Dashboard</h1>
                  <p className="text-sm text-muted">Manage teams and participants</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => resetAssignments.mutate()}>
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </Button>
                <Button size="sm" onClick={() => autoFill.mutate()}>
                  <Sparkles className="h-4 w-4" />
                  Auto Fill
                </Button>
              </div>
            </div>
          </header>

          {/* Stats Cards */}
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted">Total Participants</p>
                    <p className="text-3xl font-bold text-primary">{stats.total}</p>
                  </div>
                  <Users className="h-8 w-8 text-muted" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted">Assigned</p>
                    <p className="text-3xl font-bold text-secondary">{stats.assigned}</p>
                  </div>
                  <BarChart3 className="h-8 w-8 text-muted" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted">Teams</p>
                    <p className="text-3xl font-bold text-primary">{stats.teamsCount}</p>
                  </div>
                  <School className="h-8 w-8 text-muted" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div>
                  <p className="mb-2 text-sm font-medium text-muted">Progress</p>
                  <Progress value={stats.assignmentPercent} max={100} />
                  <p className="mt-2 text-right text-sm font-bold text-primary">{stats.assignmentPercent}%</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Teams Section */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Teams</CardTitle>
                    <CardDescription>Manage team configuration</CardDescription>
                  </div>
                  <Button size="sm" onClick={() => setEditingTeam({} as TeamDTO)}>
                    <Plus className="h-4 w-4" />
                    Add Team
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {state?.teams.map((team) => (
                    <div key={team.id} className="glass flex items-center justify-between rounded-xl p-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg shadow-md" style={{ backgroundColor: team.color }} />
                        <div>
                          <p className="font-semibold text-foreground">{team.name}</p>
                          <p className="text-sm text-muted">
                            {team.members.length}/{team.maxMembers} members
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="ghost" size="icon" onClick={() => setEditingTeam(team)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteTeam.mutate(team.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {editingTeam && (
                  <form onSubmit={teamForm.handleSubmit((values) => saveTeam.mutate(values))} className="mt-4 space-y-3 rounded-xl bg-primary/5 p-4">
                    <Input {...teamForm.register("name")} placeholder="Team Name" />
                    <select {...teamForm.register("color")} className="input">
                      {schoolPalette.map((color) => (
                        <option key={color.value} value={color.value}>
                          {color.name}
                        </option>
                      ))}
                    </select>
                    <Input {...teamForm.register("maxMembers", { valueAsNumber: true })} type="number" placeholder="Max Members" />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm">
                        Save
                      </Button>
                      <Button type="button" variant="secondary" size="sm" onClick={() => setEditingTeam(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>

            {/* Participants Section */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Participants</CardTitle>
                    <CardDescription>Manage participant roster</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setShowImport(!showImport)}>
                      <Upload className="h-4 w-4" />
                      Import
                    </Button>
                    <Button size="sm" onClick={() => setEditingParticipant({} as ParticipantDTO)}>
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {showImport && (
                  <div className="mb-4 space-y-3 rounded-xl bg-primary/5 p-4">
                    <textarea
                      value={importText}
                      onChange={(e) => setImportText(e.target.value)}
                      placeholder="Paste names, one per line..."
                      className="input min-h-[120px] w-full resize-none"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={handleImport}>
                        Import Names
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => { setShowImport(false); setImportText(""); }}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
                <div className="max-h-[500px] space-y-2 overflow-y-auto">
                  {state?.participants.map((participant) => (
                    <div key={participant.id} className="glass flex items-center justify-between rounded-xl p-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
                          {participant.fullName.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{participant.fullName}</p>
                          {participant.assigned && <Badge variant="success" className="text-xs">Assigned</Badge>}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="ghost" size="icon" onClick={() => setEditingParticipant(participant)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteParticipant.mutate(participant.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {editingParticipant && (
                  <form onSubmit={participantForm.handleSubmit((values) => saveParticipant.mutate(values))} className="mt-4 space-y-3 rounded-xl bg-primary/5 p-4">
                    <Input {...participantForm.register("fullName")} placeholder="Full Name" />
                    <Input {...participantForm.register("avatarUrl")} placeholder="Avatar URL (optional)" />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm">
                        Save
                      </Button>
                      <Button type="button" variant="secondary" size="sm" onClick={() => setEditingParticipant(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
