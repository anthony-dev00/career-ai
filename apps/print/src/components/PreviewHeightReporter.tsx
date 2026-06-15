"use client";

import type { CvTemplatePageSize } from "@thorneai/types/cv";
import { useEffect, useRef, useState } from "react";

const EVENT_TYPE = "thorne-cv-preview-height";

interface PreviewHeightReporterProps {
  pageSize: CvTemplatePageSize;
}

interface PreviewMetrics {
  height: number;
  sheetWidth: number;
  pageHeight: number;
  pageCount: number;
}

function getPageRatio(pageSize: CvTemplatePageSize) {
  return pageSize === "A4" ? 297 / 210 : 11 / 8.5;
}

function computeMetrics(
  sheet: HTMLElement | null,
  pageSize: CvTemplatePageSize,
): PreviewMetrics {
  if (!sheet) {
    return {
      height: Math.max(
        document.body?.scrollHeight ?? 0,
        document.documentElement?.scrollHeight ?? 0,
      ),
      sheetWidth: 0,
      pageHeight: 0,
      pageCount: 1,
    };
  }

  const rect = sheet.getBoundingClientRect();
  const sheetWidth = Math.ceil(rect.width);
  const height = Math.max(Math.ceil(rect.height), sheet.scrollHeight, sheet.offsetHeight);
  const pageHeight = Math.max(1, Math.round(sheetWidth * getPageRatio(pageSize)));
  const pageCount = Math.max(1, Math.ceil(height / pageHeight));

  return {
    height,
    sheetWidth,
    pageHeight,
    pageCount,
  };
}

export function PreviewHeightReporter({
  pageSize,
}: PreviewHeightReporterProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [metrics, setMetrics] = useState<PreviewMetrics | null>(null);

  useEffect(() => {
    const postHeight = () => {
      const sheet =
        hostRef.current?.closest<HTMLElement>("[data-print-sheet='true']") ?? null;
      const nextMetrics = computeMetrics(sheet, pageSize);
      if (!nextMetrics.height) return;
      setMetrics((current) => {
        if (
          current &&
          current.height === nextMetrics.height &&
          current.sheetWidth === nextMetrics.sheetWidth &&
          current.pageHeight === nextMetrics.pageHeight &&
          current.pageCount === nextMetrics.pageCount
        ) {
          return current;
        }

        return nextMetrics;
      });
      window.parent?.postMessage(
        {
          type: EVENT_TYPE,
          height: nextMetrics.height,
          sheetWidth: nextMetrics.sheetWidth,
          pageHeight: nextMetrics.pageHeight,
          pageCount: nextMetrics.pageCount,
        },
        "*",
      );
    };

    postHeight();

    const resizeObserver = new ResizeObserver(() => {
      postHeight();
    });
    resizeObserver.observe(document.documentElement);
    resizeObserver.observe(document.body);

    const mutationObserver = new MutationObserver(() => {
      window.requestAnimationFrame(postHeight);
    });
    mutationObserver.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });

    window.addEventListener("load", postHeight);
    window.addEventListener("resize", postHeight);
    const timer = window.setInterval(postHeight, 600);

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("load", postHeight);
      window.removeEventListener("resize", postHeight);
      window.clearInterval(timer);
    };
  }, [pageSize]);

  return (
    <div ref={hostRef} className="preview-page-guides" aria-hidden="true">
      {metrics && metrics.pageCount > 1
        ? Array.from({ length: metrics.pageCount - 1 }, (_, index) => {
            const pageNumber = index + 2;
            const top = (index + 1) * metrics.pageHeight;

            return (
              <div
                key={`preview-page-guide-${pageNumber}`}
                className="preview-page-guide"
                style={{ top }}
              >
                <span className="preview-page-guide__label">
                  Page {pageNumber}
                </span>
              </div>
            );
          })
        : null}
    </div>
  );
}
