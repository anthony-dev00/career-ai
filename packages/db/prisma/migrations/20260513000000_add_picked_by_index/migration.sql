-- Index on `lesson_video_blocks.picked_by` so the admin "show my manual
-- picks" query (and any future audit/sweeper that filters by user) does
-- an index scan instead of a sequential scan. The column is not a FK
-- because it also stores tag strings like `auto:v1` for selector-picked
-- rows; the index works regardless.
CREATE INDEX "lesson_video_blocks_picked_by_idx" ON "lesson_video_blocks"("picked_by");
