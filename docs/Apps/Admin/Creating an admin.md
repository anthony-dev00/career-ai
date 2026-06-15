# Creating an Admin

How to bootstrap the first admin account and access the admin portal.

---

## First Admin Bootstrap

The admin signup page is only available when zero admin accounts exist in the database. This ensures the first admin can be created during initial deployment without requiring direct database access.

```mermaid
flowchart TD
    A[Navigate to /admin/signup] --> B{Admin count = 0?}
    B -->|Yes| C[Show signup form]
    B -->|No| D[Redirect to /admin/login]
    C --> E[Fill name, email, password]
    E --> F[Submit]
    F --> G[Admin account created]
    G --> H[Redirect to /admin/login]
    H --> I[Log in with new credentials]
    I --> J[Access /admin/dashboard]
```

## Step-by-Step Guide

### 1. Navigate to the signup page

Open `/admin/signup` in your browser. This page is only accessible when there are no existing admin accounts in the database.

### 2. Fill in the signup form

| Field | Requirements |
|-------|-------------|
| Name | Full name of the admin |
| Email | Valid email address (used for login) |
| Password | Secure password |

### 3. Submit the form

After submission, the admin account is created and you are redirected to `/admin/login`.

### 4. Log in

Enter the email and password you just set. On successful login, an `admin_token` cookie is set (HttpOnly, 30-day TTL) and you are redirected to `/admin/dashboard`.

### 5. Verify access

You should now see the admin dashboard with summary statistics. From here you can create organizations, invite users, and manage simulation content.

## After the First Admin

Once at least one admin exists in the database:

- `/admin/signup` immediately redirects to `/admin/login`.
- There is no self-service admin signup available.
- Additional admin accounts must be created through direct database access or a seeding script.

## Troubleshooting

### Cannot access /admin/signup

**Symptom:** Navigating to `/admin/signup` redirects to `/admin/login`.

**Cause:** At least one admin already exists in the database.

**Resolution:** Check the `Admin` table in the database. If an admin exists but you do not have the credentials, you will need direct database access to either reset the password or create a new admin record.

```sql
-- Check if admins exist
SELECT COUNT(*) FROM "Admin";
```

### Login fails after signup

**Symptom:** Admin account was created but login returns an error.

**Possible causes:**
- Mistyped password during signup (no confirmation field).
- `THORNEAI_SECRET` environment variable is not set or has changed between signup and login.

**Resolution:** Verify `THORNEAI_SECRET` is set and consistent. If the password is unknown, reset it directly in the database by generating a new scrypt hash.

### Admin portal shows no data

**Symptom:** Dashboard loads but shows empty stats.

**Cause:** No organizations or users have been created yet.

**Resolution:** This is expected on first setup. Proceed to [create an organization](./Organizations.md) and invite users.

## Related Documentation

- [Admin Portal Overview](./README.md)
- [Organizations](./Organizations.md) -- next step after admin creation
- [Authentication](../Web/Authentication.md) -- full auth system details
