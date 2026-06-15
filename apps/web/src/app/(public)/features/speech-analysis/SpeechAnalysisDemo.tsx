"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Mic,
  Square,
  FileText,
  BarChart3,
  TrendingUp,
  Clock,
  Volume2,
  Brain,
  CheckCircle,
  PlayCircle,
  RotateCcw,
  ArrowRight,
  AudioWaveform,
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
  | "setup"
  | "connect"
  | "recording"
  | "transcript"
  | "processing"
  | "results"
  | "history"
  | "overview";

// Mock data for animations
const mockTranscript = [
  {
    id: 1,
    text: "Hello, my name is Sarah Johnson and I'm excited to tell you about my experience in marketing.",
    timestamp: 0,
    confidence: 0.95,
  },
  {
    id: 2,
    text: "I have over five years of experience working with digital marketing campaigns.",
    timestamp: 3,
    confidence: 0.92,
  },
  {
    id: 3,
    text: "My strongest skills include social media management, content creation, and data analysis.",
    timestamp: 8,
    confidence: 0.89,
  },
  {
    id: 4,
    text: "In my previous role, I increased our social media engagement by 150% in just six months.",
    timestamp: 14,
    confidence: 0.96,
  },
];

const mockSpeechMetrics = [
  { metric: "Speaking Rate", value: 145, target: 150, unit: "wpm" },
  { metric: "Pause Frequency", value: 85, target: 80, unit: "%" },
  { metric: "Filler Words", value: 12, target: 8, unit: "per min" },
  { metric: "Clarity Score", value: 88, target: 85, unit: "%" },
];

const mockSpeechHistory = [
  { date: "Jan", score: 72, duration: 180, fillerWords: 15 },
  { date: "Feb", score: 78, duration: 240, fillerWords: 12 },
  { date: "Mar", score: 82, duration: 300, fillerWords: 8 },
  { date: "Apr", score: 88, duration: 360, fillerWords: 6 },
];

const emotionData = [
  { name: "Confidence", value: 85, color: "#3b82f6" },
  { name: "Enthusiasm", value: 78, color: "#f59e0b" },
  { name: "Clarity", value: 92, color: "#10b981" },
  { name: "Pace", value: 88, color: "#8b5cf6" },
];

const stageOrder: Exclude<DemoStage, "intro">[] = [
  "setup",
  "connect",
  "recording",
  "transcript",
  "processing",
  "results",
  "history",
  "overview",
];

export default function SpeechAnalysisDemo() {
  const [stage, setStage] = useState<DemoStage>("intro");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [transcriptIndex, setTranscriptIndex] = useState(0);
  const [waveformHeight, setWaveformHeight] = useState(20);
  const sortedSpeechHistory = [...mockSpeechHistory].reverse();

  const startDemo = () => {
    setStage("setup");
  };

  const nextStage = () => {
    switch (stage) {
      case "setup":
        setStage("connect");
        break;
      case "connect":
        setStage("recording");
        setIsRecording(true);
        setRecordingTime(0);
        setTranscriptIndex(0);
        break;
      case "recording":
        setIsRecording(false);
        setTranscriptIndex(mockTranscript.length);
        setStage("transcript");
        break;
      case "transcript":
        setStage("processing");
        break;
      case "processing":
        setStage("results");
        break;
      case "results":
        setStage("history");
        break;
      case "history":
        setStage("overview");
        break;
      case "overview":
        resetDemo();
        break;
      default:
        resetDemo();
    }
  };

  const resetDemo = () => {
    setStage("intro");
    setIsRecording(false);
    setRecordingTime(0);
    setTranscriptIndex(0);
  };

  // Simulate recording timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  // Simulate transcript appearing
  useEffect(() => {
    let timeout: NodeJS.Timeout;
    if (stage === "recording" && transcriptIndex < mockTranscript.length) {
      const currentItem = mockTranscript[transcriptIndex];
      timeout = setTimeout(() => {
        setTranscriptIndex((prev) => prev + 1);
      }, (currentItem.timestamp + 2) * 1000);
    }
    return () => clearTimeout(timeout);
  }, [stage, transcriptIndex]);

  // Simulate waveform animation
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRecording) {
      interval = setInterval(() => {
        setWaveformHeight(Math.random() * 40 + 10);
      }, 200);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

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
            Speech Analysis <span className="gold-text">Experience</span>
          </h1>
          <p className="text-lg text-readable max-w-3xl mx-auto mb-6 sm:text-xl sm:mb-8">
            Discover how our AI-powered speech analysis provides real-time
            transcripts, detailed communication insights, and personalized
            improvement suggestions.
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
                    <Mic className="w-16 h-16 text-white" />
                  </div>
                  <div className="absolute -top-4 -right-4 w-16 h-16 bg-green-400 rounded-full flex items-center justify-center animate-bounce">
                    <Volume2 className="w-8 h-8 text-green-800" />
                  </div>
                </div>
                <h2 className="text-3xl font-bold text-gray-900 mb-4">
                  Ready to analyze your speech?
                </h2>
                <p className="text-readable text-lg mb-6">
                  Experience real-time speech analysis with live transcription
                </p>
              </motion.div>
            )}

            {/* Setup Stage */}
            {stage === "setup" && (
              <motion.div
                key="setup"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                className="w-full max-w-3xl"
              >
                <Card className="bg-white border-gray-200 elegant-shadow">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <CheckCircle className="w-6 h-6 text-blue-600" />
                      Session Setup Checklist
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {[
                        "Enable camera preview",
                        "Test microphone input",
                        "Select role and practice goal",
                        "Start live speech coaching session",
                      ].map((item, index) => (
                        <motion.div
                          key={item}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.12 }}
                          className="flex items-center gap-3 rounded-xl bg-blue-50 px-4 py-3"
                        >
                          <CheckCircle className="h-5 w-5 text-blue-600" />
                          <span className="text-gray-800">{item}</span>
                        </motion.div>
                      ))}
                    </div>
                    <div className="mt-6 text-center">
                      <Button
                        onClick={nextStage}
                        className="white-on-blue-gradient text-white px-8 py-4 rounded-xl font-semibold shadow-lg"
                      >
                        Continue to Mic Connect{" "}
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Connect Stage */}
            {stage === "connect" && (
              <motion.div
                key="connect"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                className="w-full max-w-2xl"
              >
                <Card className="bg-white border-gray-200 elegant-shadow">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <Volume2 className="w-6 h-6 text-blue-600" />
                      Connect Microphone
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center space-y-6">
                      <motion.div
                        animate={{ scale: [1, 1.1, 1] }}
                        transition={{ repeat: Infinity, duration: 2 }}
                      >
                        <Mic className="w-24 h-24 text-blue-600 mx-auto" />
                      </motion.div>
                      <p className="text-readable text-lg">
                        We&rsquo;ll connect to your microphone to start recording
                      </p>
                      <Button
                        onClick={nextStage}
                        className="white-on-blue-gradient text-white px-8 py-4 rounded-xl font-semibold shadow-lg"
                      >
                        Connect & Start Recording{" "}
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Recording Stage */}
            {stage === "recording" && (
              <motion.div
                key="recording"
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="w-full max-w-4xl"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Recording Interface */}
                  <Card className="bg-white border-gray-200 elegant-shadow">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <div className="w-4 h-4 bg-red-500 rounded-full animate-pulse" />
                        Recording Session
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-center space-y-6">
                        <div className="text-6xl font-bold text-blue-600">
                          {formatTime(recordingTime)}
                        </div>

                        {/* Waveform Visualization */}
                        <div className="flex justify-center items-center gap-1 h-20">
                          {[...Array(20)].map((_, index) => (
                            <motion.div
                              key={index}
                              className="w-2 bg-blue-500 rounded-full"
                              animate={{
                                height: Math.random() * waveformHeight + 5,
                                opacity: [0.3, 1, 0.3],
                              }}
                              transition={{
                                duration: 0.5,
                                repeat: Infinity,
                                delay: index * 0.1,
                              }}
                            />
                          ))}
                        </div>

                        <Button
                          onClick={nextStage}
                          variant="outline"
                          className="red-on-white hover:white-on-red hover:text-white px-6 py-3 rounded-xl font-semibold"
                        >
                          <Square className="w-4 h-4 mr-2" />
                          Stop Recording
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Live Transcript */}
                  <Card className="bg-white border-gray-200 elegant-shadow">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-green-600" />
                        Live Transcript
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4 h-64 overflow-y-auto">
                        {mockTranscript
                          .slice(0, transcriptIndex)
                          .map((item) => (
                            <motion.div
                              key={item.id}
                              initial={{ opacity: 0, y: 20 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="p-3 bg-gray-50 rounded-lg"
                            >
                              <div className="flex justify-between items-start mb-2">
                                <span className="text-sm text-blue-600 font-medium">
                                  {formatTime(item.timestamp)}
                                </span>
                                <Badge className="bg-green-100 text-green-800">
                                  {Math.round(item.confidence * 100)}%
                                </Badge>
                              </div>
                              <p className="text-gray-900">{item.text}</p>
                            </motion.div>
                          ))}
                        {transcriptIndex < mockTranscript.length && (
                          <motion.div
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ repeat: Infinity, duration: 1 }}
                            className="p-3 bg-blue-50 rounded-lg border-2 border-dashed border-blue-300"
                          >
                            <span className="text-blue-600">Listening...</span>
                          </motion.div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </motion.div>
            )}

            {/* Transcript Stage */}
            {stage === "transcript" && (
              <motion.div
                key="transcript"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="text-center"
              >
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="w-32 h-32 mx-auto mb-8 bg-gradient-to-r from-blue-400 to-green-500 rounded-full flex items-center justify-center shadow-2xl"
                >
                  <FileText className="w-16 h-16 text-white" />
                </motion.div>
                <h2 className="text-3xl font-bold text-gray-900 mb-4">
                  Processing Transcript...
                </h2>
                <p className="text-readable text-lg">
                  Finalizing your transcript before scoring
                </p>
                <div className="mt-6">
                  <Button
                    onClick={nextStage}
                    className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                  >
                    Continue to Analysis{" "}
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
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
                        <Brain className="w-6 h-6 text-blue-600" />
                      </motion.div>
                      Analyzing Speech Pattern
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      {[
                        { task: "Analyzing speaking rate", progress: 100 },
                        { task: "Detecting filler words", progress: 85 },
                        { task: "Measuring clarity", progress: 70 },
                        { task: "Evaluating tone patterns", progress: 45 },
                        { task: "Generating recommendations", progress: 20 },
                      ].map((item, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.2 }}
                        >
                          <div className="flex justify-between mb-2">
                            <span className="text-sm font-medium text-gray-700">
                              {item.task}
                            </span>
                            <span className="text-sm text-gray-500">
                              {item.progress}%
                            </span>
                          </div>
                          <Progress value={item.progress} className="h-2" />
                        </motion.div>
                      ))}
                    </div>
                    <div className="mt-8 text-center">
                      <Button
                        onClick={nextStage}
                        className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                      >
                        View Results <ArrowRight className="w-4 h-4 ml-2" />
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
                  {/* Speech Metrics */}
                  <Card className="bg-white border-gray-200 elegant-shadow">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-blue-600" />
                        Speech Metrics
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {mockSpeechMetrics.map((metric, i) => (
                          <motion.div
                            key={i}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.1 }}
                            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                          >
                            <div>
                              <div className="font-medium text-gray-900">
                                {metric.metric}
                              </div>
                              <div className="text-sm text-gray-500">
                                Target: {metric.target} {metric.unit}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-2xl font-bold text-blue-600">
                                {metric.value}
                              </div>
                              <div className="text-sm text-gray-500">
                                {metric.unit}
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Communication Analysis */}
                  <Card className="bg-white border-gray-200 elegant-shadow">
                    <CardHeader>
                      <CardTitle>Communication Analysis</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={250}>
                        <PieChart>
                          <Pie
                            data={emotionData}
                            cx="50%"
                            cy="50%"
                            outerRadius={80}
                            dataKey="value"
                            animationBegin={300}
                            animationDuration={1000}
                          >
                            {emotionData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="grid grid-cols-2 gap-2 mt-4">
                        {emotionData.map((item, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="text-sm text-gray-600">
                              {item.name}: {item.value}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Recommendations */}
                  <motion.div
                    initial={{ opacity: 0, y: 50 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="md:col-span-2"
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle>AI Recommendations</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          {[
                            "Reduce filler words like &lsquo;um&rsquo; and &lsquo;uh&rsquo; by pausing instead",
                            "Maintain consistent speaking pace throughout your presentation",
                            "Increase voice variation to keep listeners engaged",
                            "Practice emphasis on key points for better impact",
                          ].map((rec, i) => (
                            <motion.div
                              key={i}
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.5 + i * 0.1 }}
                              className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg"
                            >
                              <div className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-sm font-bold">
                                {i + 1}
                              </div>
                              <p className="text-gray-900">{rec}</p>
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
                      Speech Analysis History
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4 mb-8">
                      {sortedSpeechHistory.map((session, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="flex items-center justify-between p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <AudioWaveform className="w-8 h-8 text-blue-600" />
                            <div>
                              <div className="font-semibold text-gray-900">
                                Session #{sortedSpeechHistory.length - i}
                              </div>
                              <div className="text-sm text-gray-500">
                                {session.date} 2024 •{" "}
                                {formatTime(session.duration)}
                              </div>
                            </div>
                          </div>
                          <div className="text-right flex gap-4">
                            <div>
                              <div className="text-lg font-bold text-blue-600">
                                {session.score}
                              </div>
                              <div className="text-xs text-gray-500">Score</div>
                            </div>
                            <div>
                              <div className="text-lg font-bold text-green-600">
                                {session.fillerWords}
                              </div>
                              <div className="text-xs text-gray-500">
                                Fillers/min
                              </div>
                            </div>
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
                      title: "Total Sessions",
                      value: "8",
                      icon: Mic,
                      color: "blue",
                    },
                    {
                      title: "Avg Score",
                      value: "82",
                      icon: TrendingUp,
                      color: "green",
                    },
                    {
                      title: "Speaking Time",
                      value: "24m",
                      icon: Clock,
                      color: "yellow",
                    },
                    {
                      title: "Improvement",
                      value: "+22%",
                      icon: BarChart3,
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
                        Speech Improvement Progress
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={mockSpeechHistory}>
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
                            name="Overall Score"
                          />
                          <Line
                            type="monotone"
                            dataKey="fillerWords"
                            stroke="#ef4444"
                            strokeWidth={2}
                            dot={{ fill: "#ef4444", strokeWidth: 2, r: 4 }}
                            animationDuration={2500}
                            name="Filler Words/min"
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
              icon: Mic,
              title: "Real-time Recording",
              description:
                "Live audio capture with immediate transcript generation",
            },
            {
              icon: Brain,
              title: "AI Analysis",
              description:
                "Advanced speech pattern analysis with personalized insights",
            },
            {
              icon: TrendingUp,
              title: "Progress Tracking",
              description: "Monitor your communication improvement over time",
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
