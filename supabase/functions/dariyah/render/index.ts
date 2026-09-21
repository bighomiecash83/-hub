import { errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("method not allowed", 405);

  const supabase = createRequestClient(req);

  try {
    await requireUser(supabase);
    const body = await req.json();
    const { project_id: projectId, timeline_id: timelineId } = body;
    if (!projectId || !timelineId) return errorResponse("project_id and timeline_id are required");

    const { count } = await supabase
      .from("dariyah_versions")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId);
    const nextVersion = (count ?? 0) + 1;

    const { data: version, error: versionError } = await supabase
      .from("dariyah_versions")
      .insert({
        project_id: projectId,
        version_number: nextVersion,
        label: body.label ?? `Render v${nextVersion}`,
        snapshot: body.snapshot ?? {},
      })
      .select()
      .single();
    if (versionError) return errorResponse(versionError.message, 500);

    const providerUrl = Deno.env.get("DARIYAH_RENDER_PROVIDER_URL");

    const { data: render, error: renderError } = await supabase
      .from("dariyah_renders")
      .insert({
        project_id: projectId,
        timeline_id: timelineId,
        version_id: version.id,
        provider: body.provider ?? null,
        status: providerUrl ? "processing" : "queued_no_provider",
        render_settings: body.render_settings ?? {},
        started_at: providerUrl ? new Date().toISOString() : null,
      })
      .select()
      .single();
    if (renderError) return errorResponse(renderError.message, 500);

    if (providerUrl) {
      fetch(providerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ render_id: render.id, timeline_id: timelineId, ...body.render_settings }),
      }).catch(() => {});
    }

    return jsonResponse({ render, version }, 202);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
