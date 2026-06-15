"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Briefcase,
  Store,
  Coffee,
  Users,
  MessageSquare,
  Star,
  CheckCircle,
  TrendingUp,
  BarChart3,
  Target,
  PlayCircle,
  RotateCcw,
  ArrowRight,
  Building,
  Headphones,
  Clock,
  Award,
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
  | "select"
  | "briefing"
  | "simulation"
  | "interaction"
  | "evaluation"
  | "results"
  | "history"
  | "overview";

// Work environment scenarios
const workEnvironments = [
  {
    id: "retail",
    title: "Retail Customer Service",
    description:
      "Handle customer inquiries, complaints, and product recommendations",
    icon: Store,
    scenarios: ["Product inquiry", "Return request", "Complaint resolution"],
    difficulty: "Beginner",
    duration: "15-20 min",
    color: "bg-blue-100 text-blue-800 border-blue-200",
  },
  {
    id: "hospitality",
    title: "Restaurant & Hospitality",
    description:
      "Serve customers, handle orders, and manage dining experiences",
    icon: Coffee,
    scenarios: ["Order taking", "Special requests", "Service recovery"],
    difficulty: "Intermediate",
    duration: "20-25 min",
    color: "bg-green-100 text-green-800 border-green-200",
  },
  {
    id: "office",
    title: "Office Environment",
    description: "Professional meetings, presentations, and team collaboration",
    icon: Building,
    scenarios: ["Team meetings", "Client presentations", "Project discussions"],
    difficulty: "Advanced",
    duration: "25-30 min",
    color: "bg-purple-100 text-purple-800 border-purple-200",
  },
  {
    id: "callcenter",
    title: "Call Center Support",
    description: "Technical support, customer service, and problem resolution",
    icon: Headphones,
    scenarios: ["Technical support", "Billing inquiries", "Service activation"],
    difficulty: "Intermediate",
    duration: "20-25 min",
    color: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
];

// Mock interactions for different scenarios
const mockInteractions = {
  retail: [
    {
      type: "customer",
      message:
        "Hi, I'm looking for a gift for my daughter. She's 16 and loves fashion.",
      avatar: "C",
    },
    {
      type: "ai",
      message:
        "That's wonderful! I'd be happy to help you find the perfect gift. What's your budget range, and does she have any favorite colors or styles?",
      avatar: "You",
    },
    {
      type: "customer",
      message:
        "Around $50-100. She likes trendy, casual wear and her favorite colors are pink and black.",
      avatar: "C",
    },
    {
      type: "ai",
      message:
        "Perfect! We have some great options in that range. Let me show you our teen collection...",
      avatar: "You",
    },
  ],
  hospitality: [
    {
      type: "customer",
      message:
        "Excuse me, I ordered the salmon but I'm allergic to shellfish. Has this been prepared in the same area?",
      avatar: "C",
    },
    {
      type: "ai",
      message:
        "I completely understand your concern about allergens. Let me check with the kitchen right away to ensure your safety.",
      avatar: "You",
    },
    {
      type: "customer",
      message:
        "Thank you, I really appreciate that. Food allergies can be quite serious.",
      avatar: "C",
    },
    {
      type: "ai",
      message:
        "Absolutely, we take all allergies very seriously. I'll have the chef prepare a fresh salmon in a dedicated allergen-free area.",
      avatar: "You",
    },
  ],
  office: [
    {
      type: "customer",
      message:
        "I've reviewed the quarterly reports and I'm concerned about the declining performance in the Northeast region.",
      avatar: "M",
    },
    {
      type: "ai",
      message:
        "Thank you for bringing this up. I've been analyzing those numbers as well. I believe there are three key factors contributing to this decline.",
      avatar: "You",
    },
    {
      type: "customer",
      message:
        "I'd like to hear your analysis. What do you think are the main issues?",
      avatar: "M",
    },
    {
      type: "ai",
      message:
        "The primary factors appear to be increased competition, seasonal market changes, and some staff transitions in that region.",
      avatar: "You",
    },
  ],
  callcenter: [
    {
      type: "customer",
      message:
        "Hi, I'm having trouble connecting to the internet. My service has been down for two days now.",
      avatar: "C",
    },
    {
      type: "ai",
      message:
        "I'm sorry to hear about the connectivity issues. I'll help you resolve this right away. Can you please tell me your account number?",
      avatar: "You",
    },
    {
      type: "customer",
      message:
        "Sure, it's AC-9847562. I've already tried restarting my modem several times.",
      avatar: "C",
    },
    {
      type: "ai",
      message:
        "Thank you. I can see your account here. Let me run a diagnostic check on your line to identify the issue.",
      avatar: "You",
    },
  ],
};

const performanceMetrics = [
  { skill: "Communication", score: 88, color: "#3b82f6" },
  { skill: "Problem Solving", score: 82, color: "#10b981" },
  { skill: "Customer Service", score: 90, color: "#f59e0b" },
  { skill: "Professionalism", score: 85, color: "#8b5cf6" },
];

const simulationHistory = [
  { date: "Jan", environment: "Retail", score: 78, scenarios: 3 },
  { date: "Feb", environment: "Office", score: 82, scenarios: 4 },
  { date: "Mar", environment: "Hospitality", score: 85, scenarios: 5 },
  { date: "Apr", environment: "Call Center", score: 88, scenarios: 6 },
];

const stageOrder: Exclude<DemoStage, "intro">[] = [
  "select",
  "briefing",
  "simulation",
  "interaction",
  "evaluation",
  "results",
  "history",
  "overview",
];

export default function WorkSimulationsDemo() {
  const [stage, setStage] = useState<DemoStage>("intro");
  const [selectedEnvironment, setSelectedEnvironment] = useState<string>("");
  const [currentInteraction, setCurrentInteraction] = useState(0);
  const [showResponse, setShowResponse] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const sortedSimulationHistory = [...simulationHistory].reverse();

  function selectEnvironment(envId: string) {
    setSelectedEnvironment(envId);
    setCurrentInteraction(0);
    setShowResponse(false);
    setIsThinking(false);
    setStage("briefing");
  }

  const startDemo = () => {
    setStage("select");
  };

  const nextStage = () => {
    switch (stage) {
      case "briefing":
        setStage("simulation");
        break;
      case "simulation":
        setStage("interaction");
        break;
      case "interaction": {
        const interactionTurns =
          mockInteractions[selectedEnvironment as keyof typeof mockInteractions] ??
          [];
        const activeTurn = interactionTurns[currentInteraction];
        if (
          activeTurn?.type === "customer" &&
          showResponse &&
          currentInteraction + 2 < interactionTurns.length
        ) {
          setCurrentInteraction((prev) => prev + 2);
          setShowResponse(false);
          setIsThinking(false);
        } else if (currentInteraction < interactionTurns.length - 1) {
          setCurrentInteraction((prev) => prev + 1);
          setShowResponse(false);
          setIsThinking(false);
        } else {
          setStage("evaluation");
        }
        break;
      }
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
        resetDemo();
        break;
      default:
        resetDemo();
    }
  };

  const resetDemo = () => {
    setStage("intro");
    setSelectedEnvironment("");
    setCurrentInteraction(0);
    setShowResponse(false);
    setIsThinking(false);
  };

  const handleRespond = () => {
    setIsThinking(true);
    setTimeout(() => {
      setIsThinking(false);
      setShowResponse(true);
    }, 1500);
  };

  const getEnvironmentData = () => {
    return workEnvironments.find((env) => env.id === selectedEnvironment);
  };

  const getCurrentInteractions = () => {
    return (
      mockInteractions[selectedEnvironment as keyof typeof mockInteractions] ||
      []
    );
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
            Work Simulations <span className="gold-text">Experience</span>
          </h1>
          <p className="text-lg text-readable max-w-3xl mx-auto mb-6 sm:text-xl sm:mb-8">
            Practice real-world workplace scenarios in immersive simulations.
            Build confidence, improve professional skills, and prepare for any
            work environment.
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
                    <Briefcase className="w-16 h-16 text-white" />
                  </div>
                  <div className="absolute -top-4 -right-4 w-16 h-16 bg-green-400 rounded-full flex items-center justify-center animate-bounce">
                    <Users className="w-8 h-8 text-green-800" />
                  </div>
                </div>
                <h2 className="text-3xl font-bold text-gray-900 mb-4">
                  Ready for work simulation training?
                </h2>
                <p className="text-readable text-lg mb-6">
                  Choose from various work environments and practice real
                  scenarios
                </p>
              </motion.div>
            )}

            {/* Environment Selection Stage */}
            {stage === "select" && (
              <motion.div
                key="select"
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="w-full max-w-6xl"
              >
                <h2 className="text-3xl font-bold text-gray-900 text-center mb-8">
                  Choose Your Work Environment
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {workEnvironments.map((env, i) => (
                    <motion.div
                      key={env.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.1 }}
                      whileHover={{ scale: 1.02 }}
                      onClick={() => selectEnvironment(env.id)}
                      className="cursor-pointer"
                    >
                      <Card
                        className={`border-2 hover:shadow-xl transition-all duration-200 ${env.color} hover:border-blue-300`}
                      >
                        <CardHeader>
                          <CardTitle className="flex items-center gap-3">
                            <env.icon className="w-8 h-8 text-blue-600" />
                            <div>
                              <div className="text-xl font-bold text-gray-900">
                                {env.title}
                              </div>
                              <div className="text-sm text-gray-500">
                                {env.duration}
                              </div>
                            </div>
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <p className="text-gray-700 mb-4">
                            {env.description}
                          </p>
                          <div className="space-y-2 mb-4">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">
                                Difficulty
                              </span>
                              <Badge className="bg-blue-100 text-blue-800">
                                {env.difficulty}
                              </Badge>
                            </div>
                            <div className="text-sm text-gray-600">
                              <span className="font-medium">Scenarios:</span>
                              <ul className="mt-1">
                                {env.scenarios.map((scenario, idx) => (
                                  <li key={idx} className="ml-4">
                                    • {scenario}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                          <Button className="w-full white-on-blue-gradient text-white rounded-xl font-semibold">
                            Select Environment
                          </Button>
                        </CardContent>
                      </Card>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Briefing Stage */}
            {stage === "briefing" && (
              <motion.div
                key="briefing"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                className="w-full max-w-3xl"
              >
                {(() => {
                  const env = getEnvironmentData();
                  if (!env) return null;

                  return (
                    <Card className="bg-white border-gray-200 elegant-shadow">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-2xl">
                          <env.icon className="w-8 h-8 text-blue-600" />
                          {env.title} - Briefing
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-6">
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-3">
                              Your Role
                            </h3>
                            <p className="text-gray-700">
                              You are a {env.title.toLowerCase()} professional.
                              Your goal is to provide excellent service, solve
                              problems effectively, and maintain a positive
                              customer experience throughout the interaction.
                            </p>
                          </div>

                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-3">
                              What to Expect
                            </h3>
                            <ul className="space-y-2">
                              {env.scenarios.map((scenario, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <CheckCircle className="w-5 h-5 text-green-500 mt-0.5" />
                                  <span className="text-gray-700">
                                    {scenario}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="p-4 bg-blue-50 rounded-xl">
                            <div className="flex items-center gap-2 mb-2">
                              <Target className="w-5 h-5 text-blue-600" />
                              <span className="font-semibold text-blue-900">
                                Success Tips
                              </span>
                            </div>
                            <ul className="text-sm text-blue-800 space-y-1">
                              <li>
                                • Listen actively to understand customer needs
                              </li>
                              <li>
                                • Respond professionally and empathetically
                              </li>
                              <li>• Provide clear, helpful solutions</li>
                              <li>• Stay calm and positive throughout</li>
                            </ul>
                          </div>

                          <Button
                            onClick={nextStage}
                            className="w-full white-on-blue-gradient text-white py-4 rounded-xl font-semibold shadow-lg"
                          >
                            Begin Simulation{" "}
                            <ArrowRight className="w-4 h-4 ml-2" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })()}
              </motion.div>
            )}

            {/* Simulation Stage */}
            {stage === "simulation" && (
              <motion.div
                key="simulation"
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
                  <Users className="w-16 h-16 text-white" />
                </motion.div>
                <h2 className="text-3xl font-bold text-gray-900 mb-4">
                  Generating Role-Tailored Scenes...
                </h2>
                <p className="text-readable text-lg mb-8">
                  Preparing realistic{" "}
                  {getEnvironmentData()?.title.toLowerCase()} scenarios
                </p>

                <div className="space-y-4 max-w-md mx-auto">
                  {[
                    "Loading work environment",
                    "Generating AI scene prompts",
                    "Building scoring checkpoints",
                    "Ready to begin!",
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
                  Start Interaction <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </motion.div>
            )}

            {/* Interaction Stage */}
            {stage === "interaction" && (
              <motion.div
                key="interaction"
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="w-full max-w-5xl"
              >
                {(() => {
                  const interactions = getCurrentInteractions();
                  const current = interactions[currentInteraction];
                  const aiReply =
                    current?.type === "customer"
                      ? interactions[currentInteraction + 1]?.message ??
                        "Thanks for sharing. Let me work on the best next step."
                      : current?.message;
                  if (!current) return null;

                  return (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                      {/* Customer Avatar */}
                      <motion.div
                        initial={{ opacity: 0, x: -50 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="md:col-span-1"
                      >
                        <Card className="bg-white border-gray-200 elegant-shadow">
                          <CardContent className="p-6 text-center">
                            <Avatar className="w-24 h-24 mx-auto mb-4 border-4 border-gray-200">
                              <AvatarFallback className="text-2xl font-bold bg-gray-100 text-gray-600">
                                {current.avatar}
                              </AvatarFallback>
                            </Avatar>
                            <h3 className="text-xl font-semibold text-gray-900 mb-2">
                              {current.type === "customer"
                                ? selectedEnvironment === "office"
                                  ? "Manager"
                                  : "Customer"
                                : "You"}
                            </h3>
                            <Badge className="bg-blue-100 text-blue-800">
                              {selectedEnvironment === "office"
                                ? "Team Member"
                                : current.type === "customer"
                                ? "Customer"
                                : "Responder"}
                            </Badge>
                            {isThinking && current.type !== "ai" && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="mt-4 text-sm text-gray-500"
                              >
                                Waiting for your response...
                              </motion.div>
                            )}
                          </CardContent>
                        </Card>
                      </motion.div>

                      {/* Interaction Content */}
                      <motion.div
                        initial={{ opacity: 0, x: 50 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="md:col-span-2"
                      >
                        <Card className="bg-white border-gray-200 elegant-shadow">
                          <CardHeader>
                            <CardTitle className="flex items-center justify-between">
                              <span>
                                Interaction {currentInteraction + 1} of{" "}
                                {interactions.length}
                              </span>
                              <Badge className="bg-green-100 text-green-800">
                                {getEnvironmentData()?.title}
                              </Badge>
                            </CardTitle>
                            <Progress
                              value={
                                ((currentInteraction + 1) /
                                  interactions.length) *
                                100
                              }
                            />
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-6">
                              {/* Customer/Manager Message */}
                              {current.type !== "ai" && (
                                <motion.div
                                  key={`${currentInteraction}-customer`}
                                  initial={{ opacity: 0, y: 20 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  className="p-4 bg-blue-50 rounded-xl"
                                >
                                  <div className="flex items-start gap-3">
                                    <MessageSquare className="w-6 h-6 text-blue-600 mt-1" />
                                    <div>
                                      <div className="font-medium text-gray-900 mb-2">
                                        {current.type === "customer"
                                          ? "Customer says:"
                                          : "Manager says:"}
                                      </div>
                                      <p className="text-gray-800">
                                        {current.message}
                                      </p>
                                    </div>
                                  </div>
                                </motion.div>
                              )}

                              {/* Your Response */}
                              {(current.type === "ai" || showResponse) && (
                                <motion.div
                                  initial={{ opacity: 0, y: 20 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  className="p-4 bg-green-50 rounded-xl"
                                >
                                  <div className="flex items-start gap-3">
                                    <Users className="w-6 h-6 text-green-600 mt-1" />
                                    <div>
                                      <div className="font-medium text-gray-900 mb-2">
                                        {current.type === "ai"
                                          ? "Your response:"
                                          : "Suggested response:"}
                                      </div>
                                      <p className="text-gray-800">
                                        {aiReply}
                                      </p>
                                    </div>
                                  </div>
                                </motion.div>
                              )}

                              {/* Action Buttons */}
                              {current.type !== "ai" &&
                                !showResponse &&
                                !isThinking && (
                                  <div className="text-center">
                                    <Button
                                      onClick={handleRespond}
                                      className="white-on-blue-gradient text-white px-8 py-3 rounded-xl font-semibold"
                                    >
                                      <MessageSquare className="w-4 h-4 mr-2" />
                                      Respond
                                    </Button>
                                  </div>
                                )}

                              {(current.type === "ai" || showResponse) &&
                                !isThinking && (
                                  <div className="text-center">
                                    <Button
                                      onClick={nextStage}
                                      variant="outline"
                                      className="blue-on-white hover:white-on-blue hover:text-white px-8 py-3 rounded-xl font-semibold"
                                    >
                                      {currentInteraction < interactions.length - 1
                                        ? "Next Turn"
                                        : "Finish & Score"}
                                      <ArrowRight className="w-4 h-4 ml-2" />
                                    </Button>
                                  </div>
                                )}

                              {/* Thinking State */}
                              {isThinking && (
                                <motion.div
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  className="text-center p-4"
                                >
                                  <div className="flex items-center justify-center gap-2 text-blue-600">
                                    <motion.div
                                      animate={{ rotate: 360 }}
                                      transition={{
                                        repeat: Infinity,
                                        duration: 1,
                                      }}
                                    >
                                      <Clock className="w-5 h-5" />
                                    </motion.div>
                                    <span>Preparing your response...</span>
                                  </div>
                                </motion.div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    </div>
                  );
                })()}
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
                  Analyzing your professional skills and interaction quality
                </p>

                <div className="space-y-4 max-w-md mx-auto">
                  {[
                    "Analyzing communication style",
                    "Evaluating problem-solving approach",
                    "Assessing customer satisfaction",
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
                          <Star className="w-5 h-5 text-yellow-500" />
                          Simulation Performance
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
                            86
                          </motion.div>
                          <div className="text-lg text-gray-600 mb-4">
                            Performance Score
                          </div>
                          <Progress value={86} className="h-4 mb-4" />
                          <Badge className="bg-green-100 text-green-800 text-lg px-4 py-2">
                            Excellent Work
                          </Badge>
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
                        <CardTitle>Skills Assessment</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ResponsiveContainer width="100%" height={250}>
                          <PieChart>
                            <Pie
                              data={performanceMetrics}
                              cx="50%"
                              cy="50%"
                              outerRadius={80}
                              dataKey="score"
                              animationBegin={300}
                              animationDuration={1000}
                            >
                              {performanceMetrics.map((entry, index) => (
                                <Cell
                                  key={`cell-${index}`}
                                  fill={entry.color}
                                />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="grid grid-cols-2 gap-2 mt-4">
                          {performanceMetrics.map((item, i) => (
                            <div key={i} className="flex items-center gap-2">
                              <div
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="text-sm text-gray-600">
                                {item.skill}: {item.score}%
                              </span>
                            </div>
                          ))}
                        </div>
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
                          <Award className="w-5 h-5 text-blue-600" />
                          Performance Analysis
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div>
                            <h4 className="font-semibold text-green-700 mb-3 flex items-center gap-2">
                              <CheckCircle className="w-4 h-4" />
                              What You Did Well
                            </h4>
                            <div className="space-y-2">
                              {[
                                "Maintained professional demeanor throughout",
                                "Listened actively to understand needs",
                                "Provided clear and helpful solutions",
                                "Showed empathy and understanding",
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
                              Areas to Improve
                            </h4>
                            <div className="space-y-2">
                              {[
                                "Ask more follow-up questions to understand fully",
                                "Offer additional options when appropriate",
                                "Confirm understanding before providing solutions",
                                "Use more positive language in responses",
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
                      Simulation History
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4 mb-8">
                      {sortedSimulationHistory.map((sim, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="flex items-center justify-between p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <Briefcase className="w-10 h-10 p-2 bg-blue-100 text-blue-600 rounded-full" />
                            <div>
                              <div className="font-semibold text-gray-900">
                                {sim.environment} Simulation
                              </div>
                              <div className="text-sm text-gray-500">
                                {sim.date} 2024 • {sim.scenarios} scenarios
                                completed
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-bold text-blue-600">
                              {sim.score}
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
                      title: "Simulations",
                      value: "16",
                      icon: Briefcase,
                      color: "blue",
                    },
                    {
                      title: "Avg Score",
                      value: "83",
                      icon: TrendingUp,
                      color: "green",
                    },
                    {
                      title: "Total Time",
                      value: "5.2h",
                      icon: Clock,
                      color: "yellow",
                    },
                    {
                      title: "Improvement",
                      value: "+18%",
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
                        Performance Progress Across Environments
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={simulationHistory}>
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
                            name="Performance Score"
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
              icon: Users,
              title: "Multiple Environments",
              description:
                "Practice in retail, hospitality, office, and call center scenarios",
            },
            {
              icon: MessageSquare,
              title: "Realistic Interactions",
              description:
                "Natural conversations with AI customers and colleagues",
            },
            {
              icon: BarChart3,
              title: "Skill Development",
              description:
                "Track your progress across communication and professional skills",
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
