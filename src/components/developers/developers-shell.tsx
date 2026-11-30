import Link from "next/link";
import { ArrowLeft, BookOpen, Cpu, Inbox, Puzzle, Settings2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

export type DevelopersShellActive = "inbox" | "config-model" | "config-skills" | "knowledge-base";

export function DevelopersShell(props: { active: DevelopersShellActive; children: React.ReactNode }) {
  return (
    <div
      className="dark fixed inset-0 flex w-full overflow-hidden bg-background text-foreground"
      style={{ colorScheme: "dark" }}
    >
      <aside className="flex w-60 shrink-0 flex-col border-r bg-muted/30">
        <div className="border-b p-3">
          <Button variant="ghost" className="w-full justify-start gap-2" asChild>
            <Link href="/">
              <ArrowLeft className="size-4" aria-hidden />
              Back to storefront
            </Link>
          </Button>
        </div>
        <nav className="flex flex-1 flex-col gap-1 p-3">
          <Link
            href="/developers/inbox"
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              props.active === "inbox" ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60",
            )}
          >
            <Inbox className="size-4 shrink-0" aria-hidden />
            Inbox
          </Link>
          <Link
            href="/developers/knowledge-base"
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              props.active === "knowledge-base"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60",
            )}
          >
            <BookOpen className="size-4 shrink-0" aria-hidden />
            Knowledge base
          </Link>
          <div className="mt-2 space-y-0.5">
            <p className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <Settings2 className="size-3.5 shrink-0" aria-hidden />
              Agent config
            </p>
            <Link
              href="/developers/config/model"
              className={cn(
                "flex items-center gap-2 rounded-md py-2 pr-3 pl-7 text-sm font-medium transition-colors",
                props.active === "config-model" ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60",
              )}
            >
              <Cpu className="size-4 shrink-0" aria-hidden />
              Model &amp; Prompt
            </Link>
            <Link
              href="/developers/config/skills"
              className={cn(
                "flex items-center gap-2 rounded-md py-2 pr-3 pl-7 text-sm font-medium transition-colors",
                props.active === "config-skills" ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60",
              )}
            >
              <Puzzle className="size-4 shrink-0" aria-hidden />
              Skills
            </Link>
          </div>
        </nav>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-8">{props.children}</div>
      <Toaster position="top-right" theme="dark" className="toaster group dark" />
    </div>
  );
}