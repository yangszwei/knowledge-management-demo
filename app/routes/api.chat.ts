import { type ActionFunctionArgs } from "react-router";
import OpenAI from "openai";
import { db } from "~/lib/db.server";
import { type ChatSession, type Document } from "~/lib/types";
import { convertOpenApiToTools } from "~/lib/openapi.server";
import { buildSystemPrompt } from "~/lib/prompts.server";

function formatDocuments(docs: Document[]): string {
    let text = "";
    for (const doc of docs) {
        text += `Document: ${doc.title}\n${doc.content}\n\n`;
        if (doc.children && doc.children.length > 0) {
            text += formatDocuments(doc.children);
        }
    }
    return text;
}

export async function action({ request }: ActionFunctionArgs) {
    const formData = await request.formData();
    const intent = formData.get("intent");

    if (intent === "chat") {
        const message = formData.get("message") as string;
        const chatId = formData.get("chatId") as string;
        const apiKey = process.env.OPENAI_API_KEY;
        const baseURL = process.env.OPENAI_BASE_URL;
        const model = process.env.OPENAI_MODEL || "gpt-3.5-turbo";

        if (!apiKey && !baseURL) {
            return { error: "OpenAI API Key not configured" };
        }

        if (!message) {
            return { error: "Message is required" };
        }

        // Get or create chat session
        let chat: ChatSession | undefined;
        const chats = await db.getChats();

        if (chatId) {
            chat = chats.find(c => c.id === chatId);
        }

        if (!chat) {
            chat = {
                id: crypto.randomUUID(),
                title: message.slice(0, 30) + (message.length > 30 ? "..." : ""),
                messages: [],
                createdAt: new Date().toISOString(),
            };
        }

        // Add user message
        chat.messages.push({ role: "user", content: message });
        await db.saveChat(chat);

        // Fetch documents and APIs
        const documents = await db.getDocuments();
        const apis = await db.getApis();

        const context = formatDocuments(documents);
        const { tools, toolMap } = convertOpenApiToTools(apis);

        const apiDescriptions = apis.map(api => `- ${api.name}: ${api.description || "No description provided."}`).join("\n");

        const systemPrompt = buildSystemPrompt(context, apiDescriptions);

        try {
            const openai = new OpenAI({
                apiKey: apiKey || "dummy",
                baseURL: baseURL
            });

            const messages: any[] = [
                { role: "system", content: systemPrompt },
                ...chat.messages.map(m => ({
                    role: m.role,
                    content: m.content,
                    tool_calls: m.tool_calls,
                    tool_call_id: m.tool_call_id
                }))
            ];

            // Loop for tool calls (max 5 turns)
            let loopCount = 0;
            const MAX_LOOPS = 5;
            let assistantMessage: any;

            while (loopCount < MAX_LOOPS) {
                // Call OpenAI
                let completion = await openai.chat.completions.create({
                    messages,
                    model: model,
                    tools: tools.length > 0 ? tools : undefined,
                });

                assistantMessage = completion.choices[0].message;

                // Append assistant's message to history
                messages.push(assistantMessage);
                chat.messages.push({
                    role: "assistant",
                    content: assistantMessage.content || "",
                    tool_calls: assistantMessage.tool_calls
                });

                // If no tool calls, we are done
                if (!assistantMessage.tool_calls || assistantMessage.tool_calls.length === 0) {
                    break;
                }

                // Handle Tool Calls
                for (const toolCall of assistantMessage.tool_calls) {
                    const call = toolCall as any; // Cast to avoid strict type issues with custom tool calls
                    const toolName = call.function.name;
                    const toolArgs = JSON.parse(call.function.arguments);
                    const toolDef = toolMap[toolName];

                    if (toolDef) {
                        const { api, path, method } = toolDef;
                        const spec = JSON.parse(api.spec);
                        // Determine Base URL
                        let baseUrl = "http://localhost"; // Default
                        if (spec.servers && spec.servers.length > 0) {
                            baseUrl = spec.servers[0].url;
                        }

                        // Construct URL
                        let url = `${baseUrl}${path}`;
                        // Replace path params
                        for (const [key, value] of Object.entries(toolArgs)) {
                            if (url.includes(`{${key}}`)) {
                                url = url.replace(`{${key}}`, String(value));
                            }
                        }

                        // Handle Query Params (simple heuristic: if not in path, add as query)
                        const urlObj = new URL(url);
                        for (const [key, value] of Object.entries(toolArgs)) {
                            if (!path.includes(`{${key}}`)) {
                                urlObj.searchParams.append(key, String(value));
                            }
                        }

                        // Execute Request
                        let result = "";
                        try {
                            const methodUpper = method.toUpperCase();
                            const headers: Record<string, string> = {
                                "Content-Type": "application/json",
                                ...(api.headers || {})
                            };

                            const options: RequestInit = {
                                method: methodUpper,
                                headers
                            };

                            if (methodUpper !== "GET" && methodUpper !== "HEAD") {
                                // For POST/PUT/PATCH/DELETE, send args as body
                                options.body = JSON.stringify(toolArgs);
                            }

                            const res = await fetch(urlObj.toString(), options);
                            const data = await res.text();
                            result = data.slice(0, 2000); // Truncate

                            // Log usage
                            await db.logApiUsage(
                                api.id,
                                method.toUpperCase(),
                                urlObj.pathname,
                                res.status,
                                JSON.stringify(toolArgs),
                                result
                            );
                        } catch (e: any) {
                            result = `Error: ${e.message}`;
                            // Log error usage
                            await db.logApiUsage(
                                api.id,
                                method.toUpperCase(),
                                urlObj.pathname,
                                500,
                                JSON.stringify(toolArgs),
                                e.message
                            );
                        }

                        const toolMsg = {
                            role: "tool",
                            tool_call_id: toolCall.id,
                            content: result + "\n\n[System Instruction: Verify the above tool output. If it indicates failure or error, analyze the cause and RETRY the tool call with corrected arguments. If successful, proceed.]"
                        };
                        messages.push(toolMsg);
                        chat.messages.push(toolMsg as any); // Cast to avoid strict type issues if types aren't fully propagated yet
                    } else {
                        const toolMsg = {
                            role: "tool",
                            tool_call_id: toolCall.id,
                            content: "Tool not found"
                        };
                        messages.push(toolMsg);
                        chat.messages.push(toolMsg as any);
                    }
                }

                loopCount++;
            }

            await db.saveChat(chat);

            return { chat };
        } catch (error: any) {
            console.error("OpenAI API Error:", error);
            return { error: error.message || "OpenAI API Error" };
        }
    }

    if (intent === "load") {
        const chats = await db.getChats();
        return { chats };
    }

    if (intent === "delete") {
        const chatId = formData.get("chatId") as string;
        if (chatId) {
            await db.deleteChat(chatId);
            return { success: true };
        }
    }

    return { error: "Invalid intent" };
}
