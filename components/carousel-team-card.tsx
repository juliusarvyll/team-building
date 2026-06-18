"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Shuffle, Users } from "lucide-react";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";
import { cn } from "@/lib/utils";

interface TeamMember {
  id: number;
  fullName: string;
  avatarUrl: string | null;
}

interface CarouselTeamCardProps {
  team: {
    id: number;
    name: string;
    color: string;
    maxMembers: number;
    members: TeamMember[];
  };
  isFocused: boolean;
  isRoulette: boolean;
  isTarget: boolean;
  isBusy: boolean;
  floatingNames: Array<{
    id: number;
    name: string;
    x: number;
    y: number;
    size: number;
    opacity: number;
    blur: number;
  }>;
  onAssign: () => void;
  onClick: () => void;
}

export function CarouselTeamCard({
  team,
  isFocused,
  isRoulette,
  isTarget,
  isBusy,
  floatingNames,
  onAssign,
  onClick,
}: CarouselTeamCardProps) {
  const progress = (team.members.length / team.maxMembers) * 100;
  const isFull = team.members.length >= team.maxMembers;

  return (
    <motion.div
      onClick={onClick}
      animate={{
        scale: isFocused ? 1 : 0.75,
        opacity: isFocused ? 1 : 0.3,
        filter: isFocused ? "blur(0px) brightness(1)" : "blur(4px) brightness(0.7)",
      }}
      transition={{ duration: 0.7, ease: [0.4, 0.0, 0.2, 1] }}
      className={cn(
        "relative flex h-[85vh] w-[min(70vw,900px)] shrink-0 cursor-pointer flex-col overflow-hidden rounded-3xl p-8 shadow-2xl",
        isFocused ? "glass" : "bg-card/20",
        isTarget && "ring-4 ring-primary ring-offset-4"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div
            className="h-14 w-14 rounded-xl shadow-lg"
            style={{ backgroundColor: team.color }}
          />
          <div>
            <h2 className="text-3xl font-bold text-foreground">{team.name}</h2>
            <p className="text-sm text-muted">
              {team.members.length} / {team.maxMembers} members
            </p>
          </div>
        </div>
        <Badge variant={isFull ? "success" : "secondary"} className="text-sm">
          {isFull ? "Full" : `${team.maxMembers - team.members.length} slots`}
        </Badge>
      </div>

      {/* Progress */}
      <div className="mt-6 mb-8">
        <Progress value={progress} max={100} className="h-3" />
      </div>

      {/* Member List */}
      <div className="mb-6 flex-1 space-y-2 overflow-y-auto">
        {team.members.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted opacity-50">
            <Users className="h-16 w-16 mb-3" />
            <p>No members yet</p>
          </div>
        ) : (
          team.members.map((member, index) => (
            <motion.div
              key={member.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="flex items-center gap-3 rounded-xl bg-card/50 p-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
                {member.fullName.split(" ").map((n) => n[0]).slice(0, 2).join("")}
              </div>
              <span className="font-medium text-foreground">{member.fullName}</span>
            </motion.div>
          ))
        )}
      </div>

      {/* Action Button */}
      {isFocused && (
        <Button
          onClick={onAssign}
          disabled={isBusy || isFull || isRoulette}
          className="w-full"
          size="lg"
        >
          {isTarget ? (
            <>
              <div className="spinner">
                <Shuffle className="h-5 w-5" />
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
      )}
    </motion.div>
  );
}
