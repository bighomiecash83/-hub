import { errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";

interface ScenePayload {
  title?: string;
  description?: string;
  shots?: { camera_movement?: string; description?: string; duration_seconds?: number }[];
}

// Splits lyrics/a script into stanza-based scenes when explicit scenes aren't provided.
function scenesFromText(text: string): ScenePayload[] {
  return text
    .split(/\n\s*\n/)
    .map((stanza) => stanza.trim())
    .filter(Boolean)
    .map((stanza) => ({ description: stanza }));
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("method not allowed", 405);

  const supabase = createRequestClient(req);

  try {
    await requireUser(supabase);
    const body = await req.json();
    const projectId: string | undefined = body.project_id;
    if (!projectId) return errorResponse("project_id is required");

    const scenes: ScenePayload[] = Array.isArray(body.scenes) && body.scenes.length > 0
      ? body.scenes
      : scenesFromText(body.source_text ?? "");

    if (scenes.length === 0) {
      return errorResponse("provide either scenes or source_text");
    }

    const created = [];
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      const { data: sceneRow, error: sceneError } = await supabase
        .from("dariyah_scenes")
        .insert({
          project_id: projectId,
          order_index: i,
          title: scene.title ?? null,
          description: scene.description ?? null,
          source_text: body.source_text ?? null,
        })
        .select()
        .single();
      if (sceneError) return errorResponse(sceneError.message, 500);

      let shots = [];
      if (scene.shots?.length) {
        const { data: shotRows, error: shotError } = await supabase
          .from("dariyah_shots")
          .insert(
            scene.shots.map((shot, shotIndex) => ({
              scene_id: sceneRow.id,
              order_index: shotIndex,
              camera_movement: shot.camera_movement ?? null,
              description: shot.description ?? null,
              duration_seconds: shot.duration_seconds ?? null,
            })),
          )
          .select();
        if (shotError) return errorResponse(shotError.message, 500);
        shots = shotRows;
      }

      created.push({ ...sceneRow, shots });
    }

    return jsonResponse({ scenes: created }, 201);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
