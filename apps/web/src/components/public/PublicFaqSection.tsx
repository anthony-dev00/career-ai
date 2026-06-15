"use client";

import type { ReactNode } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { PillBadge } from "@/components/public/PillBadge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import type { PublicFaqItem } from "@/components/public/sharedFaqItems";

type PublicFaqSectionClasses = {
  section?: string;
  container?: string;
  header?: string;
  title?: string;
  list?: string;
  accordion?: string;
  item?: string;
  trigger?: string;
  answer?: string;
  numberBadge?: string;
  numberText?: string;
  question?: string;
  iconWrap?: string;
  icon?: string;
};

type PublicFaqSectionProps = {
  items: readonly PublicFaqItem[];
  badge: string;
  title: ReactNode;
  badgeVariant?: "default" | "hero";
  iconVariant?: "plus" | "chevron";
  valuePrefix?: string;
  classes?: PublicFaqSectionClasses;
};

const defaultClasses: Required<PublicFaqSectionClasses> = {
  section: "bg-(--marketing-navy) py-20",
  container: "mx-auto flex max-w-360 flex-col items-center gap-10 px-6 md:px-25",
  header: "flex flex-col items-center gap-10",
  title:
    "text-center text-4xl font-bold leading-[1.12] tracking-tight text-white md:text-[56px]",
  list: "w-full max-w-225",
  accordion: "space-y-3",
  item: "border-b-0 rounded-xl border border-(--marketing-border) bg-white px-5 data-[state=open]:rounded-xl",
  trigger: "flex items-center gap-3 py-4 hover:no-underline [&>svg]:hidden",
  answer: "pb-4 pl-11 text-sm leading-5.5 text-[#475569]",
  numberBadge:
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e0e7ff]",
  numberText:
    "bg-linear-to-t from-(--marketing-blue-700) to-(--marketing-blue-900) bg-clip-text text-sm font-bold text-transparent",
  question:
    "flex-1 text-left text-sm font-semibold tracking-tight text-(--marketing-text)",
  iconWrap: "ml-auto flex shrink-0 items-center justify-center",
  icon: "faq-icon h-5 w-5 text-(--marketing-border-strong) transition-transform duration-200",
};

export function PublicFaqSection({
  items,
  badge,
  title,
  badgeVariant = "hero",
  iconVariant = "chevron",
  valuePrefix = "faq",
  classes,
}: PublicFaqSectionProps) {
  const resolved = {
    section: cn(defaultClasses.section, classes?.section),
    container: cn(defaultClasses.container, classes?.container),
    header: cn(defaultClasses.header, classes?.header),
    title: cn(defaultClasses.title, classes?.title),
    list: cn(defaultClasses.list, classes?.list),
    accordion: cn(defaultClasses.accordion, classes?.accordion),
    item: cn(defaultClasses.item, classes?.item),
    trigger: cn(
      defaultClasses.trigger,
      iconVariant === "plus" && "[&[data-state=open]_.faq-icon]:rotate-45",
      iconVariant === "chevron" && "[&[data-state=open]_.faq-icon]:rotate-180",
      classes?.trigger,
    ),
    answer: cn(defaultClasses.answer, classes?.answer),
    numberBadge: cn(defaultClasses.numberBadge, classes?.numberBadge),
    numberText: cn(defaultClasses.numberText, classes?.numberText),
    question: cn(defaultClasses.question, classes?.question),
    iconWrap: cn(defaultClasses.iconWrap, classes?.iconWrap),
    icon: cn(defaultClasses.icon, classes?.icon),
  };

  return (
    <section className={resolved.section}>
      <div className={resolved.container}>
        <div className={resolved.header}>
          <PillBadge variant={badgeVariant}>{badge}</PillBadge>
          <h2 className={resolved.title}>{title}</h2>
        </div>

        <div className={resolved.list}>
          <Accordion type="single" collapsible className={resolved.accordion}>
            {items.map((item, index) => (
              <AccordionItem
                key={item.question}
                value={`${valuePrefix}-${index}`}
                className={resolved.item}
              >
                <AccordionTrigger className={resolved.trigger}>
                  <div className={resolved.numberBadge}>
                    <span className={resolved.numberText}>{index + 1}</span>
                  </div>
                  <span className={resolved.question}>{item.question}</span>
                  <div className={resolved.iconWrap}>
                    {iconVariant === "plus" ? (
                      <Plus className={resolved.icon} />
                    ) : (
                      <ChevronDown className={resolved.icon} />
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent className={resolved.answer}>
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
