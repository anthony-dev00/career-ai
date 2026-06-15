/*
  Warnings:

  - Made the column `grade` on table `curriculum_lessons` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "curriculum_lessons" ALTER COLUMN "grade" SET NOT NULL;
