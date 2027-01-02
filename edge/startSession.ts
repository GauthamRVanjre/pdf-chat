import { startSession } from "./helpers/handlers.ts";
import { serve } from "./helpers/http.ts";

Deno.serve(serve("start-session", startSession));

