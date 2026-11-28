import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronRight, Trash2, TrendingUp } from "lucide-react";
import { Card, Chip, Toast } from "../components/ui";
import { api } from "../lib/api";
import { fmtClock } from "../lib/format";
import { deleteVideo } from "../lib/recorder";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";

export function ReportsListScreen() {
  const reports = useStore((s) => s.reports);
  const upsertReports = useStore((s) => s.upsertReports);
  const deleteReport = useStore((s) => s.deleteReport);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void api.reports().then((response) => {
      if (response?.statusCode === "S1000") {
        upsertReports(response.reports as unknown as typeof reports);
      }
    });
  }, [upsertReports]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const sorted = useMemo(
    () => reports.slice().sort((a, b) => b.createdAt - a.createdAt),
    [reports],
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button
          onClick={() => navigate("/report")}
          className="btn-ghost h-8 w-8 p-0"
          aria-label="Back to report"
        >
          <ArrowLeft size={16} />
        </button>
        <p className="eyebrow">Session history</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-2xl text-ink">All reports</h1>
          <Chip>
            <TrendingUp size={13} /> {sorted.length} evaluated
          </Chip>
        </div>

        {sorted.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-[13px] text-muted">No sessions yet.</p>
            <button
              onClick={() => navigate("/")}
              className="btn-primary mt-4 px-5 py-2.5 text-sm"
            >
              Start a session
            </button>
          </div>
        ) : (
          <div className="mt-3 divide-y divide-line/20">
            {sorted.map((report) => (
              <div
                key={report.id}
                className="flex items-center gap-2 py-3 transition hover:bg-surface-2/50"
              >
                <button
                  onClick={() => navigate(`/report/${report.id}`)}
                  className="flex flex-1 flex-wrap items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      size={15}
                      className={report.unlocked ? "text-accent" : "text-line"}
                    />
                    <span className="text-[13px] font-semibold text-ink">
                      {new Date(report.createdAt).toLocaleDateString()}
                    </span>
                    <Chip>{report.mode}</Chip>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="metric text-[11px] text-muted">
                      {report.metrics.wpm} WPM
                    </span>
                    <span className="metric text-[11px] text-muted">
                      {fmtClock(report.metrics.durationSec)}
                    </span>
                    <span className="metric text-sm font-semibold text-primary">
                      {report.analysis.readinessScore}/100
                    </span>
                    <ChevronRight size={14} className="text-soft" />
                  </div>
                </button>
                <button
                  onClick={() => {
                    if (
                      !window.confirm(
                        "Delete this session and its local video? This cannot be undone.",
                      )
                    ) {
                      return;
                    }
                    if (report.videoKey) void deleteVideo(report.videoKey);
                    void api.deleteReport(report.id);
                    deleteReport(report.id);
                    setToast("Session deleted.");
                  }}
                  className="shrink-0 rounded-full p-1.5 text-soft transition hover:bg-danger-soft hover:text-danger"
                  aria-label={`Delete session from ${new Date(report.createdAt).toLocaleDateString()}`}
                  title="Delete session"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Toast message={toast} />
    </div>
  );
}
