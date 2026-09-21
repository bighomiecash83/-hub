import { errorResponse, handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createRequestClient, requireUser } from "../_shared/client.ts";

interface TimelineTrack {
  shot_id: string;
  start_seconds: number;
  end_seconds: number;
}

// Places shots back-to-back at the given beat markers so cuts land on the beat.
// beat_markers is a sorted list of timestamps (seconds); shots are assigned in order.
function buildTracks(shotIds: string[], beatMarkers: number[]): TimelineTrack[] {
  const tracks: TimelineTrack[] = [];
  for (let i = 0; i < shotIds.length; i++) {
    const start = beatMarkers[i] ?? beatMarkers[beatMarkers.length - 1] ?? 0;
    const end = beatMarkers[i + 1] ?? start;
    tracks.push({ shot_id: shotIds[i], start_seconds: start, end_seconds: end });
  }
  return tracks;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("method not allowed", 405);

  const supabase = createRequestClient(req);

  try {
    await requireUser(supabase);
    const body = await req.json();
    const { project_id: projectId, audio_asset_id: audioAssetId, shot_ids: shotIds, beat_markers: beatMarkers } = body;

    if (!projectId) return errorResponse("project_id is required");
    if (!Array.isArray(shotIds) || shotIds.length === 0) return errorResponse("shot_ids is required");
    if (!Array.isArray(beatMarkers) || beatMarkers.length === 0) return errorResponse("beat_markers is required");

    const tracks = buildTracks(shotIds, beatMarkers);

    const { data: timeline, error } = await supabase
      .from("dariyah_timelines")
      .upsert(
        {
          ...(body.timeline_id ? { id: body.timeline_id } : {}),
          project_id: projectId,
          name: body.name ?? "Main Timeline",
          audio_asset_id: audioAssetId ?? null,
          tracks,
        },
        { onConflict: "id" },
      )
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ timeline });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "unexpected error", 401);
  }
});
