import {createMediaBridge} from "./index.mjs";

Deno.serve(createMediaBridge({key:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}));
