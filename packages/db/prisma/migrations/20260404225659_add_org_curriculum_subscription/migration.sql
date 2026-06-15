-- CreateTable
CREATE TABLE "org_curriculum_subscriptions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "subscribed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_curriculum_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "org_curriculum_subscriptions_organization_id_idx" ON "org_curriculum_subscriptions"("organization_id");

-- CreateIndex
CREATE INDEX "org_curriculum_subscriptions_template_id_idx" ON "org_curriculum_subscriptions"("template_id");

-- CreateIndex
CREATE UNIQUE INDEX "org_curriculum_subscriptions_organization_id_template_id_key" ON "org_curriculum_subscriptions"("organization_id", "template_id");

-- AddForeignKey
ALTER TABLE "org_curriculum_subscriptions" ADD CONSTRAINT "org_curriculum_subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_curriculum_subscriptions" ADD CONSTRAINT "org_curriculum_subscriptions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "curriculum_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
