"use client";

import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScorecardItem } from "@/types/speech-analysis";
import { getScoreEmoji, calculateOverallScore } from "@/lib/speech/utils";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { playAchievement, playScoreReveal } from "@/lib/sound";

interface SpeechScorecardProps {
  scorecard: ScorecardItem[];
  summary?: string;
  className?: string;
}

export function SpeechScorecard({
  scorecard,
  summary,
  className,
}: SpeechScorecardProps) {
  const overallScore = calculateOverallScore(scorecard);
  const overallScoreData = getScoreEmoji(overallScore);

  useEffect(() => {
    if (overallScore >= 80) {
      playAchievement();
    } else {
      playScoreReveal();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={className}>
      {/* Overall Score Card */}
      <Card className="mb-6">
        <CardHeader className="text-center">
          <CardTitle className="flex items-center justify-center gap-3">
            <span className="text-4xl">{overallScoreData.emoji}</span>
            <div>
              <div className="text-2xl font-bold">{overallScore}/100</div>
              <div className="text-sm text-muted-foreground">
                {overallScoreData.label}
              </div>
            </div>
          </CardTitle>
        </CardHeader>
        {summary && (
          <CardContent>
            <p className="text-center text-muted-foreground">{summary}</p>
          </CardContent>
        )}
      </Card>

      {/* Individual Score Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {scorecard.map((item) => {
          const scoreData = getScoreEmoji(item.score);

          return (
            <Card key={item.name} className="relative">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-medium">
                    {item.name}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{scoreData.emoji}</span>
                    <div className="text-right">
                      <div className="font-bold">{item.score}</div>
                      <div className="text-xs text-muted-foreground">
                        {scoreData.label}
                      </div>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <Progress
                  value={item.score}
                  className="mb-3"
                  style={{
                    backgroundColor: `${scoreData.color}20`,
                  }}
                />
                <p className="text-sm text-muted-foreground">
                  {item.rationale}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

interface ScoreComparisonProps {
  current: ScorecardItem[];
  previous?: ScorecardItem[];
  className?: string;
}

export function ScoreComparison({
  current,
  previous,
  className,
}: ScoreComparisonProps) {
  if (!previous) return null;

  const comparisons = current
    .map((currentItem) => {
      const prevItem = previous.find((p) => p.name === currentItem.name);
      if (!prevItem) return null;

      const diff = currentItem.score - prevItem.score;
      const trend = diff > 2 ? "up" : diff < -2 ? "down" : "stable";

      return {
        ...currentItem,
        previousScore: prevItem.score,
        difference: diff,
        trend,
      };
    })
    .filter(Boolean);

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Improvement Tracking</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {comparisons.map((item) => (
            <div key={item?.name} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span>{getScoreEmoji(item?.score || 0).emoji}</span>
                <div>
                  <div className="font-medium">{item?.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {item?.previousScore} → {item?.score}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {item?.trend === "up" && (
                  <Badge
                    variant="default"
                    className="bg-green-100 text-green-700 hover:bg-green-100"
                  >
                    <TrendingUp className="w-3 h-3 mr-1" />+{item.difference}
                  </Badge>
                )}
                {item?.trend === "down" && (
                  <Badge
                    variant="destructive"
                    className="bg-red-100 text-red-700 hover:bg-red-100"
                  >
                    <TrendingDown className="w-3 h-3 mr-1" />
                    {item.difference}
                  </Badge>
                )}
                {item?.trend === "stable" && (
                  <Badge variant="outline">
                    <Minus className="w-3 h-3 mr-1" />
                    {item?.difference === 0
                      ? "="
                      : (item?.difference || 0) > 0
                      ? `+${item.difference}`
                      : item.difference}
                  </Badge>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default SpeechScorecard;
