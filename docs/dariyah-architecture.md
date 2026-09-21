# Da'Riyah — DMF AI Visual Engine

Da'Riyah is DMF's creative-generation layer: it turns a photo, a song, lyrics,
or a written vision into a synced, cinematic music video. It is a full
creative workspace, not a single "generate video" button — an artist uploads
a photo and a song, describes the vision, and Da'Riyah generates scenes,
lets them be arranged and synced to the track, then rendered and published.

## Where it sits in the platform

```text
                  DMF
                   │
        ┌──────────┴──────────┐
        │                     │
   DMF STUDIO             DA'RIYAH
        │                     │
   Record Music          Create Visuals
        │                     │
        └──────────┬──────────┘
                   ↓
              MUSIC PROJECT
                   ↓
                RELEASE
                   ↓
          CAMPAIGN + CONTENT
                   ↓
          ANALYTICS + REVENUE
```

- **DMF Studio** is the music creation environment.
- **Da'Riyah** is the visual intelligence layer.
- **DMF Platform** connects creation → release → marketing → audience → money.

## Creative capabilities

- Image → music video
- Text → video
- Song → visual concepts
- Lyrics → scenes
- Beat → scene synchronization
- Character/artist consistency
- Cinematic camera movement
- Scene generation and sequencing
- Music-video storyboards
- Short-form promo clips
- Visualizer generation
- Cover art → animated visual
- Multiple visual styles
- Video variations
- Project/version history

## Creative workflow

1. Upload a photo and a song into a `dariyah_project`.
2. Describe the vision; `scene-builder` turns lyrics/script/vision into
   `dariyah_scenes` and `dariyah_shots`.
3. `storyboard` assembles the full scene/shot sequence for review.
4. `generate` dispatches each shot to `image-to-video` or `text-to-video`,
   producing `dariyah_generations` and output `dariyah_assets`.
5. `audio-sync` arranges shots against the song's beat markers into a
   `dariyah_timeline`.
6. `render` bakes the timeline into a final video, snapshotting a
   `dariyah_version` and producing a `dariyah_render`.
7. The rendered asset flows into Release → Campaign + Content → Analytics.

## Edge functions

Namespace: `supabase/functions/dariyah/`

| Function | Responsibility |
| --- | --- |
| `projects` | CRUD for the top-level creative workspace |
| `scene-builder` | Turns lyrics/a script/a vision into scenes and shots |
| `storyboard` | Assembles a project's scenes/shots into a full storyboard |
| `generate` | Unified entry point; creates a generation job and dispatches it |
| `image-to-video` | Runs image-to-video generation for a queued job |
| `text-to-video` | Runs text-to-video generation (and variations) for a queued job |
| `character-consistency` | Registers and lists character reference assets for a project |
| `audio-sync` | Places shots on a timeline against a song's beat markers |
| `render` | Produces a final render and a version snapshot |

`image-to-video`, `text-to-video`, and `render` all fall back to a
`queued_no_provider` status when no external provider URL is configured
(`DARIYAH_IMAGE_TO_VIDEO_PROVIDER_URL`, `DARIYAH_TEXT_TO_VIDEO_PROVIDER_URL`,
`DARIYAH_RENDER_PROVIDER_URL`), so the job graph and history stay intact
before a vendor is wired in.

## Data model

Namespace: `dariyah_*` tables (see
`supabase/migrations/20260921000000_dariyah_schema.sql`)

| Table | Purpose |
| --- | --- |
| `dariyah_projects` | Top-level creative workspace, optionally linked to a DMF Studio music project |
| `dariyah_scenes` | Ordered narrative sections of a project |
| `dariyah_shots` | Individual camera shots within a scene |
| `dariyah_prompts` | Generation prompts attached to a shot |
| `dariyah_assets` | Uploaded or generated media (images, audio, video, character refs) |
| `dariyah_generations` | Individual generation jobs (image-to-video, text-to-video, ...) |
| `dariyah_timelines` | Arrangement of shots synced to a song |
| `dariyah_renders` | Final render jobs |
| `dariyah_versions` | Project snapshots / version history |

Every table is scoped by Row Level Security back to the owning project's
`user_id`, so an artist only ever sees their own projects and generated work.
