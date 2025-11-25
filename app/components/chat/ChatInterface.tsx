
import { useState, useEffect, useRef } from "react";
import { type ChatSession, type ChatMessage, type ApiDefinition } from "~/lib/types";
import { useFetcher } from "react-router";
import { Send, Bot, User, Plus } from "lucide-react";
import clsx from "clsx";

interface ChatInterfaceProps {
    chatId: string | null;
    initialChat?: ChatSession;
    onNewChat: (id: string) => void;
    selectedDocId?: string | null;
    apis?: ApiDefinition[];
}

export function ChatInterface({ chatId, initialChat, onNewChat, selectedDocId, apis = [] }: ChatInterfaceProps) {
    const [input, setInput] = useState("");
    const fetcher = useFetcher<{ chat: ChatSession; error?: string; history?: ChatMessage[] }>();
    const bottomRef = useRef<HTMLDivElement>(null);

    // Optimistic UI: We can show the message immediately
    const isSubmitting = fetcher.state === "submitting";

    // Use the chat from the fetcher if available (updated state), otherwise initialChat
    const chat = fetcher.data?.chat || initialChat;

    // Initialize with existing messages
    const [optimisticMessages, setOptimisticMessages] = useState<ChatMessage[]>(() => chat?.messages || []);

    // Update messages when server returns a response (successful chat turn)
    // OR when we switch chats (initial load might be delayed)
    useEffect(() => {
        if (!chat) return;

        // If the server has more messages than we do (e.g. response arrived), sync.
        // Also sync if the chat ID changed (switching chats), to ensure we show the correct history.
        // We use a simple length check + ID check.
        const isDifferentChat = chat.id !== chatId; // Note: chatId prop might be old if key hasn't updated, but chat.id is from fetcher/prop
        // Actually, rely on the fact that if we have 0 messages locally but chat has some, we should sync.

        if (chat.messages.length > optimisticMessages.length || (optimisticMessages.length === 0 && chat.messages.length > 0)) {
            setOptimisticMessages(chat.messages);
        }
    }, [chat, fetcher.data]);

    // Scroll to bottom on new messages
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [optimisticMessages.length, isSubmitting]);

    const handleSend = (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim()) return;

        const userMsg: ChatMessage = {
            role: "user",
            content: input,
            timestamp: new Date().toISOString()
        };

        // Optimistic update
        setOptimisticMessages(prev => [...prev, userMsg]);

        const currentInput = input;
        setInput(""); // Clear input immediately

        fetcher.submit(
            {
                intent: "chat",
                message: currentInput,
                chatId: chat?.id || "",
                docId: selectedDocId || ""
            },
            { method: "post", action: "/api/chat" }
        );
    };

    // If we just created a new chat, notify parent
    useEffect(() => {
        if (fetcher.data?.chat && fetcher.data.chat.id !== chatId) {
            onNewChat(fetcher.data.chat.id);
        }
    }, [fetcher.data, chatId, onNewChat]);

    // Helper to get human readable tool name
    const getToolName = (toolName: string) => {
        for (const api of apis) {
            const prefix = api.name.replace(/\s+/g, "_");
            if (toolName.startsWith(prefix)) {
                return api.name;
            }
        }
        return toolName;
    };

    // If no chat selected, show empty state but allow typing to start
    const showEmptyState = !chatId && !chat && optimisticMessages.length === 0;

    return (
        <div className="h-full flex flex-col bg-white">
            {/* Header */}
            <div className="border-b border-neutral-200 p-3 flex items-center justify-between bg-white/50 backdrop-blur">
                <div className="flex items-center gap-2">
                    <Bot size={18} className="text-blue-600" />
                    <span className="font-medium text-neutral-900 truncate max-w-[200px]">
                        {chat?.title || "New Chat"}
                    </span>
                </div>
                <button
                    onClick={() => onNewChat("")} // Reset chat ID to null/empty to start new
                    className="p-1.5 text-neutral-400 hover:text-blue-600 rounded hover:bg-neutral-100"
                    title="New Chat"
                >
                    <Plus size={18} />
                </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-6">
                {fetcher.data?.error && (
                    <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm mb-4">
                        {fetcher.data.error}
                    </div>
                )}

                {showEmptyState ? (
                    <div className="h-full flex flex-col items-center justify-center text-neutral-400 p-4 text-center">
                        <Bot size={48} className="mb-4 text-neutral-300" />
                        <h3 className="text-lg font-medium text-neutral-600 mb-2">AI Assistant</h3>
                        <p className="max-w-xs mb-6">Type a message below to start a new conversation.</p>
                    </div>
                ) : (
                    <>
                        {optimisticMessages.map((msg, idx) => {
                            if (msg.role === "tool") return null; // Don't show tool outputs directly

                            // If this is an assistant message that MADE tool calls, but has no content, hide it.
                            // The tool usage will be shown in the NEXT assistant message (the response).
                            // UNLESS there is no next assistant message yet (still loading), in which case we might want to show something?
                            // But usually the pattern is: Assistant(calls) -> Tool(result) -> Assistant(answer).
                            // If we are at Assistant(calls), we don't want to show "Used tool" yet because it hasn't finished?
                            // Actually, the user wants "Used tool" label BELOW the response.

                            // So:
                            // 1. Assistant(calls) -> Hide if no content.
                            // 2. Tool(result) -> Hide.
                            // 3. Assistant(answer) -> Show content AND look back for tool calls to display label.

                            if (msg.role === "assistant" && !msg.content && msg.tool_calls && msg.tool_calls.length > 0) {
                                // This is the trigger message. Hide it.
                                return null;
                            }

                            if (!msg.content && (!msg.tool_calls || msg.tool_calls.length === 0)) return null;

                            // Check if next message is also assistant (to merge bubbles)
                            // We need to skip "tool" messages when looking ahead
                            let nextMsg = optimisticMessages[idx + 1];
                            let nextIdx = idx + 1;
                            while (nextMsg && (nextMsg.role === "tool" || (nextMsg.role === "assistant" && !nextMsg.content && nextMsg.tool_calls))) {
                                nextIdx++;
                                nextMsg = optimisticMessages[nextIdx];
                            }

                            const isNextAssistant = nextMsg?.role === "assistant";

                            // We need to know if the PREVIOUS message merged with US to remove top corners.
                            // Let's look backwards.
                            let prevMsg = optimisticMessages[idx - 1];
                            let prevIdx = idx - 1;
                            while (prevMsg && (prevMsg.role === "tool" || (prevMsg.role === "assistant" && !prevMsg.content && prevMsg.tool_calls))) {
                                prevIdx--;
                                prevMsg = optimisticMessages[prevIdx];
                            }
                            const mergeTop = msg.role === "assistant" && prevMsg?.role === "assistant";
                            const mergeBottom = msg.role === "assistant" && isNextAssistant;

                            // Collect tool names from previous messages if this is an assistant response
                            let usedTools: string[] = [];
                            if (msg.role === "assistant") {
                                // Look back for tool calls that belong to this response sequence
                                let i = idx - 1;
                                while (i >= 0) {
                                    const m = optimisticMessages[i];
                                    if (m.role === "tool") {
                                        // Keep going back to find the assistant message that called this
                                    } else if (m.role === "assistant" && m.tool_calls && m.tool_calls.length > 0) {
                                        // Found the trigger message
                                        m.tool_calls.forEach((tc: any) => {
                                            usedTools.push(getToolName(tc.function.name));
                                        });
                                        // Stop looking back after finding the trigger? 
                                        // Usually yes, assuming one turn per response.
                                        break;
                                    } else {
                                        // Hit a user message or another assistant message with content -> stop
                                        break;
                                    }
                                    i--;
                                }
                            }

                            return (
                                <div key={idx} className={clsx(
                                    "flex gap-3",
                                    msg.role === "user" ? "justify-end" : "justify-start",
                                    mergeTop ? "-mt-5" : "" // Pull up if merged
                                )}>
                                    {msg.role === "assistant" && (
                                        <div className={clsx(
                                            "w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1",
                                            mergeTop ? "invisible" : "bg-blue-50" // Hide avatar for subsequent merged messages
                                        )}>
                                            <Bot size={16} className="text-blue-600" />
                                        </div>
                                    )}

                                    <div className={clsx(
                                        "max-w-[80%] px-4 py-2 text-sm leading-relaxed",
                                        msg.role === "user"
                                            ? "bg-blue-600 text-white rounded-lg"
                                            : "bg-neutral-100 text-neutral-800",
                                        msg.role === "assistant" && !mergeBottom && !mergeTop && "rounded-lg",
                                        msg.role === "assistant" && mergeBottom && !mergeTop && "rounded-t-lg rounded-b-none",
                                        msg.role === "assistant" && mergeTop && !mergeBottom && "rounded-b-lg rounded-t-none",
                                        msg.role === "assistant" && mergeTop && mergeBottom && "rounded-none"
                                    )}>
                                        {msg.content}

                                        {/* Render used tools at the bottom of the response */}
                                        {msg.role === "assistant" && usedTools.length > 0 && (
                                            <div className="mt-3 pt-2 border-t border-neutral-200/50 flex flex-wrap gap-2">
                                                {usedTools.map((toolName, j) => (
                                                    <div key={j} className="text-xs bg-white/50 px-2 py-1 rounded-full border border-neutral-200/50 text-neutral-500 font-medium flex items-center gap-1.5">
                                                        <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                                        Used tool: {toolName}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {msg.role === "user" && (
                                        <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center shrink-0 mt-1">
                                            <User size={16} className="text-neutral-500" />
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {isSubmitting && (
                            <div className="flex gap-3 justify-start">
                                <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0 mt-1">
                                    <Bot size={16} className="text-blue-600" />
                                </div>
                                <div className="bg-neutral-100 text-neutral-800 rounded-lg px-4 py-2 text-sm flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                                    <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                                    <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                                </div>
                            </div>
                        )}
                        <div ref={bottomRef} />
                    </>
                )}
            </div>

            {/* Input */}
            <div className="p-4 border-t border-neutral-200 bg-white">
                <form onSubmit={handleSend} className="relative">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Type a message..."
                        className="w-full bg-neutral-100 text-neutral-900 rounded-lg pl-4 pr-12 py-3 focus:outline-none focus:ring-1 focus:ring-blue-500/50"
                    />
                    <button
                        type="submit"
                        disabled={!input.trim() || isSubmitting}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-blue-600 hover:text-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        <Send size={18} />
                    </button>
                </form>
            </div>
        </div>
    );
}
