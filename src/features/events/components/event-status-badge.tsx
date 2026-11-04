import { Badge, type BadgeTone } from "@/components/ui/badge";
import { type EventStatus, STATUS_LABELS } from "../domain/status";

const TONES: Record<EventStatus, BadgeTone> = {
  draft: "neutral",
  published: "success",
  paused: "warning",
  archived: "neutral",
};

const DOTS: Record<EventStatus, string> = {
  draft: "○",
  published: "●",
  paused: "❚❚",
  archived: "▢",
};

/** Estado con texto + símbolo (nunca solo color). */
export function EventStatusBadge({ status }: { status: EventStatus }) {
  return (
    <Badge tone={TONES[status]} icon={<span aria-hidden="true" className="text-caption">{DOTS[status]}</span>}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}
