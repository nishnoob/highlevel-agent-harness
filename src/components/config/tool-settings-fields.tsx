import {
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
import type { SettingsField } from "@/lib/skills/dashboard-types";
import type { Control, FieldPath } from "react-hook-form";
import type { SkillFormValues } from "@/lib/skills/dashboard-types";

export type SkillCalendarOption = { id: string; name: string };
export type SkillUserOption = { id: string; name: string; email: string | null };

const UNASSIGNED_USER_VALUE = "__unassigned__";

type ToolSettingsFieldsProps = {
  control: Control<SkillFormValues>;
  groupKey: string;
  fields: SettingsField[];
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  users: SkillUserOption[];
  usersLoadError: string | null;
  disabled?: boolean;
};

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
  disabled,
}: {
  field: SettingsField;
  formField: {
    value: unknown;
    onChange: (v: unknown) => void;
    disabled?: boolean;
  };
  calendars: SkillCalendarOption[];
  calendarsLoadError: string | null;
  users: SkillUserOption[];
  usersLoadError: string | null;
  disabled?: boolean;
}) {
  if (field.type === "boolean") {
    return (
      <Switch
        checked={Boolean(formField.value)}
        disabled={disabled || formField.disabled}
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
            disabled={disabled}
            value={typeof formField.value === "string" ? formField.value : ""}
            onChange={(e) => formField.onChange(e.target.value)}
          />
        </FormControl>
      </div>
    );
  }

  if (field.ui === "calendar") {
    return (
      <Select
        value={typeof formField.value === "string" ? formField.value : ""}
        onValueChange={(val) => formField.onChange(val)}
        disabled={disabled || calendars.length === 0}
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
            disabled={disabled}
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
        disabled={disabled || users.length === 0}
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
        disabled={disabled}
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
        disabled={disabled}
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
      disabled={disabled}
      value={typeof formField.value === "string" ? formField.value : String(formField.value ?? "")}
      onChange={(e) => formField.onChange(e.target.value)}
      placeholder={field.optional ? "Optional" : undefined}
    />
  );
}

export function ToolSettingsFields({
  control,
  groupKey,
  fields,
  calendars,
  calendarsLoadError,
  users,
  usersLoadError,
  disabled,
}: ToolSettingsFieldsProps) {
  if (fields.length === 0) return null;

  return (
    <div className="ml-7 space-y-3 border-l pl-4 pt-2">
      {fields.map((field) => {
        const name = `toolSettings.${groupKey}.${field.key}` as FieldPath<SkillFormValues>;
        return (
          <FormField
            key={field.key}
            control={control}
            name={name}
            render={({ field: formField }) => (
              <FormItem>
                <FormLabel className="text-xs">{field.label}</FormLabel>
                <FormControl>
                  <SettingsFieldControl
                    field={field}
                    formField={formField}
                    calendars={calendars}
                    calendarsLoadError={calendarsLoadError}
                    users={users}
                    usersLoadError={usersLoadError}
                    disabled={disabled}
                  />
                </FormControl>
                {field.description ? <FormDescription>{field.description}</FormDescription> : null}
                <FormMessage />
              </FormItem>
            )}
          />
        );
      })}
    </div>
  );
}