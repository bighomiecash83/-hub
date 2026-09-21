import { errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "GET") return errorResponse("method not allowed", 405);

  const supabase = createRequestClient(req);

  try {
    await requireUser(supabase);
    const projectId = new URL(req.url).searchParams.get("project_id");
    if (!projectId) return errorResponse("project_id query param is required");

    const { data: scenes, error: sceneError } = await supabase
      .from("dariyah_scenes")
      .select("*, dariyah_shots(*)")
      .eq("project_id", projectId)
      .order("order_index", { ascending: true });
    if (sceneError) return errorResponse(sceneError.message, 500);

    const storyboard = (scenes ?? []).map((scene) => ({
      ...scene,
      dariyah_shots: (scene.dariyah_shots ?? []).sort(
        (a: { order_index: number }, b: { order_index: number }) => a.order_index - b.order_index,
      ),
    }));

    return jsonResponse({ project_id: projectId, scenes: storyboard });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
