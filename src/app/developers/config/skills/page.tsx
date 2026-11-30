"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Plus, Puzzle } from "lucide-react";
import { toast } from "sonner";

import { SkillCard } from "@/components/config/skill-card";
import { SkillForm } from "@/components/config/skill-form";
import { SkillsSkeleton } from "@/components/config/skills-skeleton";
import { DevelopersShell } from "@/components/developers/developers-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SkillDashboardItem, SkillFormValues, ToolSettingsGroup } from "@/lib/skills/dashboard-types";
import { cn } from "@/lib/utils";

type SkillsApiResponse = {
  skills?: SkillDashboardItem[];
  toolSettingsGroups?: ToolSettingsGroup[];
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
  toolSettingsGroups?: ToolSettingsGroup[];
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

type CreateSkillApiResponse = {
  skill?: SkillDashboardItem;
  toolSettingsGroups?: ToolSettingsGroup[];
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

const CREATE_MODE = "__create__";

export default function AgentConfigSkillsPage() {
  const [skills, setSkills] = useState<SkillDashboardItem[]>([]);
  const [toolSettingsGroups, setToolSettingsGroups] = useState<ToolSettingsGroup[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [togglingSkillIds, setTogglingSkillIds] = useState<Record<string, boolean>>({});
  const [savingSkillIds, setSavingSkillIds] = useState<Record<string, boolean>>({});
  const [deletingSkillIds, setDeletingSkillIds] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);

  const [calendars, setCalendars] = useState<Array<{ id: string; name: string }>>([]);
  const [calendarsLoadError, setCalendarsLoadError] = useState<string | null>(null);
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string | null }>>([]);
  const [usersLoadError, setUsersLoadError] = useState<string | null>(null);

  const [availableTools, setAvailableTools] = useState<SkillDashboardItem["availableTools"]>([]);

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
          setToolSettingsGroups(data.toolSettingsGroups ?? []);
          if (list[0]?.availableTools) {
            setAvailableTools(list[0].availableTools);
          }
          const fromUrl = new URLSearchParams(window.location.search).get("skill");
          setSelectedSkillId((prev) => {
            if (prev === CREATE_MODE) return CREATE_MODE;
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

  function applyMutationResponse(data: { skill?: SkillDashboardItem; toolSettingsGroups?: ToolSettingsGroup[] }) {
    if (data.skill) {
      replaceSkill(data.skill);
    }
    if (data.toolSettingsGroups) {
      setToolSettingsGroups(data.toolSettingsGroups);
    }
  }

  function selectSkill(skillId: string | typeof CREATE_MODE) {
    setSelectedSkillId(skillId);
    const url = new URL(window.location.href);
    if (skillId === CREATE_MODE) {
      url.searchParams.delete("skill");
    } else {
      url.searchParams.set("skill", skillId);
    }
    window.history.replaceState(null, "", url);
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

    applyMutationResponse(data);
    setSkillsError(null);
  }

  async function handleSkillSave(
    skillId: string,
    values: SkillFormValues,
  ): Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }> {
    setSavingSkillIds((prev) => ({ ...prev, [skillId]: true }));

    const body: Record<string, unknown> = {
      instructions: values.instructions,
      tools: values.tools,
      toolSettings: values.toolSettings,
    };
    if (values.name !== undefined) {
      body.name = values.name;
    }

    const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as PatchSkillApiResponse;

    setSavingSkillIds((prev) => {
      const next = { ...prev };
      delete next[skillId];
      return next;
    });

    if (!res.ok) {
      toast.error(data.error ?? "Could not save skill");
      return {
        ok: false,
        fieldErrors: data.fieldErrors,
      };
    }

    applyMutationResponse(data);
    setSkillsError(null);
    toast.success("Skill saved");
    return { ok: true };
  }

  async function handleSkillDelete(skillId: string): Promise<{ ok: boolean }> {
    setDeletingSkillIds((prev) => ({ ...prev, [skillId]: true }));

    const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
      method: "DELETE",
    });
    const data = (await res.json()) as { error?: string };

    setDeletingSkillIds((prev) => {
      const next = { ...prev };
      delete next[skillId];
      return next;
    });

    if (!res.ok) {
      toast.error(data.error ?? "Could not delete skill");
      return { ok: false };
    }

    setSkills((prev) => {
      const next = prev.filter((s) => s.id !== skillId);
      if (selectedSkillId === skillId) {
        setSelectedSkillId(next[0]?.id ?? null);
      }
      return next;
    });
    toast.success("Skill deleted");
    return { ok: true };
  }

  async function handleCreateSkill(
    values: SkillFormValues,
  ): Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }> {
    setCreating(true);

    const res = await fetch("/api/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = (await res.json()) as CreateSkillApiResponse;

    setCreating(false);

    if (!res.ok || !data.skill) {
      toast.error(data.error ?? "Could not create skill");
      return {
        ok: false,
        fieldErrors: data.fieldErrors,
      };
    }

    setSkills((prev) => [...prev, data.skill!]);
    applyMutationResponse(data);
    selectSkill(data.skill!.id);
    toast.success("Skill created");
    return { ok: true };
  }

  const showMainPanel = skillsLoading || skills.length > 0 || selectedSkillId === CREATE_MODE;

  return (
    <DevelopersShell active="config-skills">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <header className="mb-4 flex shrink-0 items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Skills</h1>
            <p className="text-sm text-muted-foreground">
              Enable skills, edit instructions, assign tools, and configure tool settings.
            </p>
          </div>
          {!skillsLoading ? (
            <Button type="button" size="sm" className="shrink-0 gap-2" onClick={() => selectSkill(CREATE_MODE)}>
              <Plus className="size-4" aria-hidden />
              Add skill
            </Button>
          ) : null}
        </header>

        {skillsLoading ? (
          <SkillsSkeleton />
        ) : skills.length === 0 && selectedSkillId !== CREATE_MODE ? (
          <div className="rounded-lg border border-dashed p-6 text-center">
            <p className="text-sm font-medium">No skills yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Add a custom skill or run database migrations.</p>
            <Button type="button" className="mt-4" size="sm" onClick={() => selectSkill(CREATE_MODE)}>
              <Plus className="size-4" aria-hidden />
              Add skill
            </Button>
          </div>
        ) : showMainPanel ? (
          <div className="flex min-h-0 flex-1 overflow-hidden rounded-lg border">
            <ul className="flex w-[20%] shrink-0 flex-col divide-y overflow-y-auto border-r">
              {skills.map((skill) => (
                <li key={skill.id}>
                  <button
                    type="button"
                    onClick={() => selectSkill(skill.id)}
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
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              {skillsError ? (
                <Alert variant="destructive" className="mx-6 mt-6 shrink-0">
                  <AlertCircle className="size-4" />
                  <AlertTitle>Skills error</AlertTitle>
                  <AlertDescription>{skillsError}</AlertDescription>
                </Alert>
              ) : null}
              {selectedSkillId === CREATE_MODE ? (
                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                  <h2 className="shrink-0 px-6 pt-6 text-lg font-semibold">New skill</h2>
                  <SkillForm
                    mode="create"
                    toolSettingsGroups={toolSettingsGroups}
                    availableTools={availableTools}
                    calendars={calendars}
                    calendarsLoadError={calendarsLoadError}
                    users={users}
                    usersLoadError={usersLoadError}
                    disabled={creating}
                    onSave={handleCreateSkill}
                    onCancel={() => selectSkill(skills[0]?.id ?? CREATE_MODE)}
                  />
                </div>
              ) : selectedSkill ? (
                <SkillCard
                  skill={selectedSkill}
                  toolSettingsGroups={toolSettingsGroups}
                  calendars={calendars}
                  calendarsLoadError={calendarsLoadError}
                  users={users}
                  usersLoadError={usersLoadError}
                  toggling={Boolean(togglingSkillIds[selectedSkill.id])}
                  saving={Boolean(savingSkillIds[selectedSkill.id])}
                  deleting={Boolean(deletingSkillIds[selectedSkill.id])}
                  onEnabledChange={(enabled) => handleSkillEnabledChange(selectedSkill.id, enabled)}
                  onSave={(values) => handleSkillSave(selectedSkill.id, values)}
                  onDelete={() => handleSkillDelete(selectedSkill.id)}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </DevelopersShell>
  );
}