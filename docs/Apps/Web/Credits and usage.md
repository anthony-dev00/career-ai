# Credits and Usage

Monthly credit-based billing system that governs access to AI-powered features.

---

## How Credits Work

Every user has a **CreditWallet** that tracks their available credits. Credits are allocated monthly by their organization and auto-reset on a billing cycle.

```mermaid
flowchart LR
    A[Billing Window Opens] --> B[creditsUsed reset to 0]
    B --> C[User consumes features]
    C --> D[Credits deducted per action]
    D --> E{Credits remaining?}
    E -->|Yes| C
    E -->|No| F[Feature blocked until reset or top-up]
```

### Credit Priority

When a user consumes credits, the system deducts in this order:

1. **Monthly credits** (`creditsMonthly - creditsUsed`) -- organization-allocated monthly pool
2. **Bonus credits** (`bonusCredits`) -- promotional or admin-granted extras
3. **Top-up balance** (`topUpBalanceCents`) -- user-purchased additional credits

## CreditWallet Fields

| Field | Type | Description |
|-------|------|-------------|
| `creditsMonthly` | Integer | Total monthly allocation set by the organization |
| `creditsUsed` | Integer | Credits consumed in the current billing window |
| `bonusCredits` | Integer | Extra credits granted outside the monthly cycle |
| `topUpBalanceCents` | Integer | User-purchased balance in cents |
| `lastResetAt` | DateTime | When the current billing window started |
| `nextResetAt` | DateTime | When credits will auto-reset |

## Transaction Types

Each credit operation creates a `CreditTransaction` record for audit and display.

| Type | When Used | Effect |
|------|-----------|--------|
| `CREDIT` | Monthly reset, admin grant | Adds credits to the wallet |
| `DEBIT` | Feature consumption | Subtracts credits from the wallet |
| `ADJUST` | Admin manual correction | Adds or subtracts credits (positive or negative) |
| `REFUND` | Failed or cancelled operation | Returns previously consumed credits |
| `TOP_UP` | User purchases additional credits | Increases `topUpBalanceCents` |

## Per-Feature Costs

Credit costs vary by feature and can be either fixed or dynamic based on the complexity of the operation.

| Feature | Cost Model | Description |
|---------|-----------|-------------|
| CV Analysis | Per analysis | Cost per full CV analysis run |
| AI Interview | Per session | Cost per interview session |
| Speech Coaching | Per recording | Cost per speech analysis |
| Work Simulation | Per simulation | Cost per simulation attempt |

Costs are configured at the system level and can be adjusted by administrators. The actual credit amount consumed is recorded in each `CreditTransaction`.

## Session Governance

Session creation is governed by the same invisible preflight checks across both `INDIVIDUAL` and `POOLED` billing models.

Before a new session is created, the platform can block the request for:

- expired pooled contracts
- suspended members
- concurrent active-session limits
- per-module daily session limits
- cross-module daily total limits

These checks apply to:

- `cv_analysis`
- `speech_session`
- `ai_interview`
- `work_simulation`
- `cv_builder_suggestion` for suggestion-rate limits

System defaults:

| Feature | Default daily limit |
|-------|------|
| `cv_analysis` | 8 |
| `speech_session` | 15 |
| `ai_interview` | 8 |
| `work_simulation` | 8 |
| `cv_builder_suggestion` | 50 |
| `total` | 30 |

Concurrency is evaluated across only in-progress runtime states from the last 24 hours, not drafts or merely-created records. The current checks are CV analyses in `processing`, speech sessions with `started = true` and no `endedAt`, interviews in `active`, and work simulations whose generation job is `running`, each with a rolling 24-hour freshness cutoff to prevent stale stuck rows from blocking new sessions indefinitely.

For pooled organizations, `tokenEndDate` is treated as valid through the end of that calendar day in the org's configured timezone. Session gates and pooled debit guards use the same end-of-day calculation so users do not get cut off early when the stored value is a date-like midnight timestamp.

`cv_builder_suggestion` daily limits are enforced against suggestion attempts, not only credit threshold crossings. Fractional pooled suggestion calls now emit a `DEBIT` transaction even when the debit amount is `0`, which keeps the rate-limit counters aligned across `INDIVIDUAL` and `POOLED` billing models without inflating token usage.

When a preflight check blocks a session, the API now returns structured guidance for clients instead of only a generic code:

- `RATE_LIMITED` includes:
  - `scope`: whether the block came from the feature's own daily limit (`module`) or the cross-feature daily cap (`total`)
  - `module` and `moduleLabel`: the internal feature key and the user-facing label
  - `used` and `limit`: the observed count and the configured threshold
  - `resetsIn`: milliseconds until the next org-local midnight
- `CONCURRENCY_LIMIT` includes:
  - `activeSessionType` and `activeSessionLabel`: the feature that is currently consuming the concurrency slot
  - `activeSessionId`: the active session identifier when available
  - `activeSessionStartedAt`: ISO timestamp for the most recent active session
  - `activeSessionCount` and `limit`: the observed active-session count and the configured concurrency limit

The user-facing message is generated from those details so the UI can stay positive while still making it clear whether the block came from one module, the overall daily window, or a specific active session.

## API Endpoints

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/credits/summary` | GET | Current wallet balance, remaining credits, next reset date |
| `/api/credits/consume` | POST | Deduct credits for a feature action |
| `/api/credits/refund` | POST | Refund credits for a failed or cancelled operation |
| `/api/credits/activity` | GET | Paginated transaction history |

### Consume Request

```
POST /api/credits/consume
{
  "feature": "cv_analysis",
  "amount": 10,
  "referenceId": "analysis_abc123"
}
```

### Summary Response

```
GET /api/credits/summary
{
  "creditsMonthly": 100,
  "creditsUsed": 35,
  "creditsRemaining": 65,
  "bonusCredits": 10,
  "topUpBalanceCents": 500,
  "nextResetAt": "2026-04-01T00:00:00Z"
}
```

## Usage Page

The `/usage` page provides users with visibility into their credit consumption.

### Displayed Information

- **Credit balance bar** -- visual indicator of monthly credits remaining
- **Bonus credits** -- separate display of promotional balance
- **Top-up balance** -- purchased credits shown in currency
- **Next reset date** -- countdown to monthly refresh
- **Feature breakdown** -- credits consumed per feature (CV, Interview, Speech, etc.)
- **Transaction history** -- chronological list of all credit events with type, amount, date, and reference

## Admin Perspective

Administrators control credit allocation at the organization level.

| Action | Where | Description |
|--------|-------|-------------|
| Set monthly limit | Org settings | Configure `creditsMonthly` for all users in an organization |
| Adjust credits | User management | Grant bonus credits or make manual adjustments |
| View usage | Org dashboard | See aggregate consumption across organization members |

Monthly token limits are set per organization and apply to all members equally. See [Organizations](../Admin/Organizations.md) for org-level configuration.

## Related Documentation

- [Web App Overview](./README.md)
- [Dashboard Features](./Dashboard%20features.md) -- features that consume credits
- [Organizations](../Admin/Organizations.md) -- org-level credit configuration
