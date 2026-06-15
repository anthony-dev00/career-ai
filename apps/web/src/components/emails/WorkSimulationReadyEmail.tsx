type WorkSimulationReadyEmailProps = {
  name: string;
  sessionName: string;
  cluster: string | null;
  role: string | null;
  overviewUrl: string;
  firstSceneUrl: string | null;
};

export default function WorkSimulationReadyEmail({
  name,
  sessionName,
  cluster,
  role,
  overviewUrl,
  firstSceneUrl,
}: WorkSimulationReadyEmailProps) {
  const subtitle = [cluster, role].filter(Boolean).join(" • ");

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
          maxWidth: "640px",
          width: "100%",
          margin: "0 auto",
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          padding: "32px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.05)",
        }}
      >
        <p style={{ fontSize: "14px", color: "#6b7280", margin: 0 }}>
          MyThorneAI
        </p>
        <h1
          style={{
            fontSize: "24px",
            color: "#111827",
            marginTop: "12px",
            marginBottom: "12px",
          }}
        >
          Your work simulation is ready
        </h1>
        <p
          style={{
            fontSize: "16px",
            color: "#374151",
            lineHeight: "24px",
            marginBottom: "20px",
          }}
        >
          Hi {name}, your new work simulation is finished and ready to start.
        </p>

        <div
          style={{
            border: "1px solid #e5e7eb",
            borderRadius: "10px",
            padding: "14px 16px",
            backgroundColor: "#f9fafb",
            marginBottom: "20px",
          }}
        >
          <p
            style={{
              margin: 0,
              color: "#111827",
              fontWeight: 600,
              fontSize: "15px",
            }}
          >
            {sessionName}
          </p>
          {subtitle ? (
            <p style={{ margin: "6px 0 0 0", color: "#6b7280", fontSize: "13px" }}>
              {subtitle}
            </p>
          ) : null}
        </div>

        <a
          href={overviewUrl}
          style={{
            display: "inline-block",
            padding: "12px 20px",
            backgroundColor: "#1d4ed8",
            color: "#ffffff",
            textDecoration: "none",
            borderRadius: "10px",
            fontWeight: 600,
            marginRight: "10px",
            marginBottom: "10px",
          }}
        >
          Open simulation overview
        </a>
        {firstSceneUrl ? (
          <a
            href={firstSceneUrl}
            style={{
              display: "inline-block",
              padding: "12px 20px",
              backgroundColor: "#111827",
              color: "#ffffff",
              textDecoration: "none",
              borderRadius: "10px",
              fontWeight: 600,
              marginBottom: "10px",
            }}
          >
            Jump to first scene
          </a>
        ) : null}

        <p
          style={{
            marginTop: "20px",
            color: "#6b7280",
            fontSize: "14px",
            lineHeight: "20px",
            marginBottom: "8px",
          }}
        >
          If the buttons do not work, use these links:
        </p>
        <p style={{ margin: 0, fontSize: "14px", lineHeight: "22px" }}>
          <a href={overviewUrl} style={{ color: "#2563eb", wordBreak: "break-all" }}>
            {overviewUrl}
          </a>
          <br />
          {firstSceneUrl ? (
            <a
              href={firstSceneUrl}
              style={{ color: "#2563eb", wordBreak: "break-all" }}
            >
              {firstSceneUrl}
            </a>
          ) : (
            <span style={{ color: "#6b7280" }}>First scene link unavailable</span>
          )}
        </p>
      </div>
    </div>
  );
}

