"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button, Flex, Spinner } from "@instructure/ui";

interface AssessmentActionBarProps {
  backDisabled?: boolean;
  nextDisabled?: boolean;
  nextLabel: string;
  onBack: () => void;
  onNext: () => void;
  showSubmit?: boolean;
  submitting?: boolean;
}

export function AssessmentActionBar({
  backDisabled = false,
  nextDisabled = false,
  nextLabel,
  onBack,
  onNext,
  showSubmit = false,
  submitting = false,
}: AssessmentActionBarProps) {
  return (
    <Flex direction="row" alignItems="center" justifyItems="space-between" gap="small">
      <Flex.Item>
        <Button
          color="secondary"
          onClick={onBack}
          interaction={backDisabled ? "disabled" : "enabled"}
          renderIcon={<ArrowLeft aria-hidden className="h-4 w-4" />}
        >
          Previous
        </Button>
      </Flex.Item>
      <Flex.Item>
        <Button
          color="primary"
          onClick={onNext}
          interaction={nextDisabled || submitting ? "disabled" : "enabled"}
          renderIcon={
            submitting ? (
              <Spinner renderTitle="Submitting" size="x-small" />
            ) : !showSubmit ? (
              <ArrowRight aria-hidden className="h-4 w-4" />
            ) : undefined
          }
        >
          {submitting ? "Submitting..." : nextLabel}
        </Button>
      </Flex.Item>
    </Flex>
  );
}
