type PasswordResetEmailProps = {
  name: string;
  resetUrl: string;
  expiresAt: Date;
};

export default function PasswordResetEmail({
  name,
  resetUrl,
  expiresAt,
}: PasswordResetEmailProps) {
  const expiryText = expiresAt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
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
        <p style={{ fontSize: "14px", color: "#6b7280" }}>MyThorneAI</p>
        <h1
          style={{
            fontSize: "22px",
            color: "#111827",
            marginTop: "12px",
            marginBottom: "16px",
          }}
        >
          Reset your password
        </h1>
        <p
          style={{
            fontSize: "16px",
            color: "#374151",
            lineHeight: "24px",
            marginBottom: "24px",
          }}
        >
          Hi {name}, we received a request to reset your password. This link
          expires on <strong>{expiryText}</strong>.
        </p>
        <a
          href={resetUrl}
          style={{
            display: "inline-block",
            padding: "12px 20px",
            backgroundColor: "#1e40af",
            color: "#ffffff",
            textDecoration: "none",
            borderRadius: "10px",
            fontWeight: 600,
          }}
        >
          Reset password
        </a>
        <p
          style={{
            marginTop: "20px",
            color: "#6b7280",
            fontSize: "14px",
            lineHeight: "20px",
          }}
        >
          If the button does not work, use this link:
        </p>
        <a
          href={resetUrl}
          style={{ color: "#2563eb", wordBreak: "break-all" }}
        >
          {resetUrl}
        </a>
        <p
          style={{
            marginTop: "24px",
            color: "#6b7280",
            fontSize: "14px",
            lineHeight: "20px",
          }}
        >
          If you did not request this, you can ignore this email.
        </p>
      </div>
    </div>
  );
}
