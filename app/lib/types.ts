export interface RecipeMetadata {
    ingredients: string[];
    prepTime?: string;
    cookTime?: string;
    servings?: number;
    tags?: string[];
    imageUrl?: string;
}

export interface Document {
    id: string;
    title: string;
    content: string;
    metadata?: RecipeMetadata;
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

export interface ApiLog {
    timestamp: string;
    method: string;
    endpoint: string;
    status: number;
    requestBody?: string;
    responseBody?: string;
}

export interface ApiDefinition {
    id: string;
    name: string;
    description?: string;
    spec: string; // JSON string of the OpenAPI spec
    headers?: Record<string, string>; // Optional headers like Authorization
    usageCount?: number;
    logs?: ApiLog[];
    createdAt: string;
}

export interface SystemPrompt {
    id: string;
    name: string;
    content: string;
    isDefault?: boolean;
}
