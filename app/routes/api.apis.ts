import { type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { db } from "~/lib/db.server";
import { type ApiDefinition } from "~/lib/types";

export async function loader({ request }: LoaderFunctionArgs) {
    const apis = await db.getApis();
    return { apis };
}

export async function action({ request }: ActionFunctionArgs) {
    const formData = await request.formData();
    const intent = formData.get("intent");

    if (intent === "save") {
        let id = formData.get("id") as string;
        if (id === "undefined") id = ""; // Handle string "undefined"
        if (!id) id = crypto.randomUUID();
        const name = formData.get("name") as string;
        const spec = formData.get("spec") as string;

        if (!name || !spec) {
            return { error: "Name and Spec are required" };
        }

        // Validate JSON
        try {
            JSON.parse(spec);
        } catch (e) {
            return { error: "Invalid JSON Spec" };
        }

        const api: ApiDefinition = {
            id,
            name,
            spec,
            createdAt: new Date().toISOString()
        };

        await db.saveApi(api);
        return { success: true, api };
    }

    if (intent === "delete") {
        const id = formData.get("id") as string;
        if (!id) return { error: "Missing ID" };
        await db.deleteApi(id);
        return { success: true };
    }

    if (intent === "test") {
        const id = formData.get("id") as string;
        const path = formData.get("path") as string;
        const method = formData.get("method") as string;

        const apis = await db.getApis();
        const api = apis.find(a => a.id === id);

        if (!api) return { error: "API not found" };

        try {
            const spec = JSON.parse(api.spec);
            let baseUrl = "http://localhost:5173"; // Default fallback
            if (spec.servers && spec.servers.length > 0) {
                baseUrl = spec.servers[0].url;
            }

            // Construct URL
            const url = `${baseUrl}${path}`;

            const response = await fetch(url, {
                method: method.toUpperCase(),
                headers: {
                    "Content-Type": "application/json",
                    ...(api.headers || {})
                }
            });

            const data = await response.text();
            let json;
            try {
                json = JSON.parse(data);
            } catch (e) {
                json = data;
            }

            return { success: true, result: json, status: response.status };
        } catch (e: any) {
            return { error: e.message };
        }
    }

    return { error: "Invalid intent" };
}
