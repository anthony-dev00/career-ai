import type { AdminRole } from "@thorneai/db";

type AdminRoleChangedEmailProps = {
  name: string;
  oldRole: AdminRole;
  newRole: AdminRole;
};

function formatRole(role: AdminRole): string {
  return role
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function AdminRoleChangedEmail({
  name,
  oldRole,
  newRole,
}: AdminRoleChangedEmailProps) {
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
          Hi {name}, your admin role has been updated
        </h1>
        <p
          style={{
            fontSize: "16px",
            color: "#374151",
            lineHeight: "24px",
            marginBottom: "8px",
          }}
        >
          Your role has changed from <strong>{formatRole(oldRole)}</strong> to{" "}
          <strong>{formatRole(newRole)}</strong>. Contact your OWNER if you have
          questions about this change.
        </p>
        <p
          style={{
            marginTop: "24px",
            color: "#6b7280",
            fontSize: "14px",
            lineHeight: "20px",
          }}
        >
          If you did not expect this email, contact your administrator immediately.
        </p>
      </div>
    </div>
  );
}
