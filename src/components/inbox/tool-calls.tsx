import Link from "next/link";
import { ArrowUpRight, Check, Sparkles, Wrench, X } from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { MessageToolCallSummary } from "@/lib/inbox/tool-calls-from-parts";

function skillTabHref(skillId: string) {
  return `/developers/config/skills?skill=${encodeURIComponent(skillId)}`;
}

function groupBySkill(calls: MessageToolCallSummary[]) {
  const map = new Map<
    string,
    { skillId: string; skillName: string; tools: MessageToolCallSummary[] }
  >();
  for (const call of calls) {
    const key = call.skillId;
    let group = map.get(key);
    if (!group) {
      group = {
        skillId: call.skillId,
        skillName: call.skillName,
        tools: [],
      };
      map.set(key, group);
    }
    group.tools.push(call);
  }
  return [...map.values()];
}

export function MessageToolCalls(props: { toolCalls: MessageToolCallSummary[] }) {
  if (props.toolCalls.length === 0) return null;

  const skillsUsed = groupBySkill(props.toolCalls);
  const toolCount = props.toolCalls.length;

  return (
    <Accordion type="single" collapsible className="w-full max-w-[70%]">
      <AccordionItem value="tools" className="border-none">
        <AccordionTrigger className="justify-end gap-2 py-1 text-xs text-muted-foreground hover:no-underline [&>svg]:size-3.5">
          <span className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="size-3.5" aria-hidden />
              {skillsUsed.length} {skillsUsed.length === 1 ? "skill" : "skills"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Wrench className="size-3.5" aria-hidden />
              {toolCount} {toolCount === 1 ? "tool" : "tools"}
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-1">
          <ul className="space-y-3 text-left">
            {skillsUsed.map((skill) => (
              <li key={skill.skillId} className="space-y-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden />
                  {skill.skillId === "unknown" ? (
                    <p className="text-sm font-medium">{skill.skillName}</p>
                  ) : (
                    <Link
                      href={skillTabHref(skill.skillId)}
                      className="inline-flex items-center gap-0.5 text-sm font-medium text-primary underline underline-offset-2"
                    >
                      {skill.skillName}
                      <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                    </Link>
                  )}
                </div>
                <ul className="ml-5 space-y-1.5 pl-3">
                  {skill.tools.map((tool) => (
                    <li key={tool.toolName} className="flex items-center gap-2 text-xs">
                      <Wrench className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                      <p className="min-w-0 flex-1 font-medium">{tool.toolName}</p>
                      {tool.outcome === "error" ? (
                        <X className="size-3.5 shrink-0 text-destructive" aria-label="Error" />
                      ) : (
                        <Check className="size-3.5 shrink-0 text-emerald-600" aria-label="OK" />
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}