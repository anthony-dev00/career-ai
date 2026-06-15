type AdminAssignmentChangedEmailProps = {
  name: string;
  organizationNames: string[];
};

export default function AdminAssignmentChangedEmail({
  name,
  organizationNames,
}: AdminAssignmentChangedEmailProps) {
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
          Hi {name}, your organization assignments have been updated
        </h1>
        {organizationNames.length === 0 ? (
          <p style={{ fontSize: "16px", color: "#374151", lineHeight: "24px" }}>
            You have been removed from all organization assignments.
          </p>
        ) : (
          <>
            <p style={{ fontSize: "16px", color: "#374151", lineHeight: "24px", marginBottom: "8px" }}>
              You are now assigned to the following organizations:
            </p>
            <ul style={{ paddingLeft: "20px", color: "#374151", fontSize: "16px" }}>
              {organizationNames.map((org) => (
                <li key={org} style={{ marginBottom: "4px" }}>
                  {org}
                </li>
              ))}
            </ul>
          </>
        )}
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
