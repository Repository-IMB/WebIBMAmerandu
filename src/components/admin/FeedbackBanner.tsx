import { useEffect } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

export interface FeedbackMessage {
  type: "success" | "error";
  text: string;
}

interface Props {
  feedback: FeedbackMessage | null;
  onDismiss: () => void;
  autoHideMs?: number;
}

export default function FeedbackBanner({ feedback, onDismiss, autoHideMs = 5000 }: Props) {
  useEffect(() => {
    if (!feedback || feedback.type !== "success" || autoHideMs <= 0) return;
    const timer = window.setTimeout(onDismiss, autoHideMs);
    return () => window.clearTimeout(timer);
  }, [feedback, onDismiss, autoHideMs]);

  if (!feedback) return null;

  const isSuccess = feedback.type === "success";
  return (
    <div
      role={isSuccess ? "status" : "alert"}
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 max-w-md w-[calc(100%-2.5rem)] rounded-2xl px-4 py-3.5 shadow-xl border flex items-start gap-3 transition-all ${
        isSuccess
          ? "bg-verde-dark text-white border-white/15"
          : "bg-red-600 text-white border-red-400/30"
      }`}
    >
      {isSuccess ? (
        <CheckCircle2 size={19} className="shrink-0 mt-0.5 text-amarillo" />
      ) : (
        <AlertCircle size={19} className="shrink-0 mt-0.5 text-white" />
      )}
      <p className="text-sm font-medium leading-snug flex-1">{feedback.text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar notificación"
        className="p-0.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
      >
        <X size={16} />
      </button>
    </div>
  );
}
