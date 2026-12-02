"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ConfigSkeleton } from "@/components/config/config-skeleton";
import { DevelopersShell } from "@/components/developers/developers-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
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
import {
  agentConfigSchema,
  REASONING_EFFORT_VALUES,
  type AgentHarnessConfig,
  type ReasoningEffort,
} from "@/lib/agent/config-schemas";
import {
  LLM_PROVIDER_IDS,
  OPENROUTER_ENV_KEY,
  PROVIDER_CATALOG,
  type LLMProviderId,
} from "@/lib/llm/catalog";
import type { ProviderModelOption, ProviderModelOptions } from "@/lib/llm/openrouter-models";

function isReasoningEffort(value: string): value is ReasoningEffort {
  return (REASONING_EFFORT_VALUES as readonly string[]).includes(value);
}

function effortOptionsForModel(
  modelId: string,
  choices: ProviderModelOption[],
): ReasoningEffort[] | null {
  const entry = choices.find((m) => m.id === modelId);
  if (!entry?.reasoning) return null;
  const listed = entry.reasoning.supportedEfforts;
  if (listed && listed.length > 0) {
    return listed.filter(isReasoningEffort);
  }
  return [...REASONING_EFFORT_VALUES];
}

function clampReasoningEffort(
  current: ReasoningEffort,
  modelId: string,
  choices: ProviderModelOption[],
): ReasoningEffort {
  const options = effortOptionsForModel(modelId, choices);
  if (!options) return current;
  if (options.includes(current)) return current;
  if (options.includes("none")) return "none";
  const defaultEffort = choices.find((m) => m.id === modelId)?.reasoning?.defaultEffort;
  if (defaultEffort && isReasoningEffort(defaultEffort) && options.includes(defaultEffort)) {
    return defaultEffort;
  }
  return options[options.length - 1]!;
}

type ModelsApiResponse = {
  models?: ProviderModelOptions;
  error?: string;
};

type ConfigApiResponse = {
  config?: AgentHarnessConfig & { updatedAt?: string };
  openRouterConfigured?: boolean;
  error?: string;
};

export default function AgentConfigModelPage() {
  const [loading, setLoading] = useState(true);
  const [openRouterConfigured, setOpenRouterConfigured] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modelOptions, setModelOptions] = useState<ProviderModelOptions | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const form = useForm<AgentHarnessConfig>({
    resolver: zodResolver(agentConfigSchema),
    defaultValues: {
      provider: "openai",
      model: PROVIDER_CATALOG.openai.defaultModel,
      systemPrompt: "",
      temperature: 0.4,
      reasoningEffort: "none",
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
          reasoningEffort: data.config.reasoningEffort ?? "none",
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

    fetch("/api/agent/models")
      .then(async (res) => {
        const data = (await res.json()) as ModelsApiResponse;
        if (!res.ok || !data.models) {
          throw new Error(data.error ?? "Could not load models from OpenRouter");
        }
        if (!cancelled) setModelOptions(data.models);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setModelsError(e instanceof Error ? e.message : "Could not load models from OpenRouter");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProvider = form.watch("provider");
  const currentModel = form.watch("model");
  const listedModels = modelOptions?.[selectedProvider] ?? [];
  // Keep a saved slug visible even if OpenRouter no longer lists it, so the user can see and replace it.
  const modelChoices =
    modelOptions && currentModel && !listedModels.some((m) => m.id === currentModel)
      ? [{ id: currentModel, label: `${currentModel} (not listed by OpenRouter)` }, ...listedModels]
      : listedModels;

  const reasoningEffortChoices = effortOptionsForModel(currentModel, modelChoices);

  async function onSubmit(values: AgentHarnessConfig) {
    setLoadError(null);

    const res = await fetch("/api/agent/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = (await res.json()) as ConfigApiResponse;
    if (!res.ok || !data.config) {
      const message = data.error ?? "Could not save configuration";
      setLoadError(message);
      toast.error(message);
      return;
    }

    form.reset({
      provider: data.config.provider,
      model: data.config.model,
      systemPrompt: data.config.systemPrompt,
      temperature: data.config.temperature,
      reasoningEffort: data.config.reasoningEffort ?? "none",
    });
    setOpenRouterConfigured(Boolean(data.openRouterConfigured));
    if (data.config.updatedAt) setUpdatedAt(data.config.updatedAt);
    toast.success("Configuration saved");
  }

  return (
    <DevelopersShell active="config-model">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <header className="mb-4 shrink-0">
          <h1 className="text-2xl font-semibold tracking-tight">Model &amp; Prompt</h1>
          <p className="text-sm text-muted-foreground">
            Model family, OpenRouter slug, and system prompt for InboundMessage webhooks.
          </p>
        </header>

        {loading ? (
          <ConfigSkeleton />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            {!openRouterConfigured ? (
              <Alert variant="destructive" className="shrink-0">
                <AlertCircle className="size-4" />
                <AlertTitle>OpenRouter API key is not configured</AlertTitle>
                <AlertDescription>
                  Set <code className="font-mono text-xs">{OPENROUTER_ENV_KEY}</code> in{" "}
                  <code className="font-mono text-xs">.env.local</code> and restart the dev server.
                </AlertDescription>
              </Alert>
            ) : null}

            {loadError ? (
              <Alert variant="destructive" className="shrink-0">
                <AlertCircle className="size-4" />
                <AlertTitle>Configuration error</AlertTitle>
                <AlertDescription>{loadError}</AlertDescription>
              </Alert>
            ) : null}

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col gap-4">
                <div className="grid shrink-0 grid-cols-2 gap-4">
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
                            const nextListed = modelOptions?.[nextProvider] ?? [];
                            const preferred = PROVIDER_CATALOG[nextProvider].defaultModel;
                            const nextModel =
                              nextListed.length === 0 || nextListed.some((m) => m.id === preferred)
                                ? preferred
                                : nextListed[0].id;
                            form.setValue("model", nextModel, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                            const nextChoices = modelOptions?.[nextProvider] ?? [];
                            const effort = clampReasoningEffort(
                              form.getValues("reasoningEffort"),
                              nextModel,
                              nextChoices,
                            );
                            form.setValue("reasoningEffort", effort, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                          }}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full bg-background">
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
                            const effort = clampReasoningEffort(
                              form.getValues("reasoningEffort"),
                              val,
                              modelChoices,
                            );
                            form.setValue("reasoningEffort", effort, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                          }}
                          disabled={!modelOptions}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full bg-background">
                              <SelectValue placeholder={modelOptions ? "Select a model" : "Loading models…"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {modelChoices.map((m) => (
                              <SelectItem key={m.id} value={m.id}>
                                {m.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {modelsError ? <p className="text-xs text-destructive">{modelsError}</p> : null}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="systemPrompt"
                  render={({ field }) => (
                    <FormItem className="flex min-h-0 flex-1 flex-col">
                      <FormLabel>System Instructions</FormLabel>
                      <FormControl className="flex min-h-0 flex-1 flex-col">
                        <Textarea
                          placeholder="Enter system instructions for the Live Chat agent…"
                          className="min-h-0 flex-1 resize-none [field-sizing:fixed]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex shrink-0 flex-wrap items-end justify-between gap-4">
                  <div className="flex flex-wrap gap-4">
                    <FormField
                      control={form.control}
                      name="temperature"
                      render={({ field }) => (
                        <FormItem className="w-40">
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
                              }}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {reasoningEffortChoices ? (
                      <FormField
                        control={form.control}
                        name="reasoningEffort"
                        render={({ field }) => (
                          <FormItem className="w-48">
                            <FormLabel>Reasoning effort</FormLabel>
                            <Select value={field.value} onValueChange={field.onChange}>
                              <FormControl>
                                <SelectTrigger className="w-full bg-background">
                                  <SelectValue placeholder="Select effort" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {reasoningEffortChoices.map((effort) => (
                                  <SelectItem key={effort} value={effort}>
                                    {effort}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ) : null}
                  </div>
                  <span className="flex-1 pb-2 text-xs text-muted-foreground">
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
      </div>
    </DevelopersShell>
  );
}