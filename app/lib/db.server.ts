
import fs from "fs/promises";
import path from "path";
import { type Document, type ChatSession, type ChatMessage, type ApiDefinition, type RecipeMetadata } from "./types";
import { SYSTEM_APIS } from "./apis.server";

const DB_PATH = process.env.DATA_DIR
    ? path.join(process.env.DATA_DIR, "data.json")
    : path.join(process.cwd(), "data.json");

export interface Database {
    documents: Document[];
    chats: ChatSession[];
    apis: ApiDefinition[];
}

const initialData: Database = {
    documents: [
        {
            id: "root",
            title: "Welcome",
            content: "# Welcome to Knowledge Management\n\nStart creating your knowledge base!",
            children: [],
        },
    ],
    chats: [],
    apis: [...SYSTEM_APIS],
};

async function readDb(): Promise<Database> {
    try {
        const data = await fs.readFile(DB_PATH, "utf-8");
        const parsed = JSON.parse(data);
        // Migration: Ensure apis exists
        if (!parsed.apis) parsed.apis = [];
        // Migration: Ensure chats exists
        if (!parsed.chats) parsed.chats = [];
        // Migration: Ensure documents exists
        if (!parsed.documents) parsed.documents = [];

        // Hard Default: Ensure System APIs exist
        for (const api of SYSTEM_APIS) {
            if (!parsed.apis.find((a: ApiDefinition) => a.id === api.id)) {
                parsed.apis.push(api);
                await writeDb(parsed);
            }
        }

        return parsed;
    } catch (error) {
        // If file doesn't exist, create it with initial data
        await writeDb(initialData);
        return initialData;
    }
}

async function writeDb(data: Database): Promise<void> {
    await fs.writeFile(DB_PATH, JSON.stringify(data, null, 2));
}

export const db = {
    async getDocuments(): Promise<Document[]> {
        const data = await readDb();
        return data.documents;
    },

    async saveDocuments(docs: Document[]): Promise<void> {
        const data = await readDb();
        data.documents = docs;
        await writeDb(data);
    },

    async updateDocument(id: string, title: string, content: string, metadata?: RecipeMetadata): Promise<void> {
        const data = await readDb();
        const updateRecursive = (docs: Document[]): boolean => {
            for (const doc of docs) {
                if (doc.id === id) {
                    doc.title = title;
                    doc.content = content;
                    if (metadata) {
                        doc.metadata = metadata;
                    }
                    return true;
                }
                if (doc.children && updateRecursive(doc.children)) {
                    return true;
                }
            }
            return false;
        };

        updateRecursive(data.documents);
        await writeDb(data);
    },

    async deleteDocument(id: string): Promise<void> {
        const data = await readDb();

        const deleteRecursive = (docs: Document[]): boolean => {
            const index = docs.findIndex(d => d.id === id);
            if (index !== -1) {
                docs.splice(index, 1);
                return true;
            }

            for (const doc of docs) {
                if (doc.children && deleteRecursive(doc.children)) {
                    return true;
                }
            }
            return false;
        };

        deleteRecursive(data.documents);
        await writeDb(data);
    },

    async getChats(): Promise<ChatSession[]> {
        const data = await readDb();
        return data.chats;
    },

    async saveChat(chat: ChatSession): Promise<void> {
        const data = await readDb();
        const index = data.chats.findIndex(c => c.id === chat.id);
        if (index >= 0) {
            data.chats[index] = chat;
        } else {
            data.chats.unshift(chat);
        }
        await writeDb(data);
    },

    async deleteChat(id: string): Promise<void> {
        const data = await readDb();
        data.chats = data.chats.filter(c => c.id !== id);
        await writeDb(data);
    },

    async getApis(): Promise<ApiDefinition[]> {
        const data = await readDb();
        return data.apis;
    },

    async saveApi(api: ApiDefinition): Promise<void> {
        const data = await readDb();
        const index = data.apis.findIndex(a => a.id === api.id);
        if (index >= 0) {
            data.apis[index] = api;
        } else {
            data.apis.push(api);
        }
        await writeDb(data);
    },

    async deleteApi(id: string): Promise<void> {
        const data = await readDb();
        data.apis = data.apis.filter(a => a.id !== id);
        await writeDb(data);
    },

    async logApiUsage(id: string, method: string, endpoint: string, status: number, requestBody?: string, responseBody?: string): Promise<void> {
        const data = await readDb();
        const api = data.apis.find(a => a.id === id);
        if (api) {
            api.usageCount = (api.usageCount || 0) + 1;
            if (!api.logs) api.logs = [];
            api.logs.unshift({
                timestamp: new Date().toISOString(),
                method,
                endpoint,
                status,
                requestBody,
                responseBody
            });
            // Keep only last 50 logs
            if (api.logs.length > 50) {
                api.logs = api.logs.slice(0, 50);
            }
            await writeDb(data);
        }
    }
};
