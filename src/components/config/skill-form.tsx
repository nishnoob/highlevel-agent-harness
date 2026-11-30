"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToolSettingsFields, type SkillCalendarOption, type SkillUserOption } from "@/components/config/tool-settings-fields";
import { cn } from "@/lib/utils";
import {
  buildSettingsFormSchema,
  createSkillFormSchema,
  groupKeyForTool,
  primaryToolForGroup,
  skillFormSchema,
  toolSettingsRecordFromGroups,
  type SkillDashboardItem,
  type SkillFormValues,
  type ToolSettingsGroup,
} from "@/lib/skills/dashboard-types";

type SkillFormProps = {
  mode: "edit" | "create";
  skill?: SkillDashboardItem;
  toolSettingsGroups: ToolSettingsGroup[];
  availableTools: SkillDashboardItem["availableTools"];
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  users: SkillUserOption[];
  usersLoadError: string | null;
  disabled?: boolean;
  onSave: (values: SkillFormValues) => Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }>;
  onCancel?: () => void;
};

function buildDefaultValues(
  mode: SkillFormProps["mode"],
  skill: SkillDashboardItem | undefined,
  toolSettingsGroups: ToolSettingsGroup[],
): SkillFormValues {
  if (mode === "create") {
    return {
      name: "",
      instructions: "",
      tools: [],
      toolSettings: toolSettingsRecordFromGroups(toolSettingsGroups),
    };
  }
  return {
    ...(skill?.isBuiltin ? {} : { name: skill?.name ?? "" }),
    instructions: skill?.instructions ?? "",
    tools: [...(skill?.tools ?? [])],
    toolSettings: toolSettingsRecordFromGroups(toolSettingsGroups),
  };
}

function resetKey(skill: SkillDashboardItem | undefined, groups: ToolSettingsGroup[]): string {
  return `${skill?.id ?? "create"}:${JSON.stringify(groups.map((g) => [g.key, g.values]))}:${skill?.instructions}:${skill?.tools?.join(",")}`;
}

export function SkillForm({
  mode,
  skill,
  toolSettingsGroups,
  availableTools,
  calendars,
  calendarsLoadError,
  users,
  usersLoadError,
  disabled,
  onSave,
  onCancel,
}: SkillFormProps) {
  const defaultValues = buildDefaultValues(mode, skill, toolSettingsGroups);
  const form = useForm<SkillFormValues>({ defaultValues });
  const syncKey = resetKey(skill, toolSettingsGroups);

  useEffect(() => {
    form.reset(buildDefaultValues(mode, skill, toolSettingsGroups));
  }, [syncKey, mode]);

  function applyServerFieldErrors(fieldErrors: Record<string, string[]>) {
    for (const [key, messages] of Object.entries(fieldErrors)) {
      if (!messages?.[0]) continue;
      form.setError(key as never, { message: messages[0] });
    }
  }

  async function handleSubmit(values: SkillFormValues) {
    const schema = mode === "create" ? createSkillFormSchema : skillFormSchema;
    const base = schema.safeParse(values);
    if (!base.success) {
      const flat = base.error.flatten().fieldErrors as Record<string, string[]>;
      applyServerFieldErrors(flat);
      return;
    }

    const selected = new Set(values.tools);
    let invalid = false;
    for (const group of toolSettingsGroups) {
      if (!group.toolNames.some((t) => selected.has(t)) || group.fields.length === 0) continue;
      const groupSchema = buildSettingsFormSchema(group.fields);
      const groupValues = values.toolSettings[group.key] ?? {};
      const parsed = groupSchema.safeParse(groupValues);
      if (!parsed.success) {
        invalid = true;
        const flat = parsed.error.flatten().fieldErrors as Record<string, string[]>;
        for (const [fieldKey, messages] of Object.entries(flat)) {
          if (messages?.[0]) {
            form.setError(`toolSettings.${group.key}.${fieldKey}` as never, { message: messages[0] });
          }
        }
      }
    }
    if (invalid) return;

    const result = await onSave(values);
    if (!result.ok && result.fieldErrors) {
      applyServerFieldErrors(result.fieldErrors);
    } else if (result.ok) {
      form.reset(values);
    }
  }

  const showDirtyHint = form.formState.isDirty;
  const toolsLocked = mode === "edit" && Boolean(skill?.isBuiltin);

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6 pt-0">
          {mode === "edit" && !skill?.isBuiltin ? (
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} placeholder="Skill display name" disabled={disabled} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}

          {mode === "create" ? (
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} placeholder="e.g. Test drive follow-up" disabled={disabled} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}

          <FormField
            control={form.control}
            name="instructions"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Instructions</FormLabel>
                <p className="text-xs text-muted-foreground">
                  Appended to the system prompt for every turn while this skill is enabled.
                </p>
                <FormControl>
                  <Textarea
                    {...field}
                    className="min-h-48 resize-y"
                    placeholder="Full skill instructions for the agent"
                    disabled={disabled}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="tools"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tools</FormLabel>
                <p className="text-xs text-muted-foreground">
                  {toolsLocked
                    ? "Tool assignment is fixed for built-in skills. You can still edit tool settings below."
                    : "Registered tools this skill may use during a turn."}
                </p>
                {availableTools.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No assignable tools are registered.</p>
                ) : (
                  <div className="space-y-4 rounded-md border p-3">
                    {availableTools.map((tool) => {
                      const checked = field.value.includes(tool.name);
                      const groupKey = groupKeyForTool(tool.name, toolSettingsGroups);
                      const group = groupKey ? toolSettingsGroups.find((g) => g.key === groupKey) : undefined;
                      const primary =
                        group && groupKey ? primaryToolForGroup(group, field.value) === tool.name : false;
                      const secondary =
                        checked && group && group.fields.length > 0 && !primary && groupKey !== null;
                      const primaryName = group && groupKey ? primaryToolForGroup(group, field.value) : null;

                      return (
                        <div key={tool.name} className="space-y-2">
                          <label
                            className={cn(
                              "flex items-start gap-3 text-sm",
                              toolsLocked || disabled ? "cursor-default" : "cursor-pointer",
                            )}
                          >
                            <Checkbox
                              checked={checked}
                              disabled={disabled || toolsLocked}
                              onCheckedChange={(value) => {
                                if (toolsLocked) return;
                                const next =
                                  value === true
                                    ? [...field.value, tool.name]
                                    : field.value.filter((n) => n !== tool.name);
                                field.onChange(next);
                              }}
                            />
                            <span className="min-w-0 space-y-0.5">
                              <span className="font-medium">{tool.name}</span>
                              {tool.description ? (
                                <span className="block text-xs text-muted-foreground">{tool.description}</span>
                              ) : null}
                            </span>
                          </label>
                          {checked && primary && group && groupKey ? (
                            <ToolSettingsFields
                              control={form.control}
                              groupKey={groupKey}
                              fields={group.fields}
                              calendars={calendars}
                              calendarsLoadError={calendarsLoadError}
                              users={users}
                              usersLoadError={usersLoadError}
                              disabled={disabled}
                            />
                          ) : null}
                          {secondary && primaryName ? (
                            <p className="ml-7 text-xs text-muted-foreground">
                              Uses the same settings as {primaryName}.
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="shrink-0 border-t bg-background/95 px-6 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {showDirtyHint ? "Unsaved changes" : "All changes saved"}
            </p>
            <div className="flex gap-2">
              {mode === "create" && onCancel ? (
                <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={disabled}>
                  Cancel
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled || !showDirtyHint}
                  onClick={() => form.reset(buildDefaultValues(mode, skill, toolSettingsGroups))}
                >
                  Discard
                </Button>
              )}
              <Button type="submit" size="sm" disabled={disabled || form.formState.isSubmitting || !showDirtyHint}>
                {form.formState.isSubmitting
                  ? mode === "create"
                    ? "Creating…"
                    : "Saving…"
                  : mode === "create"
                    ? "Create skill"
                    : "Save skill"}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
}