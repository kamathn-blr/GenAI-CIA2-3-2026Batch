import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotificationsPanel } from "@/components/notifications/notifications-panel";
import { RecommendationsPanel } from "@/components/notifications/recommendations-panel";
import { ToastProvider } from "@/components/ui/toast";
import type { NotificationRow } from "@/types/database";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_NOTIFICATION: NotificationRow = {
  id: "n1",
  user_id: "user-1",
  event_type: "anomaly_detected",
  title: "Unusual usage (high severity) — BESCOM",
  message: "2026-02-01 to 2026-03-02: daily average 20 kWh/day.",
  related_entity_type: "anomaly_event",
  related_entity_id: "anom-1",
  deduplication_key: "anomaly:b2:rule:1.0.0:high",
  read_at: null,
  created_at: "2026-03-03T00:00:00Z",
};

describe("NotificationsPanel and RecommendationsPanel UI", () => {
  it("toggles read state and renders grounded recommendations", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          notification: {
            ...SAMPLE_NOTIFICATION,
            read_at: "2026-03-04T00:00:00Z",
          },
        }),
        { status: 200 },
      ),
    );

    render(
      <ToastProvider>
        <NotificationsPanel
          initialResult={{
            notifications: [SAMPLE_NOTIFICATION],
            unreadCount: 1,
          }}
        />
        <RecommendationsPanel
          recommendations={[
            {
              id: "r1",
              category: "data_informed",
              title: "Review unusual increase",
              description: "Check meter readings.",
              basis: "Based on period_over_period_daily_spike_v1.",
              savingsEstimate: {
                estimatedSavingsAmount: 1800,
                currency: "INR",
                estimatedKwhSaved: 300,
                assumptions: "Assumes baseline restored under Home LT-2.",
              },
            },
          ]}
        />
      </ToastProvider>,
    );

    expect(screen.getByText("1 unread")).toBeInTheDocument();
    expect(screen.getByText("Data-informed")).toBeInTheDocument();
    expect(screen.getByText(/300 kWh \/ 30 days/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^mark read$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/notifications/n1",
        expect.objectContaining({ method: "PATCH" }),
      );
    });
    expect(screen.getByText("0 unread")).toBeInTheDocument();
  });
});
