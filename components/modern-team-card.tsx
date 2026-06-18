"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Shuffle, Users, TrendingUp } from "lucide-react";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";
import { cn } from "@/lib/utils";

interface TeamMember {
  id: number;
  fullName: string;
  avatarUrl: string | null;
}

interface TeamCardProps {
  team: {
    id: number;
    name: string;
    color: string;
    maxMembers: number;
    members: TeamMember[];
  };
  floatingNames?: Array<{
    id: number;
    name: string;
    x: number;
    y: number;
    size: number;
    opacity: number;
    blur: number;
  }>;
  isRoulette: boolean;
  isTarget: boolean;
  isBusy: boolean;
  revealingParticipant?: { fullName: string };
  onAssign: () => void;
}

export function ModernTeamCard({
  team,
  floatingNames = [],
  isRoulette,
  isTarget,
  isBusy,
  revealingParticipant,
  onAssign,
}: TeamCardProps) {
  const progress = (team.members.length / team.maxMembers) * 100;
  const isFull = team.members.length >= team.maxMembers;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "team-card relative overflow-hidden",
        isTarget && "ring-2 ring-primary ring-offset-2"
      )}
    >
      {/* Team Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className="h-10 w-10 rounded-lg shadow-md"
            style={{ backgroundColor: team.color }}
          />
          <div>
            <h3 className="text-lg font-bold text-foreground">{team.name}</h3>
            <p className="text-sm text-muted">
              {team.members.length} / {team.maxMembers} members
            </p>
          </div>
        </div>
        <Badge variant={isFull ? "success" : "secondary"}>
          {isFull ? "Full" : `${team.maxMembers - team.members.length} left`}
        </Badge>
      </div>

      {/* Progress */}
      <div className="mt-4">
        <Progress value={progress} max={100} />
      </div>

      {/* Roulette Zone */}
      <div className="relative my-4 flex min-h-[12rem] items-center justify-center rounded-xl bg-gradient-to-br from-primary/5 to-accent/5 p-4">
        <AnimatePresence mode="wait">
          {revealingParticipant ? (
            <motion.div
              key="reveal"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              className="text-center"
            >
              <div className="text-3xl font-bold text-primary">
                {revealingParticipant.fullName}
              </div>
              <p className="mt-2 text-sm text-muted">Joining {team.name}!</p>
            </motion.div>
          ) : floatingNames.length > 0 ? (
            floatingNames.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{
                  opacity: item.opacity,
                  scale: item.size,
                  x: `${item.x}%`,
                  y: `${item.y}%`,
                }}
                exit={{ opacity: 0, scale: 0.5 }}
                transition={{ duration: 0.3 }}
                className="absolute whitespace-nowrap rounded-lg bg-white/80 px-3 py-2 text-sm font-semibold text-primary shadow-lg backdrop-blur-sm"
                style={{ filter: item.blur ? `blur(${item.blur}px)` : undefined }}
              >
                {item.name}
              </motion.div>
            ))
          ) : team.members.length === 0 ? (
            <div className="text-center text-muted">
              <Users className="mx-auto h-12 w-12 opacity-40" />
              <p className="mt-2 text-sm">No members yet</p>
            </div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Member List */}
      <div className="mb-4 max-h-32 space-y-2 overflow-y-auto">
        <AnimatePresence>
          {team.members.map((member, index) => (
            <motion.div
              key={member.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="flex items-center gap-3 rounded-lg bg-card/50 p-2"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
                {member.fullName
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")}
              </div>
              <span className="text-sm font-medium text-foreground">
                {member.fullName}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Action Button */}
      <Button
        onClick={onAssign}
        disabled={isBusy || isFull || isRoulette}
        className="w-full"
        size="lg"
      >
        {isTarget ? (
          <>
            <div className="spinner">
              <TrendingUp className="h-5 w-5" />
            </div>
            Selecting...
          </>
        ) : (
          <>
            <Shuffle className="h-5 w-5" />
            Random Assign
          </>
        )}
      </Button>
    </motion.div>
  );
}
