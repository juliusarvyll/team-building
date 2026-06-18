"use client";

import { School, Users, TrendingUp } from "lucide-react";
import { PremiumBackground } from "./premium-background";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";
import { cn } from "@/lib/utils";

interface LandingHeaderProps {
  stats: {
    total: number;
    assigned: number;
    remaining: number;
    assignmentPercent: number;
  };
}

export function LandingHeader({ stats }: LandingHeaderProps) {
  return (
    <header className="glass rounded-2xl p-6 shadow-lg">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Title Section */}
        <div className="flex items-center gap-5">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg">
            <School className="h-8 w-8 text-white" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-accent">
              St. Paul University Team Building
            </p>
            <h1 className="mt-1 text-4xl font-bold tracking-tight text-primary sm:text-5xl">
              Team Randomizer
            </h1>
          </div>
        </div>

        {/* Right: Stats Section */}
        <div className="flex gap-4">
          <StatCard
            icon={<Users className="h-5 w-5" />}
            label="Total"
            value={stats.total}
          />
          <StatCard
            icon={<TrendingUp className="h-5 w-5" />}
            label="Assigned"
            value={stats.assigned}
            highlight
          />
          <div className="hidden sm:flex flex-col justify-center min-w-[14rem]">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold text-muted">
              <span>Progress</span>
              <span>{stats.assignmentPercent}%</span>
            </div>
            <Progress value={stats.assignmentPercent} max={100} />
          </div>
        </div>
      </div>

      {/* Mobile Progress */}
      <div className="mt-4 sm:hidden">
        <div className="mb-2 flex items-center justify-between text-sm font-semibold text-muted">
          <span>Assignment Progress</span>
          <span>{stats.assignmentPercent}%</span>
        </div>
        <Progress value={stats.assignmentPercent} max={100} />
      </div>

      {/* Remaining Badge */}
      {stats.remaining > 0 && (
        <div className="mt-4 flex items-center gap-2">
          <Badge variant="secondary">
            {stats.remaining} participant{stats.remaining !== 1 ? "s" : ""} remaining
          </Badge>
        </div>
      )}
    </header>
  );
}

function StatCard({
  icon,
  label,
  value,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl px-4 py-3",
        highlight ? "bg-primary/10" : "bg-card/50"
      )}
    >
      <div
        className={cn(
          "rounded-lg p-2",
          highlight ? "bg-primary text-white" : "bg-muted/20 text-muted"
        )}
      >
        {icon}
      </div>
      <div>
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="text-2xl font-bold text-foreground">{value}</p>
      </div>
    </div>
  );
}
