import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SwaggerExplorer } from "@/components/api-docs/swagger-explorer";
import { ApiKeysManager } from "@/components/settings/api-keys-manager";
import { ToastProvider } from "@/components/ui/toast";
import { getOpenApiSpecification } from "@/lib/api/openapi";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("API Keys UI & Swagger Explorer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an API key, displays secret once, and revokes via confirmation dialog", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          apiKey: {
            id: "550e8400-e29b-41d4-a716-446655440001",
            user_id: "user-1",
            name: "Home Script",
            key_prefix: "ww_live_AbCdEf",
            scopes: ["bills:read", "analytics:read"],
            last_used_at: null,
            expires_at: "2026-07-01T00:00:00Z",
            revoked_at: null,
            created_at: "2026-04-01T00:00:00Z",
          },
          rawKey: "ww_live_AbCdEfGhIjKlMnOpQrStUvWx",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          apiKey: {
            id: "550e8400-e29b-41d4-a716-446655440001",
            user_id: "user-1",
            name: "Home Script",
            key_prefix: "ww_live_AbCdEf",
            scopes: ["bills:read", "analytics:read"],
            last_used_at: null,
            expires_at: "2026-07-01T00:00:00Z",
            revoked_at: "2026-04-02T00:00:00Z",
            created_at: "2026-04-01T00:00:00Z",
          },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ToastProvider>
        <ApiKeysManager initialKeys={[]} />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Key name/i), {
      target: { value: "Home Script" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create API Key/i }));

    await waitFor(() => {
      expect(screen.getByTestId("revealed-api-key")).toHaveTextContent(
        "ww_live_AbCdEfGhIjKlMnOpQrStUvWx",
      );
    });

    // Dismiss one-time notice removes raw secret from DOM
    fireEvent.click(screen.getByRole("button", { name: /^Dismiss$/i }));
    expect(screen.queryByTestId("revealed-api-key")).not.toBeInTheDocument();

    // Open confirmation dialog and revoke
    fireEvent.click(screen.getByRole("button", { name: /Revoke Home Script/i }));
    expect(screen.getByText(/Revoke API key\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Revoke key/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Revoke Home Script/i }),
      ).toBeDisabled();
    });
  });

  it("renders OpenAPI operations inside SwaggerExplorer", () => {
    const spec = getOpenApiSpecification("/") as unknown as Parameters<
      typeof SwaggerExplorer
    >[0]["spec"];

    render(<SwaggerExplorer spec={spec} />);
    expect(screen.getByText(/WattWise External REST API/i)).toBeInTheDocument();
    expect(screen.getAllByText("/api/v1/bills")).toHaveLength(2);
    expect(screen.getAllByText("/api/v1/api-keys")).toHaveLength(2);
  });
});
