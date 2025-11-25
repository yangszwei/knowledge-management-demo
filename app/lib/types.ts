export interface Document {
    id: string;
    title: string;
    content: string;
    children: Document[];
}

export interface ChatMessage {
    role: "user" | "assistant" | "system" | "tool";
    content: string;
    tool_calls?: any[];
    tool_call_id?: string;
    timestamp?: string;
}

export interface ChatSession {
    id: string;
    title: string;
    messages: ChatMessage[];
    createdAt: string;
}

export interface ApiDefinition {
    id: string;
    name: string;
    description?: string;
    spec: string; // JSON string of the OpenAPI spec
    headers?: Record<string, string>; // Optional headers like Authorization
    usageCount?: number;
    createdAt: string;
}
