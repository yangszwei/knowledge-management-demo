import { type ApiDefinition } from "~/lib/types";

export function convertOpenApiToTools(apis: ApiDefinition[]) {
    const tools: any[] = [];
    const toolMap: Record<string, { api: ApiDefinition; path: string; method: string }> = {};

    for (const api of apis) {
        try {
            const spec = JSON.parse(api.spec);
            if (!spec.paths) continue;

            for (const [path, methods] of Object.entries(spec.paths)) {
                for (const [method, operation] of Object.entries(methods as any)) {
                    const op = operation as any;
                    const toolName = `${api.name.replace(/\s+/g, "_")}_${op.operationId || method + path.replace(/\//g, "_")}`
                        .replace(/[^a-zA-Z0-9_]/g, "")
                        .substring(0, 64);

                    const description = op.description || op.summary || `Call ${method} ${path}`;

                    const parameters = {
                        type: "object",
                        properties: {} as any,
                        required: [] as string[]
                    };

                    // Handle parameters (query, path)
                    if (op.parameters) {
                        for (const param of op.parameters) {
                            parameters.properties[param.name] = {
                                type: param.schema?.type || "string",
                                description: param.description
                            };
                            if (param.required) {
                                parameters.required.push(param.name);
                            }
                        }
                    }

                    // Handle requestBody (JSON)
                    if (op.requestBody?.content?.["application/json"]?.schema) {
                        const schema = op.requestBody.content["application/json"].schema;
                        if (schema.properties) {
                            for (const [propName, propSchema] of Object.entries(schema.properties)) {
                                parameters.properties[propName] = propSchema;
                            }
                            if (schema.required) {
                                parameters.required.push(...schema.required);
                            }
                        }
                    }

                    tools.push({
                        type: "function",
                        function: {
                            name: toolName,
                            description: description.substring(0, 1024),
                            parameters
                        }
                    });

                    toolMap[toolName] = {
                        api,
                        path,
                        method
                    };
                }
            }
        } catch (e) {
            console.error(`Failed to parse spec for API ${api.name}`, e);
        }
    }

    return { tools, toolMap };
}
