-- Backfill: insert missing lesson "Exploring the CV Builder" for the
-- 4-weeks-pilot-5-days template (Unit 1, Week 1, order 2).
--
-- Root cause: the generated artifact file
--   data/curriculum/generated/4-weeks-pilot/grade-10/5-days/unit-1-week-1-lesson-2.json
-- was absent when the seed ran, so this lesson was never inserted.
-- The template JSON (data/curriculum/templates/4-weeks-pilot/5-days.json)
-- always had 20 lessons; the DB had 19. The missing file has since been
-- added to the repo so future re-seeds will include it automatically.
--
-- This migration inserts the lesson into:
--   1. curriculum_lessons (master template record)
--   2. class_curriculum_lessons (for every class_curricula row that uses
--      the 4-weeks-pilot-5-days template, so existing classes get the lesson too)
--
-- Idempotent: both inserts are guarded with WHERE NOT EXISTS.
--
-- NOTE: doc_id is intentionally left NULL. Lesson Plate content lives in
-- CurriculumDoc (CRDT), not in this row. Run `prisma db seed` after this
-- migration so the seed script calls createDocWithInitialPlate and links
-- the doc. Until then the lesson appears in lists but renders no content.

DO $$
DECLARE
  v_week_id       TEXT;
  v_lesson_id     TEXT;
  v_class_week_id TEXT;
BEGIN
  -- Resolve the curriculum_weeks row for 4-weeks-pilot-5-days, unit 1, week 1
  SELECT cw.id INTO v_week_id
  FROM curriculum_templates ct
  JOIN curriculum_units     cu  ON cu.template_id   = ct.id
  JOIN curriculum_weeks     cw  ON cw.unit_id        = cu.id
  WHERE ct.slug    = '4-weeks-pilot-5-days'
    AND cu.order   = 1
    AND cw.week_number = 1
  LIMIT 1;

  IF v_week_id IS NULL THEN
    RAISE NOTICE 'Template week not found — skipping (template may not be seeded in this env).';
    RETURN;
  END IF;

  -- 1. Insert into curriculum_lessons (master)
  SELECT id INTO v_lesson_id
  FROM curriculum_lessons
  WHERE week_id = v_week_id AND "order" = 2 AND grade = 10 AND version = 1;

  IF v_lesson_id IS NULL THEN
    -- Fixed ID avoids pgcrypto dependency (gen_random_uuid) and keeps this
    -- one-off backfill deterministic across environments.
    v_lesson_id := '4wp5d-unit1-week1-lesson2-cv-builder-001';

    INSERT INTO curriculum_lessons (
      id, week_id, title, objective, "order",
      reflection_prompt, duration_minutes, vocabulary,
      teks_code, teks_objective, grade, version,
      created_at, updated_at
    ) VALUES (
      v_lesson_id,
      v_week_id,
      'Exploring the CV Builder',
      'Students will navigate the CV Builder tool and create their first empty resume draft.',
      2,
      'Which section of the CV Builder felt easiest to fill in, and which felt hardest?',
      50,
      ARRAY['template', 'draft', 'preview'],
      '§127.224(d)(17)(B)',
      'Learning the tool''s structure precedes writing strong content inside it.',
      10,
      1,
      NOW(),
      NOW()
    );

    RAISE NOTICE 'Inserted curriculum_lesson id=%', v_lesson_id;
  ELSE
    RAISE NOTICE 'curriculum_lesson already exists (id=%) — skipping master insert.', v_lesson_id;
  END IF;

  -- 2. Insert into class_curriculum_lessons for every class that uses this template
  FOR v_class_week_id IN
    SELECT ccw.id
    FROM class_curricula        cc
    JOIN class_curriculum_units ccu ON ccu.class_curriculum_id = cc.id
    JOIN class_curriculum_weeks ccw ON ccw.class_unit_id       = ccu.id
    WHERE cc.template_id = (
      SELECT id FROM curriculum_templates WHERE slug = '4-weeks-pilot-5-days'
    )
    AND ccu.source_unit_id = (
      SELECT cu.id FROM curriculum_units cu
      JOIN curriculum_templates ct ON ct.id = cu.template_id
      WHERE ct.slug = '4-weeks-pilot-5-days' AND cu.order = 1
    )
    AND ccw.source_week_id = v_week_id
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM class_curriculum_lessons
      WHERE class_week_id = v_class_week_id AND "order" = 2
    ) THEN
      INSERT INTO class_curriculum_lessons (
        id, class_week_id, source_lesson_id, title, objective, "order",
        reflection_prompt, duration_minutes, vocabulary,
        teks_code, teks_objective, created_at, updated_at
      ) VALUES (
        '4wp5d-ccl-' || v_class_week_id,
        v_class_week_id,
        v_lesson_id,
        'Exploring the CV Builder',
        'Students will navigate the CV Builder tool and create their first empty resume draft.',
        2,
        'Which section of the CV Builder felt easiest to fill in, and which felt hardest?',
        50,
        ARRAY['template', 'draft', 'preview'],
        '§127.224(d)(17)(B)',
        'Learning the tool''s structure precedes writing strong content inside it.',
        NOW(),
        NOW()
      );

      RAISE NOTICE 'Inserted class_curriculum_lesson for class_week_id=%', v_class_week_id;
    ELSE
      RAISE NOTICE 'class_curriculum_lesson already exists for class_week_id=% — skipping.', v_class_week_id;
    END IF;
  END LOOP;

END$$;
