import { errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const supabase = createRequestClient(req);

  try {
    await requireUser(supabase);

    if (req.method === "GET") {
      const projectId = new URL(req.url).searchParams.get("project_id");
      if (!projectId) return errorResponse("project_id query param is required");

      const { data, error } = await supabase
        .from("dariyah_assets")
        .select("*")
        .eq("project_id", projectId)
        .eq("type", "character_reference")
        .order("created_at", { ascending: true });
      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ character_references: data });
    }

    if (req.method === "POST") {
      const body = await req.json();
      const { project_id: projectId, storage_path: storagePath, character_name: characterName } = body;
      if (!projectId || !storagePath) {
        return errorResponse("project_id and storage_path are required");
      }

      const { data, error } = await supabase
        .from("dariyah_assets")
        .insert({
          project_id: projectId,
          type: "character_reference",
          storage_path: storagePath,
          url: body.url ?? null,
          source: "upload",
          metadata: { character_name: characterName ?? null, ...body.metadata },
        })
        .select()
        .single();
      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ character_reference: data }, 201);
    }

    return errorResponse("method not allowed", 405);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
