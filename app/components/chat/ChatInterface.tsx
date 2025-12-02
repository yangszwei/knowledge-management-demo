
import { useState, useEffect, useRef } from "react";
import { type ChatSession, type ChatMessage, type ApiDefinition } from "~/lib/types";
import { useFetcher, useRevalidator } from "react-router";
import { Send, Bot, User, Plus } from "lucide-react";
import clsx from "clsx";

interface ChatInterfaceProps {
    chatId: string | null;
    initialChat?: ChatSession;
    onNewChat: (id: string) => void;
    selectedDocId?: string | null;
    apis?: ApiDefinition[];
    onOpenDocument?: (id: string) => void;
}

export function ChatInterface({ chatId, initialChat, onNewChat, selectedDocId, apis = [], onOpenDocument }: ChatInterfaceProps) {
    const [input, setInput] = useState("");
    const fetcher = useFetcher<{ chat: ChatSession; error?: string; history?: ChatMessage[] }>();
    const revalidator = useRevalidator();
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

    // Auto-refresh data if tool usage detected
    useEffect(() => {
        if (!chat) return;

        // Check the latest message. If it's an assistant message with tool calls, 
        // and we have a subsequent tool output that is NOT an error, we should revalidate.
        // Or simpler: if the last message is an assistant message that used a tool successfully.

        const lastMsg = chat.messages[chat.messages.length - 1];
        if (lastMsg?.role === "assistant" && lastMsg.tool_calls?.length) {
            // Check if we have corresponding tool outputs that are successful
            // This is a bit tricky because the tool output comes in a separate message.
            // Let's just revalidate if we see a tool message that is not an error.
        }
    }, [chat]);

    // Better approach: When fetcher completes a submission and returns data, check if tools were used.
    useEffect(() => {
        if (fetcher.state === "idle" && fetcher.data?.chat) {
            const messages = fetcher.data.chat.messages;
            const lastMsg = messages[messages.length - 1];

            // If the assistant just responded, check if it used tools in the previous turn
            // or if the response itself contains tool calls (which means it's about to use them).
            // Actually, we want to refresh AFTER the tool has executed.
            // The flow is: User -> Assistant(calls) -> Tool(executes) -> Assistant(response).
            // So we want to refresh when we receive the final Assistant(response).

            if (lastMsg?.role === "assistant") {
                // Look back for tool messages
                const prevMsg = messages[messages.length - 2];
                if (prevMsg?.role === "tool") {
                    // Tool executed. Revalidate to refresh sidebar.
                    revalidator.revalidate();
                }
            }
        }
    }, [fetcher.state, fetcher.data, revalidator]);

    // Auto-open recipe when created
    const lastProcessedToolCallId = useRef<string | null>(null);
    const hasInitialized = useRef(false);

    useEffect(() => {
        if (!chat) return;

        // Scan backwards from the end of messages to find the most recent tool call
        const messages = chat.messages;
        let foundNewToolCall = false;

        for (let i = messages.length - 1; i >= Math.max(0, messages.length - 5); i--) {
            const msg = messages[i];
            if (msg.role === "tool" && msg.tool_call_id) {
                // If we already processed this tool call, stop scanning
                if (msg.tool_call_id === lastProcessedToolCallId.current) {
                    break;
                }

                // Find the corresponding assistant message
                const assistantMsg = messages.slice(0, i).reverse().find(m =>
                    m.role === "assistant" && m.tool_calls?.some(tc => tc.id === msg.tool_call_id)
                );

                if (assistantMsg && assistantMsg.tool_calls) {
                    const toolCall = assistantMsg.tool_calls.find(tc => tc.id === msg.tool_call_id);
                    if (toolCall && toolCall.function.name.includes("updateRecipe")) {
                        try {
                            const cleanContent = msg.content ? msg.content.split("\n\n[System Instruction:")[0] : "";
                            const isSuccess = !cleanContent.toLowerCase().includes("error") && !cleanContent.includes("failure");

                            if (isSuccess) {
                                const args = JSON.parse(toolCall.function.arguments);
                                if (args.id) {
                                    foundNewToolCall = true;

                                    // If this is the first run (initial load), just mark as processed but DON'T open
                                    if (!hasInitialized.current) {
                                        lastProcessedToolCallId.current = msg.tool_call_id;
                                    } else {
                                        // New tool call during active session -> Open
                                        lastProcessedToolCallId.current = msg.tool_call_id;
                                        if (onOpenDocument) {
                                            onOpenDocument(args.id);
                                        }
                                    }
                                    // Stop after processing the most recent one
                                    break; // Break the loop
                                }
                            }
                        } catch (e) {
                            console.error("Failed to parse tool args for auto-open", e);
                        }
                    }
                }
            }
        }

        // Mark as initialized after the first check
        if (!hasInitialized.current) {
            hasInitialized.current = true;
        }
    }, [chat, onOpenDocument]);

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

                            // Logic to hide intermediate assistant messages (tool calls, thinking, etc.)
                            // We only want to show the FINAL assistant response in a sequence.
                            // A sequence is: User -> [Assistant(tool) -> Tool(result)]* -> Assistant(final)

                            // If this is an assistant message
                            if (msg.role === "assistant") {
                                // Check if there is a SUBSEQUENT assistant message
                                // We need to look ahead, skipping "tool" messages
                                let nextIsAssistant = false;
                                for (let k = idx + 1; k < optimisticMessages.length; k++) {
                                    const m = optimisticMessages[k];
                                    if (m.role === "assistant") {
                                        nextIsAssistant = true;
                                        break;
                                    }
                                    if (m.role === "user") {
                                        break;
                                    }
                                }

                                // If there is a subsequent assistant message, this one is intermediate -> HIDE
                                if (nextIsAssistant) {
                                    return null;
                                }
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
                            let usedTools: { name: string; isError: boolean }[] = [];
                            if (msg.role === "assistant") {
                                const toolOutputs = new Map<string, boolean>();

                                // Look back for tool calls that belong to this response sequence
                                let i = idx - 1;
                                while (i >= 0) {
                                    const m = optimisticMessages[i];
                                    if (m.role === "tool") {
                                        // Check for error in content
                                        let isError = false;
                                        if (m.content) {
                                            // Strip system instruction before checking for error
                                            const cleanContent = m.content.split("\n\n[System Instruction:")[0] || m.content;

                                            try {
                                                // Try to parse as JSON to be more accurate
                                                const json = JSON.parse(cleanContent);
                                                if (json.error) isError = true;
                                            } catch (e) {
                                                // Fallback to simple string check
                                                if (cleanContent.toLowerCase().includes("error")) isError = true;
                                            }
                                        }
                                        if (m.tool_call_id) {
                                            toolOutputs.set(m.tool_call_id, isError);
                                        }
                                    } else if (m.role === "assistant" && m.tool_calls && m.tool_calls.length > 0) {
                                        // Found the trigger message
                                        m.tool_calls.forEach((tc: any) => {
                                            const isError = toolOutputs.get(tc.id) || false;
                                            usedTools.push({
                                                name: getToolName(tc.function.name),
                                                isError
                                            });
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
                                    mergeTop ? "-mt-6" : "" // Pull up if merged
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
                                        msg.role === "assistant" && mergeTop && !mergeBottom && "rounded-b-lg rounded-t-none border-t border-neutral-200/50",
                                        msg.role === "assistant" && mergeTop && mergeBottom && "rounded-none border-t border-neutral-200/50"
                                    )}>
                                        {(() => {
                                            // Parse <thinking> tags
                                            const content = msg.content || "";
                                            const thinkingMatch = content.match(/<thinking>([\s\S]*?)<\/thinking>/);
                                            const thinkingContent = thinkingMatch ? thinkingMatch[1].trim() : null;
                                            let mainContent = content.replace(/<thinking>[\s\S]*?<\/thinking>/, "").trim();

                                            // Filter out raw tool call tags (hallucinations)
                                            mainContent = mainContent.replace(/<multi_tool_use[\s\S]*?>[\s\S]*?<\/multi_tool_use[\s\S]*?>/g, "").trim();
                                            mainContent = mainContent.replace(/<multi_tool_use[\s\S]*?>[\s\S]*?$/, "").trim(); // Handle incomplete tags at end

                                            return (
                                                <>
                                                    {thinkingContent && (
                                                        <details className="mb-2 group">
                                                            <summary className="cursor-pointer text-xs font-medium text-neutral-500 hover:text-neutral-700 flex items-center gap-1 select-none">
                                                                <span className="group-open:rotate-90 transition-transform">▶</span>
                                                                Thinking Process
                                                            </summary>
                                                            <div className="mt-1 pl-2 border-l-2 border-neutral-300 text-xs text-neutral-600 italic whitespace-pre-wrap">
                                                                {thinkingContent}
                                                            </div>
                                                        </details>
                                                    )}
                                                    {mainContent}
                                                </>
                                            );
                                        })()}

                                        {/* Render used tools at the bottom of the response */}
                                        {msg.role === "assistant" && usedTools.length > 0 && (
                                            <div className="mt-3 pt-2 border-t border-neutral-200/50 flex flex-wrap gap-2">
                                                {usedTools.map((tool, j) => (
                                                    <div key={j} className={clsx(
                                                        "text-xs px-2 py-1 rounded-full border font-medium flex items-center gap-1.5",
                                                        tool.isError
                                                            ? "bg-red-50 border-red-200 text-red-600"
                                                            : "bg-white/50 border-neutral-200/50 text-neutral-500"
                                                    )}>
                                                        <div className={clsx(
                                                            "w-1.5 h-1.5 rounded-full",
                                                            tool.isError ? "bg-red-500" : "bg-green-500"
                                                        )} />
                                                        {tool.isError ? "Error: " : "Used tool: "}{tool.name}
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
