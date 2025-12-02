import { type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { db } from "~/lib/db.server";

export async function loader({ request }: LoaderFunctionArgs) {
    const documents = await db.getDocuments();
    return { documents };
}

export async function action({ request }: ActionFunctionArgs) {
    const formData = await request.formData();
    const intent = formData.get("intent");

    if (intent === "update") {
        const documentsJson = formData.get("documents") as string;
        if (!documentsJson) {
            return { error: "Missing documents data" };
        }
        try {
            const documents = JSON.parse(documentsJson);
            await db.saveDocuments(documents);
            return { success: true };
        } catch (e) {
            return { error: "Invalid JSON" };
        }
    }

    if (intent === "updateSingle") {
        const id = formData.get("id") as string;
        const title = formData.get("title") as string;
        const content = formData.get("content") as string;
        const metadataJson = formData.get("metadata") as string;

        if (!id || !title) { // Content can be empty
            return { error: "Missing required fields" };
        }

        let metadata = undefined;
        if (metadataJson) {
            try {
                metadata = JSON.parse(metadataJson);
            } catch (e) {
                // Ignore invalid metadata JSON
            }
        }

        await db.updateDocument(id, title, content || "", metadata);
        return { success: true };
    }

    if (intent === "delete") {
        const id = formData.get("id") as string;
        if (!id) {
            return { error: "Missing document ID" };
        }
        await db.deleteDocument(id);
        return { success: true };
    }

    return { error: "Invalid intent" };
}
