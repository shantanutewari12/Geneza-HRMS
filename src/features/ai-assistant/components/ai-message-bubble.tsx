import { cn } from "@/lib/utils";

export type AiCitation = {
    documentId: string;
    title: string;
    chunkIndex: number;
    heading?: string | null;
    excerpt?: string | null;
};

export function AiMessageBubble({
    message,
}: {
    message: {
        id: string;
        role: string;
        content: string;
        citations: AiCitation[] | null;
    };
}) {
    const isUser = message.role === "user";
    return (
        <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
            <div
                className={cn(
                    "max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap",
                    isUser ? "bg-primary text-primary-foreground" : "border bg-background",
                )}
            >
                <p>{message.content}</p>
                {!isUser && message.citations && message.citations.length > 0 ? (
                    <div className="mt-2 space-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                        <p className="font-medium text-foreground/80">Sources</p>
                        {message.citations.map((citation, index) => (
                            <div key={`${citation.documentId}-${citation.chunkIndex}-${index}`}>
                                <span className="font-medium">{citation.title}</span>
                                {citation.heading ? ` · ${citation.heading}` : ""}
                                {citation.excerpt ? (
                                    <p className="line-clamp-2 opacity-80">{citation.excerpt}</p>
                                ) : null}
                            </div>
                        ))}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
