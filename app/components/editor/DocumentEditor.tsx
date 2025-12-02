import { useState, useEffect, useRef } from "react";
import { type Document, type RecipeMetadata } from "~/lib/types";
import { useFetcher } from "react-router";
import { Save, Clock, Users, Tag, ChefHat } from "lucide-react";
import clsx from "clsx";

interface DocumentEditorProps {
    document: Document;
}

export function DocumentEditor({ document }: DocumentEditorProps) {
    const [content, setContent] = useState(document.content);
    const [title, setTitle] = useState(document.title);
    const [metadata, setMetadata] = useState<RecipeMetadata>(document.metadata || { ingredients: [] });
    const [status, setStatus] = useState<"saved" | "unsaved" | "saving">("saved");
    const fetcher = useFetcher();
    const timeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Sync state when document changes (e.g. switching documents)
    useEffect(() => {
        setContent(document.content);
        setTitle(document.title);
        setMetadata(document.metadata || { ingredients: [] });
        setStatus("saved");
    }, [document.id]);

    // Auto-save logic
    useEffect(() => {
        // If content matches the source of truth (props), we are saved.
        if (content === document.content && title === document.title && JSON.stringify(metadata) === JSON.stringify(document.metadata || { ingredients: [] })) {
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
                    content,
                    metadata: JSON.stringify(metadata)
                },
                { method: "post", action: "/api/documents" }
            );
        }, 1000); // 1 second debounce

        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, [content, title, metadata, document, fetcher]);

    const handleSave = () => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setStatus("saving");
        fetcher.submit(
            {
                intent: "updateSingle",
                id: document.id,
                title,
                content,
                metadata: JSON.stringify(metadata)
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
        <div className="h-full flex flex-col bg-stone-100 overflow-hidden">
            {/* Top Bar */}
            <div className="h-14 border-b border-stone-200 bg-white px-4 flex items-center justify-between shrink-0 z-10">
                <div className="flex items-center gap-2 text-stone-500">
                    <span className="text-xs font-medium uppercase tracking-wider">Recipe Editor</span>
                </div>
                <div className="flex items-center gap-3">
                    <span className={clsx(
                        "text-xs transition-colors font-medium",
                        displayStatus === "Saved" ? "text-green-600" : "text-stone-400"
                    )}>
                        {displayStatus}
                    </span>
                    <button
                        onClick={handleSave}
                        className="p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 transition-colors"
                        title="Save Document"
                    >
                        <Save size={18} />
                    </button>
                </div>
            </div>

            {/* Scrollable Content Area */}
            <div className="flex-1 overflow-y-auto p-4 md:p-8">
                {/* Paper / Card Container */}
                <div className="max-w-3xl mx-auto bg-white shadow-sm border border-stone-200 min-h-[calc(100%-2rem)] rounded-sm flex flex-col">

                    {/* Header Image / Title Section */}
                    <div className="p-8 md:p-12 border-b border-stone-100">
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full bg-transparent text-3xl md:text-4xl font-serif font-bold text-stone-900 placeholder:text-stone-300 focus:outline-none mb-8"
                            placeholder="Recipe Title"
                        />

                        {/* Metadata Grid */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center gap-1.5 text-stone-400">
                                    <Clock size={14} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Prep Time</span>
                                </div>
                                <input
                                    type="text"
                                    placeholder="e.g. 15m"
                                    value={metadata.prepTime || ""}
                                    onChange={e => setMetadata({ ...metadata, prepTime: e.target.value })}
                                    className="w-full border-b border-stone-200 focus:border-stone-500 bg-transparent py-1 text-sm text-stone-700 focus:outline-none transition-colors"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center gap-1.5 text-stone-400">
                                    <Clock size={14} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Cook Time</span>
                                </div>
                                <input
                                    type="text"
                                    placeholder="e.g. 30m"
                                    value={metadata.cookTime || ""}
                                    onChange={e => setMetadata({ ...metadata, cookTime: e.target.value })}
                                    className="w-full border-b border-stone-200 focus:border-stone-500 bg-transparent py-1 text-sm text-stone-700 focus:outline-none transition-colors"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center gap-1.5 text-stone-400">
                                    <Users size={14} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Servings</span>
                                </div>
                                <input
                                    type="number"
                                    placeholder="e.g. 4"
                                    value={metadata.servings || ""}
                                    onChange={e => setMetadata({ ...metadata, servings: parseInt(e.target.value) || undefined })}
                                    className="w-full border-b border-stone-200 focus:border-stone-500 bg-transparent py-1 text-sm text-stone-700 focus:outline-none transition-colors"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center gap-1.5 text-stone-400">
                                    <Tag size={14} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Tags</span>
                                </div>
                                <input
                                    type="text"
                                    placeholder="Add tags..."
                                    value={metadata.tags?.join(", ") || ""}
                                    onChange={e => setMetadata({ ...metadata, tags: e.target.value.split(",").map(t => t.trim()).filter(Boolean) })}
                                    className="w-full border-b border-stone-200 focus:border-stone-500 bg-transparent py-1 text-sm text-stone-700 focus:outline-none transition-colors"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Main Content Area */}
                    <div className="flex-1 p-8 md:p-12 flex flex-col md:flex-row gap-12">

                        {/* Ingredients Sidebar (Desktop) or Top Section (Mobile) */}
                        <div className="md:w-1/3 shrink-0 space-y-4">
                            <div className="flex items-center gap-2 text-stone-800 border-b border-stone-200 pb-2">
                                <ChefHat size={20} />
                                <h3 className="font-serif text-xl font-semibold">Ingredients</h3>
                            </div>
                            <div className="bg-stone-50 rounded-lg p-1">
                                <textarea
                                    placeholder="List ingredients here..."
                                    value={(metadata.ingredients || []).join("\n")}
                                    onChange={e => setMetadata({ ...metadata, ingredients: e.target.value.split("\n") })}
                                    className="w-full bg-transparent p-3 text-sm text-stone-700 leading-relaxed focus:outline-none resize-y min-h-[300px]"
                                />
                            </div>
                        </div>

                        {/* Instructions Section */}
                        <div className="flex-1 space-y-4">
                            <div className="flex items-center gap-2 text-stone-800 border-b border-stone-200 pb-2">
                                <span className="font-serif text-xl font-semibold">Instructions</span>
                            </div>
                            <textarea
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                className="w-full h-full min-h-[500px] bg-transparent text-stone-800 resize-none focus:outline-none text-lg leading-loose font-light placeholder:text-stone-300"
                                placeholder="Write your preparation steps here..."
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
