import { createHash } from "node:crypto";

import {
  CHARS_PER_TOKEN,
  MERGE_BELOW_TOKENS,
  OVERLAP_TOKENS,
  SPLIT_ABOVE_TOKENS,
} from "@/lib/kb/constants";

export type KbChunkDraft = {
  headingPath: string;
  content: string;
  contentHash: string;
  tokenEstimate: number;
};

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / CHARS_PER_TOKEN));
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function parseTitle(markdown: string): string {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() ?? "Untitled";
}

type RawSection = {
  heading: string;
  body: string;
};

function parseSections(markdown: string): { title: string; sections: RawSection[] } {
  const title = parseTitle(markdown);
  const withoutTitle = markdown.replace(/^#\s+.+$/m, "").trim();

  if (!withoutTitle) {
    return { title, sections: [] };
  }

  const parts = withoutTitle.split(/^##\s+(.+)$/m);
  const sections: RawSection[] = [];

  if (parts[0]?.trim()) {
    sections.push({ heading: "Overview", body: parts[0].trim() });
  }

  for (let i = 1; i < parts.length; i += 2) {
    const heading = parts[i]?.trim() ?? "Section";
    const body = parts[i + 1]?.trim() ?? "";
    if (body.length > 0) {
      sections.push({ heading, body });
    }
  }

  return { title, sections };
}

function mergeSmallSections(sections: RawSection[]): RawSection[] {
  if (sections.length === 0) return [];

  const merged: RawSection[] = [];
  let pending: RawSection | null = null;

  for (const section of sections) {
    const tokens = estimateTokens(section.body);
    const small = tokens < MERGE_BELOW_TOKENS;

    if (pending) {
      const combinedBody = `${pending.body}\n\n${section.body}`;
      const combined: RawSection = {
        heading: `${pending.heading} / ${section.heading}`,
        body: combinedBody,
      };
      if (small && estimateTokens(combinedBody) <= SPLIT_ABOVE_TOKENS) {
        pending = combined;
        continue;
      }
      merged.push(combined);
      pending = null;
      continue;
    }

    if (small && sections.length > 1) {
      pending = section;
      continue;
    }

    merged.push(section);
  }

  if (pending) {
    if (merged.length > 0) {
      const last = merged[merged.length - 1]!;
      merged[merged.length - 1] = {
        heading: `${last.heading} / ${pending.heading}`,
        body: `${last.body}\n\n${pending.body}`,
      };
    } else {
      merged.push(pending);
    }
  }

  return merged;
}

function splitLargeSection(section: RawSection, title: string): RawSection[] {
  const fullTokens = estimateTokens(section.body);
  if (fullTokens <= SPLIT_ABOVE_TOKENS) {
    return [section];
  }

  const paragraphs = section.body.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length <= 1) {
    return [section];
  }

  const overlapChars = OVERLAP_TOKENS * CHARS_PER_TOKEN;
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (estimateTokens(candidate) > SPLIT_ABOVE_TOKENS && current) {
      chunks.push(current);
      const tail = current.slice(Math.max(0, current.length - overlapChars));
      current = tail ? `${tail}\n\n${paragraph}` : paragraph;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);

  return chunks.map((body, index) => ({
    heading: `${section.heading} (${index + 1}/${chunks.length})`,
    body,
  }));
}

export function chunkMarkdown(markdown: string): KbChunkDraft[] {
  const { title, sections } = parseSections(markdown);
  const merged = mergeSmallSections(sections);
  const expanded: RawSection[] = [];

  for (const section of merged) {
    expanded.push(...splitLargeSection(section, title));
  }

  const drafts: KbChunkDraft[] = [];

  for (const section of expanded) {
    const headingPath = `${title} > ${section.heading}`;
    const content = `${headingPath}\n\n${section.body}`;
    drafts.push({
      headingPath,
      content,
      contentHash: sha256Hex(content),
      tokenEstimate: estimateTokens(content),
    });
  }

  return drafts;
}

export function parseDocumentTitle(markdown: string): string {
  return parseTitle(markdown);
}

export function parseInventoryId(markdown: string): string | undefined {
  const match = markdown.match(/^Inventory ID:\s*(.+)$/m);
  return match?.[1]?.trim() || undefined;
}