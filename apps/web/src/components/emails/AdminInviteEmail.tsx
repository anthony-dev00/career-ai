import type { AdminRole } from "@thorneai/db";

type AdminInviteEmailProps = {
  name: string;
  role: AdminRole;
  inviteUrl: string;
  expiresAt: Date;
};

export default function AdminInviteEmail({
  name,
  role,
  inviteUrl,
  expiresAt,
}: AdminInviteEmailProps) {
  const roleLabel = role
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  const expiryText = expiresAt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div
      style={{
        fontFamily: "Inter, Arial, sans-serif",
        backgroundColor: "#f6f7fb",
        padding: "32px 16px",
      }}
    >
      <div
        style={{
          maxWidth: "600px",
          width: "100%",
          margin: "0 auto",
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          padding: "32px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.05)",
        }}
      >
        <p style={{ fontSize: "14px", color: "#6b7280" }}>ThorneAI Admin</p>
        <h1
          style={{
            fontSize: "22px",
            color: "#111827",
            marginTop: "12px",
            marginBottom: "16px",
          }}
        >
          Hi {name}, you&apos;ve been invited to the ThorneAI admin portal
        </h1>
        <p
          style={{
            fontSize: "16px",
            color: "#374151",
            lineHeight: "24px",
            marginBottom: "8px",
          }}
        >
          You have been invited as <strong>{roleLabel}</strong>. Click below to set
          your password and activate your access. This link will expire on{" "}
          <strong>{expiryText}</strong>.
        </p>
        <a
          href={inviteUrl}
          style={{
            display: "inline-block",
            padding: "12px 20px",
            backgroundColor: "#111827",
            color: "#ffffff",
            textDecoration: "none",
            borderRadius: "10px",
            fontWeight: 600,
            marginTop: "16px",
            marginBottom: "16px",
          }}
        >
          Accept invite
        </a>
        <p style={{ fontSize: "14px", color: "#374151", marginBottom: "4px" }}>
          Here is the link if the button does not work:
        </p>
        <a
          href={inviteUrl}
          style={{ color: "#2563eb", wordBreak: "break-all", fontSize: "14px" }}
        >
          {inviteUrl}
        </a>
        <p
          style={{
            marginTop: "24px",
            color: "#6b7280",
            fontSize: "14px",
            lineHeight: "20px",
          }}
        >
          If you did not expect this email, you can ignore it.
        </p>
      </div>
    </div>
  );
}
