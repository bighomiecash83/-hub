export type GenerationType =
  | "image_to_video"
  | "text_to_video"
  | "cover_animation"
  | "variation";

export type JobStatus =
  | "queued"
  | "queued_no_provider"
  | "processing"
  | "completed"
  | "failed";

export interface DariyahProject {
  id: string;
  user_id: string;
  music_project_id: string | null;
  title: string;
  vision: string | null;
  status: string;
  cover_asset_id: string | null;
  metadata: Record<string, unknown>;
}

export interface DariyahScene {
  id: string;
  project_id: string;
  order_index: number;
  title: string | null;
  description: string | null;
  source_text: string | null;
  status: string;
}

export interface DariyahShot {
  id: string;
  scene_id: string;
  order_index: number;
  camera_movement: string | null;
  duration_seconds: number | null;
  description: string | null;
  status: string;
}

export interface DariyahGeneration {
  id: string;
  project_id: string;
  shot_id: string | null;
  prompt_id: string | null;
  generation_type: GenerationType;
  provider: string | null;
  external_job_id: string | null;
  status: JobStatus;
  input: Record<string, unknown>;
  output_asset_id: string | null;
}
