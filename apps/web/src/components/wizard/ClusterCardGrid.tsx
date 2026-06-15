"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import type { CareerCluster } from "@/types/simulations/data";
import { wizardTokens } from "./tokens";

type ClusterCardGridProps = {
  clusters: readonly CareerCluster[];
  rolesByCluster: Record<CareerCluster, readonly string[]>;
  selectedCluster: CareerCluster | "";
  selectedRole: string;
  onSelectCluster: (cluster: CareerCluster) => void;
  onSelectRole: (role: string) => void;
};

export function ClusterCardGrid({
  clusters,
  rolesByCluster,
  selectedCluster,
  selectedRole,
  onSelectCluster,
  onSelectRole,
}: ClusterCardGridProps) {
  const reduceMotion = useReducedMotion();
  const roles = selectedCluster ? rolesByCluster[selectedCluster] ?? [] : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {clusters.map((cluster) => {
          const isSelected = cluster === selectedCluster;
          return (
            <motion.button
              key={cluster}
              type="button"
              onClick={() => onSelectCluster(cluster)}
              whileHover={reduceMotion ? undefined : { y: -1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
              aria-pressed={isSelected}
              className={`flex min-h-[84px] flex-col items-start justify-center gap-1 rounded-xl px-4 py-3 text-left text-[13px] font-semibold transition-colors ${wizardTokens.cardBg} ${wizardTokens.cardShadow} ${
                isSelected
                  ? `border border-[var(--color-blue-primary)] ${wizardTokens.blueRingActive} ${wizardTokens.textPrimary}`
                  : `${wizardTokens.cardBorder} ${wizardTokens.textPrimary} hover:bg-neutral-50`
              }`}
            >
              <span className={`text-[11px] font-bold uppercase tracking-[0.06em] ${wizardTokens.blueAccent}`}>
                Career Area
              </span>
              <span className="text-[14px] leading-tight">{cluster}</span>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence initial={false} mode="wait">
        {selectedCluster && roles.length > 0 && (
          <motion.div
            key={selectedCluster}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.22, ease: "easeOut" }}
            className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-2`}
          >
            <div
              className={`px-3 pb-2 pt-1 text-[11px] font-bold uppercase tracking-[0.06em] ${wizardTokens.textSecondary}`}
            >
              Choose a role
            </div>
            <ul role="radiogroup" aria-label="Target role" className="flex flex-col">
              {roles.map((role) => {
                const isSelected = role === selectedRole;
                return (
                  <li key={role}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => onSelectRole(role)}
                      className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left text-[13px] ${
                        isSelected
                          ? `bg-[var(--accent)] font-semibold ${wizardTokens.textPrimary}`
                          : `${wizardTokens.textPrimary} hover:bg-neutral-50`
                      }`}
                    >
                      <span>{role}</span>
                      {isSelected && (
                        <motion.span
                          initial={reduceMotion ? false : { scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={reduceMotion ? { duration: 0 } : { duration: 0.2 }}
                          className={wizardTokens.goldAccent}
                          aria-hidden
                        >
                          <Check className="h-4 w-4" />
                        </motion.span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
