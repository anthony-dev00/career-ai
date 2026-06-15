"use client";

import { Flex, Text, View } from "@instructure/ui";
import type { SkillScore } from "@/lib/dashboard/new-dashboard-types";

interface SkillScoresListProps {
  skillScores: SkillScore[];
}

// Outlined SVG icons matching the design's icon set
function CommIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 8.75h5m-5 2.5H10M5 5.75A2.25 2.25 0 0 1 7.25 3.5h5.5A2.25 2.25 0 0 1 15 5.75v4A2.25 2.25 0 0 1 12.75 12H11l-2 2.5-1-.5V12H7.25A2.25 2.25 0 0 1 5 9.75v-4Z"
      />
    </svg>
  );
}

function ProblemIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 3.75a2.25 2.25 0 0 1 0 4.5H8.25a2.25 2.25 0 0 1 0-4.5H12ZM3.75 12a2.25 2.25 0 0 1 4.5 0v3.75a2.25 2.25 0 0 1-4.5 0V12Zm8.5 0a2.25 2.25 0 0 1 4.5 0v3.75a2.25 2.25 0 0 1-4.5 0V12Z"
      />
    </svg>
  );
}

function TechIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 7.5 3 12l3.75 4.5M13.25 7.5 17 12l-3.75 4.5M11.5 4.5l-3 11"
      />
    </svg>
  );
}

function TeamIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5.25 10.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Zm9.5 0a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Zm-12.25 4c0-1.38 1.343-2.5 3-2.5M16.5 14.5c0-1.38-1.343-2.5-3-2.5M7.5 17c0-1.657 1.12-3 2.5-3s2.5 1.343 2.5 3"
      />
    </svg>
  );
}

function EthicIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 2.25 12.09 7.5l5.66.55-4.1 3.73 1.22 5.54L10 14.44l-4.87 2.88 1.22-5.54-4.1-3.73 5.66-.55L10 2.25Z"
      />
    </svg>
  );
}

const SKILL_ICONS: Record<string, React.ReactNode> = {
  Communication: <CommIcon />,
  "Problem Solving": <ProblemIcon />,
  "Technical Skills": <TechIcon />,
  Teamwork: <TeamIcon />,
  "Work Ethic": <EthicIcon />,
};

export function SkillScoresList({ skillScores }: SkillScoresListProps) {
  return (
    <View
      as="div"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      padding="medium"
      shadow="resting"
      height="100%"
    >
      <Flex direction="row" alignItems="center" justifyItems="space-between" margin="0 0 medium 0">
        <Flex.Item>
          <Text size="small" weight="bold">
            Skill Scores
          </Text>
        </Flex.Item>
        <Flex.Item>
          <Text size="x-small" color="secondary">
            Last 30 days
          </Text>
        </Flex.Item>
      </Flex>

      <Flex direction="column" gap="small">
        {skillScores.map((s) => {
          // Audit fix: when the student has no data, the data source maps a
          // 0 score to a red color, which made the first-visit dashboard read
          // as "5 things are critically failing." Mask that with neutral grey
          // until there is real signal to colour-grade.
          const hasData = s.score > 0;
          const renderColor = hasData ? s.color : "#9CA3AF";
          return (
            <Flex.Item key={s.skill}>
              <Flex direction="row" alignItems="center" justifyItems="space-between" margin="0 0 xx-small 0">
                <Flex.Item>
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{ color: renderColor }}
                  >
                    {SKILL_ICONS[s.skill] ?? null}
                    <Text size="x-small" weight="bold">
                      {s.skill}
                    </Text>
                  </span>
                </Flex.Item>
                <Flex.Item>
                  <Text size="x-small" weight="bold">
                    {hasData ? `${s.score.toFixed(1)}/10` : "—"}
                  </Text>
                </Flex.Item>
              </Flex>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${(s.score / 10) * 100}%`,
                    background: renderColor,
                  }}
                />
              </div>
            </Flex.Item>
          );
        })}
      </Flex>
    </View>
  );
}
