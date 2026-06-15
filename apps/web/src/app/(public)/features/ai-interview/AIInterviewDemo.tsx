"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Calendar,
  Clock,
  User,
  MessageSquare,
  Brain,
  CheckCircle,
  TrendingUp,
  Target,
  Award,
  PlayCircle,
  RotateCcw,
  ArrowRight,
  FileText,
  BarChart3,
  Video,
  Zap,
  Mic,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";

type DemoStage =
  | "intro"
  | "setup"
  | "connect"
  | "interview"
  | "evaluation"
  | "results"
  | "history"
  | "overview";

// Mock data for animations
const mockQuestions = [
  {
    id: 1,
    question: "Tell me about yourself and your background in marketing.",
    type: "behavioral",
  },
  {
    id: 2,
    question:
      "Based on your CV, I see you increased social media engagement by 150%. How did you achieve that?",
    type: "experience",
  },
  {
    id: 3,
    question: "Where do you see yourself in 5 years in your marketing career?",
    type: "behavioral",
  },
  {
    id: 4,
    question:
      "Describe a challenging project you worked on and how you overcame obstacles.",
    type: "situational",
  },
];

const mockResponses = [
  {
    questionId: 1,
    response:
      "I'm a marketing professional with 5 years of experience in digital marketing...",
  },
  {
    questionId: 2,
    response:
      "I implemented a comprehensive social media strategy focusing on audience engagement...",
  },
  {
    questionId: 3,
    response:
      "I aspire to lead a marketing team and drive strategic initiatives...",
  },
  {
    questionId: 4,
    response:
      "I faced a campaign launch with tight deadlines and budget constraints...",
  },
];

const interviewMetrics = [
  { category: "Communication", score: 85, maxScore: 100 },
  { category: "Technical Knowledge", score: 78, maxScore: 100 },
  { category: "Problem Solving", score: 88, maxScore: 100 },
  { category: "Leadership", score: 82, maxScore: 100 },
  { category: "Adaptability", score: 90, maxScore: 100 },
  { category: "Cultural Fit", score: 86, maxScore: 100 },
];

const interviewHistory = [
  { date: "Jan", score: 72, type: "Technical", duration: 45 },
  { date: "Feb", score: 78, type: "Behavioral", duration: 60 },
  { date: "Mar", score: 82, type: "Case Study", duration: 90 },
  { date: "Apr", score: 88, type: "Panel", duration: 75 },
];

const stageOrder: Exclude<DemoStage, "intro">[] = [
  "setup",
  "connect",
  "interview",
  "evaluation",
  "results",
  "history",
  "overview",
];

export default function AIInterviewDemo() {
  const [stage, setStage] = useState<DemoStage>("intro");
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [isThinking, setIsThinking] = useState(false);
  const [showResponse, setShowResponse] = useState(false);
  const sortedInterviewHistory = [...interviewHistory].reverse();

  const startDemo = () => {
    setStage("setup");
  };

  const nextStage = () => {
    switch (stage) {
      case "setup":
        setStage("connect");
        break;
      case "connect":
        setStage("interview");
        break;
      case "interview":
        if (currentQuestion < mockQuestions.length - 1) {
          setCurrentQuestion((prev) => prev + 1);
          setShowResponse(false);
        } else {
          setStage("evaluation");
        }
        break;
      case "evaluation":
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
        setCurrentQuestion(0);
        setIsThinking(false);
        setShowResponse(false);
        break;
      default:
        resetDemo();
    }
  };

  const resetDemo = () => {
    setStage("intro");
    setCurrentQuestion(0);
    setIsThinking(false);
    setShowResponse(false);
  };

  const handleAnswer = () => {
    setIsThinking(true);
    setTimeout(() => {
      setIsThinking(false);
      setShowResponse(true);
    }, 1500);
  };

  const nextQuestion = () => {
    if (currentQuestion < mockQuestions.length - 1) {
      setCurrentQuestion((prev) => prev + 1);
      setShowResponse(false);
    } else {
      setStage("evaluation");
    }
  };

  const formatTime = (minutes: number) => {
    return `${minutes}min`;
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
            AI Interview Training <span className="gold-text">Experience</span>
          </h1>
          <p className="text-lg text-readable max-w-3xl mx-auto mb-6 sm:text-xl sm:mb-8">
            Experience realistic AI-powered interviews with personalized
            questions based on your CV, instant feedback, and comprehensive
            performance analytics.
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
                    <User className="w-16 h-16 text-white" />
                  </div>
                  <div className="absolute -top-4 -right-4 w-16 h-16 bg-green-400 rounded-full flex items-center justify-center animate-bounce">
                    <Brain className="w-8 h-8 text-green-800" />
                  </div>
                </div>
                <h2 className="text-3xl font-bold text-gray-900 mb-4">
                  Ready for your AI interview?
                </h2>
                <p className="text-readable text-lg mb-6">
                  Practice with our AI interviewer for realistic interview
                  experience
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
                className="w-full max-w-2xl"
              >
                <Card className="bg-white border-gray-200 elegant-shadow">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <Calendar className="w-6 h-6 text-blue-600" />
                      Session Setup
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <motion.div
                          whileHover={{ scale: 1.02 }}
                          className="p-4 border-2 border-blue-200 rounded-xl bg-blue-50 cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <Clock className="w-8 h-8 text-blue-600" />
                            <div>
                              <div className="font-semibold text-gray-900">
                                Choose role
                              </div>
                              <div className="text-sm text-gray-500">
                                Behavioral simulation
                              </div>
                            </div>
                          </div>
                        </motion.div>
                        <motion.div
                          whileHover={{ scale: 1.02 }}
                          className="p-4 border-2 border-gray-200 rounded-xl bg-gray-50 cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <Target className="w-8 h-8 text-gray-600" />
                            <div>
                              <div className="font-semibold text-gray-900">
                                Enable supports
                              </div>
                              <div className="text-sm text-gray-500">
                                Captions, pace, and repeats
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      </div>

                      <div className="p-4 bg-blue-50 rounded-xl">
                        <div className="flex items-start gap-3">
                          <FileText className="w-6 h-6 text-blue-600 mt-1" />
                          <div>
                            <div className="font-semibold text-gray-900 mb-2">
                              CV Analysis
                            </div>
                            <p className="text-sm text-gray-600">
                              We personalize prompts based on your role and CV
                              context so each question maps to real interview
                              behavior in the app.
                            </p>
                          </div>
                        </div>
                      </div>

                      <Button
                        onClick={nextStage}
                        className="w-full white-on-blue-gradient text-white py-4 rounded-xl font-semibold shadow-lg"
                      >
                        Continue to Device Check{" "}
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
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="w-full max-w-2xl"
              >
                <Card className="bg-white border-gray-200 elegant-shadow">
                  <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-2xl">
                        <Video className="w-6 h-6 text-blue-600" />
                        Camera & Mic Check
                      </CardTitle>
                    </CardHeader>
                  <CardContent>
                    <div className="text-center space-y-8">
                      <motion.div
                        animate={{ scale: [1, 1.1, 1] }}
                        transition={{ repeat: Infinity, duration: 2 }}
                        className="relative"
                      >
                        <Avatar className="w-32 h-32 mx-auto mb-4 border-4 border-blue-200">
                          <AvatarFallback className="text-3xl font-bold bg-blue-100 text-blue-600">
                            AI
                          </AvatarFallback>
                        </Avatar>
                        <motion.div
                          animate={{ scale: [1, 1.2, 1], opacity: [1, 0.5, 1] }}
                          transition={{ repeat: Infinity, duration: 1.5 }}
                          className="absolute inset-0 border-4 border-blue-400 rounded-full"
                        />
                      </motion.div>

                      <div>
                        <h3 className="text-2xl font-bold text-gray-900 mb-4">
                          Meet Alex
                        </h3>
                        <p className="text-readable text-lg mb-6">
                          Your AI interviewer with expertise in marketing roles
                        </p>
                        <div className="space-y-3">
                          <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="flex items-center justify-center gap-2 text-sm text-gray-600"
                          >
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            Camera and microphone ready...
                          </motion.div>
                          <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 1 }}
                            className="flex items-center justify-center gap-2 text-sm text-gray-600"
                          >
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            Preparing personalized questions...
                          </motion.div>
                          <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 2 }}
                            className="flex items-center justify-center gap-2 text-sm text-gray-600"
                          >
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            Ready to begin interview!
                          </motion.div>
                        </div>
                      </div>

                      <Button
                        onClick={nextStage}
                        className="white-on-blue-gradient text-white px-8 py-4 rounded-xl font-semibold shadow-lg"
                      >
                        Begin Interview <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Interview Stage */}
            {stage === "interview" && (
              <motion.div
                key="interview"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="w-full max-w-5xl"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {/* AI Interviewer */}
                  <motion.div
                    initial={{ opacity: 0, x: -50 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="md:col-span-1"
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardContent className="p-6 text-center">
                        <motion.div
                          animate={isThinking ? { scale: [1, 1.05, 1] } : {}}
                          transition={{
                            repeat: isThinking ? Infinity : 0,
                            duration: 1,
                          }}
                        >
                          <Avatar className="w-24 h-24 mx-auto mb-4 border-4 border-blue-200">
                            <AvatarFallback className="text-2xl font-bold bg-blue-100 text-blue-600">
                              AI
                            </AvatarFallback>
                          </Avatar>
                        </motion.div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">
                          Alex
                        </h3>
                        <p className="text-sm text-gray-500">AI Interviewer</p>
                        {isThinking && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="mt-4 flex items-center justify-center gap-2 text-blue-600"
                          >
                            <motion.div
                              animate={{ rotate: 360 }}
                              transition={{ repeat: Infinity, duration: 1 }}
                            >
                              <Brain className="w-4 h-4" />
                            </motion.div>
                            <span className="text-sm">Thinking...</span>
                          </motion.div>
                        )}
                      </CardContent>
                    </Card>
                  </motion.div>

                  {/* Interview Content */}
                  <motion.div
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="md:col-span-2"
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between">
                          <span>
                            Question {currentQuestion + 1} of{" "}
                            {mockQuestions.length}
                          </span>
                          <Badge className="bg-blue-100 text-blue-800">
                            {mockQuestions[currentQuestion].type}
                          </Badge>
                        </CardTitle>
                        <Progress
                          value={
                            ((currentQuestion + 1) / mockQuestions.length) * 100
                          }
                        />
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-6">
                          <motion.div
                            key={currentQuestion}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="p-4 bg-blue-50 rounded-xl"
                          >
                            <div className="flex items-start gap-3">
                              <MessageSquare className="w-6 h-6 text-blue-600 mt-1" />
                              <div>
                                <div className="font-medium text-gray-900 mb-2">
                                  Alex asks:
                                </div>
                                <p className="text-gray-800">
                                  {mockQuestions[currentQuestion].question}
                                </p>
                              </div>
                            </div>
                          </motion.div>

                          {showResponse && (
                            <motion.div
                              initial={{ opacity: 0, y: 20 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="space-y-4"
                            >
                              <div className="p-4 bg-green-50 rounded-xl">
                                <div className="flex items-start gap-3">
                                  <User className="w-6 h-6 text-green-600 mt-1" />
                                  <div>
                                    <div className="font-medium text-gray-900 mb-2">
                                      Your response:
                                    </div>
                                    <p className="text-gray-800">
                                      {mockResponses[currentQuestion]?.response}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <div className="text-center">
                                {currentQuestion < mockQuestions.length - 1 ? (
                                  <Button
                                    onClick={nextQuestion}
                                    className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                                  >
                                    Next Question{" "}
                                    <ArrowRight className="w-4 h-4 ml-2" />
                                  </Button>
                                ) : (
                                  <Button
                                    onClick={() => setStage("evaluation")}
                                    className="white-on-blue-gradient text-white px-6 py-3 rounded-xl font-semibold"
                                  >
                                    Complete Interview{" "}
                                    <CheckCircle className="w-4 h-4 ml-2" />
                                  </Button>
                                )}
                              </div>
                            </motion.div>
                          )}

                          {!showResponse && !isThinking && (
                            <div className="text-center">
                              <Button
                                onClick={handleAnswer}
                                className="white-on-blue-gradient text-white px-8 py-3 rounded-xl font-semibold"
                              >
                                <Mic className="w-4 h-4 mr-2" />
                                Give Your Answer
                              </Button>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                </div>
              </motion.div>
            )}

            {/* Evaluation Stage */}
            {stage === "evaluation" && (
              <motion.div
                key="evaluation"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="text-center"
              >
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="w-32 h-32 mx-auto mb-8 bg-gradient-to-r from-purple-400 to-blue-500 rounded-full flex items-center justify-center shadow-2xl"
                >
                  <BarChart3 className="w-16 h-16 text-white" />
                </motion.div>
                <h2 className="text-3xl font-bold text-gray-900 mb-4">
                  Evaluating Your Performance...
                </h2>
                <p className="text-readable text-lg mb-8">
                  Our AI is analyzing your responses and generating
                  comprehensive feedback
                </p>

                <div className="space-y-4 max-w-md mx-auto">
                  {[
                    "Analyzing response quality",
                    "Evaluating communication skills",
                    "Assessing technical knowledge",
                    "Generating personalized feedback",
                  ].map((task, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.5 }}
                      className="flex items-center gap-3"
                    >
                      <CheckCircle className="w-5 h-5 text-green-500" />
                      <span className="text-gray-700">{task}</span>
                    </motion.div>
                  ))}
                </div>

                <Button
                  onClick={nextStage}
                  className="mt-8 white-on-blue-gradient text-white px-8 py-4 rounded-xl font-semibold"
                >
                  View Results <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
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
                          <Award className="w-5 h-5 text-blue-600" />
                          Interview Performance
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
                            className="text-6xl font-bold text-blue-600 mb-4"
                          >
                            88
                          </motion.div>
                          <div className="text-lg text-gray-600 mb-4">
                            Overall Score
                          </div>
                          <Progress value={88} className="h-4 mb-4" />
                          <Badge className="bg-green-100 text-green-800 text-lg px-4 py-2">
                            Excellent Performance
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>

                  {/* Skills Radar Chart */}
                  <motion.div
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 }}
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle>Skills Assessment</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ResponsiveContainer width="100%" height={250}>
                          <RadarChart data={interviewMetrics}>
                            <PolarGrid />
                            <PolarAngleAxis
                              dataKey="category"
                              className="text-xs"
                            />
                            <PolarRadiusAxis
                              angle={30}
                              domain={[0, 100]}
                              className="text-xs"
                            />
                            <Radar
                              dataKey="score"
                              stroke="#3b82f6"
                              fill="#3b82f6"
                              fillOpacity={0.3}
                              animationBegin={300}
                              animationDuration={1000}
                            />
                          </RadarChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>
                  </motion.div>

                  {/* Detailed Feedback */}
                  <motion.div
                    initial={{ opacity: 0, y: 50 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="md:col-span-2"
                  >
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Zap className="w-5 h-5 text-yellow-500" />
                          AI Feedback & Recommendations
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div>
                            <h4 className="font-semibold text-green-700 mb-3 flex items-center gap-2">
                              <CheckCircle className="w-4 h-4" />
                              Strengths
                            </h4>
                            <div className="space-y-2">
                              {[
                                "Clear and confident communication",
                                "Strong technical knowledge demonstrated",
                                "Excellent examples from past experience",
                                "Good understanding of industry trends",
                              ].map((strength, i) => (
                                <motion.div
                                  key={i}
                                  initial={{ opacity: 0, x: -10 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: 0.6 + i * 0.1 }}
                                  className="text-sm text-gray-700 flex items-start gap-2"
                                >
                                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2" />
                                  {strength}
                                </motion.div>
                              ))}
                            </div>
                          </div>

                          <div>
                            <h4 className="font-semibold text-blue-700 mb-3 flex items-center gap-2">
                              <Target className="w-4 h-4" />
                              Areas for Improvement
                            </h4>
                            <div className="space-y-2">
                              {[
                                "Consider more specific metrics in examples",
                                "Elaborate on leadership experiences",
                                "Prepare more questions about the company",
                                "Practice concise answers for behavioral questions",
                              ].map((improvement, i) => (
                                <motion.div
                                  key={i}
                                  initial={{ opacity: 0, x: -10 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: 0.8 + i * 0.1 }}
                                  className="text-sm text-gray-700 flex items-start gap-2"
                                >
                                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2" />
                                  {improvement}
                                </motion.div>
                              ))}
                            </div>
                          </div>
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
                      Interview History
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4 mb-8">
                      {sortedInterviewHistory.map((interview, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="flex items-center justify-between p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <User className="w-10 h-10 p-2 bg-blue-100 text-blue-600 rounded-full" />
                            <div>
                              <div className="font-semibold text-gray-900">
                                {interview.type} Interview
                              </div>
                              <div className="text-sm text-gray-500">
                                {interview.date} 2024 •{" "}
                                {formatTime(interview.duration)}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-bold text-blue-600">
                              {interview.score}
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
                      title: "Total Interviews",
                      value: "12",
                      icon: User,
                      color: "blue",
                    },
                    {
                      title: "Avg Score",
                      value: "82",
                      icon: TrendingUp,
                      color: "green",
                    },
                    {
                      title: "Practice Time",
                      value: "8.5h",
                      icon: Clock,
                      color: "yellow",
                    },
                    {
                      title: "Improvement",
                      value: "+28%",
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
                        Interview Performance Progress
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={interviewHistory}>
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
                            name="Interview Score"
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
              icon: Brain,
              title: "AI-Powered Questions",
              description:
                "Personalized questions based on your CV and target role",
            },
            {
              icon: MessageSquare,
              title: "Real-time Interaction",
              description:
                "Natural conversation flow with intelligent follow-up questions",
            },
            {
              icon: BarChart3,
              title: "Comprehensive Analysis",
              description:
                "Detailed feedback on communication, skills, and overall performance",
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
