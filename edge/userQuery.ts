import { query } from "./helpers/handlers.ts";
import { serve } from "./helpers/http.ts";

Deno.serve(serve("user-query", query));

