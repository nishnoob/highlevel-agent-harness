"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Puzzle } from "lucide-react";
import { toast } from "sonner";

import { SkillCard } from "@/components/config/skill-card";
import { SkillsSkeleton } from "@/components/config/skills-skeleton";
import { DevelopersShell } from "@/components/developers/developers-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { SkillDashboardItem, SkillTextFormValues } from "@/lib/skills/dashboard-types";
import { cn } from "@/lib/utils";

type SkillsApiResponse = {
  skills?: SkillDashboardItem[];
  error?: string;
};

type CalendarsApiResponse = {
  calendars?: Array<{ id: string; name: string }>;
  error?: string;
};

type UsersApiResponse = {
  users?: Array<{ id: string; name: string; email: string | null }>;
  error?: string;
};

type PatchSkillApiResponse = {
  skill?: SkillDashboardItem;
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

export default function AgentConfigSkillsPage() {
  const [skills, setSkills] = useState<SkillDashboardItem[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [togglingSkillIds, setTogglingSkillIds] = useState<Record<string, boolean>>({});
  const [savingSkillIds, setSavingSkillIds] = useState<Record<string, boolean>>({});
  const [savingTextSkillIds, setSavingTextSkillIds] = useState<Record<string, boolean>>({});

  const [calendars, setCalendars] = useState<Array<{ id: string; name: string }>>([]);
  const [calendarsLoadError, setCalendarsLoadError] = useState<string | null>(null);
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string | null }>>([]);
  const [usersLoadError, setUsersLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/skills")
      .then(async (res) => {
        const data = (await res.json()) as SkillsApiResponse;
        if (!res.ok) {
          throw new Error(data.error ?? "Failed to load skills");
        }
        if (!cancelled) {
          const list = data.skills ?? [];
          setSkills(list);
          const fromUrl = new URLSearchParams(window.location.search).get("skill");
          setSelectedSkillId((prev) => {
            const preferred = prev ?? fromUrl;
            if (preferred && list.some((s) => s.id === preferred)) return preferred;
            return list[0]?.id ?? null;
          });
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setSkillsError(e instanceof Error ? e.message : "Failed to load skills");
        }
      })
      .finally(() => {
        if (!cancelled) setSkillsLoading(false);
      });

    fetch("/api/crm/calendars")
      .then(async (res) => {
        const data = (await res.json()) as CalendarsApiResponse;
        if (!res.ok) {
          if (!cancelled) {
            setCalendarsLoadError(data.error ?? "Could not load calendars");
            setCalendars([]);
          }
          return;
        }
        if (!cancelled) {
          setCalendarsLoadError(null);
          setCalendars(data.calendars ?? []);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setCalendarsLoadError(e instanceof Error ? e.message : "Could not load calendars");
        }
      });

    fetch("/api/crm/users")
      .then(async (res) => {
        const data = (await res.json()) as UsersApiResponse;
        if (!res.ok) {
          if (!cancelled) {
            setUsersLoadError(data.error ?? "Could not load users");
            setUsers([]);
          }
          return;
        }
        if (!cancelled) {
          setUsersLoadError(null);
          setUsers(data.users ?? []);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setUsersLoadError(e instanceof Error ? e.message : "Could not load users");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedSkill = skills.find((s) => s.id === selectedSkillId) ?? null;

  function replaceSkill(updated: SkillDashboardItem) {
    setSkills((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }

  async function handleSkillEnabledChange(skillId: string, enabled: boolean) {
    const previous = skills.find((s) => s.id === skillId);
    if (!previous) return;

    setSkills((prev) => prev.map((s) => (s.id === skillId ? { ...s, enabled } : s)));
    setTogglingSkillIds((prev) => ({ ...prev, [skillId]: true }));

    const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    const data = (await res.json()) as PatchSkillApiResponse;

    setTogglingSkillIds((prev) => {
      const next = { ...prev };
      delete next[skillId];
      return next;
    });

    if (!res.ok || !data.skill) {
      setSkills((prev) => prev.map((s) => (s.id === skillId ? previous : s)));
      const message = data.error ?? "Could not update skill";
      setSkillsError(message);
      toast.error(message);
      return;
    }

    replaceSkill(data.skill);
    setSkillsError(null);
  }

  async function handleSkillSettingsSave(
    skillId: string,
    settings: Record<string, unknown>,
  ): Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }> {
    setSavingSkillIds((prev) => ({ ...prev, [skillId]: true }));

    const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings }),
    });
    const data = (await res.json()) as PatchSkillApiResponse;

    setSavingSkillIds((prev) => {
      const next = { ...prev };
      delete next[skillId];
      return next;
    });

    if (!res.ok) {
      toast.error(data.error ?? "Could not save skill settings");
      return {
        ok: false,
        fieldErrors: data.fieldErrors,
      };
    }

    if (data.skill) {
      replaceSkill(data.skill);
    }
    setSkillsError(null);
    toast.success("Skill settings saved");
    return { ok: true };
  }

  async function handleSkillTextSave(
    skillId: string,
    values: SkillTextFormValues,
  ): Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }> {
    setSavingTextSkillIds((prev) => ({ ...prev, [skillId]: true }));

    const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: values.summary,
        instructions: values.instructions,
        tools: values.tools,
      }),
    });
    const data = (await res.json()) as PatchSkillApiResponse;

    setSavingTextSkillIds((prev) => {
      const next = { ...prev };
      delete next[skillId];
      return next;
    });

    if (!res.ok) {
      toast.error(data.error ?? "Could not save skill text");
      return {
        ok: false,
        fieldErrors: data.fieldErrors,
      };
    }

    if (data.skill) {
      replaceSkill(data.skill);
    }
    setSkillsError(null);
    toast.success("Skill text saved");
    return { ok: true };
  }

  return (
    <DevelopersShell active="config-skills">
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="mb-4 shrink-0">
          <h1 className="text-2xl font-semibold tracking-tight">Skills</h1>
          <p className="text-sm text-muted-foreground">
            Enable skills, edit catalog summaries and full instructions, assign tools, and configure
            per-skill settings.
          </p>
        </header>

        {skillsLoading ? (
          <SkillsSkeleton />
        ) : skills.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center">
            <p className="text-sm font-medium">No skills registered yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Built-in skills appear here after they are registered in the skills registry.
            </p>
          </div>
        ) : (
          <div className="flex h-[calc(100vh-8rem)] min-h-0 flex-1 overflow-hidden rounded-lg border">
            <ul className="w-[20%] shrink-0 divide-y overflow-y-auto border-r">
              {skills.map((skill) => (
                <li key={skill.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSkillId(skill.id);
                      const url = new URL(window.location.href);
                      url.searchParams.set("skill", skill.id);
                      window.history.replaceState(null, "", url);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-3 text-left text-sm transition-colors",
                      selectedSkillId === skill.id ? "bg-muted/80" : "hover:bg-muted/40",
                    )}
                  >
                    <Puzzle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{skill.name}</span>
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        skill.enabled ? "bg-emerald-500" : "bg-muted-foreground/40",
                      )}
                      aria-hidden
                    />
                  </button>
                </li>
              ))}
            </ul>
            <div className="min-w-0 flex-1 overflow-y-auto p-6">
              {skillsError ? (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="size-4" />
                  <AlertTitle>Skills error</AlertTitle>
                  <AlertDescription>{skillsError}</AlertDescription>
                </Alert>
              ) : null}
              {selectedSkill ? (
                <SkillCard
                  skill={selectedSkill}
                  calendars={calendars}
                  calendarsLoadError={calendarsLoadError}
                  users={users}
                  usersLoadError={usersLoadError}
                  toggling={Boolean(togglingSkillIds[selectedSkill.id])}
                  textSaving={Boolean(savingTextSkillIds[selectedSkill.id])}
                  settingsSaving={Boolean(savingSkillIds[selectedSkill.id])}
                  onEnabledChange={(enabled) => handleSkillEnabledChange(selectedSkill.id, enabled)}
                  onSaveText={(values) => handleSkillTextSave(selectedSkill.id, values)}
                  onSaveSettings={(settings) => handleSkillSettingsSave(selectedSkill.id, settings)}
                />
              ) : null}
            </div>
          </div>
        )}
      </div>
    </DevelopersShell>
  );
}