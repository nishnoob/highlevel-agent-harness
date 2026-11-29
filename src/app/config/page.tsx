"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useForm } from "react-hook-form";

import { ConfigSkeleton } from "@/components/config/config-skeleton";
import { SkillCard } from "@/components/config/skill-card";
import { SkillsSkeleton } from "@/components/config/skills-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import { agentConfigSchema, type AgentHarnessConfig } from "@/lib/agent/config-schemas";
import {
  DEFAULT_SYSTEM_PROMPT,
  LLM_PROVIDER_IDS,
  OPENROUTER_ENV_KEY,
  PROVIDER_CATALOG,
  type LLMProviderId,
} from "@/lib/llm/catalog";
import type { SkillDashboardItem } from "@/lib/skills/dashboard-types";

type ConfigApiResponse = {
  config?: AgentHarnessConfig & { updatedAt?: string };
  openRouterConfigured?: boolean;
  error?: string;
};

type SkillsApiResponse = {
  skills?: SkillDashboardItem[];
  error?: string;
};

type CalendarsApiResponse = {
  calendars?: Array<{ id: string; name: string }>;
  error?: string;
};

type PatchSkillApiResponse = {
  skill?: SkillDashboardItem;
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

export default function AgentConfigPage() {
  const [loading, setLoading] = useState(true);
  const [openRouterConfigured, setOpenRouterConfigured] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [skills, setSkills] = useState<SkillDashboardItem[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [togglingSkillIds, setTogglingSkillIds] = useState<Record<string, boolean>>({});
  const [savingSkillIds, setSavingSkillIds] = useState<Record<string, boolean>>({});

  const [calendars, setCalendars] = useState<Array<{ id: string; name: string }>>([]);
  const [calendarsLoadError, setCalendarsLoadError] = useState<string | null>(null);

  const form = useForm<AgentHarnessConfig>({
    resolver: zodResolver(agentConfigSchema),
    defaultValues: {
      provider: "openai",
      model: PROVIDER_CATALOG.openai.defaultModel,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      temperature: 0.4,
    },
  });

  useEffect(() => {
    let cancelled = false;

    fetch("/api/agent/config")
      .then(async (res) => {
        const data = (await res.json()) as ConfigApiResponse;
        if (!res.ok || !data.config) {
          throw new Error(data.error ?? "Failed to load harness configuration");
        }
        if (cancelled) return;
        form.reset({
          provider: data.config.provider,
          model: data.config.model,
          systemPrompt: data.config.systemPrompt,
          temperature: data.config.temperature,
        });
        setOpenRouterConfigured(Boolean(data.openRouterConfigured));
        if (data.config.updatedAt) setUpdatedAt(data.config.updatedAt);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : "Failed to load harness configuration");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/skills")
      .then(async (res) => {
        const data = (await res.json()) as SkillsApiResponse;
        if (!res.ok) {
          throw new Error(data.error ?? "Failed to load skills");
        }
        if (!cancelled) {
          setSkills(data.skills ?? []);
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

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProvider = form.watch("provider");
  const activeCatalog = PROVIDER_CATALOG[selectedProvider];

  async function onSubmit(values: AgentHarnessConfig) {
    setLoadError(null);
    setSaveNotice(null);

    const res = await fetch("/api/agent/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = (await res.json()) as ConfigApiResponse;
    if (!res.ok || !data.config) {
      setLoadError(data.error ?? "Could not save configuration");
      return;
    }

    form.reset({
      provider: data.config.provider,
      model: data.config.model,
      systemPrompt: data.config.systemPrompt,
      temperature: data.config.temperature,
    });
    setOpenRouterConfigured(Boolean(data.openRouterConfigured));
    if (data.config.updatedAt) setUpdatedAt(data.config.updatedAt);
    setSaveNotice(`Saved active OpenRouter model: ${data.config.model}`);
  }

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
      setSkillsError(data.error ?? "Could not update skill");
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
      return {
        ok: false,
        fieldErrors: data.fieldErrors,
      };
    }

    if (data.skill) {
      replaceSkill(data.skill);
    }
    setSkillsError(null);
    return { ok: true };
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Agent Harness Config</h1>
          <p className="text-sm text-muted-foreground">
            Select the model family, OpenRouter slug, and prompt used on InboundMessage webhooks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/">Home</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/inbox">Inbox</Link>
          </Button>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Active Model & Prompt</CardTitle>
          <CardDescription>
            All model families route through OpenRouter via a single API key. Stored in Postgres.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <ConfigSkeleton />
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
                <div>
                  <p className="text-sm font-medium">OpenRouter Gateway</p>
                  <p className="font-mono text-xs text-muted-foreground">{OPENROUTER_ENV_KEY}</p>
                </div>
                <Badge variant={openRouterConfigured ? "default" : "outline"}>
                  {openRouterConfigured ? "Connected (key set)" : "Missing key"}
                </Badge>
              </div>

              {!openRouterConfigured ? (
                <Alert variant="destructive">
                  <AlertCircle className="size-4" />
                  <AlertTitle>OpenRouter API key is not configured</AlertTitle>
                  <AlertDescription>
                    Set <code className="font-mono text-xs">{OPENROUTER_ENV_KEY}</code> in{" "}
                    <code className="font-mono text-xs">.env.local</code> and restart the dev server before sending chat
                    messages.
                  </AlertDescription>
                </Alert>
              ) : null}

              {loadError ? (
                <Alert variant="destructive">
                  <AlertCircle className="size-4" />
                  <AlertTitle>Configuration error</AlertTitle>
                  <AlertDescription>{loadError}</AlertDescription>
                </Alert>
              ) : null}

              {saveNotice ? (
                <Alert>
                  <CheckCircle2 className="size-4" />
                  <AlertTitle>Configuration updated</AlertTitle>
                  <AlertDescription>{saveNotice}</AlertDescription>
                </Alert>
              ) : null}

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="provider"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Model family</FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={(val) => {
                              const nextProvider = val as LLMProviderId;
                              field.onChange(nextProvider);
                              form.setValue("model", PROVIDER_CATALOG[nextProvider].defaultModel, {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                              setSaveNotice(null);
                            }}
                          >
                            <FormControl>
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Choose a family" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {LLM_PROVIDER_IDS.map((id) => (
                                <SelectItem key={id} value={id}>
                                  {PROVIDER_CATALOG[id].label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormDescription>UI grouping only; routing always goes through OpenRouter.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="model"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>OpenRouter model slug</FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={(val) => {
                              field.onChange(val);
                              setSaveNotice(null);
                            }}
                          >
                            <FormControl>
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select a model" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {activeCatalog.models.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                  {m.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormDescription>
                            {activeCatalog.models.find((m) => m.id === field.value)?.description ??
                              "Full vendor/model slug sent to OpenRouter."}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="systemPrompt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>System Instructions</FormLabel>
                        <FormControl>
                          <Textarea
                            rows={5}
                            placeholder="Enter system instructions for the Live Chat agent…"
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          Passed as top-level instructions to the active model on each turn.
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="temperature"
                    render={({ field }) => (
                      <FormItem className="max-w-xs">
                        <FormLabel>Temperature (0 – 2)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.1"
                            min={0}
                            max={2}
                            value={Number.isNaN(field.value) ? "" : field.value}
                            onChange={(e) => {
                              const raw = e.target.value;
                              field.onChange(raw === "" ? 0 : Number(raw));
                              setSaveNotice(null);
                            }}
                          />
                        </FormControl>
                        <FormDescription>Lower values keep replies more deterministic.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex items-center justify-between gap-4 pt-2">
                    <span className="text-xs text-muted-foreground">
                      {updatedAt ? `Last updated ${new Date(updatedAt).toLocaleTimeString()}` : ""}
                    </span>
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                      {form.formState.isSubmitting ? "Saving…" : "Save Configuration"}
                    </Button>
                  </div>
                </form>
              </Form>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Skills</CardTitle>
          <CardDescription>
            Enable agent skills, review their tools, and configure per-skill settings stored in Postgres.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {skillsLoading ? (
            <SkillsSkeleton />
          ) : (
            <div className="space-y-4">
              {skillsError ? (
                <Alert variant="destructive">
                  <AlertCircle className="size-4" />
                  <AlertTitle>Skills error</AlertTitle>
                  <AlertDescription>{skillsError}</AlertDescription>
                </Alert>
              ) : null}

              {skills.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center">
                  <p className="text-sm font-medium">No skills registered yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Built-in skills appear here after they are registered in the skills registry. You can still
                    configure the model and prompt above.
                  </p>
                </div>
              ) : (
                skills.map((skill) => (
                  <SkillCard
                    key={skill.id}
                    skill={skill}
                    calendars={calendars}
                    calendarsLoadError={calendarsLoadError}
                    toggling={Boolean(togglingSkillIds[skill.id])}
                    settingsSaving={Boolean(savingSkillIds[skill.id])}
                    onEnabledChange={(enabled) => handleSkillEnabledChange(skill.id, enabled)}
                    onSaveSettings={(settings) => handleSkillSettingsSave(skill.id, settings)}
                  />
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}