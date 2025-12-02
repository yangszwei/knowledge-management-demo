import { useState, useEffect } from "react";
import { type SystemPrompt } from "~/lib/types";
import { useFetcher } from "react-router";
import { Plus, Trash2, Save, Check } from "lucide-react";
import clsx from "clsx";

interface PromptManagerProps {
    prompts: SystemPrompt[];
}

export function PromptManager({ prompts }: PromptManagerProps) {
    const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);

    // Form state
    const [name, setName] = useState("");
    const [content, setContent] = useState("");

    const fetcher = useFetcher();

    const selectedPrompt = prompts.find(p => p.id === selectedPromptId);

    useEffect(() => {
        if (selectedPrompt) {
            setName(selectedPrompt.name);
            setContent(selectedPrompt.content);
            setIsCreating(false);
        } else if (isCreating) {
            setName("New Persona");
            setContent("You are a helpful assistant...");
        }
    }, [selectedPromptId, isCreating, selectedPrompt]);

    const handleSave = () => {
        const id = selectedPromptId || crypto.randomUUID();
        fetcher.submit(
            { intent: "save", id, name, content },
            { method: "post", action: "/api/prompts" }
        );
        // Optimistic UI update or wait for revalidation? 
        // For simplicity, we'll reset creating state after a short delay or rely on props update
        if (isCreating) {
            setIsCreating(false);
            setSelectedPromptId(id);
        }
    };

    const handleDelete = (id: string) => {
        if (confirm("Delete this prompt?")) {
            fetcher.submit(
                { intent: "delete", id },
                { method: "post", action: "/api/prompts" }
            );
            if (selectedPromptId === id) {
                setSelectedPromptId(null);
            }
        }
    };

    return (
        <div className="h-full flex bg-white">
            {/* List */}
            <div className="w-64 border-r border-neutral-200 flex flex-col bg-neutral-50">
                <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
                    <h2 className="font-semibold text-neutral-700">Personas</h2>
                    <button
                        onClick={() => {
                            setIsCreating(true);
                            setSelectedPromptId(null);
                        }}
                        className="p-1 hover:bg-neutral-200 rounded text-blue-600"
                        title="Create New Persona"
                    >
                        <Plus size={18} />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {prompts.map(prompt => (
                        <div
                            key={prompt.id}
                            onClick={() => {
                                setSelectedPromptId(prompt.id);
                                setIsCreating(false);
                            }}
                            className={clsx(
                                "px-3 py-2 rounded cursor-pointer text-sm flex items-center justify-between group",
                                selectedPromptId === prompt.id
                                    ? "bg-blue-100 text-blue-700"
                                    : "hover:bg-neutral-200 text-neutral-700"
                            )}
                        >
                            <span className="truncate font-medium">{prompt.name}</span>
                            {prompt.isDefault && <span className="text-xs bg-neutral-300 px-1.5 rounded text-neutral-600">Default</span>}
                            {!prompt.isDefault && (
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleDelete(prompt.id);
                                    }}
                                    className="opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-red-500"
                                >
                                    <Trash2 size={14} />
                                </button>
                            )}
                        </div>
                    ))}
                    {isCreating && (
                        <div className="px-3 py-2 rounded bg-blue-50 text-blue-600 text-sm font-medium border border-blue-200">
                            New Persona...
                        </div>
                    )}
                </div>
            </div>

            {/* Editor */}
            <div className="flex-1 flex flex-col">
                {(selectedPrompt || isCreating) ? (
                    <>
                        <div className="p-6 border-b border-neutral-200 bg-white">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-xl font-bold text-neutral-800">
                                    {isCreating ? "Create New Persona" : "Edit Persona"}
                                </h2>
                                <button
                                    onClick={handleSave}
                                    disabled={fetcher.state === "submitting"}
                                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 transition-colors"
                                >
                                    {fetcher.state === "submitting" ? "Saving..." : (
                                        <>
                                            <Save size={16} />
                                            Save Persona
                                        </>
                                    )}
                                </button>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-neutral-500 mb-1">Name</label>
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={e => setName(e.target.value)}
                                        className="w-full px-3 py-2 border border-neutral-300 rounded focus:outline-none focus:border-blue-500"
                                        placeholder="e.g. Strict Dietitian"
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="flex-1 p-6 bg-neutral-50 overflow-hidden flex flex-col">
                            <label className="block text-sm font-medium text-neutral-500 mb-2">System Instructions</label>
                            <textarea
                                value={content}
                                onChange={e => setContent(e.target.value)}
                                className="flex-1 w-full p-4 border border-neutral-300 rounded focus:outline-none focus:border-blue-500 font-mono text-sm resize-none leading-relaxed"
                                placeholder="Describe how the AI should behave..."
                            />
                            <p className="mt-2 text-xs text-neutral-400">
                                These instructions will be injected into the system prompt for the AI.
                            </p>
                        </div>
                    </>
                ) : (
                    <div className="flex-1 flex items-center justify-center text-neutral-400">
                        Select a persona to edit or create a new one.
                    </div>
                )}
            </div>
        </div>
    );
}
