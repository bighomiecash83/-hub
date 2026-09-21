import { corsHeaders, errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const supabase = createRequestClient(req);

  try {
    const user = await requireUser(supabase);
    const url = new URL(req.url);
    const projectId = url.searchParams.get("id");

    switch (req.method) {
      case "GET": {
        if (projectId) {
          const { data, error } = await supabase
            .from("dariyah_projects")
            .select("*")
            .eq("id", projectId)
            .single();
          if (error) return errorResponse(error.message, 404);
          return jsonResponse({ project: data });
        }
        const { data, error } = await supabase
          .from("dariyah_projects")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) return errorResponse(error.message, 500);
        return jsonResponse({ projects: data });
      }

      case "POST": {
        const body = await req.json();
        if (!body.title) return errorResponse("title is required");
        const { data, error } = await supabase
          .from("dariyah_projects")
          .insert({
            user_id: user.id,
            title: body.title,
            vision: body.vision ?? null,
            music_project_id: body.music_project_id ?? null,
            metadata: body.metadata ?? {},
          })
          .select()
          .single();
        if (error) return errorResponse(error.message, 500);
        return jsonResponse({ project: data }, 201);
      }

      case "PATCH": {
        if (!projectId) return errorResponse("id query param is required");
        const body = await req.json();
        const { data, error } = await supabase
          .from("dariyah_projects")
          .update(body)
          .eq("id", projectId)
          .select()
          .single();
        if (error) return errorResponse(error.message, 500);
        return jsonResponse({ project: data });
      }

      case "DELETE": {
        if (!projectId) return errorResponse("id query param is required");
        const { error } = await supabase.from("dariyah_projects").delete().eq("id", projectId);
        if (error) return errorResponse(error.message, 500);
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      default:
        return errorResponse("method not allowed", 405);
    }
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
