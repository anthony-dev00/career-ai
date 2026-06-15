"use client";

import { X, FileText } from "lucide-react";
import { Flex, Text, View } from "@instructure/ui";
import { CVFilePreview } from "@/components/cv/new/CVFilePreview";
import { CVFileUploader } from "@/components/cv/new/CVFileUploader";
import type { CVFile } from "@/types/cv";
import { WizardCoachAlert } from "@/components/wizard";

type Props = {
  file: CVFile | null;
  onFileSelect: (file: File) => void;
  onRemove: () => void;
  error: string | null;
  isUploading: boolean;
  formatFileSize: (bytes?: number) => string;
};

export function Step1Upload({ file, onFileSelect, onRemove, error, isUploading, formatFileSize }: Props) {
  return (
    <>
      <View
        as="div"
        background="primary"
        borderRadius="medium"
        borderWidth="small"
        borderColor="primary"
        padding="small"
      >
        {!file ? (
          <CVFileUploader onFileSelect={onFileSelect} isUploading={isUploading} disabled={false} error={error} />
        ) : (
          // We keep the dashed-border drop zone affordance via Tailwind on
          // the outer wrapper (InstUI's View doesn't expose a dashed border
          // style). Inner content uses View + Flex + Text from
          // @instructure/ui so spacing / typography stays consistent with
          // the rest of the migrated CV surfaces.
          <div className="rounded-md border-2 border-dashed border-neutral-300 bg-neutral-50 p-4">
            <Flex direction="row" alignItems="center" justifyItems="space-between">
              <Flex.Item shouldGrow shouldShrink>
                <Flex direction="row" alignItems="center" gap="small">
                  <Flex.Item>
                    <View
                      as="span"
                      display="inline-block"
                      background="brand"
                      borderRadius="medium"
                      padding="x-small"
                    >
                      <FileText className="h-5 w-5 text-white" aria-hidden />
                    </View>
                  </Flex.Item>
                  <Flex.Item shouldGrow shouldShrink>
                    <Text size="small" weight="bold" as="p">
                      {file?.name}
                    </Text>
                    <Text size="x-small" color="secondary" as="p">
                      {formatFileSize(file?.size)}
                    </Text>
                  </Flex.Item>
                </Flex>
              </Flex.Item>
              <Flex.Item>
                <button
                  type="button"
                  onClick={onRemove}
                  className="rounded-full p-1 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                  aria-label="Remove file"
                >
                  <X className="h-4 w-4" />
                </button>
              </Flex.Item>
            </Flex>
            <View as="div" margin="small 0 0 0">
              <CVFilePreview file={file} />
            </View>
          </div>
        )}
      </View>

      <WizardCoachAlert title="Coach Tip">
        If you have different versions tailored for different roles, upload the one closest to the job you&apos;re applying for. Small
        changes matter.
      </WizardCoachAlert>
    </>
  );
}
