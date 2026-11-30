import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";

export type KbChunkPanelChunk = {
  id: string;
  chunkIndex: number;
  headingPath: string;
  content: string;
  tokenEstimate: number;
};

export type KbChunkPanelDocument = {
  id: string;
  title: string;
  category: string;
  sourcePath: string;
  chunkCount: number;
  embeddingModel: string;
  chunkerVersion: string;
  ingestedAt: string;
};

export function KbChunkPanel(props: {
  document: KbChunkPanelDocument | null;
  chunks: KbChunkPanelChunk[];
  loading: boolean;
}) {
  if (!props.document) {
    return (
      <div className="text-muted-foreground flex flex-1 items-center justify-center rounded-lg border border-dashed p-8 text-sm">
        Select a document to view chunks.
      </div>
    );
  }

  if (props.loading) {
    return (
      <div className="text-muted-foreground flex flex-1 items-center justify-center rounded-lg border border-dashed p-8 text-sm">
        Loading chunks…
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{props.document.title}</h2>
          <Badge variant="secondary">{props.document.category}</Badge>
        </div>
        <p className="text-muted-foreground text-sm">{props.document.sourcePath}</p>
        <p className="text-muted-foreground text-xs">
          {props.document.chunkCount} chunks · {props.document.embeddingModel} · chunker{" "}
          {props.document.chunkerVersion} · ingested{" "}
          {new Date(props.document.ingestedAt).toLocaleString()}
        </p>
      </div>

      {props.chunks.length === 0 ? (
        <p className="text-muted-foreground text-sm">No chunks stored for this document.</p>
      ) : (
        <Accordion type="multiple" className="min-h-0 flex-1 overflow-y-auto pr-1">
          {props.chunks.map((chunk) => (
            <AccordionItem key={chunk.id} value={chunk.id}>
              <AccordionTrigger className="text-left text-sm hover:no-underline">
                <span className="pr-4">
                  <span className="text-muted-foreground mr-2 font-mono text-xs">#{chunk.chunkIndex}</span>
                  {chunk.headingPath}
                  <span className="text-muted-foreground ml-2 text-xs">~{chunk.tokenEstimate} tokens</span>
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <pre className="bg-muted/40 whitespace-pre-wrap rounded-md p-3 font-sans text-sm leading-relaxed">
                  {chunk.content}
                </pre>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </div>
  );
}