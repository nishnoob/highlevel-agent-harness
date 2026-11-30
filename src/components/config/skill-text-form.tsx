import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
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
import {
  skillTextFormSchema,
  type SkillDashboardItem,
  type SkillTextFormValues,
} from "@/lib/skills/dashboard-types";

type SkillTextFormProps = {
  skill: SkillDashboardItem;
  onSave: (
    values: SkillTextFormValues,
  ) => Promise<{ ok: boolean; fieldErrors?: Record<string, string[]> }>;
  disabled?: boolean;
};

function valuesFromSkill(skill: SkillDashboardItem): SkillTextFormValues {
  return {
    summary: skill.summary,
    instructions: skill.instructions,
    tools: [...skill.tools],
  };
}

export function SkillTextForm({ skill, onSave, disabled }: SkillTextFormProps) {
  const form = useForm<SkillTextFormValues>({
    resolver: zodResolver(skillTextFormSchema),
    defaultValues: valuesFromSkill(skill),
  });

  const toolsKey = skill.tools.join(",");

  useEffect(() => {
    form.reset(valuesFromSkill(skill));
  }, [skill.id, skill.summary, skill.instructions, toolsKey]);

  async function handleSubmit(values: SkillTextFormValues) {
    const result = await onSave(values);
    if (!result.ok && result.fieldErrors) {
      for (const [key, messages] of Object.entries(result.fieldErrors)) {
        if (messages?.[0]) {
          const fieldName = key as keyof SkillTextFormValues;
          form.setError(fieldName, { message: messages[0] });
        }
      }
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="summary"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Summary</FormLabel>
              <p className="text-xs text-muted-foreground">
                Short description shown in the dashboard and inbox when this skill’s tools run.
              </p>
              <FormControl>
                <Input {...field} placeholder="Short description for this skill" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="instructions"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full instructions</FormLabel>
              <p className="text-xs text-muted-foreground">
                Appended to the system prompt for every turn while this skill is enabled.
              </p>
              <FormControl>
                <Textarea
                  {...field}
                  className="min-h-64 resize-y"
                  placeholder="Full skill instructions for the agent"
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
                Registered tools this skill may use during a turn.
              </p>
              {skill.availableTools.length === 0 ? (
                <p className="text-sm text-muted-foreground">No assignable tools are registered.</p>
              ) : (
                <div className="space-y-3 rounded-md border p-3">
                  {skill.availableTools.map((tool) => {
                    const checked = field.value.includes(tool.name);
                    return (
                      <label
                        key={tool.name}
                        className="flex cursor-pointer items-start gap-3 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) => {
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
                            <span className="block text-xs text-muted-foreground">
                              {tool.description}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" size="sm" disabled={disabled || form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Saving…" : "Save skill text"}
        </Button>
      </form>
    </Form>
  );
}