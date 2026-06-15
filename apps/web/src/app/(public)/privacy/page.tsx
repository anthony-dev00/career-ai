import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { PillBadge } from "@/components/public/PillBadge";

export const metadata: Metadata = {
  title: "Privacy Policy | MyThorneAI",
  description:
    "Privacy Policy for MyThorneAI, including student data handling, Texas privacy rights, retention, and security practices.",
};

const LAST_UPDATED = "April 14, 2026";
const CONTACT_EMAIL = "info@thorneconsultingco.com";
const CONTACT_PHONE = "832-559-2304";
const CONTACT_ADDRESS = "13111 Westheimer Rd. Suite 124, Houston, TX 77077";

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="text-2xl font-semibold leading-tight tracking-tight text-(--marketing-navy-deep) md:text-3xl">
      {children}
    </h2>
  );
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen">
      <Navbar />

      {/* Page Hero — matches landing page dark navy pattern */}
      <section className="relative -mt-24 overflow-hidden bg-[#0F172A] pt-24">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(51,93,211,0.28) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto flex max-w-5xl flex-col items-start gap-4 px-6 pb-16 pt-20 md:pb-20 md:pt-24">
          <PillBadge variant="hero">Legal</PillBadge>
          <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight text-white md:text-5xl md:leading-[1.1]">
            Privacy Policy
          </h1>
          <p className="text-sm text-white/50">Last updated: {LAST_UPDATED}</p>
          <p className="mt-1 max-w-2xl text-base leading-relaxed text-[#e5e7eb] md:text-lg">
            This Privacy Policy explains how MyThorneAI collects, uses, stores,
            shares, and protects personal information when you use our website,
            applications, dashboards, and related services (collectively, the
            &quot;Services&quot;). It is written for a Texas-based business and is
            designed to reflect how we handle student, educator, and program data
            in an education-focused platform.
          </p>
        </div>
      </section>

      {/* Content */}
      <main className="bg-(--marketing-surface)">
        <div className="mx-auto w-full max-w-5xl px-6 py-12 md:py-16">
          <section className="space-y-8 rounded-2xl border border-(--marketing-border) bg-white p-6 shadow-sm md:space-y-10 md:p-10">
            <article className="space-y-3">
              <SectionHeading>1. Scope and Account Roles</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                This Policy applies to information processed through our public
                website, contact and demo forms, authentication flows, dashboards,
                and product modules, including CV analysis, interview practice,
                speech coaching, work simulations, and
                curriculum-linked experiences.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                If you use the Services through a school, district, employer,
                nonprofit, or other organization, that organization may control
                parts of the data you submit or that we process on its behalf. In
                those cases, we act under our agreement with that organization and
                its instructions, and certain access, correction, export, or
                deletion requests may need to be directed to the organization
                first.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>2. Information We Collect</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We collect personal information in a few different ways: from you
                directly, from the organization that gives you access, from your
                use of the Services, and from technical systems needed to keep the
                platform secure and functional.
              </p>
              <ul className="list-disc space-y-2 pl-6 text-base leading-relaxed text-(--marketing-text-muted)">
                <li>
                  Account and roster data, such as your name, email address, user
                  ID, organization or school affiliation, class or program
                  assignment, and sign-in credentials.
                </li>
                <li>
                  Profile information you choose to provide, such as grade level,
                  transition goals, education details, interests,
                  accommodation-related preferences, or other optional profile
                  fields.
                </li>
                <li>
                  User-submitted content, such as resumes, CVs, uploads, answers,
                  notes, reflections, goals, prompts, selections, coursework, and
                  educator feedback.
                </li>
                <li>
                  Audio and communication data, including recordings, speech
                  samples, transcripts, and related communication-coaching
                  outputs.
                </li>
                <li>
                  Performance and progress data, including completion records,
                  scores, rubric outputs, recommendations, readiness indicators,
                  and similar module results generated inside the Services.
                </li>
                <li>
                  Technical and usage data, such as IP address, browser type,
                  device information, session timestamps, error logs, security
                  events, and feature usage telemetry.
                </li>
                <li>
                  Cookies and similar technologies used for sign-in, session
                  continuity, preference storage, security, and product analytics.
                </li>
              </ul>
            </article>

            <article className="space-y-3">
              <SectionHeading>3. How We Use Personal Information</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We use personal information only for legitimate business,
                educational, and platform operations purposes, including to:
              </p>
              <ul className="list-disc space-y-2 pl-6 text-base leading-relaxed text-(--marketing-text-muted)">
                <li>Create, authenticate, maintain, and support accounts.</li>
                <li>
                  Deliver the Services you request, including speech analysis,
                  transcript generation, scoring, simulations, recommendations,
                  and educator or administrator reporting.
                </li>
                <li>
                  Personalize experiences, track progress, and provide feedback
                  tied to learning, transition, or workforce-readiness goals.
                </li>
                <li>
                  Maintain reliability, debug issues, prevent misuse,
                  investigate fraud, and protect the safety and security of the
                  Services.
                </li>
                <li>
                  Communicate with you about support, product operations, policy
                  updates, and service-related notices.
                </li>
                <li>
                  Comply with legal obligations, enforce agreements, and protect
                  our rights, users, and property.
                </li>
              </ul>
            </article>

            <article className="space-y-3">
              <SectionHeading>4. What We Do Not Do</SectionHeading>
              <p className="rounded-xl border border-(--marketing-blue-200) bg-(--marketing-blue-50) px-4 py-3 text-sm font-medium text-(--marketing-navy)">
                We do not sell personal information. We do not use student data
                for targeted advertising. We do not build student marketing
                profiles. We do not claim ownership of student submissions or
                student records beyond the limited rights needed to operate the
                Services.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                If we use de-identified or aggregated information to improve our
                product, reporting, or operations, we do so in a manner designed
                to avoid reasonably identifying an individual.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>5. How We Share Information</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We share information only as needed to operate the Services,
                support the organization that uses them, or comply with law.
              </p>
              <ul className="list-disc space-y-2 pl-6 text-base leading-relaxed text-(--marketing-text-muted)">
                <li>
                  Service providers and subprocessors that help us with hosting,
                  infrastructure, storage, analytics, communications, customer
                  support, and security.
                </li>
                <li>
                  AI, transcription, or communication vendors only to the extent
                  needed to deliver features you or your organization request.
                </li>
                <li>
                  Your school, district, employer, or program administrator when
                  your account is organization-managed or when reporting is part
                  of the Services they purchased.
                </li>
                <li>
                  Government authorities, courts, regulators, or other parties
                  when we believe disclosure is required by law or reasonably
                  necessary to protect rights, safety, or the integrity of the
                  Services.
                </li>
                <li>
                  A successor entity in a merger, financing, acquisition, or
                  asset sale, subject to confidentiality and continued
                  data-protection obligations.
                </li>
              </ul>
            </article>

            <article className="space-y-3">
              <SectionHeading>6. Cookies, Logs, and Similar Technologies</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We use cookies and comparable technologies to keep users signed
                in, remember preferences, measure feature usage, maintain
                security controls, and understand performance. We also maintain
                application and system logs to detect unauthorized access,
                investigate incidents, and keep the Services available and
                stable.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                You can adjust some cookie controls through your browser
                settings, though disabling certain cookies may limit sign-in or
                product functionality.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>7. Student Data, FERPA, and COPPA</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                When we process data on behalf of a school or educational
                program, we do so for school-authorized educational and
                service-delivery purposes only. We remain responsible for our
                own compliance with applicable law, including COPPA, and we
                support school partners in meeting their obligations under FERPA
                and other applicable requirements.
              </p>
              <ul className="list-disc space-y-2 pl-6 text-base leading-relaxed text-(--marketing-text-muted)">
                <li>
                  For school-managed accounts, schools or programs may be the
                  primary contact for requests involving student records,
                  corrections, exports, or deletion.
                </li>
                <li>
                  We do not knowingly collect personal information directly from
                  a child under 13 outside an authorized school, program, parent,
                  or guardian context.
                </li>
                <li>
                  If a parent or guardian believes a child provided information
                  outside an authorized context, they may contact us and we will
                  work to investigate and address the request.
                </li>
              </ul>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                ThorneAI is responsible for its own compliance with the
                Children&apos;s Online Privacy Protection Act (COPPA). When we
                operate under a school or program agreement, we work with those
                partners in a manner consistent with the Family Educational
                Rights and Privacy Act (FERPA), though each party remains
                responsible for its own legal obligations under applicable law.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>8. Retention, Deletion, and De-Identification</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We retain personal information only for as long as reasonably
                necessary to provide the Services, maintain customer accounts,
                preserve progress and reporting history, comply with legal
                obligations, resolve disputes, and enforce agreements. Retention
                periods may vary by product, customer contract, and data type.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                When data is no longer needed, we delete it, anonymize it, or
                de-identify it using commercially reasonable processes.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>9. Security and Data Location</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We maintain administrative, technical, and physical safeguards
                designed to protect personal information against unauthorized
                access, loss, misuse, disclosure, or alteration. No security
                measure is perfect, and we cannot guarantee absolute security.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We primarily use service providers and infrastructure located in
                the United States, and personal information may be processed in
                the United States or in other jurisdictions where our providers
                operate, subject to appropriate safeguards.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>10. Texas Privacy Rights</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                If you are a Texas resident, applicable Texas law may give you
                certain rights regarding your personal data. Depending on the
                context and any statutory exemptions that apply, these rights may
                include the right to confirm whether we process your personal
                data, access it, correct inaccuracies, delete data, obtain a
                portable copy, or opt out of the sale of personal data, targeted
                advertising, or certain profiling activities.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We do not sell personal data and we do not use student data for
                targeted advertising. To submit a privacy request, email{" "}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="font-medium text-(--marketing-blue-700) underline-offset-2 hover:underline"
                >
                  {CONTACT_EMAIL}
                </a>{" "}
                with enough information for us to verify your request. If your
                account is managed by a school, district, employer, or other
                organization, we may direct you to that organization first when
                it controls the underlying data.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                If we deny a request that is subject to appeal under applicable
                law, you may reply to our decision and ask us to review it again.
                If an appeal is denied, you may have the right to complain to the
                Texas Attorney General.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>11. Changes to This Policy</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                We may update this Policy from time to time to reflect product,
                legal, or operational changes. When we do, we will post the
                updated version on this page and revise the &quot;Last
                updated&quot; date above. Material changes will take effect
                according to the notice provided with the update.
              </p>
            </article>

            <article className="space-y-3">
              <SectionHeading>12. Contact</SectionHeading>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                For privacy questions or requests, contact us by email at{" "}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="font-medium text-(--marketing-blue-700) underline-offset-2 hover:underline"
                >
                  {CONTACT_EMAIL}
                </a>{" "}
                or through our{" "}
                <Link
                  href="/contact"
                  className="font-medium text-(--marketing-blue-700) underline-offset-2 hover:underline"
                >
                  Contact
                </Link>{" "}
                page.
              </p>
              <p className="text-base leading-relaxed text-(--marketing-text-muted)">
                You may also write to us at {CONTACT_ADDRESS} or call{" "}
                {CONTACT_PHONE}.
              </p>
            </article>
          </section>
        </div>
      </main>
    </div>
  );
}
