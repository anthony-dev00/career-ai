type UserInviteEmailProps = {
  name: string;
  signupUrl: string;
  expiresAt: Date;
};

export default function UserInviteEmail({
  name,
  signupUrl,
  expiresAt,
}: UserInviteEmailProps) {
  const expiryText = expiresAt.toLocaleDateString(undefined, {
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
        <p style={{ fontSize: "14px", color: "#6b7280" }}>MyThorneAI</p>
        <h1
          style={{
            fontSize: "22px",
            color: "#111827",
            marginTop: "12px",
            marginBottom: "16px",
          }}
        >
          Hi {name}, you&apos;re invited to MyThorneAI
        </h1>
        <p
          style={{
            fontSize: "16px",
            color: "#374151",
            lineHeight: "24px",
            marginBottom: "24px",
          }}
        >
          Click below to set your password and activate your access. This link
          will expire on <strong>{expiryText}</strong>.
        </p>
        <a
          href={signupUrl}
          style={{
            display: "inline-block",
            padding: "12px 20px",
            backgroundColor: "#111827",
            color: "#ffffff",
            textDecoration: "none",
            borderRadius: "10px",
            fontWeight: 600,
          }}
        >
          Accept invite
        </a>
        Here is the link if the button does not work: <br />
        <a
          href={signupUrl}
          style={{ color: "#2563eb", wordBreak: "break-all" }}
        >
          {signupUrl}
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
