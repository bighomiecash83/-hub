import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

interface Generation {
  id: string;
  project_id: string;
  input: Record<string, unknown>;
}

// Forwards a generation to the configured external video-gen provider, if any.
// With no provider configured, the job is left in `queued_no_provider` so a
// human or a later-wired integration can pick it up without losing the record.
export async function runGeneration(
  supabase: SupabaseClient,
  generation: Generation,
  providerUrlEnv: string,
) {
  const providerUrl = Deno.env.get(providerUrlEnv);

  if (!providerUrl) {
    await supabase
      .from("dariyah_generations")
      .update({ status: "queued_no_provider" })
      .eq("id", generation.id);
    return { status: "queued_no_provider" };
  }

  await supabase.from("dariyah_generations").update({ status: "processing" }).eq("id", generation.id);

  try {
    const response = await fetch(providerUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ generation_id: generation.id, ...generation.input }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      await supabase
        .from("dariyah_generations")
        .update({ status: "failed", error: errorText })
        .eq("id", generation.id);
      return { status: "failed", error: errorText };
    }

    const result = await response.json();
    await supabase
      .from("dariyah_generations")
      .update({
        status: "completed",
        external_job_id: result.job_id ?? null,
        output_asset_id: result.asset_id ?? null,
      })
      .eq("id", generation.id);
    return { status: "completed", result };
  } catch (err) {
    const message = err instanceof Error ? err.message : "provider request failed";
    await supabase.from("dariyah_generations").update({ status: "failed", error: message }).eq("id", generation.id);
    return { status: "failed", error: message };
  }
}
