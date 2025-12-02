import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { db } from "~/lib/db.server";
import { type RecipeMetadata } from "~/lib/types";

export async function loader({ request }: LoaderFunctionArgs) {
    const url = new URL(request.url);
    const query = url.searchParams.get("query")?.toLowerCase();

    const documents = await db.getDocuments();

    if (!query) {
        return { recipes: documents.map(d => ({ id: d.id, title: d.title, metadata: d.metadata })) };
    }

    const results = documents.filter(d =>
        d.title.toLowerCase().includes(query) ||
        d.metadata?.tags?.some(t => t.toLowerCase().includes(query))
    );

    return { recipes: results.map(d => ({ id: d.id, title: d.title, metadata: d.metadata })) };
}

export async function action({ request }: ActionFunctionArgs) {
    if (request.method !== "POST") {
        return { error: "Method not allowed" };
    }

    try {
        const body = await request.json();
        const { id, title, content, metadata } = body;

        if (!id) {
            return { error: "Recipe ID is required" };
        }

        // Fetch existing to merge if needed, but for now assume full update or partial provided
        // We need to fetch the existing document to preserve what's not passed if we want partial updates
        // But the db.updateDocument expects full content. 
        // Let's assume the AI reads the document first, so it has the content.
        // Or we can fetch it here.

        const documents = await db.getDocuments();
        const findDoc = (docs: any[]): any => {
            for (const d of docs) {
                if (d.id === id) return d;
                if (d.children) {
                    const found = findDoc(d.children);
                    if (found) return found;
                }
            }
            return null;
        };

        const existing = findDoc(documents);

        if (!existing) {
            // Create new recipe
            const newDoc = {
                id,
                title: title || "Untitled Recipe",
                content: content || "",
                metadata: metadata || {},
                children: []
            };
            documents.push(newDoc);
            await db.saveDocuments(documents);
            return { success: true, message: "Recipe created successfully" };
        }

        await db.updateDocument(
            id,
            title || existing.title,
            content !== undefined ? content : existing.content,
            metadata || existing.metadata
        );

        return { success: true, message: "Recipe updated successfully" };
    } catch (e) {
        return { error: "Invalid JSON body" };
    }
}
