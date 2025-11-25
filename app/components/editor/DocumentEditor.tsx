import { useState, useEffect, useRef } from "react";
import { type Document } from "~/lib/types";
import { useFetcher } from "react-router";
import { Save } from "lucide-react";
import clsx from "clsx";

interface DocumentEditorProps {
    document: Document;
}

export function DocumentEditor({ document }: DocumentEditorProps) {
    const [content, setContent] = useState(document.content);
    const [title, setTitle] = useState(document.title);
    const [status, setStatus] = useState<"saved" | "unsaved" | "saving">("saved");
    const fetcher = useFetcher();
    const timeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Sync state when document changes (e.g. switching documents)
    useEffect(() => {
        setContent(document.content);
        setTitle(document.title);
        setStatus("saved");
    }, [document.id]);

    // Auto-save logic
    useEffect(() => {
        // If content matches the source of truth (props), we are saved.
        if (content === document.content && title === document.title) {
            setStatus("saved");
            return;
        }

        setStatus("unsaved");

        // Clear existing timer
        if (timeoutRef.current) clearTimeout(timeoutRef.current);

        // Set new timer
        timeoutRef.current = setTimeout(() => {
            setStatus("saving");
            fetcher.submit(
                {
                    intent: "updateSingle",
                    id: document.id,
                    title,
                    content
                },
                { method: "post", action: "/api/documents" }
            );
        }, 1000); // 1 second debounce

        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, [content, title, document, fetcher]);

    const handleSave = () => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setStatus("saving");
        fetcher.submit(
            {
                intent: "updateSingle",
                id: document.id,
                title,
                content
            },
            { method: "post", action: "/api/documents" }
        );
    };

    // Determine display status
    const displayStatus = fetcher.state === "submitting" || status === "saving"
        ? "Saving..."
        : status === "unsaved"
            ? "Unsaved changes"
            : "Saved";

    return (
        <div className="h-full flex flex-col bg-white">
            <div className="border-b border-neutral-200 p-4 flex items-center justify-between bg-white/50 backdrop-blur">
                <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="bg-transparent text-xl font-bold text-neutral-900 focus:outline-none w-full"
                    placeholder="Document Title"
                />
                <div className="flex items-center gap-2">
                    <span className={clsx(
                        "text-xs transition-colors text-nowrap",
                        displayStatus === "Saved" ? "text-green-600" : "text-neutral-500"
                    )}>
                        {displayStatus}
                    </span>
                    <button
                        onClick={handleSave}
                        className="p-2 text-neutral-400 hover:text-blue-600 rounded hover:bg-neutral-100"
                        title="Save Document"
                    >
                        <Save size={18} />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-hidden">
                <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full h-full bg-white p-8 text-neutral-800 resize-none focus:outline-none font-mono leading-relaxed"
                    placeholder="Start writing..."
                />
            </div>
        </div>
    );
}
