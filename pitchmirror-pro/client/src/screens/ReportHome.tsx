import { ArrowRight } from "lucide-react";
import { Card } from "../components/ui";
import { navigate } from "../lib/router";

export function ReportHomeScreen() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Card className="w-full max-w-sm py-14 text-center">
        <button
          onClick={() => navigate("/report/all")}
          className="btn-primary px-6 py-3 text-sm"
        >
          My Reports <ArrowRight size={15} />
        </button>
      </Card>
    </div>
  );
}
