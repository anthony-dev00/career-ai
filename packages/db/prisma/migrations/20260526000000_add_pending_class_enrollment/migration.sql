-- CreateTable
CREATE TABLE "pending_class_enrollments" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "invited_email" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_class_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pending_class_enrollments_invited_email_idx" ON "pending_class_enrollments"("invited_email");

-- CreateIndex
CREATE UNIQUE INDEX "pending_class_enrollments_class_id_invited_email_key" ON "pending_class_enrollments"("class_id", "invited_email");

-- AddForeignKey
ALTER TABLE "pending_class_enrollments" ADD CONSTRAINT "pending_class_enrollments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_class_enrollments" ADD CONSTRAINT "pending_class_enrollments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
