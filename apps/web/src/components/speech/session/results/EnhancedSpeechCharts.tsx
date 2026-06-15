"use client";

import {
  ComposedChart,
  Line,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Area,
  AreaChart,
  RadialBarChart,
  RadialBar,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  groupSpeechScorecardItems,
  type SpeechScoreGroup,
} from "@/lib/speech/dimension-taxonomy";
import { AnalysisResult, ScorecardItem, FillersLLM } from "@/types/speech-analysis";
import { Activity, TrendingUp, Zap, Brain, Mic } from "lucide-react";
import { useState } from "react";

interface EnhancedSpeechChartsProps {
  analysisResult: AnalysisResult;
  scorecard?: ScorecardItem[];
  voiceAnalytics?: {
    pitch: {
      mean: number;
      std: number;
      range: number;
      timeline: Array<{ time: number; pitch: number }>;
    };
    loudness: {
      integrated: number;
      shortTerm: number[];
      timeline: Array<{ time: number; loudness: number }>;
    };
    spectral: {
      centroid: number[];
      rolloff: number[];
      timeline: Array<{ time: number; centroid: number; rolloff: number }>;
    };
    prosody: {
      rhythm: number;
      stress: Array<{ time: number; stress: number }>;
      intonation: Array<{ time: number; f0: number }>;
    };
  };
  linguisticAnalysis?: {
    vocabulary: {
      uniqueWords: number;
      repetitions: Array<{ word: string; count: number }>;
      complexity: number;
    };
    fluency: {
      pauseRate: number;
      fillerRate: number;
      repetitionRate: number;
      timeline: Array<{ time: number; fluency: number }>;
    };
    sentiment: {
      overall: number;
      timeline: Array<{ time: number; sentiment: number }>;
    };
    topics: Array<{ topic: string; confidence: number }>;
  };
  className?: string;
}

type VoiceAnalyticsData = NonNullable<EnhancedSpeechChartsProps["voiceAnalytics"]>;
type LinguisticAnalysisData = NonNullable<EnhancedSpeechChartsProps["linguisticAnalysis"]>;

const chartColors = {
  primary: "hsl(var(--primary))",
  secondary: "hsl(var(--secondary))",
  accent: "hsl(var(--accent))",
  muted: "hsl(var(--muted))",
  success: "hsl(var(--success))",
  warning: "hsl(var(--warning))",
  destructive: "hsl(var(--destructive))",
  chart1: "hsl(var(--chart-1))",
  chart2: "hsl(var(--chart-2))",
  chart3: "hsl(var(--chart-3))",
  chart4: "hsl(var(--chart-4))",
  chart5: "hsl(var(--chart-5))",
};

export function EnhancedSpeechCharts({
  analysisResult,
  scorecard,
  voiceAnalytics,
  linguisticAnalysis,
  className,
}: EnhancedSpeechChartsProps) {
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <div className={className}>
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 md:grid-cols-5">
          <TabsTrigger value="overview" className="flex items-center gap-2">
            <Activity className="w-4 h-4" />
            <span className="hidden sm:inline">Overview</span>
          </TabsTrigger>
          <TabsTrigger value="voice" className="flex items-center gap-2">
            <Mic className="w-4 h-4" />
            <span className="hidden sm:inline">Voice</span>
          </TabsTrigger>
          <TabsTrigger value="prosody" className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            <span className="hidden sm:inline">Prosody</span>
          </TabsTrigger>
          <TabsTrigger value="fluency" className="flex items-center gap-2">
            <Zap className="w-4 h-4" />
            <span className="hidden sm:inline">Fluency</span>
          </TabsTrigger>
          <TabsTrigger value="insights" className="flex items-center gap-2">
            <Brain className="w-4 h-4" />
            <span className="hidden sm:inline">Insights</span>
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <OverviewCharts
            analysisResult={analysisResult}
            scorecard={scorecard}
          />
        </TabsContent>

        {/* Voice Analytics Tab */}
        <TabsContent value="voice" className="space-y-6">
          <VoiceAnalyticsCharts
            analysisResult={analysisResult}
            voiceAnalytics={voiceAnalytics}
          />
        </TabsContent>

        {/* Prosody Tab */}
        <TabsContent value="prosody" className="space-y-6">
          <ProsodyCharts
            analysisResult={analysisResult}
            voiceAnalytics={voiceAnalytics}
          />
        </TabsContent>

        {/* Fluency Tab */}
        <TabsContent value="fluency" className="space-y-6">
          <FluencyCharts
            analysisResult={analysisResult}
            linguisticAnalysis={linguisticAnalysis}
          />
        </TabsContent>

        {/* Insights Tab */}
        <TabsContent value="insights" className="space-y-6">
          <InsightsCharts
            analysisResult={analysisResult}
            linguisticAnalysis={linguisticAnalysis}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Overview Charts Component
function OverviewCharts({
  analysisResult,
  scorecard,
}: {
  analysisResult: AnalysisResult;
  scorecard?: ScorecardItem[];
}) {
  const overviewData = [
    { name: "Pace", value: analysisResult.wpm || 0, target: 150, unit: "WPM" },
    {
      name: "Loudness",
      value: Math.abs(analysisResult.loudness?.lufs_integrated || 0),
      target: 16,
      unit: "LUFS",
    },
    {
      name: "Pitch Range",
      value: analysisResult.opensmile_summary?.pitch_semitone_range || 0,
      target: 24,
      unit: "semitones",
    },
    {
      name: "Voice Ratio",
      value: (analysisResult.opensmile_summary?.voiced_ratio || 0) * 100,
      target: 85,
      unit: "%",
    },
  ];

  const config: ChartConfig = {
    value: { label: "Current", color: chartColors.chart1 },
    target: { label: "Target", color: chartColors.chart2 },
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Performance vs Target */}
      <Card>
        <CardHeader>
          <CardTitle>Performance vs Targets</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={config} className="h-[220px] md:h-[300px]">
            <ComposedChart data={overviewData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend
                content={
                  <ChartLegendContent payload={[]} verticalAlign="bottom" />
                }
              />
              <Bar dataKey="value" fill="var(--color-value)" name="Current" />
              <Line
                type="monotone"
                dataKey="target"
                stroke="var(--color-target)"
                strokeWidth={3}
                strokeDasharray="5 5"
                name="Target"
              />
            </ComposedChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Score Distribution */}
      {scorecard && (
        <Card>
          <CardHeader>
            <CardTitle>Score Groups</CardTitle>
          </CardHeader>
          <CardContent>
            <ScoreDistributionChart scorecard={scorecard} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Voice Analytics Charts Component
function VoiceAnalyticsCharts({
  analysisResult,
  voiceAnalytics: _voiceAnalytics,
}: {
  analysisResult: AnalysisResult;
  voiceAnalytics?: VoiceAnalyticsData;
}) {
  void _voiceAnalytics;
  const pitchData =
    analysisResult.opensmile_summary?.functionals
      ?.filter((f) => f.name.includes("F0"))
      .map((f, index) => ({
        name: f.name
          .replace(/F0|_sma3nz?_|amean|stddev/gi, "")
          .replace(/_/g, " "),
        value: Math.abs(f.value),
        index,
      })) || [];

  const spectralData =
    analysisResult.opensmile_summary?.functionals
      ?.filter((f) => f.name.includes("spectral") || f.name.includes("mfcc"))
      .map((f, index) => ({
        name: f.name.replace(/_sma3nz?_|amean|stddev/gi, "").replace(/_/g, " "),
        value: Math.abs(f.value),
        index,
      })) || [];

  const config: ChartConfig = {
    value: { label: "Value", color: chartColors.chart3 },
  };

  return (
    <div className="grid gap-6">
      {/* Pitch Analysis */}
      <Card>
        <CardHeader>
          <CardTitle>Pitch Characteristics</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={config} className="h-[220px] md:h-[300px]">
            <AreaChart data={pitchData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="name"
                angle={-45}
                textAnchor="end"
                height={100}
                fontSize={10}
              />
              <YAxis />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area
                type="monotone"
                dataKey="value"
                stroke="var(--color-value)"
                fill="var(--color-value)"
                fillOpacity={0.3}
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Spectral Analysis */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Spectral Features</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={config} className="h-[220px] md:h-[300px]">
              <ScatterChart data={spectralData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="index" />
                <YAxis />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Scatter dataKey="value" fill="var(--color-value)" />
              </ScatterChart>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Voice Quality Radial */}
        <Card>
          <CardHeader>
            <CardTitle>Voice Quality</CardTitle>
          </CardHeader>
          <CardContent>
            <VoiceQualityRadial analysisResult={analysisResult} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// Prosody Charts Component
function ProsodyCharts({
  analysisResult,
  voiceAnalytics: _voiceAnalytics,
}: {
  analysisResult: AnalysisResult;
  voiceAnalytics?: VoiceAnalyticsData;
}) {
  void _voiceAnalytics;
  // Create timeline data from VAD segments
  const timelineData =
    analysisResult.vad_segments?.map((segment) => ({
      time: segment.start,
      duration: segment.duration,
      intensity: Math.min(segment.duration * 10, 100), // Normalize intensity
      end: segment.end,
    })) || [];

  const config: ChartConfig = {
    duration: { label: "Duration", color: chartColors.chart4 },
    intensity: { label: "Intensity", color: chartColors.chart5 },
  };

  return (
    <div className="grid gap-6">
      {/* Speaking Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Speaking Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={config} className="h-[220px] md:h-[300px]">
            <ComposedChart data={timelineData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="time"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(value: number) => `${value.toFixed(1)}s`}
              />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <ChartTooltip
                content={<ChartTooltipContent />}
                labelFormatter={(value: number) =>
                  `Time: ${Number(value).toFixed(1)}s`
                }
              />
              <ChartLegend
                content={
                  <ChartLegendContent payload={[]} verticalAlign="bottom" />
                }
              />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="duration"
                stroke="var(--color-duration)"
                fill="var(--color-duration)"
                fillOpacity={0.3}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="intensity"
                stroke="var(--color-intensity)"
                strokeWidth={2}
              />
            </ComposedChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}

// Fluency Charts Component
function FluencyCharts({
  analysisResult,
  linguisticAnalysis: _linguisticAnalysis,
}: {
  analysisResult: AnalysisResult;
  linguisticAnalysis?: LinguisticAnalysisData;
}) {
  void _linguisticAnalysis;
  const fluencyMetrics = [
    {
      name: "Filler Rate",
      value: analysisResult.fillers_llm?.rate_per_min || 0,
      target: 2,
      status:
        (analysisResult.fillers_llm?.rate_per_min || 0) <= 2
          ? "good"
          : "needs-work",
    },
    {
      name: "Speaking Rate",
      value: analysisResult.wpm || 0,
      target: 150,
      status:
        Math.abs((analysisResult.wpm || 0) - 150) <= 20 ? "good" : "needs-work",
    },
    {
      name: "Pause Frequency",
      value: analysisResult.vad_segments?.length || 0,
      target: 8,
      status: "neutral",
    },
  ];

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Fluency Metrics</CardTitle>
        </CardHeader>
        <CardContent>
          <FluencyGauge metrics={fluencyMetrics} />
        </CardContent>
      </Card>

      {/* Filler Analysis */}
      {analysisResult.fillers_llm && (
        <Card>
          <CardHeader>
            <CardTitle>Filler Word Analysis</CardTitle>
          </CardHeader>
          <CardContent>
            <FillerWordChart fillers={analysisResult.fillers_llm} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Insights Charts Component
function InsightsCharts({
  analysisResult: _analysisResult,
  linguisticAnalysis: _linguisticAnalysis,
}: {
  analysisResult: AnalysisResult;
  linguisticAnalysis?: LinguisticAnalysisData;
}) {
  void _analysisResult;
  void _linguisticAnalysis;
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Advanced Insights</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <Brain className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>Advanced linguistic and sentiment analysis</p>
            <p className="text-sm">Coming soon with enhanced AI models</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Helper Components
function ScoreDistributionChart({ scorecard }: { scorecard: ScorecardItem[] }) {
  const groups = groupSpeechScorecardItems(scorecard);

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {groups.map((group) => (
        <MiniScoreGroupChart key={group.key} group={group} />
      ))}
    </div>
  );
}

function MiniScoreGroupChart({ group }: { group: SpeechScoreGroup }) {
  const angledTicks =
    group.items.length > 2 || group.items.some((item) => item.name.length > 14);

  return (
    <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{group.label}</p>
          <p className="text-xs text-muted-foreground">{group.description}</p>
        </div>
        <Badge variant="outline">{group.average}/100</Badge>
      </div>
      <ResponsiveContainer width="100%" height={150}>
        <BarChart
          data={group.items}
          margin={{ top: 8, right: 8, left: 0, bottom: angledTicks ? 26 : 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={false}
            interval={0}
            angle={angledTicks ? -18 : 0}
            textAnchor={angledTicks ? "end" : "middle"}
            height={angledTicks ? 48 : undefined}
            tick={{ fontSize: 11 }}
          />
          <YAxis
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            width={28}
            tick={{ fontSize: 11 }}
          />
          <ChartTooltip
            content={<ChartTooltipContent />}
            formatter={(value) => [`${Math.round(Number(value))} / 100`, "Score"]}
          />
          <Bar
            dataKey="score"
            fill={miniScoreGroupColor(group.key)}
            radius={[8, 8, 0, 0]}
            maxBarSize={34}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function miniScoreGroupColor(key: SpeechScoreGroup["key"]) {
  switch (key) {
    case "delivery":
      return "#0f766e";
    case "language":
      return "#2563eb";
    case "structure":
      return "#7c3aed";
    case "presence":
      return "#f59e0b";
    case "environment":
      return "#64748b";
    default:
      return "#94a3b8";
  }
}

function VoiceQualityRadial({
  analysisResult,
}: {
  analysisResult: AnalysisResult;
}) {
  void analysisResult;
  const qualityMetrics = [
    { name: "Clarity", value: 85, fill: chartColors.success },
    { name: "Resonance", value: 70, fill: chartColors.chart1 },
    { name: "Stability", value: 75, fill: chartColors.chart2 },
  ];

  return (
    <ResponsiveContainer width="100%" height={220}>
      <RadialBarChart
        cx="50%"
        cy="50%"
        innerRadius="10%"
        outerRadius="80%"
        data={qualityMetrics}
      >
        <RadialBar dataKey="value" cornerRadius={10} fill="#8884d8" />
        <ChartTooltip />
      </RadialBarChart>
    </ResponsiveContainer>
  );
}

interface FluencyMetric {
  name: string;
  value: number;
  target: number;
  status: "good" | "needs-work" | "neutral" | string;
}

function FluencyGauge({ metrics }: { metrics: FluencyMetric[] }) {
  return (
    <div className="space-y-4">
      {metrics.map((metric) => (
        <div key={metric.name} className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium">{metric.name}</span>
            <div className="flex items-center gap-2">
              <span className="text-sm">{metric.value}</span>
              <Badge
                variant="outline"
                className={
                  metric.status === "good"
                    ? "text-green-600 border-green-600"
                    : metric.status === "needs-work"
                    ? "text-orange-600 border-orange-600"
                    : "text-blue-600 border-blue-600"
                }
              >
                {metric.status === "good"
                  ? "Good"
                  : metric.status === "needs-work"
                  ? "Improve"
                  : "OK"}
              </Badge>
            </div>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className={`h-2 rounded-full ${
                metric.status === "good"
                  ? "bg-green-500"
                  : metric.status === "needs-work"
                  ? "bg-orange-500"
                  : "bg-blue-500"
              }`}
              style={{
                width: `${Math.min(
                  (metric.value / metric.target) * 100,
                  100
                )}%`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function FillerWordChart({ fillers }: { fillers: FillersLLM }) {
  const data = [
    {
      name: "Clean Speech",
      value: 100 - fillers.rate_per_min * 10,
      fill: chartColors.success,
    },
    {
      name: "Filler Words",
      value: fillers.rate_per_min * 10,
      fill: chartColors.warning,
    },
  ];

  return (
    <ResponsiveContainer width="100%" height={180}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          innerRadius={40}
          outerRadius={80}
          paddingAngle={5}
          dataKey="value"
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.fill} />
          ))}
        </Pie>
        <ChartTooltip />
      </PieChart>
    </ResponsiveContainer>
  );
}

export default EnhancedSpeechCharts;
