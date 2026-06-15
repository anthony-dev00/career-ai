# Organizations

Managing organizations (tenants) and their users within ThorneAI.

---

## What Organizations Represent

Organizations are the top-level tenant boundary in ThorneAI. Each organization has its own pool of users, credit allocation, and simulation visibility settings. Users belong to exactly one organization.

## Creating an Organization

Navigate to `/admin/organizations/new` and fill in the organization details.

| Field | Description |
|-------|-------------|
| Name | Display name for the organization |
| Slug | URL-safe identifier (auto-generated from name, editable) |
| Monthly Token Limit | Number of credits allocated to each user per billing cycle |

```mermaid
flowchart LR
    A[/admin/organizations/new] --> B[Fill org details]
    B --> C[Submit]
    C --> D[Org created]
    D --> E[Redirect to /admin/organizations/id]
```

## Organization Settings

Manage an existing organization at `/admin/organizations/[id]`.

| Setting | Description |
|---------|-------------|
| Name | Organization display name |
| Slug | URL identifier |
| Monthly Token Limits | Credits allocated per user per billing window |
| Billing Dates | When the credit window resets (lastResetAt, nextResetAt) |

Changes to monthly token limits take effect on the next billing window reset.

## Organization Page Data Flow

The organization detail experience is query-driven rather than relying on one-off server props:

- The server preloads the organization detail payload for `/admin/organizations/[id]`.
- That payload is hydrated into the shared admin TanStack Query cache under the organization detail key.
- The client restores any persisted admin query snapshot from IndexedDB when available.
- Active admin queries are still invalidated after restore, so the page refetches from `/api/admin/organizations/[id]` and related admin API routes in the background.

This keeps org detail, rate-limit settings, pool tabs, and invite panels fast on revisit while still converging to fresh server state.

## Cache Coherency Rules

Admin mutations invalidate the shared admin query namespace for the affected organization instead of relying only on `router.refresh()`. In practice:

- organization edits invalidate organization list, dashboard, detail, and pool-related queries
- pool operations invalidate pool summary, transactions, analytics, alerts, and member usage queries
- member settings invalidate member-usage and organization member queries

The result is that persisted IndexedDB data is treated as a fast restore layer, not a source of truth.

## Adding Users

### Sending an Invite

Navigate to `/admin/organizations/[id]/user/new` to invite a user.

| Field | Description |
|-------|-------------|
| Email | The email address to send the invite to |

### Invite Flow

```mermaid
sequenceDiagram
    participant Admin
    participant Portal as /admin/organizations/[id]/user/new
    participant API as POST /api/auth/invite
    participant Resend as Resend (Email Service)
    participant User
    participant Signup as /auth/signup

    Admin->>Portal: Enter email address
    Portal->>API: Create invite { email, orgId }
    API->>API: Generate single-use invite token
    API->>Resend: Send invite email
    Resend->>User: Email with tokenized signup link
    User->>Signup: Click link, set name + password
    Signup->>API: Create account with invite token
    API->>API: Create user, associate with org
    API-->>Signup: Account created
    Signup-->>User: Redirect to /auth/signin
```

Key details:
- Invite tokens are single-use and link the user to the specified organization.
- The email is sent via Resend (transactional email service).
- Users set their own name and password during signup.
- After creating their account, users log in at `/auth/signin`.

### Resending an Invite

If a user has not redeemed their invite, the admin can resend the invite email from the user management page. This generates a new token and sends a fresh email.

## Managing Members

View and manage organization members at `/admin/organizations/[id]`. Each user entry links to `/admin/organizations/[id]/user/[userId]` for individual management.

### Member Statuses

| Status | Description |
|--------|-------------|
| `ACTIVE` | User has redeemed their invite and can log in |
| `INVITED` | Invite sent but not yet redeemed |

### Member Actions

| Action | Description |
|--------|-------------|
| View profile | See user details, activity, and credit usage |
| Decommission | Remove user access (deactivate account) |
| Resend invite | Re-send invite email for `INVITED` users |

## Organization Lifecycle

```mermaid
flowchart TD
    A[Admin creates org] --> B[Set name, slug, token limits]
    B --> C[Invite users by email]
    C --> D[Users redeem invites]
    D --> E[Users access platform features]
    E --> F[Admin monitors usage]
    F --> G[Adjust token limits as needed]
    G --> F
```

## Related Documentation

- [Admin Portal Overview](./README.md)
- [Creating an Admin](./Creating%20an%20admin.md) -- prerequisite for org management
- [Credits and Usage](../Web/Credits%20and%20usage.md) -- how credits work at the user level
- [Authentication](../Web/Authentication.md) -- invite-based registration flow
