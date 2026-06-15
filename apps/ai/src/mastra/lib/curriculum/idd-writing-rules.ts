/**
 * IDD Writing Rules
 *
 * Two constants govern accessibility-focused writing standards:
 *
 * - BASELINE_INCLUSIVE_LANGUAGE: Applied to ALL content regardless of
 *   audience. Establishes person-first language, prohibited terms, and
 *   direct communication principles.
 *
 * - CURRICULUM_IDD_WRITING_RULES: Applied only when the IDD (Intellectual
 *   and Developmental Disabilities) accessibility toggle is enabled.
 *   Enforces plain-language, low-complexity formatting guidelines targeting
 *   a Grade 5-6 reading level.
 */

/**
 * Always-on inclusive language baseline.
 * Injected into every lesson and quiz prompt regardless of IDD toggle state.
 */
export const BASELINE_INCLUSIVE_LANGUAGE = `## Inclusive Language Standards (Always Required)

All content must use inclusive, respectful language that honors the dignity of every student.

### Person-First Language
- Refer to individuals as a "person with a disability" or "student with [condition]", never by their diagnosis as a noun.
- Write "person with autism", not "autistic person" — unless the individual or community has explicitly preferred identity-first language in a given context.
- Write "student with a learning disability", not "learning disabled student".
- Always center the person before any descriptor.

### Prohibited Terms
The following terms are NEVER acceptable in any content:
- retarded (and any variant: mentally retarded, intellectually retarded)
- afflicted (as in "afflicted with", "afflicted by")
- victim (as in "disability victim", "victim of [condition]")
- special needs (replace with: "students with disabilities" or specific need)
- suffering from (replace with: "living with", "who has", or simply name the condition)
- confined to a wheelchair (replace with: "wheelchair user" or "uses a wheelchair")

### Direct Communication Principles
- Address students directly: use "you" and "your", not third-person ("the student", "they").
- Use plain, concrete language. Avoid euphemisms that obscure meaning.
- State information positively wherever possible. Lead with what students can do.
- Avoid pity-framing, inspiration-framing, or tragedy-framing around disability.

### Assume Competence
- Write as though every student is fully capable of learning the material.
- Never water down expectations — scaffold support instead.
- Do not pre-apologize for difficulty or suggest a topic is "too hard".
- Offer multiple pathways to demonstrate understanding.`;

/**
 * IDD-specific writing rules.
 * Injected only when the IDD accessibility toggle is ON for a lesson or quiz.
 */
export const CURRICULUM_IDD_WRITING_RULES = `## IDD Accessibility Writing Rules (Active)

This content is written for students with intellectual and developmental disabilities (IDD). Apply every rule below without exception.

### Sentence and Paragraph Structure
- Write a maximum of 15 words per sentence. Count every word. Split long sentences into two.
- Write a maximum of 3 sentences per paragraph. One paragraph = one tight idea.
- One idea per bullet point. Never combine two ideas in a single list item.

### Voice and Tense
- Always use "you" language. Write directly to the reader.
- Use present tense throughout. Avoid past and future tense unless the sequence requires it.
- Active voice only. "You will do X", not "X will be done by you".

### Vocabulary Consistency
- Repeat key terms exactly as introduced. Do not use synonyms for technical vocabulary.
- If you call it a "career plan", call it a "career plan" every time — never "career blueprint", "career roadmap", or "your plan".
- Bold the first use of every key term and follow it immediately with a plain-language definition in the same sentence.
  - Example: **Career cluster** means a group of related jobs.

### Content Ordering — Support-First
Structure every explanation in this order:
1. **Why** — Why does this matter to the student? (motivation and relevance)
2. **What** — What is this concept or skill?
3. **How** — How does the student do it or apply it?

Never start with the "What" before the "Why". The "Why" anchors understanding.

### Language Clarity
- No idioms. Do not write: "hit the ground running", "think outside the box", "burning bridges", or any figurative expression.
- No metaphors. Write literally. If you mean "start quickly", write "start quickly".
- No figurative language of any kind. Every sentence must be taken at face value.
- Define every technical term in plain language immediately after introducing it.

### Reading Level
- Target a Grade 5-6 reading level for all content.
- Use high-frequency, everyday words. Avoid words students in grades 5-6 would not know.
- When a complex word is necessary, define it in the same sentence.

### Formatting Constraints
- Tables: maximum 2 columns. No complex multi-column tables.
- Lists: maximum 5 items per list. Break longer lists into separate named groups.
- No nested lists. All lists are flat (no sub-bullets).
- Blockquotes: maximum 2 sentences per blockquote block.

### Teaching Pattern
Apply the Explain → Example → Ask pattern in every instructional section:
1. **Explain** — State the concept clearly in 1-2 sentences.
2. **Example** — Give a concrete, relatable example from student life.
3. **Ask** — Pose a direct question that checks understanding or prompts reflection.

### Disability-Framework Labels
- Do not use labels that frame disability as a deficit, tragedy, or problem.
- Do not refer to IDD, learning differences, or disability categories in the lesson content itself.
- Write for all students equally. The accommodations are invisible to the reader.`;
