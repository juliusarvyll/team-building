export type ParticipantDTO = {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  assigned: boolean;
  teamId: number | null;
  createdAt: string;
};

export type TeamDTO = {
  id: number;
  name: string;
  color: string;
  maxMembers: number;
  members: ParticipantDTO[];
};

export type HistoryDTO = {
  id: number;
  action: string;
  participantName: string;
  teamName: string | null;
  createdAt: string;
};

export type SessionDTO = {
  id: number;
  name: string;
};

export type AppStateDTO = {
  session: SessionDTO;
  sessions: SessionDTO[];
  teams: TeamDTO[];
  participants: ParticipantDTO[];
  history: HistoryDTO[];
};
