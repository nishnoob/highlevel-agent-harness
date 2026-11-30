import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SkillForm } from "@/components/config/skill-form";
import type { SkillCalendarOption, SkillUserOption } from "@/components/config/tool-settings-fields";
import { Switch } from "@/components/ui/switch";
import type { SkillDashboardItem, SkillFormValues, ToolSettingsGroup } from "@/lib/skills/dashboard-types";

type SkillCardProps = {
  skill: SkillDashboardItem;
  toolSettingsGroups: ToolSettingsGroup[];
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  users: SkillUserOption[];
  usersLoadError: string | null;
  toggling: boolean;
  saving: boolean;
  deleting: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onSave: (values: SkillFormValues) => Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }>;
  onDelete: () => Promise<{ ok: boolean }>;
};

export function SkillCard({
  skill,
  toolSettingsGroups,
  calendars,
  calendarsLoadError,
  users,
  usersLoadError,
  toggling,
  saving,
  deleting,
  onEnabledChange,
  onSave,
  onDelete,
}: SkillCardProps) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function confirmDelete() {
    const result = await onDelete();
    if (result.ok) {
      setDeleteOpen(false);
    }
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-4 px-6 pt-6">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{skill.name}</h2>
          {skill.isBuiltin ? (
            <p className="text-xs text-muted-foreground">Built-in skill</p>
          ) : (
            <p className="text-xs text-muted-foreground">Custom skill</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!skill.isBuiltin ? (
            <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <AlertDialogTrigger asChild>
                <Button type="button" size="sm" variant="destructive" disabled={deleting}>
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this skill?</AlertDialogTitle>
                  <AlertDialogDescription>
                    &quot;{skill.name}&quot; will be removed. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={confirmDelete} disabled={deleting}>
                    {deleting ? "Deleting…" : "Delete"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}
          <span className="text-xs text-muted-foreground">{skill.enabled ? "Enabled" : "Disabled"}</span>
          <Switch
            checked={skill.enabled}
            disabled={toggling}
            onCheckedChange={onEnabledChange}
            aria-label={`Toggle ${skill.name}`}
          />
        </div>
      </div>

      <SkillForm
        mode="edit"
        skill={skill}
        toolSettingsGroups={toolSettingsGroups}
        availableTools={skill.availableTools}
        calendars={calendars}
        calendarsLoadError={calendarsLoadError}
        users={users}
        usersLoadError={usersLoadError}
        disabled={saving}
        onSave={onSave}
      />
    </div>
  );
}