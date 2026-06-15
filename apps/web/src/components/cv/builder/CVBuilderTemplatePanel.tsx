"use client";

import { ExternalLink, FileDown, Loader2 } from "lucide-react";
import { Button, Flex, Heading, Text, View } from "@instructure/ui";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CvTemplateMeta } from "@thorneai/types/cv";

interface CVBuilderTemplatePanelProps {
  templates: CvTemplateMeta[];
  selectedTemplateId: string;
  onTemplateChange: (templateId: string) => void;
  onOpenPreview: () => void;
  onDownload: () => void;
  canDownload: boolean;
  isGenerating: boolean;
  generationError: string | null;
  showDetails?: boolean;
  showDownload?: boolean;
  showToolbar?: boolean;
}

export function CVBuilderTemplatePanel({
  templates,
  selectedTemplateId,
  onTemplateChange,
  onOpenPreview,
  onDownload,
  canDownload,
  isGenerating,
  generationError,
  showDetails = true,
  showDownload = true,
  showToolbar = true,
}: CVBuilderTemplatePanelProps) {
  const selectedMeta = templates.find(
    (template) => template.id === selectedTemplateId,
  );

  return (
    <Flex direction="column" gap="medium">
      {showToolbar ? (
        <Flex.Item>
          <View
            as="div"
            background="primary"
            borderRadius="medium"
            borderWidth="small"
            borderColor="primary"
            padding="medium"
          >
            <Flex direction="row" alignItems="end" wrap="wrap" gap="small">
              <Flex.Item shouldGrow shouldShrink size="220px">
                <Label className="text-xs uppercase tracking-[0.2em] text-neutral-500">
                  Template
                </Label>
                <Select value={selectedTemplateId} onValueChange={onTemplateChange}>
                  <SelectTrigger className="h-10 border-neutral-300">
                    <SelectValue placeholder="Select template" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((template) => (
                      <SelectItem key={template.id} value={template.id}>
                        {template.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Flex.Item>

              <Flex.Item>
                <Button
                  color="secondary"
                  onClick={onOpenPreview}
                  renderIcon={<ExternalLink aria-hidden className="h-4 w-4" />}
                >
                  Preview Template
                </Button>
              </Flex.Item>

              {showDownload ? (
                <Flex.Item>
                  <Button
                    color="success"
                    onClick={onDownload}
                    interaction={!canDownload || isGenerating ? "disabled" : "enabled"}
                    renderIcon={
                      isGenerating ? (
                        <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                      ) : (
                        <FileDown aria-hidden className="h-4 w-4" />
                      )
                    }
                  >
                    {isGenerating ? "Generating PDF" : "Download PDF"}
                  </Button>
                </Flex.Item>
              ) : null}
            </Flex>

            {generationError ? (
              <View as="div" margin="small 0 0 0">
                <Text size="small" color="danger">
                  {generationError}
                </Text>
              </View>
            ) : null}
          </View>
        </Flex.Item>
      ) : null}

      {selectedMeta && showDetails ? (
        <Flex.Item>
          <View
            as="div"
            background="primary"
            borderRadius="medium"
            borderWidth="small"
            borderColor="primary"
            padding="medium"
          >
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="secondary"
              as="p"
            >
              Template details
            </Text>
            <Heading level="h3" as="h3" margin="xx-small 0 0 0">
              {selectedMeta.name}
            </Heading>
            <Text size="small" color="secondary" as="p">
              {selectedMeta.description}
            </Text>
            <View as="div" margin="x-small 0 0 0">
              <div className="grid grid-cols-2 gap-3">
                <Text size="small">
                  <strong>Template ID:</strong> {selectedMeta.id}
                </Text>
                <Text size="small">
                  <strong>Page size:</strong> {selectedMeta.pageSize}
                </Text>
                <Text size="small">
                  <strong>Font family:</strong> {selectedMeta.fontKey}
                </Text>
                <Text size="small">
                  <strong>Columns:</strong>{" "}
                  {selectedMeta.id === "2" ? "Two-column" : "Single-column"}
                </Text>
                <div className="col-span-2">
                  <Text size="small">
                    <strong>Margins:</strong> {selectedMeta.margins.top} /{" "}
                    {selectedMeta.margins.right} / {selectedMeta.margins.bottom} /{" "}
                    {selectedMeta.margins.left}
                  </Text>
                </div>
              </div>
            </View>
          </View>
        </Flex.Item>
      ) : null}
    </Flex>
  );
}
