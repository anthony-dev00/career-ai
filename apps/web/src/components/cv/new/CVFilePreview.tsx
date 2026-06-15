"use client";

import { Flex, Pill, Text, View } from "@instructure/ui";
import { CVFile } from "@/types/cv";

interface CVFilePreviewProps {
  file: CVFile;
}

export function CVFilePreview({ file }: CVFilePreviewProps) {
  const formatFileSize = (bytes: number): string => {
    if (!bytes) return "0 KB";
    const units = ["Bytes", "KB", "MB", "GB"];
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const value = bytes / Math.pow(k, i);
    return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
  };

  const sizeLabel = formatFileSize(file.size);
  const fileLabel = file.type?.toUpperCase().includes("PDF") ? "PDF Document" : file.type;
  const previewUrl = `${file.url}#page=1&zoom=page-fit`;

  return (
    <View
      as="div"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      shadow="resting"
      overflowX="hidden"
      overflowY="hidden"
    >
      <View
        as="div"
        background="secondary"
        borderWidth="0 0 small 0"
        borderColor="secondary"
        padding="small medium"
      >
        <Flex direction="row" alignItems="center" justifyItems="space-between" wrap="wrap" gap="small">
          <Flex.Item shouldGrow shouldShrink>
            <Text size="small" weight="bold" as="p">
              {file.name}
            </Text>
            <Text size="x-small" color="secondary" as="p">
              {sizeLabel}
              {fileLabel ? ` • ${fileLabel}` : ""}
            </Text>
          </Flex.Item>
          <Flex.Item>
            <Flex direction="row" alignItems="center" gap="xx-small">
              <Pill color="danger">PDF</Pill>
              <Pill color="info">Uploaded</Pill>
            </Flex>
          </Flex.Item>
        </Flex>
      </View>

      <View as="div" background="secondary">
        <iframe
          src={previewUrl}
          className="h-[1100px] w-full"
          title={`Preview of ${file.name}`}
          style={{ border: "none" }}
        />
      </View>

      <View
        as="div"
        padding="x-small medium"
        borderWidth="small 0 0 0"
        borderColor="secondary"
      >
        <Text size="x-small" color="secondary">
          Full-page preview is enabled. The complete analysis reads the entire document.
        </Text>
      </View>
    </View>
  );
}
