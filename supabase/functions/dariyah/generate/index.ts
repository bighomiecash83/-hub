import { errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";
import type { GenerationType } from "../_shared/types.ts";

const DISPATCH_TARGET: Record<GenerationType, string> = {
  image_to_video: "image-to-video",
  text_to_video: "text-to-video",
  cover_animation: "image-to-video",
  variation: "text-to-video",
};

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("method not allowed", 405);

  const supabase = createRequestClient(req);

  try {
    await requireUser(supabase);
    const body = await req.json();
    const { project_id: projectId, generation_type: generationType } = body;

    if (!projectId) return errorResponse("project_id is required");
    if (!generationType || !(generationType in DISPATCH_TARGET)) {
      return errorResponse(`generation_type must be one of: ${Object.keys(DISPATCH_TARGET).join(", ")}`);
    }

    const { data: generation, error } = await supabase
      .from("dariyah_generations")
      .insert({
        project_id: projectId,
        shot_id: body.shot_id ?? null,
        prompt_id: body.prompt_id ?? null,
        generation_type: generationType,
        provider: body.provider ?? null,
        status: "queued",
        input: body.parameters ?? {},
      })
      .select()
      .single();
    if (error) return errorResponse(error.message, 500);

    const dispatchFn = DISPATCH_TARGET[generationType as GenerationType];
    const functionsUrl = Deno.env.get("SUPABASE_URL")?.replace(".supabase.co", ".functions.supabase.co");
    if (functionsUrl) {
      // Fire-and-forget dispatch; the target function owns moving status to processing/completed/failed.
      fetch(`${functionsUrl}/dariyah-${dispatchFn}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: req.headers.get("Authorization") ?? "",
        },
        body: JSON.stringify({ generation_id: generation.id }),
      }).catch(() => {});
    }

    return jsonResponse({ generation }, 202);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
