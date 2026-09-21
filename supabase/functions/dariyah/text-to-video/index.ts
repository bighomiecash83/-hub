import { errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";
import { runGeneration } from "../_shared/provider.ts";

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("method not allowed", 405);

  const supabase = createRequestClient(req);

  try {
    await requireUser(supabase);
    const body = await req.json();
    const generationId: string | undefined = body.generation_id;
    if (!generationId) return errorResponse("generation_id is required");

    const { data: generation, error } = await supabase
      .from("dariyah_generations")
      .select("*")
      .eq("id", generationId)
      .in("generation_type", ["text_to_video", "variation"])
      .single();
    if (error || !generation) return errorResponse("generation not found", 404);

    const result = await runGeneration(supabase, generation, "DARIYAH_TEXT_TO_VIDEO_PROVIDER_URL");
    return jsonResponse({ generation_id: generationId, ...result });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
