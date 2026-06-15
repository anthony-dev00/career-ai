DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class
    WHERE relkind = 'i'
      AND relname = 'ready_made_work_simulation_versions_ready_made_id_created_at_id'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM pg_class
    WHERE relkind = 'i'
      AND relname = 'ready_made_work_simulation_versions_ready_made_id_created_a_idx'
  ) THEN
    ALTER INDEX "ready_made_work_simulation_versions_ready_made_id_created_at_id"
    RENAME TO "ready_made_work_simulation_versions_ready_made_id_created_a_idx";
  END IF;
END $$;
