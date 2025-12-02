import { useState, useEffect } from "react";
import { useFetcher } from "react-router";
import { type ApiDefinition } from "~/lib/types";
import { Trash2, Plus, Save, Code, MessageSquare, Play, ChevronDown, ChevronRight } from "lucide-react";
import clsx from "clsx";

export function ApiManager() {
    const fetcher = useFetcher<{ apis: ApiDefinition[] }>();
    const actionFetcher = useFetcher();
    const [isCreating, setIsCreating] = useState(false);
    const [selectedApi, setSelectedApi] = useState<ApiDefinition | null>(null);

    // Form state
    const [name, setName] = useState("");
    const [spec, setSpec] = useState("");
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (fetcher.state === "idle" && !fetcher.data) {
            fetcher.load("/api/apis");
        }
    }, [fetcher]);

    const [testResult, setTestResult] = useState<any>(null);
    const [isEditingJson, setIsEditingJson] = useState(false);

    useEffect(() => {
        if (actionFetcher.data?.success) {
            if (actionFetcher.data.result) {
                setTestResult(actionFetcher.data.result);
            } else if (actionFetcher.data.api) {
                // Save success: Update selected API and keep editing state
                const savedApi = actionFetcher.data.api;
                setSelectedApi(savedApi);
                // If we were creating, we are no longer creating, but we are now editing the new API
                if (isCreating) {
                    setIsCreating(false);
                }
                // Update form state to match saved data (should be same, but good practice)
                setName(savedApi.name);
                setSpec(savedApi.spec);
                setError(null);
                fetcher.load("/api/apis"); // Reload list to show new name/etc
            } else {
                // Delete success or other action
                setIsCreating(false);
                setSelectedApi(null);
                setName("");
                setSpec("");
                setError(null);
                fetcher.load("/api/apis"); // Reload list
            }
        } else if (actionFetcher.data?.error) {
            setError(actionFetcher.data.error);
        }
    }, [actionFetcher.data]);

    const handleSave = () => {
        if (!name.trim() || !spec.trim()) {
            setError("Name and Spec are required");
            return;
        }
        try {
            JSON.parse(spec);
        } catch (e) {
            setError("Invalid JSON Spec");
            return;
        }

        const data: any = { intent: "save", name, spec };
        if (selectedApi?.id) {
            data.id = selectedApi.id;
        }

        actionFetcher.submit(
            data,
            { method: "post", action: "/api/apis" }
        );
    };

    const handleDelete = (id: string) => {
        if (confirm("Delete this API?")) {
            actionFetcher.submit(
                { intent: "delete", id },
                { method: "post", action: "/api/apis" }
            );
            if (selectedApi?.id === id) {
                setSelectedApi(null);
                setIsCreating(false);
            }
        }
    };

    const handleSelect = (api: ApiDefinition) => {
        setSelectedApi(api);
        setIsCreating(false);
        setName(api.name);
        setSpec(api.spec);
        setError(null);
        setTestResult(null);
        setIsEditingJson(false); // Default to pretty view
    };

    const handleCreate = () => {
        setSelectedApi(null);
        setIsCreating(true);
        setName("");
        setSpec("");
        setError(null);
        setTestResult(null);
        setIsEditingJson(true); // Default to edit mode for new
    };

    const handleTest = (path: string, method: string) => {
        if (!selectedApi) return;
        setTestResult(null);
        actionFetcher.submit(
            { intent: "test", id: selectedApi.id, path, method },
            { method: "post", action: "/api/apis" }
        );
    };

    const apis = fetcher.data?.apis || [];

    // Parse spec for test view
    let paths: { path: string; method: string; summary?: string }[] = [];
    if ((selectedApi && !isEditingJson) || (isCreating && !isEditingJson)) {
        try {
            // Use current spec state if creating/editing, otherwise selectedApi.spec
            // Actually, if we are in pretty view, we might want to show the *saved* spec for selectedApi,
            // or the *current* spec if we are toggling back and forth?
            // For simplicity, if selectedApi exists, use its spec. If creating, use `spec` state.
            const specToParse = selectedApi ? selectedApi.spec : spec;
            const json = JSON.parse(specToParse);
            if (json.paths) {
                for (const [path, methods] of Object.entries(json.paths)) {
                    for (const [method, op] of Object.entries(methods as any)) {
                        paths.push({ path, method, summary: (op as any).summary });
                    }
                }
            }
        } catch (e) {
            // ignore
        }
    }

    return (
        <div className="h-full flex flex-col bg-white">
            <div className="border-b border-neutral-200 p-4 flex items-center justify-between bg-white/50 backdrop-blur">
                <h2 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
                    <Code className="text-blue-600" />
                    Integrations
                </h2>
                <button
                    onClick={handleCreate}
                    className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-sm font-medium"
                >
                    <Plus size={16} />
                    Add API
                </button>
            </div>

            <div className="flex-1 overflow-hidden flex">
                {/* List */}
                <div className="w-1/3 border-r border-neutral-200 overflow-y-auto p-2">
                    {apis.length === 0 && (
                        <div className="text-center text-neutral-400 py-8 text-sm">
                            No APIs configured.
                        </div>
                    )}
                    {apis.map(api => (
                        <div
                            key={api.id}
                            onClick={() => handleSelect(api)}
                            className={clsx(
                                "p-3 rounded-lg border mb-2 cursor-pointer transition-colors",
                                selectedApi?.id === api.id
                                    ? "bg-blue-50 border-blue-200 ring-1 ring-blue-200"
                                    : "bg-neutral-50 border-neutral-200 hover:border-blue-300"
                            )}
                        >
                            <div className="flex items-center justify-between mb-1">
                                <span className={clsx("font-medium", selectedApi?.id === api.id ? "text-blue-700" : "text-neutral-900")}>
                                    {api.name}
                                </span>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleDelete(api.id);
                                    }}
                                    className="text-neutral-400 hover:text-red-500 p-1"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                            <div className="text-xs text-neutral-500 truncate flex justify-between">
                                <span>ID: {api.id}</span>
                                {api.usageCount && api.usageCount > 0 && (
                                    <span className="text-blue-600 font-medium">{api.usageCount} uses</span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Editor / Form */}
                <div className="flex-1 bg-white flex flex-col">
                    {isCreating || selectedApi ? (
                        <div className="h-full flex flex-col p-6">
                            <div className="flex items-center justify-between mb-6 shrink-0">
                                <h3 className="text-lg font-semibold text-neutral-900">
                                    {isCreating ? "Add New API" : selectedApi?.name}
                                </h3>
                                <div className="flex bg-neutral-100 p-1 rounded-lg">
                                    <button
                                        onClick={() => setIsEditingJson(false)}
                                        className={clsx(
                                            "px-3 py-1 text-sm font-medium rounded-md transition-colors",
                                            !isEditingJson ? "bg-white shadow text-neutral-900" : "text-neutral-500 hover:text-neutral-900"
                                        )}
                                    >
                                        Pretty View
                                    </button>
                                    <button
                                        onClick={() => setIsEditingJson(true)}
                                        className={clsx(
                                            "px-3 py-1 text-sm font-medium rounded-md transition-colors",
                                            isEditingJson ? "bg-white shadow text-neutral-900" : "text-neutral-500 hover:text-neutral-900"
                                        )}
                                    >
                                        View/Edit
                                    </button>
                                </div>
                            </div>

                            {error && (
                                <div className="mb-4 p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-100">
                                    {error}
                                </div>
                            )}

                            {isEditingJson ? (
                                <div className="space-y-4 flex-1 flex flex-col">
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-700 mb-1">API Name</label>
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={e => setName(e.target.value)}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                            placeholder="e.g. Weather API"
                                        />
                                    </div>

                                    <div className="flex-1 flex flex-col">
                                        <label className="block text-sm font-medium text-neutral-700 mb-1">OpenAPI Spec (JSON)</label>
                                        <textarea
                                            value={spec}
                                            onChange={e => setSpec(e.target.value)}
                                            className="w-full flex-1 px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono text-xs resize-none"
                                            placeholder='{"openapi": "3.0.0", ...}'
                                        />
                                    </div>

                                    <div className="flex justify-end gap-2 pt-2 shrink-0">
                                        <button
                                            onClick={handleSave}
                                            disabled={actionFetcher.state === "submitting"}
                                            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium flex items-center gap-2"
                                        >
                                            {actionFetcher.state === "submitting" ? "Saving..." : (
                                                <>
                                                    <Save size={16} />
                                                    Save API
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex-1 flex flex-col overflow-hidden">
                                    {/* Tabs for Details / Logs */}
                                    <div className="flex border-b border-neutral-200 mb-2">
                                        <button className="px-4 py-2 text-sm font-medium text-blue-600 border-b-2 border-blue-600">Endpoints</button>
                                        {/* Future: Add Logs tab switcher if needed, for now just show below or split */}
                                    </div>

                                    <div className="flex-1 overflow-y-auto space-y-2">
                                        {paths.length === 0 && (
                                            <div className="text-center text-neutral-400 py-8 text-sm">
                                                No endpoints found in spec.
                                            </div>
                                        )}
                                        {paths.map((p, i) => (
                                            <div key={i} className="flex items-center justify-between p-3 border border-neutral-200 rounded-lg bg-neutral-50">
                                                <div className="flex items-center gap-3">
                                                    <span className="px-2 py-1 text-xs font-bold bg-blue-100 text-blue-700 rounded uppercase w-16 text-center">
                                                        {p.method}
                                                    </span>
                                                    <span className="font-mono text-sm text-neutral-700">{p.path}</span>
                                                    {p.summary && <span className="text-sm text-neutral-500">- {p.summary}</span>}
                                                </div>
                                                <button
                                                    onClick={() => handleTest(p.path, p.method)}
                                                    className="px-3 py-1.5 bg-white border border-neutral-300 text-neutral-700 rounded hover:bg-neutral-50 text-sm font-medium flex items-center gap-2"
                                                >
                                                    <Play size={14} />
                                                    Run
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Logs Section */}
                                    {selectedApi?.logs && selectedApi.logs.length > 0 && (
                                        <div className="h-1/3 border-t border-neutral-200 pt-2 flex flex-col mt-2">
                                            <h4 className="text-sm font-semibold text-neutral-900 mb-2 px-1">Recent Usage Logs</h4>
                                            <div className="flex-1 overflow-y-auto bg-neutral-50 rounded-lg border border-neutral-200">
                                                <table className="w-full text-left text-xs">
                                                    <thead className="bg-neutral-100 text-neutral-500 font-medium border-b border-neutral-200">
                                                        <tr>
                                                            <th className="px-3 py-2 w-4"></th>
                                                            <th className="px-3 py-2">Time</th>
                                                            <th className="px-3 py-2">Method</th>
                                                            <th className="px-3 py-2">Endpoint</th>
                                                            <th className="px-3 py-2">Status</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-neutral-200">
                                                        {selectedApi.logs.map((log, i) => (
                                                            <LogRow key={i} log={log} />
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    {testResult && (
                                        <div className="h-1/3 border-t border-neutral-200 pt-4 flex flex-col mt-4">
                                            <div className="flex items-center justify-between mb-2">
                                                <h4 className="text-sm font-semibold text-neutral-900">Test Response</h4>
                                                <span className={clsx(
                                                    "text-xs px-2 py-0.5 rounded font-medium",
                                                    testResult.status >= 400 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                                                )}>
                                                    Status: {testResult.status || 200}
                                                </span>
                                            </div>
                                            <pre className="flex-1 bg-neutral-900 text-neutral-100 p-4 rounded-lg overflow-auto text-xs font-mono shadow-inner">
                                                {JSON.stringify(testResult, null, 2)}
                                            </pre>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-neutral-400">
                            <Code size={48} className="mb-4 text-neutral-300" />
                            <p>Select an API to view details or add a new one.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function LogRow({ log }: { log: any }) {
    const [expanded, setExpanded] = useState(false);
    return (
        <>
            <tr
                className={clsx("hover:bg-white cursor-pointer", expanded && "bg-blue-50/50")}
                onClick={() => setExpanded(!expanded)}
            >
                <td className="px-3 py-2 text-neutral-400">
                    {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </td>
                <td className="px-3 py-2 text-neutral-500 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleTimeString()}
                </td>
                <td className="px-3 py-2 font-mono font-semibold text-neutral-700">
                    {log.method}
                </td>
                <td className="px-3 py-2 font-mono text-neutral-600 truncate max-w-[150px]" title={log.endpoint}>
                    {log.endpoint}
                </td>
                <td className="px-3 py-2">
                    <span className={clsx(
                        "px-1.5 py-0.5 rounded text-[10px] font-bold",
                        log.status >= 400 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                    )}>
                        {log.status}
                    </span>
                </td>
            </tr>
            {expanded && (
                <tr className="bg-neutral-50/50">
                    <td colSpan={5} className="px-3 py-2 border-t border-neutral-100">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <div className="text-[10px] font-bold text-neutral-500 uppercase mb-1">Request Body</div>
                                <pre className="text-[10px] font-mono bg-white p-2 rounded border border-neutral-200 overflow-x-auto max-h-40">
                                    {log.requestBody || "No body"}
                                </pre>
                            </div>
                            <div>
                                <div className="text-[10px] font-bold text-neutral-500 uppercase mb-1">Response Body</div>
                                <pre className="text-[10px] font-mono bg-white p-2 rounded border border-neutral-200 overflow-x-auto max-h-40">
                                    {log.responseBody || "No body"}
                                </pre>
                            </div>
                        </div>
                    </td>
                </tr>
            )}
        </>
    );
}
