import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  buildSettingsFormSchema,
  type SettingsField,
  type SkillDashboardItem,
} from "@/lib/skills/dashboard-types";

export type SkillCalendarOption = { id: string; name: string };
export type SkillUserOption = { id: string; name: string; email: string | null };

const UNASSIGNED_USER_VALUE = "__unassigned__";

type SkillSettingsFormProps = {
  skill: SkillDashboardItem;
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  users: SkillUserOption[];
  usersLoadError: string | null;
  onSave: (
    settings: Record<string, unknown>,
  ) => Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }>;
  disabled?: boolean;
};

function defaultValuesFromSkill(skill: SkillDashboardItem): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of skill.settingsFields) {
    const value = skill.settings[field.key];
    if (value !== undefined) {
      out[field.key] = value;
    } else if (field.type === "boolean") {
      out[field.key] = false;
    } else if (field.type === "number") {
      out[field.key] = field.min ?? 0;
    } else {
      out[field.key] = "";
    }
  }
  return out;
}

function formatUserLabel(user: SkillUserOption): string {
  return user.email ? `${user.name} (${user.email})` : user.name;
}

function SettingsFieldControl({
  field,
  formField,
  calendars,
  calendarsLoadError,
  users,
  usersLoadError,
}: {
  field: SettingsField;
  formField: {
    value: unknown;
    onChange: (v: unknown) => void;
  };
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  users: SkillUserOption[];
  usersLoadError: string | null;
}) {
  if (field.type === "boolean") {
    return (
      <Switch
        checked={Boolean(formField.value)}
        onCheckedChange={(checked) => formField.onChange(checked)}
      />
    );
  }

  if (field.ui === "calendar" && calendarsLoadError) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-destructive">
          Could not load calendars: {calendarsLoadError}. Check that the app has the calendar scopes and was
          reinstalled, or paste a calendar ID below.
        </p>
        <FormControl>
          <Input
            placeholder="Calendar ID"
            value={typeof formField.value === "string" ? formField.value : ""}
            onChange={(e) => formField.onChange(e.target.value)}
          />
        </FormControl>
      </div>
    );
  }

  if (field.ui === "calendar") {
    return (
      <div className="space-y-2">
        <Select
          value={typeof formField.value === "string" ? formField.value : ""}
          onValueChange={(val) => formField.onChange(val)}
          disabled={calendars.length === 0}
        >
          <FormControl>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a calendar" />
            </SelectTrigger>
          </FormControl>
          <SelectContent>
            {calendars.map((cal) => (
              <SelectItem key={cal.id} value={cal.id}>
                {cal.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  if (field.ui === "user" && usersLoadError) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-destructive">
          Could not load users: {usersLoadError}. Add the users.readonly scope and reinstall, or paste a User ID
          below.
        </p>
        <FormControl>
          <Input
            placeholder="User ID"
            value={typeof formField.value === "string" ? formField.value : ""}
            onChange={(e) => formField.onChange(e.target.value)}
          />
        </FormControl>
      </div>
    );
  }

  if (field.ui === "user") {
    const raw = typeof formField.value === "string" ? formField.value : "";
    const selectValue = raw.trim() === "" ? UNASSIGNED_USER_VALUE : raw;
    return (
      <Select
        value={selectValue}
        onValueChange={(val) => {
          formField.onChange(val === UNASSIGNED_USER_VALUE ? "" : val);
        }}
        disabled={users.length === 0}
      >
        <FormControl>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a team member" />
          </SelectTrigger>
        </FormControl>
        <SelectContent>
          <SelectItem value={UNASSIGNED_USER_VALUE}>Unassigned (keep current owner)</SelectItem>
          {users.map((user) => (
            <SelectItem key={user.id} value={user.id}>
              {formatUserLabel(user)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.type === "enum" && field.options?.length) {
    return (
      <Select
        value={typeof formField.value === "string" ? formField.value : ""}
        onValueChange={(val) => formField.onChange(val)}
      >
        <FormControl>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={`Choose ${field.label.toLowerCase()}`} />
          </SelectTrigger>
        </FormControl>
        <SelectContent>
          {field.options.map((opt) => (
            <SelectItem key={opt} value={opt}>
              {opt}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.type === "number") {
    return (
      <Input
        type="number"
        min={field.min}
        max={field.max}
        value={typeof formField.value === "number" && !Number.isNaN(formField.value) ? formField.value : ""}
        onChange={(e) => {
          const raw = e.target.value;
          formField.onChange(raw === "" ? "" : Number(raw));
        }}
      />
    );
  }

  return (
    <Input
      value={typeof formField.value === "string" ? formField.value : String(formField.value ?? "")}
      onChange={(e) => formField.onChange(e.target.value)}
      placeholder={field.optional ? "Optional" : undefined}
    />
  );
}

function SkillSettingsFormFields({
  skill,
  calendars,
  calendarsLoadError,
  users,
  usersLoadError,
  onSave,
  disabled,
}: SkillSettingsFormProps) {
  const schema = buildSettingsFormSchema(skill.settingsFields);

  const form = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues: defaultValuesFromSkill(skill),
  });

  useEffect(() => {
    form.reset(defaultValuesFromSkill(skill));
  }, [skill.id, skill.settings]);

  async function handleSubmit(values: Record<string, unknown>) {
    const result = await onSave(values);
    if (!result.ok && result.fieldErrors) {
      for (const [key, messages] of Object.entries(result.fieldErrors)) {
        if (messages?.[0]) {
          form.setError(key, { message: messages[0] });
        }
      }
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        {skill.settingsFields.map((field) => (
          <FormField
            key={field.key}
            control={form.control}
            name={field.key}
            render={({ field: formField }) => (
              <FormItem>
                <FormLabel>{field.label}</FormLabel>
                <FormControl>
                  <SettingsFieldControl
                    field={field}
                    formField={formField}
                    calendars={calendars}
                    calendarsLoadError={calendarsLoadError}
                    users={users}
                    usersLoadError={usersLoadError}
                  />
                </FormControl>
                {field.description ? <FormDescription>{field.description}</FormDescription> : null}
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
        <Button type="submit" size="sm" disabled={disabled || form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </Form>
  );
}

export function SkillSettingsForm(props: SkillSettingsFormProps) {
  if (props.skill.settingsFields.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">This skill has no configurable settings.</p>
    );
  }

  return <SkillSettingsFormFields {...props} />;
}