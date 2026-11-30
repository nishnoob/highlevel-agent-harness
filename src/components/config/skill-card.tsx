import { Switch } from "@/components/ui/switch";
import type { SkillDashboardItem, SkillTextFormValues } from "@/lib/skills/dashboard-types";

import { SkillTextForm } from "@/components/config/skill-text-form";
import {
  SkillSettingsForm,
  type SkillCalendarOption,
  type SkillUserOption,
} from "@/components/config/skill-settings-form";

type SkillCardProps = {
  skill: SkillDashboardItem;
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  users: SkillUserOption[];
  usersLoadError: string | null;
  toggling: boolean;
  textSaving: boolean;
  settingsSaving: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onSaveText: (
    values: SkillTextFormValues,
  ) => Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }>;
  onSaveSettings: (
    settings: Record<string, unknown>,
  ) => Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }>;
};

export function SkillCard({
  skill,
  calendars,
  calendarsLoadError,
  users,
  usersLoadError,
  toggling,
  textSaving,
  settingsSaving,
  onEnabledChange,
  onSaveText,
  onSaveSettings,
}: SkillCardProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{skill.name}</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{skill.enabled ? "Enabled" : "Disabled"}</span>
          <Switch
            checked={skill.enabled}
            disabled={toggling}
            onCheckedChange={onEnabledChange}
            aria-label={`Toggle ${skill.name}`}
          />
        </div>
      </div>

      <div className="space-y-2 border-t pt-4">
        <p className="text-sm font-medium">Skill text</p>
        <SkillTextForm skill={skill} onSave={onSaveText} disabled={textSaving} />
      </div>

      <div className="space-y-2 border-t pt-4">
        <p className="text-sm font-medium">Settings</p>
        <SkillSettingsForm
          skill={skill}
          calendars={calendars}
          calendarsLoadError={calendarsLoadError}
          users={users}
          usersLoadError={usersLoadError}
          onSave={onSaveSettings}
          disabled={settingsSaving}
        />
      </div>
    </div>
  );
}