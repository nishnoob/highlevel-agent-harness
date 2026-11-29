import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { SkillDashboardItem } from "@/lib/skills/dashboard-types";

import {
  SkillSettingsForm,
  type SkillCalendarOption,
} from "@/components/config/skill-settings-form";

type SkillCardProps = {
  skill: SkillDashboardItem;
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  toggling: boolean;
  settingsSaving: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onSaveSettings: (
    settings: Record<string, unknown>,
  ) => Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }>;
};

export function SkillCard({
  skill,
  calendars,
  calendarsLoadError,
  toggling,
  settingsSaving,
  onEnabledChange,
  onSaveSettings,
}: SkillCardProps) {
  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-base">{skill.name}</CardTitle>
            <CardDescription>{skill.description}</CardDescription>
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
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-medium">Tools</p>
          {skill.tools.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tools declared for this skill.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {skill.tools.map((tool) => (
                <li key={tool.name} className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" title={tool.description}>
                    {tool.name}
                  </Badge>
                  {tool.description ? (
                    <span className="text-xs text-muted-foreground">{tool.description}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-medium">Settings</p>
          <SkillSettingsForm
            skill={skill}
            calendars={calendars}
            calendarsLoadError={calendarsLoadError}
            onSave={onSaveSettings}
            disabled={settingsSaving}
          />
        </div>
      </CardContent>
    </Card>
  );
}