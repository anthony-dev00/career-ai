-- CreateTable
CREATE TABLE "class_invite_codes" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMP(3),
    "max_uses" INTEGER,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_invite_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "class_invite_codes_code_key" ON "class_invite_codes"("code");

-- CreateIndex
CREATE INDEX "class_invite_codes_class_id_idx" ON "class_invite_codes"("class_id");

-- AddForeignKey
ALTER TABLE "class_invite_codes" ADD CONSTRAINT "class_invite_codes_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
