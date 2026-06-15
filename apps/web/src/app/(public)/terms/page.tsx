import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Terms and Conditions | MyThorneAI",
  description:
    "Terms and Conditions for using MyThorneAI services, including acceptable use, licenses, anti-resale terms, and data handling boundaries.",
};

const LAST_UPDATED = "February 16, 2026";
const CONTACT_EMAIL = "hello@mythorneai.com";

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="text-2xl font-semibold leading-tight tracking-tight text-[var(--marketing-navy-deep)] md:text-[30px]">
      {children}
    </h2>
  );
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-linear-to-b from-white via-[#fbfaf7] to-[#f3f6ff]">
      <Navbar />

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 pb-12 pt-28 md:gap-10 md:pb-16 md:pt-32">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-10">
          <p className="inline-flex items-center rounded-full border border-[#4d66c8] px-4 py-1.5 text-sm font-medium text-[#3f58be]">
            Legal
          </p>
          <h1 className="mt-5 text-balance text-4xl font-semibold leading-tight tracking-tight text-[var(--marketing-navy-deep)] md:text-[52px] md:leading-[1.12]">
            Terms and Conditions
          </h1>
          <p className="mt-3 text-sm text-[var(--marketing-border-strong)]">Last updated: {LAST_UPDATED}</p>
          <p className="mt-5 text-base leading-relaxed text-[#475569] md:text-lg">
            These Terms and Conditions (&quot;Terms&quot;) govern your access to and use of
            MyThorneAI websites, applications, modules, and related services
            (collectively, the &quot;Services&quot;). By using the Services, you agree to be
            bound by these Terms and our{" "}
            <Link href="/privacy" className="font-medium text-[#2d50bf]">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:space-y-8 md:p-10">
          <article className="space-y-3">
            <SectionHeading>1. Eligibility and Account Responsibility</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              You may use the Services only if you have legal capacity to enter into a binding
              agreement and your use complies with applicable law. You are responsible for
              maintaining the confidentiality of account credentials and for all activities that
              occur under your account.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>2. Service License</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              Subject to compliance with these Terms, we grant you a limited, non-exclusive,
              non-transferable, revocable license to access and use the Services for your
              internal learning, training, and engagement purposes.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>3. Acceptable Use and Prohibited Conduct</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              You agree not to misuse the Services. Prohibited conduct includes:
            </p>
            <ul className="list-disc space-y-2 pl-6 text-base leading-relaxed text-[#475569]">
              <li>
                Reselling, sublicensing, renting, leasing, distributing, or commercially
                exploiting the Services or access credentials without express written
                authorization.
              </li>
              <li>
                Copying, reverse engineering, decompiling, scraping, or extracting source code,
                models, prompts, or system behavior except as permitted by law.
              </li>
              <li>
                Uploading unlawful, infringing, harmful, or deceptive content, or violating
                privacy and publicity rights of others.
              </li>
              <li>
                Interfering with security, integrity, or performance of the Services or related
                infrastructure.
              </li>
              <li>
                Using outputs or data from the Services to build, train, or improve competing
                products where prohibited by contract or law.
              </li>
            </ul>
          </article>

          <article className="space-y-3">
            <SectionHeading>4. User Content and Permissions</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              You retain ownership of content you submit, including CV data, module inputs,
              voice recordings, transcripts, and profile information. You grant us and our
              processors a limited license to host, process, analyze, and display this content
              solely to provide, secure, personalize, and improve user engagement in the
              Services.
            </p>
            <p className="text-base leading-relaxed text-[#475569]">
              You represent that you have all rights and permissions necessary to submit content
              and to authorize our processing under these Terms.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>5. Data Handling Boundaries</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              We may process and store the following categories to run the Services: CV data,
              preferences, personal module inputs, voice recordings, transcripts, and
              model-derived cognitive or communication indicators, as well as profile details
              such as name, date of birth, gender, and related account data.
            </p>
            <p className="rounded-xl border border-[#c9d5ff] bg-[#f4f7ff] px-4 py-3 text-sm font-medium text-[#2441a0]">
              Personal information is used for service delivery and user engagement only. We do
              not sell or resell personal data.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>6. AI Features and Output Disclaimer</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              The Services include automated and AI-assisted outputs. You acknowledge that
              generated results may be probabilistic, may contain errors, and should be reviewed
              before relying on them for important decisions. Unless explicitly stated, outputs
              are provided for training and informational purposes and do not constitute legal,
              medical, psychological, or employment advice.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>7. Fees, Credits, and Billing</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              Paid features may be offered under subscription, usage, or credit-based models.
              Pricing, included usage, renewal terms, and refund eligibility may be described in
              your applicable order form, plan, or in-product terms. Failure to pay may result
              in suspension or limitation of access.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>8. Intellectual Property</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              The Services, including software, design, branding, content, and associated
              intellectual property rights, are owned by MyThorneAI or its licensors and are
              protected by law. Except for the limited license expressly granted, no rights are
              transferred to you.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>9. Third-Party Services</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              The Services may rely on third-party tools, integrations, and infrastructure. We
              are not responsible for third-party offerings outside our reasonable control.
              Third-party terms may apply to your use of those features.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>10. Suspension and Termination</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              We may suspend or terminate access if you violate these Terms, create security or
              legal risk, fail to pay required fees, or misuse the Services. You may stop using
              the Services at any time. Certain provisions by nature survive termination,
              including ownership, disclaimers, limitations, and indemnity clauses.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>11. Disclaimers</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              To the fullest extent permitted by law, the Services are provided &quot;as
              is&quot; and &quot;as available&quot; without warranties of any kind, express or
              implied, including merchantability, fitness for a particular purpose,
              non-infringement, availability, or uninterrupted operation.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>12. Limitation of Liability</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              To the maximum extent permitted by law, MyThorneAI and its affiliates will not be
              liable for indirect, incidental, special, consequential, or punitive damages, or
              for lost profits, revenues, data, goodwill, or business opportunities arising from
              or related to your use of the Services.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>13. Indemnification</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              You agree to defend, indemnify, and hold harmless MyThorneAI and its officers,
              employees, affiliates, and agents from claims, liabilities, damages, losses, and
              expenses (including reasonable legal fees) arising from your misuse of the
              Services, your content, or your breach of these Terms.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>14. Governing Law and Dispute Resolution</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              These Terms are governed by applicable laws in the jurisdiction set out in your
              enterprise contract or, if no contract applies, the jurisdiction where MyThorneAI
              is organized, excluding conflict-of-law principles. You agree to resolve disputes
              through the competent courts in that jurisdiction unless mandatory law requires
              otherwise.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>15. Changes to These Terms</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              We may update these Terms from time to time. Material changes will be posted with
              a revised &quot;Last updated&quot; date. Continued use of the Services after the
              effective date of updated Terms constitutes acceptance of those updates.
            </p>
          </article>

          <article className="space-y-3">
            <SectionHeading>16. Contact</SectionHeading>
            <p className="text-base leading-relaxed text-[#475569]">
              For questions about these Terms, email{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-[#2d50bf]">
                {CONTACT_EMAIL}
              </a>{" "}
              or visit the{" "}
              <Link href="/contact" className="font-medium text-[#2d50bf]">
                Contact
              </Link>{" "}
              page.
            </p>
          </article>
        </section>
      </main>

    </div>
  );
}
