# CV Analysis

Upload a CV as PDF, receive scored feedback across 13 dimensions, edit in a guided builder, and export a polished PDF.

---

## Request Flow

```mermaid
sequenceDiagram
    actor User
    participant Web as Web App
    participant Service as Service App
    participant R2 as Cloudflare R2
    participant Analyzers as 13 Analyzers
    participant DB as Database
    participant Print as Print App

    User->>Web: Upload PDF at /cv/new
    Web->>Service: POST /cv/sessions (PDF file)
    Service->>R2: Upload original PDF
    Service->>DB: Create CVSession record
    Service-->>Web: Return session ID

    Web->>Service: POST /cv/sessions/{id}/start
    Service->>Service: Parse PDF content
    Service->>Analyzers: Run 13 analyzers in parallel
    Analyzers-->>Service: Analysis results
    Service->>DB: Store CVAnalysisData
    Service-->>Web: Analysis complete

    User->>Web: View results at /cv/{id}/results
    Web->>DB: Read analysis data
    Web-->>User: Scores, feedback, suggestions

    User->>Web: Edit in builder at /cv/{id}/builder
    User->>Web: Export PDF
    Web->>Print: POST /api/cv/pdf
    Print-->>Web: Generated PDF
    Web-->>User: Download PDF
```

---

## User Journey

### 1. Upload

The user navigates to `/cv/new` and uploads a PDF. The web app sends the file to the Service app via `POST /api/cv/build`, which:

- Creates a new CV session
- Uploads the original PDF to Cloudflare R2
- Returns the session ID to the web app

### 2. Analyze

The web app triggers analysis via `POST /cv/sessions/{id}/start`. The Service app:

- Parses the PDF content (text extraction, structure detection)
- Runs **13 analyzers in parallel**, each examining a different aspect of the CV
- Stores all results as a `CVAnalysisData` record in the database

### 3. Review Results

The user views results at `/cv/{id}/results`. The results page displays:

- **Overall score**: 0--100 composite rating
- **Section-by-section feedback**: Each CV section scored independently
- **Suggestions**: Specific improvements with before/after examples
- **ATS compatibility**: How well the CV will perform with applicant tracking systems

### 4. Edit in Builder

The user can refine their CV in the guided builder at `/cv/{id}/builder`. The builder provides structured editing with real-time feedback based on the analysis.

### 5. Export PDF

The user exports the final CV as a PDF. The web app sends the CV data to the Print app (`POST /api/cv/pdf`), which renders it using a template with Playwright and returns the generated PDF.

---

## 13 Analyzers

The analysis pipeline runs these analyzers in parallel:

| # | Analyzer | What It Evaluates |
|---|----------|-------------------|
| 1 | Contact Information | Completeness and formatting of contact details |
| 2 | Professional Summary | Quality and impact of the summary/objective statement |
| 3 | Work Experience | Depth, relevance, and structure of experience entries |
| 4 | Education | Qualifications, certifications, and academic credentials |
| 5 | Skills | Technical and soft skills coverage and relevance |
| 6 | Writing Quality | Grammar, clarity, tone, and readability |
| 7 | ATS Compatibility | Keyword optimization, formatting for automated screening |
| 8 | Section Structure | Logical organization and section ordering |
| 9 | Career Progression | Trajectory, growth signals, and timeline coherence |
| 10 | Target Role Fit | Alignment between CV content and target position |
| 11 | Achievements | Quantified accomplishments and impact statements |
| 12 | Projects | Portfolio items, side projects, and contributions |
| 13 | Overall Coherence | Consistency of narrative and theme across all sections |

---

## Scoring

- **Overall score**: Weighted composite of all 13 analyzer scores (0--100)
- **Per-section scores**: Each analyzer produces its own 0--100 score
- **Breakdown**: Strengths (top-scoring areas), risks (lowest-scoring), and quick wins (highest-impact improvements)

---

## Credit Cost and Billing

Each CV analysis consumes credits from the user's account. The cost is deducted when the analysis starts (`POST /cv/sessions/{id}/start`). If analysis fails, credits are refunded.

---

## Key Routes

| Route | Description |
|-------|-------------|
| `/cv/new` | Upload page |
| `/cv/overview` | Analysis history and insights dashboard |
| `/cv/{id}/results` | Detailed analysis results |
| `/cv/{id}/builder` | Guided CV editor |

---

## Related Documentation

- [Web App](../Apps/Web/) -- Frontend pages and components for CV analysis
- [Service App](../Apps/Service/) -- Backend analyzers and PDF parsing
- [Print App](../Apps/Print/) -- PDF generation from CV templates
- [Features Overview](./README.md) -- All features
