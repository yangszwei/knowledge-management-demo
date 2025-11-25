import { FileText, MessageSquare, Plus, Trash2, Folder, FolderOpen, ChevronRight, ChevronDown, Code } from "lucide-react";
import clsx from "clsx";
import { type Document, type ChatSession } from "~/lib/types";
import { useState } from "react";
import { useFetcher } from "react-router";

interface SidebarProps {
    documents: Document[];
    chats: ChatSession[];
    activeTab: "knowledge" | "chat";
    onTabChange: (tab: "knowledge" | "chat") => void;
    onApiClick: () => void;
    isApiActive: boolean;
    selectedDocId: string | null;
    onSelectDoc: (id: string) => void;
    selectedChatId: string | null;
    onSelectChat: (id: string) => void;
}

export function Sidebar({
    documents,
    chats,
    activeTab,
    onTabChange,
    onApiClick,
    isApiActive,
    selectedDocId,
    onSelectDoc,
    selectedChatId,
    onSelectChat
}: SidebarProps) {
    const fetcher = useFetcher();

    const handleCreateDoc = () => {
        // Simple implementation: add to root for now
        // In a real app, we'd want to add to the currently selected folder
        const newDoc: Document = {
            id: crypto.randomUUID(),
            title: "New Document",
            content: "",
            children: []
        };
        const newDocs = [...documents, newDoc];
        fetcher.submit(
            { intent: "update", documents: JSON.stringify(newDocs) },
            { method: "post", action: "/api/documents" }
        );
    };

    const handleDeleteDoc = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (confirm("Delete this document?")) {
            fetcher.submit(
                { intent: "delete", id },
                { method: "post", action: "/api/documents" }
            );
        }
    };

    const handleDeleteChat = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (confirm("Delete this chat?")) {
            fetcher.submit(
                { intent: "delete", chatId: id },
                { method: "post", action: "/api/chat" }
            );
        }
    };

    return (
        <div className="flex flex-col h-full">
            {/* Tabs */}
            <div className="flex border-b border-neutral-200">
                <button
                    type="button"
                    onClick={() => onTabChange("knowledge")}
                    className={clsx(
                        "flex-1 py-3 px-4 flex items-center justify-center gap-2 text-sm font-medium transition-colors focus:outline-none",
                        activeTab === "knowledge"
                            ? "text-blue-600 border-b-2 border-blue-600 bg-white"
                            : "text-neutral-500 hover:text-neutral-900 hover:bg-white"
                    )}
                >
                    <FileText size={16} />
                    Knowledge
                </button>
                <button
                    type="button"
                    onClick={() => onTabChange("chat")}
                    className={clsx(
                        "flex-1 py-3 px-4 flex items-center justify-center gap-2 text-sm font-medium transition-colors focus:outline-none",
                        activeTab === "chat"
                            ? "text-blue-600 border-b-2 border-blue-600 bg-white"
                            : "text-neutral-500 hover:text-neutral-900 hover:bg-white"
                    )}
                >
                    <MessageSquare size={16} />
                    Chats
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-2">
                {activeTab === "knowledge" ? (
                    <div className="space-y-1">
                        <div className="flex items-center justify-between px-2 py-1 mb-2">
                            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">Explorer</span>
                            <button
                                type="button"
                                onClick={handleCreateDoc}
                                className="text-neutral-400 hover:text-blue-600 p-1 rounded hover:bg-neutral-200 focus:outline-none"
                                title="Create New Document"
                            >
                                <Plus size={14} />
                            </button>
                        </div>
                        <DocumentTree
                            documents={documents}
                            selectedId={selectedDocId}
                            onSelect={onSelectDoc}
                            onDelete={handleDeleteDoc}
                        />
                    </div>
                ) : (
                    <div className="space-y-1">
                        <div className="flex items-center justify-between px-2 py-1 mb-2">
                            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">History</span>
                            <button
                                type="button"
                                onClick={() => onSelectChat("")}
                                className="text-neutral-400 hover:text-blue-600 p-1 rounded hover:bg-neutral-200 focus:outline-none"
                                title="New Chat"
                            >
                                <Plus size={14} />
                            </button>
                        </div>
                        {chats.map(chat => (
                            <div
                                key={chat.id}
                                onClick={() => onSelectChat(chat.id)}
                                className={clsx(
                                    "group flex items-center justify-between px-3 py-2 rounded-md cursor-pointer text-sm transition-colors",
                                    selectedChatId === chat.id
                                        ? "bg-blue-50 text-blue-600"
                                        : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                                )}
                            >
                                <div className="flex items-center gap-2 overflow-hidden">
                                    <MessageSquare size={14} className="shrink-0" />
                                    <span className="truncate">{chat.title}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={(e) => handleDeleteChat(e, chat.id)}
                                    className="opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-red-500 p-1 focus:outline-none"
                                    title="Delete Chat"
                                >
                                    <Trash2 size={12} />
                                </button>
                            </div>
                        ))}
                        {chats.length === 0 && (
                            <div className="text-center text-neutral-400 text-sm py-4">
                                No chats yet. Start a conversation!
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Footer / Settings */}
            <div className="border-t border-neutral-200 p-2">
                <button
                    onClick={onApiClick}
                    className={clsx(
                        "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors",
                        isApiActive
                            ? "bg-blue-50 text-blue-600"
                            : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                    )}
                >
                    <Code size={16} />
                    <span>API Integrations</span>
                </button>
            </div>
        </div>
    );
}

function DocumentTree({ documents, selectedId, onSelect, onDelete, level = 0 }: { documents: Document[], selectedId: string | null, onSelect: (id: string) => void, onDelete: (e: React.MouseEvent, id: string) => void, level?: number }) {
    return (
        <>
            {documents.map(doc => (
                <DocumentNode
                    key={doc.id}
                    doc={doc}
                    selectedId={selectedId}
                    onSelect={onSelect}
                    onDelete={onDelete}
                    level={level}
                />
            ))}
        </>
    );
}

function DocumentNode({ doc, selectedId, onSelect, onDelete, level }: { doc: Document, selectedId: string | null, onSelect: (id: string) => void, onDelete: (e: React.MouseEvent, id: string) => void, level: number }) {
    const [isOpen, setIsOpen] = useState(true);
    const hasChildren = doc.children && doc.children.length > 0;
    const isSelected = selectedId === doc.id;

    return (
        <div>
            <div
                onClick={() => onSelect(doc.id)}
                className={clsx(
                    "group flex items-center gap-1.5 px-2 py-1.5 rounded-md cursor-pointer text-sm transition-colors select-none",
                    isSelected
                        ? "bg-blue-50 text-blue-600"
                        : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                )}
                style={{ paddingLeft: `${level * 12 + 8}px` }}
            >
                <span
                    onClick={(e) => {
                        if (hasChildren) {
                            e.stopPropagation();
                            setIsOpen(!isOpen);
                        }
                    }}
                    className={clsx("p-0.5 rounded hover:bg-neutral-200", !hasChildren && "invisible")}
                >
                    {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </span>

                {hasChildren ? (
                    isOpen ? <FolderOpen size={14} className="text-blue-400" /> : <Folder size={14} className="text-blue-400" />
                ) : (
                    <FileText size={14} className="text-neutral-400" />
                )}

                <span className="truncate flex-1">{doc.title}</span>

                <button
                    onClick={(e) => onDelete(e, doc.id)}
                    className="opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-red-500 p-0.5 rounded hover:bg-neutral-200 focus:outline-none"
                    title="Delete Document"
                >
                    <Trash2 size={12} />
                </button>
            </div>

            {hasChildren && isOpen && (
                <DocumentTree
                    documents={doc.children}
                    selectedId={selectedId}
                    onSelect={onSelect}
                    onDelete={onDelete}
                    level={level + 1}
                />
            )}
        </div>
    );
}
