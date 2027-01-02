export default function Loading() {
  return (
    <main className="wrap" aria-busy="true" aria-live="polite">
      <div className="path-head">
        <div>
          <div
            style={{
              height: 36,
              width: 120,
              borderRadius: 8,
              background: "var(--surface-2)",
            }}
          />
          <div
            style={{
              marginTop: 10,
              height: 18,
              width: 280,
              maxWidth: "100%",
              borderRadius: 6,
              background: "var(--surface-2)",
            }}
          />
        </div>
      </div>
      <div
        className="next"
        style={{ minHeight: 160, background: "var(--surface-2)", borderColor: "var(--line)" }}
      />
    </main>
  );
}
