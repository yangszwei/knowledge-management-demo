import { type ApiDefinition } from "./types";
import recipeApi from "~/data/apis/recipe.json";

export const RECIPE_API: ApiDefinition = recipeApi as ApiDefinition;

export const SYSTEM_APIS = [RECIPE_API];
