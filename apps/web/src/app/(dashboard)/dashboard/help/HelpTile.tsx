"use client";

import type { ComponentType, KeyboardEvent } from "react";
import { Flex, Text, View } from "@instructure/ui";

import type { AccentTone } from "./constants";

type IconComponent = ComponentType<{
  size?: "x-small" | "small" | "medium" | "large" | "x-large";
}>;

// Maps semantic tone → Instructure View borderColor + Text color. Text
// doesn't expose "info", so the support tile substitutes "brand" for
// its icon hue while the border stays "info".
function ringFor(tone: AccentTone): {
  borderColor: "success" | "danger" | "info";
  iconColor: "success" | "danger" | "brand";
} {
  return {
    borderColor: tone,
    iconColor: tone === "info" ? "brand" : tone,
  };
}

interface HelpTileProps {
  icon: IconComponent;
  label: string;
  helper: string;
  footnote: string;
  accent: AccentTone;
  selected: boolean;
  // `aria-pressed` toggle for the form categories; `aria-label` only
  // for the action tile (live chat) which behaves as a fire-and-forget
  // button. Pass `selectable={false}` to render the latter.
  selectable?: boolean;
  ariaLabel?: string;
  onActivate: () => void;
}

export function HelpTile({
  icon: Icon,
  label,
  helper,
  footnote,
  accent,
  selected,
  selectable = true,
  ariaLabel,
  onActivate,
}: HelpTileProps) {
  const ring = ringFor(accent);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      onActivate();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selectable ? selected : undefined}
      aria-label={ariaLabel}
      onClick={onActivate}
      onKeyDown={onKeyDown}
      style={{
        cursor: "pointer",
        outline: "none",
        borderRadius: 12,
        height: "100%",
      }}
    >
      <View
        as="div"
        padding="medium"
        background={selected ? "secondary" : "primary"}
        borderRadius="large"
        borderWidth={selected ? "medium" : "small"}
        borderColor={selected ? ring.borderColor : "primary"}
        shadow={selected ? "above" : "resting"}
        height="100%"
      >
        <Flex direction="column" gap="x-small">
          <Flex.Item>
            <Flex gap="x-small" alignItems="center">
              <Flex.Item>
                <View
                  as="span"
                  display="inline-block"
                  padding="x-small"
                  background={selected ? "primary" : "secondary"}
                  borderRadius="circle"
                >
                  <Text color={selected ? ring.iconColor : "secondary"}>
                    <Icon size="small" />
                  </Text>
                </View>
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Text weight="bold">{label}</Text>
              </Flex.Item>
            </Flex>
          </Flex.Item>
          <Flex.Item>
            <Text size="small" color="secondary">
              {helper}
            </Text>
          </Flex.Item>
          <Flex.Item>
            <Text size="x-small" color="secondary">
              {footnote}
            </Text>
          </Flex.Item>
        </Flex>
      </View>
    </div>
  );
}
