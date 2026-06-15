"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Upload,
  FileText,
  BarChart3,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Clock,
  Award,
  Target,
  PlayCircle,
  RotateCcw,
  ArrowRight,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

type DemoStage =
  | "intro"
  | "upload"
  | "processing"
  | "analysis"
  | "builder"
  | "results"
  | "history"
  | "overview";

// Mock data for animations
const mockScoreTrends = [
  { date: "Jan", score: 65, fileName: "Resume_v1.pdf" },
  { date: "Feb", score: 72, fileName: "Resume_v2.pdf" },
  { date: "Mar", score: 78, fileName: "Resume_v3.pdf" },
  { date: "Apr", score: 85, fileName: "Resume_Current.pdf" },
];

const mockIssues = [
  { issue: "Missing keywords", priority: "high", count: 5 },
  { issue: "Poor formatting", priority: "medium", count: 3 },
  { issue: "Weak action verbs", priority: "medium", count: 4 },
  { issue: "Length issues", priority: "low", count: 2 },
];

const mockSkillsData = [
  { name: "Technical Skills", value: 85, color: "#3b82f6" },
  { name: "Soft Skills", value: 78, color: "#f59e0b" },
  { name: "Experience", value: 92, color: "#10b981" },
  { name: "Education", value: 88, color: "#8b5cf6" },
];

const stageOrder: Exclude<DemoStage, "intro">[] = [
  "upload",
  "processing",
  "analysis",
  "builder",
  "results",
  "history",
  "overview",
];

export default function CVAnalysisDemo() {
  const [stage, setStage] = useState<DemoStage>("intro");
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeoutRefs = useRef<NodeJS.Timeout[]>([]);
  const sortedScoreHistory = [...mockScoreTrends].reverse();

  // Helper function to manage timeouts
  const addTimeout = (callback: () => void, delay: number) => {
    const timeout = setTimeout(callback, delay);
    timeoutRefs.current.push(timeout);
    return timeout;
  };

  // Clear all timeouts
  const clearAllTimeouts = useCallback(() => {
    timeoutRefs.current.forEach((timeout) => clearTimeout(timeout));
    timeoutRefs.current = [];
  }, []);

  const startDemo = () => {
    clearAllTimeouts(); // Clear any existing timeouts
    setStage("upload");
  };

  const nextStage = () => {
    switch (stage) {
      case "upload":
        setProgress(0);
        setStage("processing");
        addTimeout(() => animateProgress(), 100);
        break;
      case "processing":
        setStage("analysis");
        break;
      case "analysis":
        setStage("builder");
        break;
      case "builder":
        setStage("results");
        break;
      case "results":
        setStage("history");
        break;
      case "history":
        setStage("overview");
        break;
      case "overview":
        setStage("intro");
        setProgress(0);
        break;
      default:
        setStage("intro");
        setProgress(0);
    }
  };

  const animateProgress = () => {
    // Clear any existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    let currentProgress = 0;
    intervalRef.current = setInterval(() => {
      currentProgress += 8; // Slightly smoother increment
      setProgress(currentProgress);
      if (currentProgress >= 100) {
        setProgress(100); // Ensure it ends at exactly 100%
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        // Progress complete - user can manually advance
      }
    }, 150); // Faster updates for smoother animation
  };

  const resetDemo = () => {
    // Clear any running interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    // Clear all timeouts
    clearAllTimeouts();
    setStage("intro");
    setProgress(0);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      clearAllTimeouts();
    };
  }, [clearAllTimeouts]);

  return (
    <div className="min-h-screen pt-20 pb-12 white-hero-bg sm:pt-24 sm:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8 sm:mb-12"
        >
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 mb-4 sm:mb-6">
            CV Analysis <span className="gold-text">Experience</span>
          </h1>
          <p className="text-lg text-readable max-w-3xl mx-auto mb-6 sm:text-xl sm:mb-8">
            Watch how our AI-powered CV analysis transforms your resume with
            intelligent insights, ATS optimization, and personalized
            recommendations.
          </p>

          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-4 mb-6 sm:mb-8">
            <Button
              onClick={startDemo}
              className="white-on-blue-gradient text-white px-8 py-4 rounded-xl shadow-lg font-semibold transition-all duration-200 flex items-center gap-2"
            >
              <PlayCircle className="w-5 h-5" />
              Start Demo
            </Button>
            <Button
              onClick={resetDemo}
              variant="outline"
              className="blue-on-white hover:white-on-blue hover:text-white px-8 py-4 rounded-xl shadow-lg font-semibold transition-all duration-200 flex items-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              Reset
            </Button>
          </div>

          {/* Stage Indicator */}
          <div className="flex flex-wrap justify-center items-center gap-2 mb-8 sm:mb-12">
            {stageOrder.map((s, i) => (
              <div key={s} className="flex items-center">
                <div
                  className={`w-3 h-3 rounded-full transition-all duration-300 ${
                    stage === s
                      ? "bg-blue-600 scale-125"
                      : stageOrder.indexOf(stage as (typeof stageOrder)[number]) > i
                      ? "bg-green-500"
                      : "bg-gray-300"
                  }`}
                />
                {i < stageOrder.length - 1 && (
                  <div
                    className={`w-4 h-0.5 mx-1 transition-all duration-300 sm:w-8 sm:mx-2 ${
                      stageOrder.indexOf(stage as (typeof stageOrder)[number]) > i
                        ? "bg-green-500"
                        : "bg-gray-300"
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Demo Area */}
        <div className="relative min-h-[400px] flex items-center justify-center sm:min-h-[600px]">
          <AnimatePresence mode="wait">
            {/* Intro Stage */}
            {stage === "intro" && (
              <motion.div
                key="intro"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="text-center"
              >
                <div className="relative">
                  <div className="w-32 h-32 mx-auto mb-8 white-on-blue-gradient rounded-full flex items-center justify-center shadow-2xl">
                    <FileText className="w-16 h-16 text-white" />
                  </div>
                  <div className="absolute -top-4 -right-4 w-16 h-16 bg-yellow-400 rounded-full flex items-center justify-center animate-bounce">
                    <Award className="w-8 h-8 text-yellow-800" />
                  </div>
                </div>
                <h2 className="text-3xl font-bold text-gray-900 mb-4">
                  Ready to analyze your CV?
                </h2>
                <p className="text-readable text-lg mb-6">
                  Experience the power of AI-driven CV analysis in action
                </p>
              </motion.div>
            )}

            {/* Upload Stage */}
            {stage === "upload" && (
              <motion.div
                key="upload"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                className="w-full max-w-2xl"
              >
                <Card className="border-2 border-dashed border-blue-300 bg-blue-50/50 hover:border-blue-500 transition-all duration-300">
                  <CardContent className="p-12 text-center">
                    <motion.div
                      animate={{ y: [0, -10, 0] }}
                      transition={{ repeat: Infinity, duration: 2 }}
                    >
                      <Upload className="w-24 h-24 text-blue-600 mx-auto mb-6" />
                    </motion.div>
                    <h3 className="text-2xl font-bold text-gray-900 mb-4">
                      Upload Your CV
                    </h3>
                    <p className="text-readable mb-6">
                      Drag and drop your CV file or click to browse
                    </p>
                    <motion.div
                      animate={{ scale: [1, 1.05, 1] }}
                      transition={{ repeat: Infinity, duration: 1.5 }}
                    >
                      <Button
                        onClick={nextStage}
                        className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                      >
                        Select CV File <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </motion.div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Processing Stage */}
            {stage === "processing" && (
              <motion.div
                key="processing"
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="w-full max-w-2xl"
              >
                <Card className="bg-white border-gray-200 elegant-shadow">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ repeat: Infinity, duration: 1 }}
                      >
                        <Clock className="w-6 h-6 text-blue-600" />
                      </motion.div>
                      Processing Your CV
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      <div>
                        <div className="flex justify-between mb-2">
                          <span className="text-sm font-medium text-gray-700">
                            Analyzing content...
                          </span>
                          <span className="text-sm text-gray-500">
                            {progress}%
                          </span>
                        </div>
                        <Progress value={progress} className="h-3" />
                      </div>

                      <div className="space-y-3">
                        {[
                          {
                            task: "Extracting text content",
                            done: progress > 20,
                          },
                          { task: "Analyzing keywords", done: progress > 40 },
                          {
                            task: "Checking ATS compatibility",
                            done: progress > 60,
                          },
                          {
                            task: "Generating recommendations",
                            done: progress > 80,
                          },
                        ].map((item, i) => (
                          <motion.div
                            key={i}
                            className="flex items-center gap-3"
                            animate={item.done ? { scale: [1, 1.02, 1] } : {}}
                          >
                            {item.done ? (
                              <CheckCircle className="w-5 h-5 text-green-500" />
                            ) : (
                              <div className="w-5 h-5 border-2 border-gray-300 rounded-full" />
                            )}
                            <span
                              className={`text-sm ${
                                item.done
                                  ? "text-green-700 font-medium"
                                  : "text-gray-600"
                              }`}
                            >
                              {item.task}
                            </span>
                          </motion.div>
                        ))}
                      </div>

                      {/* Show Continue button when processing is complete */}
                      {progress >= 100 && (
                        <motion.div
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="text-center pt-4"
                        >
                          <Button
                            onClick={nextStage}
                            className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                          >
                            Continue to Analysis{" "}
                            <ArrowRight className="w-4 h-4 ml-2" />
                          </Button>
                        </motion.div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Analysis Stage */}
            {stage === "analysis" && (
              <motion.div
                key="analysis"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="text-center"
              >
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="w-32 h-32 mx-auto mb-8 bg-gradient-to-r from-green-400 to-blue-500 rounded-full flex items-center justify-center shadow-2xl"
                >
                  <BarChart3 className="w-16 h-16 text-white" />
                </motion.div>
                <motion.h2
                  animate={{ y: [0, -5, 0] }}
                  transition={{ repeat: Infinity, duration: 1.5 }}
                  className="text-3xl font-bold text-gray-900 mb-4"
                >
                  Generating Analytics...
                </motion.h2>
                <p className="text-readable text-lg mb-6">
                  Creating comprehensive insights and recommendations
                </p>
                <Button
                  onClick={nextStage}
                  className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                >
                  Review Builder Suggestions{" "}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </motion.div>
            )}

            {/* Builder Stage */}
            {stage === "builder" && (
              <motion.div
                key="builder"
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="w-full max-w-3xl"
              >
                <Card className="bg-white border-gray-200 elegant-shadow">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <FileText className="w-6 h-6 text-blue-600" />
                      Builder Suggestions Ready
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {[
                        "Summary rewrite generated for ATS readability",
                        "Work experience bullets converted to impact format",
                        "Skills section reorganized by role priority",
                        "Additional sections suggested based on your target role",
                      ].map((item, index) => (
                        <motion.div
                          key={item}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.12 }}
                          className="flex items-start gap-3 rounded-xl bg-blue-50 px-4 py-3"
                        >
                          <CheckCircle className="mt-0.5 h-5 w-5 text-blue-600" />
                          <p className="text-gray-800">{item}</p>
                        </motion.div>
                      ))}
                    </div>
                    <div className="mt-6 text-center">
                      <Button
                        onClick={nextStage}
                        className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                      >
                        Continue to Full Results{" "}
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Results Stage */}
            {stage === "results" && (
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="w-full max-w-6xl"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Overall Score */}
                  <motion.div
                    initial={{ opacity: 0, x: -50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 }}
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Target className="w-5 h-5 text-blue-600" />
                          Overall Score
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="text-center">
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{
                              delay: 0.3,
                              type: "spring",
                              stiffness: 200,
                            }}
                            className="text-5xl font-bold text-blue-600 mb-2"
                          >
                            85
                          </motion.div>
                          <div className="text-lg text-gray-600 mb-4">
                            out of 100
                          </div>
                          <Progress value={85} className="h-3" />
                          <div className="mt-4">
                            <Badge className="bg-green-100 text-green-800">
                              Excellent
                            </Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>

                  {/* Skills Breakdown */}
                  <motion.div
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 }}
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle>Skills Analysis</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ResponsiveContainer width="100%" height={200}>
                          <PieChart>
                            <Pie
                              data={mockSkillsData}
                              cx="50%"
                              cy="50%"
                              outerRadius={80}
                              dataKey="value"
                              animationBegin={300}
                              animationDuration={1000}
                            >
                              {mockSkillsData.map((entry, index) => (
                                <Cell
                                  key={`cell-${index}`}
                                  fill={entry.color}
                                />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>
                  </motion.div>

                  {/* Issues Found */}
                  <motion.div
                    initial={{ opacity: 0, y: 50 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="md:col-span-2"
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <AlertTriangle className="w-5 h-5 text-yellow-600" />
                          Issues & Recommendations
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          {mockIssues.map((issue, i) => (
                            <motion.div
                              key={i}
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.5 + i * 0.1 }}
                              className="flex items-center justify-between p-4 bg-gray-50 rounded-xl"
                            >
                              <div className="flex items-center gap-3">
                                <Badge
                                  className={
                                    issue.priority === "high"
                                      ? "bg-red-100 text-red-800"
                                      : issue.priority === "medium"
                                      ? "bg-yellow-100 text-yellow-800"
                                      : "bg-blue-100 text-blue-800"
                                  }
                                >
                                  {issue.priority}
                                </Badge>
                                <span className="font-medium">
                                  {issue.issue}
                                </span>
                              </div>
                              <span className="text-sm text-gray-500">
                                {issue.count} occurrences
                              </span>
                            </motion.div>
                          ))}
                        </div>
                        <div className="mt-6 text-center">
                          <Button
                            onClick={nextStage}
                            className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                          >
                            View History <ArrowRight className="w-4 h-4 ml-2" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                </div>
              </motion.div>
            )}

            {/* History Stage */}
            {stage === "history" && (
              <motion.div
                key="history"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                className="w-full max-w-4xl"
              >
                <Card className="bg-white border-gray-200 elegant-shadow">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <Clock className="w-6 h-6 text-blue-600" />
                      CV Analysis History
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4 mb-8">
                      {sortedScoreHistory.map((analysis, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="flex items-center justify-between p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <FileText className="w-8 h-8 text-blue-600" />
                            <div>
                              <div className="font-semibold text-gray-900">
                                {analysis.fileName}
                              </div>
                              <div className="text-sm text-gray-500">
                                {analysis.date} 2024
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-bold text-blue-600">
                              {analysis.score}
                            </div>
                            <div className="text-sm text-gray-500">Score</div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                    <div className="text-center">
                      <Button
                        onClick={nextStage}
                        className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                      >
                        View Overview <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Overview Stage */}
            {stage === "overview" && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="w-full max-w-6xl"
              >
                <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4 mb-8">
                  {[
                    {
                      title: "Total Analyses",
                      value: "12",
                      icon: FileText,
                      color: "blue",
                    },
                    {
                      title: "Avg Score",
                      value: "78",
                      icon: TrendingUp,
                      color: "green",
                    },
                    {
                      title: "Issues Found",
                      value: "24",
                      icon: AlertTriangle,
                      color: "yellow",
                    },
                    {
                      title: "Recommendations",
                      value: "18",
                      icon: Award,
                      color: "purple",
                    },
                  ].map((stat, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.1 }}
                    >
                      <Card className="bg-white border-gray-200 elegant-shadow hover:elegant-shadow-lg transition-all">
                        <CardContent className="p-6 text-center">
                          <stat.icon
                            className={`w-8 h-8 mx-auto mb-3 ${
                              stat.color === "blue"
                                ? "text-blue-600"
                                : stat.color === "green"
                                ? "text-green-600"
                                : stat.color === "yellow"
                                ? "text-yellow-600"
                                : "text-purple-600"
                            }`}
                          />
                          <div className="text-3xl font-bold text-gray-900 mb-1">
                            {stat.value}
                          </div>
                          <div className="text-sm text-readable">
                            {stat.title}
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  ))}
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 50 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                >
                  <Card className="bg-white border-gray-200 elegant-shadow">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-blue-600" />
                        Score Progress Over Time
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={mockScoreTrends}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="date" />
                          <YAxis />
                          <Tooltip />
                          <Line
                            type="monotone"
                            dataKey="score"
                            stroke="#3b82f6"
                            strokeWidth={3}
                            dot={{ fill: "#3b82f6", strokeWidth: 2, r: 6 }}
                            animationDuration={2000}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                </motion.div>

                <div className="text-center mt-8">
                  <Button
                    onClick={resetDemo}
                    variant="outline"
                    className="blue-on-white hover:white-on-blue hover:text-white px-8 py-4 rounded-xl font-semibold"
                  >
                    Try Again <RotateCcw className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Feature Highlights */}
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mt-12 grid grid-cols-1 gap-6 sm:mt-20 sm:grid-cols-2 sm:gap-8 md:grid-cols-3"
        >
          {[
            {
              icon: Upload,
              title: "Easy Upload",
              description:
                "Drag and drop or select your CV file for instant analysis",
            },
            {
              icon: BarChart3,
              title: "Detailed Analytics",
              description:
                "Comprehensive analysis with scores, issues, and recommendations",
            },
            {
              icon: TrendingUp,
              title: "Track Progress",
              description:
                "Monitor your CV improvement over time with detailed history",
            },
          ].map((feature, i) => (
            <Card
              key={i}
              className="bg-white border-gray-200 elegant-shadow hover:elegant-shadow-lg transition-all duration-200 text-center"
            >
              <CardContent className="p-5 sm:p-8">
                <feature.icon className="w-10 h-10 mx-auto mb-4 text-blue-600 sm:w-12 sm:h-12" />
                <h3 className="text-xl font-semibold text-gray-900 mb-3">
                  {feature.title}
                </h3>
                <p className="text-readable">{feature.description}</p>
              </CardContent>
            </Card>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
