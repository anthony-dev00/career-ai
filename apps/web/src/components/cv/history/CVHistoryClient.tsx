"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, FileText } from "lucide-react";
import {
  Button,
  Flex,
  Heading,
  Pill,
  Text,
  View,
} from "@instructure/ui";
import type { CVAnalysisSessionWithData } from "@/types/cv";

interface CVHistoryListProps {
  history: CVAnalysisSessionWithData[];
}

export function CVHistoryClient({ history }: CVHistoryListProps) {
  const router = useRouter();

  const sortedHistory = useMemo(
    () =>
      [...history].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [history]
  );

  const sessionLabels = useMemo(() => {
    const map = new Map<string, string>();
    sortedHistory.forEach((entry, index) => {
      map.set(entry.id, `Session #${index + 1}`);
    });
    return map;
  }, [sortedHistory]);

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const renderStatusPill = (status: string) => {
    switch (status) {
      case "completed":
        return <Pill color="success">Completed</Pill>;
      case "processing":
        return <Pill color="info">Processing</Pill>;
      case "error":
        return <Pill color="danger">Error</Pill>;
      default:
        return <Pill>{status}</Pill>;
    }
  };

  if (!sortedHistory.length) {
    return (
      <View
        as="section"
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
          <Flex direction="row" alignItems="center" gap="x-small">
            <Flex.Item>
              <FileText aria-hidden className="h-5 w-5 text-neutral-500" />
            </Flex.Item>
            <Flex.Item>
              <Heading level="h3" as="h2" margin="0">
                Resume Analysis History
              </Heading>
            </Flex.Item>
          </Flex>
        </View>
        <View as="div" padding="large" textAlign="center">
          <Text color="secondary">
            No analyses yet. Upload your resume to see your revision history here.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View
      as="section"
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
        <Flex direction="row" alignItems="center" gap="x-small">
          <Flex.Item>
            <FileText aria-hidden className="h-5 w-5 text-neutral-500" />
          </Flex.Item>
          <Flex.Item>
            <Heading level="h3" as="h2" margin="0">
              Resume Analysis History
            </Heading>
          </Flex.Item>
        </Flex>
      </View>
      <View as="div" padding="small medium">
        <div className="space-y-3">
          {sortedHistory.map((entry) => {
            const label = sessionLabels.get(entry.id) ?? entry.file_name;
            const score =
              entry.analysis?.analysis_data?.analysis?.overall?.score ??
              entry.analysis?.overall_score ??
              null;

            return (
              <View
                key={entry.id}
                as="div"
                background="primary"
                borderRadius="medium"
                borderWidth="small"
                borderColor="primary"
                padding="small medium"
              >
                <Flex
                  direction="row"
                  alignItems="center"
                  justifyItems="space-between"
                  gap="small"
                  wrap="wrap"
                >
                  <Flex.Item shouldGrow shouldShrink>
                    <Text weight="bold" as="p">
                      {label}
                    </Text>
                    <Text size="small" color="secondary" as="p">
                      {formatTimestamp(entry.created_at)}
                    </Text>
                    {entry.file_name ? (
                      <Text size="x-small" color="secondary" as="p">
                        {entry.file_name}
                      </Text>
                    ) : null}
                  </Flex.Item>
                  <Flex.Item>
                    <Flex direction="row" alignItems="center" gap="x-small">
                      {renderStatusPill(entry.status)}
                      {typeof score === "number" ? (
                        <Pill>Score {Math.round(score)}</Pill>
                      ) : null}
                      <Button
                        color="secondary"
                        size="small"
                        onClick={() => router.push(`/cv/${entry.id}`)}
                        renderIcon={
                          <ArrowUpRight aria-hidden className="h-4 w-4" />
                        }
                      >
                        Open
                      </Button>
                    </Flex>
                  </Flex.Item>
                </Flex>
              </View>
            );
          })}
        </div>
      </View>
    </View>
  );
}
