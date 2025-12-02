import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Sidebar } from "../sidebar/Sidebar";
import { DocumentEditor } from "../editor/DocumentEditor";
import { ChatInterface } from "../chat/ChatInterface";
import { ApiManager } from "../api/ApiManager";
import { useState, useEffect } from "react";
import { type Document, type ChatSession, type ApiDefinition } from "~/lib/types";

interface AppLayoutProps {
    documents: Document[];
    chats: ChatSession[];
    apis: ApiDefinition[];
}

export function AppLayout({ documents, chats, apis }: AppLayoutProps) {
    const [selectedDocId, setSelectedDocId] = useState<string | null>("root");
    const [selectedChatId, setSelectedChatId] = useState<string | null>(null);

    const [sidebarTab, setSidebarTab] = useState<"cookbook" | "chat">("cookbook");
    const [viewMode, setViewMode] = useState<"split" | "api">("split");

    const selectedDoc = findDocument(documents, selectedDocId);
    const selectedChat = chats.find(c => c.id === selectedChatId);

    useEffect(() => {
        const handleTestApi = (e: Event) => {
            const customEvent = e as CustomEvent;
            const apiName = customEvent.detail;
            setSidebarTab("chat");
            setViewMode("split");
            // Optional: You could pass this apiName to the chat input via another mechanism or context
            // For now, just switching view is a good start.
        };

        window.addEventListener('test-api', handleTestApi);
        return () => window.removeEventListener('test-api', handleTestApi);
    }, []);

    return (
        <div className="h-screen w-screen flex flex-col overflow-hidden bg-white text-neutral-900">
            <PanelGroup direction="horizontal">
                <Panel defaultSize={20} minSize={15} maxSize={30}>
                    <div className="h-full border-r border-neutral-200 bg-neutral-50">
                        <Sidebar
                            documents={documents}
                            chats={chats}
                            activeTab={sidebarTab}
                            onTabChange={(tab) => {
                                setSidebarTab(tab);
                                setViewMode("split");
                            }}
                            onApiClick={() => setViewMode("api")}
                            isApiActive={viewMode === "api"}
                            selectedDocId={selectedDocId}
                            onSelectDoc={(id) => {
                                setSelectedDocId(id);
                                setSidebarTab("cookbook");
                                setViewMode("split");
                            }}
                            selectedChatId={selectedChatId}
                            onSelectChat={(id) => {
                                setSelectedChatId(id);
                                setSidebarTab("chat");
                                setViewMode("split");
                            }}
                        />
                    </div>
                </Panel>

                <PanelResizeHandle className="w-1 bg-neutral-200 hover:bg-blue-500 transition-colors" />

                <Panel>
                    {viewMode === "api" ? (
                        <ApiManager />
                    ) : (
                        <PanelGroup direction="horizontal">
                            <Panel defaultSize={50} minSize={30}>
                                <div className="h-full flex flex-col">
                                    {selectedDoc ? (
                                        <DocumentEditor document={selectedDoc} />
                                    ) : (
                                        <div className="flex items-center justify-center h-full text-neutral-400">
                                            Select a document to view
                                        </div>
                                    )}
                                </div>
                            </Panel>

                            <PanelResizeHandle className="w-1 bg-neutral-200 hover:bg-blue-500 transition-colors" />

                            <Panel defaultSize={50} minSize={30}>
                                <div className="h-full border-l border-neutral-200">
                                    <ChatInterface
                                        key={selectedChatId || "new"}
                                        chatId={selectedChatId}
                                        initialChat={selectedChat}
                                        apis={apis}
                                        onNewChat={(id) => {
                                            setSelectedChatId(id);
                                            setSidebarTab("chat");
                                        }}
                                        onOpenDocument={(id) => {
                                            setSelectedDocId(id);
                                            setSidebarTab("cookbook"); // Switch sidebar to cookbook to show the file tree
                                            setViewMode("split"); // Ensure we are in split view
                                        }}
                                    />
                                </div>
                            </Panel>
                        </PanelGroup>
                    )}
                </Panel>
            </PanelGroup>
        </div>
    );
}

function findDocument(docs: Document[], id: string | null): Document | undefined {
    if (!id) return undefined;
    for (const doc of docs) {
        if (doc.id === id) return doc;
        if (doc.children) {
            const found = findDocument(doc.children, id);
            if (found) return found;
        }
    }
    return undefined;
}
