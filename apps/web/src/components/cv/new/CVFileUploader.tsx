"use client";

import { useState, useCallback, useRef } from "react";
import Image from "next/image";
import { Alert, Flex, Text, View } from "@instructure/ui";
import { cn } from "@/lib/utils";
import { wizardTokens } from "@/components/wizard/tokens";

interface CVFileUploaderProps {
  onFileSelect: (file: File) => void;
  isUploading?: boolean;
  disabled?: boolean;
  disabledMessage?: string;
  error?: string | null;
}

export function CVFileUploader({
  onFileSelect,
  isUploading = false,
  disabled = false,
  disabledMessage = "Complete the previous steps first.",
  error = null,
}: CVFileUploaderProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [, setDragCounter] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateFile = (file: File): string | null => {
    // Check file type
    if (file.type !== "application/pdf") {
      return "Please upload a PDF file only.";
    }

    // Check file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB in bytes
    if (file.size > maxSize) {
      return "File size must be less than 10MB.";
    }

    return null;
  };

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;

      const file = files[0];
      const validationError = validateFile(file);

      if (validationError) {
        // You might want to show this error in a toast or alert
        return;
      }

      onFileSelect(file);
    },
    [onFileSelect],
  );

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter((prev) => prev + 1);
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragActive(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter((prev) => {
      const newCounter = prev - 1;
      if (newCounter === 0) {
        setIsDragActive(false);
      }
      return newCounter;
    });
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragActive(false);
      setDragCounter(0);

      if (isUploading || disabled) return;

      const files = e.dataTransfer.files;
      handleFiles(files);
    },
    [disabled, handleFiles, isUploading],
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (isUploading || disabled) return;
      handleFiles(e.target.files);
    },
    [disabled, handleFiles, isUploading],
  );

  const handleClick = useCallback(() => {
    if (isUploading || disabled) return;
    fileInputRef.current?.click();
  }, [disabled, isUploading]);

  return (
    <div className="w-full">
      {/* The drop zone keeps its raw <div> wrapper because InstUI's `View`
          doesn't expose a dashed border style and we need the drag/drop
          DOM events on the same element. Visual tokens still come from
          Tailwind palette colours (no hardcoded hex). */}
      <div
        className={cn(
          "relative cursor-pointer rounded-2xl border-2 border-dashed border-neutral-300 bg-white p-6 text-center transition-colors",
          isDragActive && "border-blue-600 bg-blue-50",
          (isUploading || disabled) && "cursor-not-allowed",
          disabled && "hover:border-neutral-300",
          error && "border-rose-300",
        )}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onClick={handleClick}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleClick();
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          onChange={handleFileInputChange}
          className="hidden"
          disabled={isUploading || disabled}
        />

        <Flex direction="column" alignItems="center" gap="x-small">
          <Flex.Item>
            <View
              as="div"
              display="inline-block"
              background="secondary"
              borderRadius="medium"
              padding="small"
            >
              <Image
                src="/icons/vuesax/document-upload-sm.svg"
                alt=""
                className="size-5"
                width={20}
                height={20}
              />
            </View>
          </Flex.Item>

          <Flex.Item>
            <Text size="large" weight="bold" as="p">
              {isDragActive
                ? "Drop your CV here"
                : isUploading
                  ? "Uploading..."
                  : "Upload Your Resume/CV"}
            </Text>
            <Text size="small" color="secondary" as="p">
              {isDragActive
                ? "Release to upload your PDF file"
                : disabled
                  ? disabledMessage
                  : "Drag and drop your PDF here or click to browse"}
            </Text>
            <Flex
              direction="row"
              alignItems="center"
              justifyItems="center"
              gap="x-small"
              margin="xx-small 0 0 0"
            >
              <Text size="x-small" color="secondary">PDF Files Only</Text>
              <span className="size-2 rounded-full bg-neutral-300" aria-hidden />
              <Text size="x-small" color="secondary">MAX 10 MB</Text>
            </Flex>
          </Flex.Item>

          {!isDragActive && (
            <Flex.Item>
              <button
                type="button"
                disabled={isUploading || disabled}
                className={`mt-1 flex items-center justify-center gap-2 rounded-md px-4 py-2 text-[13px] font-normal text-white transition-opacity hover:opacity-90 disabled:opacity-50 ${wizardTokens.primaryCta}`}
                onClick={(event) => {
                  event.stopPropagation();
                  handleClick();
                }}
              >
                <Image src="/icons/vuesax/document-text.svg" alt="" className="size-4" width={16} height={16} />
                {isUploading ? "Uploading..." : "Choose File"}
              </button>
            </Flex.Item>
          )}
        </Flex>
      </div>

      {/* Error Message — swap raw rose pill for the InstUI Alert. */}
      {error && (
        <View as="div" margin="small 0 0 0">
          <Alert variant="error" margin="0">
            {error}
          </Alert>
        </View>
      )}
    </div>
  );
}
