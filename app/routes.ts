import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
    index("routes/home.tsx"),
    route("api/documents", "routes/api.documents.ts"),
    route("api/chat", "routes/api.chat.ts"),
    route("api/apis", "routes/api.apis.ts"),
    route("api/recipes", "routes/api.recipes.ts"),
] satisfies RouteConfig;
