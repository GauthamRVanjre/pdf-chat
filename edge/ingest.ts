import { ingest } from "./helpers/handlers.ts";
import { serve } from "./helpers/http.ts";

Deno.serve(serve("ingest", ingest));

