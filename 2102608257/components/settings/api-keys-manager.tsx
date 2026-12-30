"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  KeyRound,
  Plus,
  Trash2,
} from "lucide-react";
import { EmptyState, ErrorState } from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import {
  SAMPLE_API_KEY_PRESETS,
  type SampleApiKeyPreset,
} from "@/lib/demo/sample-presets";
import type { SanitizedApiKey } from "@/lib/security/api-key-service";
import {
  API_KEY_SCOPES,
  API_KEY_SCOPE_DESCRIPTIONS,
  type ApiKeyScope,
} from "@/lib/validation/api-keys";

interface ApiKeysManagerProps {
  initialKeys: SanitizedApiKey[];
  initialError?: string | null;
}

type ExpiryOption = "30" | "90" | "180" | "365" | "never";

function getKeyStatus(key: SanitizedApiKey): {
  label: string;
  variant: "success" | "warning" | "critical";
} {
  if (key.revoked_at) {
    return { label: "Revoked", variant: "critical" };
  }
  if (key.expires_at && Date.parse(key.expires_at) <= Date.now()) {
    return { label: "Expired", variant: "warning" };
  }
  return { label: "Active", variant: "success" };
}

function formatDate(value: string | null): string {
  if (!value) return "Never";
  return value.slice(0, 10);
}

export function ApiKeysManager({
  initialKeys,
  initialError = null,
}: ApiKeysManagerProps) {
  const { pushToast } = useToast();
  const [keys, setKeys] = React.useState<SanitizedApiKey[]>(initialKeys);
  const [name, setName] = React.useState("");
  const [selectedScopes, setSelectedScopes] = React.useState<ApiKeyScope[]>([
    "bills:read",
    "analytics:read",
    "anomalies:read",
    "forecast:read",
  ]);
  const [expiry, setExpiry] = React.useState<ExpiryOption>("90");
  const [creating, setCreating] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(
    initialError,
  );
  const [revealedSecret, setRevealedSecret] = React.useState<{
    name: string;
    rawKey: string;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [revokeTarget, setRevokeTarget] =
    React.useState<SanitizedApiKey | null>(null);
  const [revoking, setRevoking] = React.useState(false);

  function toggleScope(scope: ApiKeyScope) {
    setSelectedScopes((prev) =>
      prev.includes(scope)
        ? prev.filter((item) => item !== scope)
        : [...prev, scope],
    );
  }

  function applySampleKeyPreset(preset: SampleApiKeyPreset) {
    setErrorMessage(null);
    setName(preset.name);
    setExpiry(preset.expiry);
    setSelectedScopes([...preset.scopes]);
  }

  async function handleCreateKey(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage("Enter a descriptive name for this API key.");
      return;
    }
    if (selectedScopes.length === 0) {
      setErrorMessage("Select at least one permission scope.");
      return;
    }

    setCreating(true);
    try {
      const expiresInDays = expiry === "never" ? null : Number(expiry);
      const res = await fetch("/api/v1/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          scopes: selectedScopes,
          expiresInDays,
        }),
      });
      const json = (await res.json()) as {
        apiKey?: SanitizedApiKey;
        rawKey?: string;
        error?: { message?: string };
      };

      if (!res.ok || !json.apiKey || !json.rawKey) {
        setErrorMessage(json.error?.message ?? "Unable to create API key.");
        return;
      }

      setKeys((prev) => [json.apiKey!, ...prev]);
      setRevealedSecret({ name: json.apiKey.name, rawKey: json.rawKey });
      setCopied(false);
      setName("");
      pushToast({
        title: "API key created",
        description: "Copy your secret key now — it will not be shown again.",
        tone: "success",
      });
    } catch {
      setErrorMessage("Network error while creating API key.");
    } finally {
      setCreating(false);
    }
  }

  async function handleCopySecret() {
    if (!revealedSecret) return;
    try {
      await navigator.clipboard.writeText(revealedSecret.rawKey);
      setCopied(true);
      pushToast({ title: "Copied API key to clipboard", tone: "info" });
    } catch {
      pushToast({
        title: "Copy blocked by browser",
        description: "Select and copy the key text manually.",
        tone: "warning",
      });
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    const target = revokeTarget;
    const prevKeys = keys;
    const optimisticRevokedAt = new Date().toISOString();

    // Optimistic UI: close confirmation modal and show revoked status immediately
    setRevokeTarget(null);
    setErrorMessage(null);
    setKeys((prev) =>
      prev.map((k) =>
        k.id === target.id ? { ...k, revoked_at: optimisticRevokedAt } : k,
      ),
    );
    setRevoking(true);

    try {
      const res = await fetch(`/api/v1/api-keys/${target.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as {
        apiKey?: SanitizedApiKey;
        error?: { message?: string };
      };

      if (!res.ok || !json.apiKey) {
        setKeys(prevKeys);
        setErrorMessage(json.error?.message ?? "Unable to revoke API key.");
        return;
      }

      setKeys((prev) =>
        prev.map((k) => (k.id === target.id ? json.apiKey! : k)),
      );
      pushToast({ title: "API key revoked", tone: "info" });
    } catch {
      setKeys(prevKeys);
      setErrorMessage("Network error while revoking API key.");
    } finally {
      setRevoking(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <KeyRound
              className="h-5 w-5 text-[var(--ww-accent)]"
              aria-hidden="true"
            />
            External API Keys
          </CardTitle>
          <CardDescription>
            Create scoped Bearer tokens for external automation. Raw keys are displayed once and stored only as server-peppered HMAC hashes.
          </CardDescription>
        </div>
        <Link
          href="/api-docs"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)]"
        >
          <BookOpen className="h-3.5 w-3.5 text-[var(--ww-accent)]" aria-hidden="true" />
          OpenAPI &amp; Swagger Docs
        </Link>
      </CardHeader>

      <CardContent className="space-y-6">
        {errorMessage ? (
          <ErrorState
            title="API key management error"
            description={errorMessage}
          />
        ) : null}

        {revealedSecret ? (
          <div
            role="status"
            className="space-y-3 rounded-xl border border-[var(--ww-warning)]/50 bg-[var(--ww-warning)]/10 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--ww-text)]">
                    Copy API key for &ldquo;{revealedSecret.name}&rdquo; now
                  </p>
                  <p className="text-xs text-[var(--ww-text-muted)]">
                    For security, WattWise cannot display this secret key again after you dismiss this notice. Send it only in the <code>Authorization: Bearer</code> header, never in URL query parameters.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRevealedSecret(null)}
              >
                Dismiss
              </Button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code
                data-testid="revealed-api-key"
                className="flex-1 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] px-3 py-2 font-mono text-xs text-[var(--ww-text)]"
              >
                {revealedSecret.rawKey}
              </code>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleCopySecret}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy key"}
              </Button>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleCreateKey} className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-4">
          <div className="space-y-2 border-b border-[var(--border)] pb-3">
            <p className="text-xs font-medium text-[var(--ww-text-muted)]">
              Quick-fill sample API key configs:
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_API_KEY_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => applySampleKeyPreset(preset)}
                  disabled={creating}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="api-key-name"
                className="block text-xs font-medium text-[var(--ww-text-muted)]"
              >
                Key name
              </label>
              <Input
                id="api-key-name"
                placeholder="e.g. Home Assistant Script"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="api-key-expiry"
                className="block text-xs font-medium text-[var(--ww-text-muted)]"
              >
                Expiration
              </label>
              <Select
                id="api-key-expiry"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value as ExpiryOption)}
              >
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="180">180 days</option>
                <option value="365">1 year</option>
                <option value="never">No expiration</option>
              </Select>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-[var(--ww-text-muted)]">
              Permission scopes
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {API_KEY_SCOPES.map((scope) => {
                const checked = selectedScopes.includes(scope);
                return (
                  <label
                    key={scope}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--ww-surface)] p-2.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleScope(scope)}
                      className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--ww-accent)]"
                    />
                    <span>
                      <span className="block font-mono font-medium text-[var(--ww-text)]">
                        {scope}
                      </span>
                      <span className="text-[var(--ww-text-muted)]">
                        {API_KEY_SCOPE_DESCRIPTIONS[scope]}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex justify-end">
            <Button type="submit" disabled={creating}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {creating ? "Generating key..." : "Create API Key"}
            </Button>
          </div>
        </form>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--ww-text)]">
            Issued keys ({keys.length})
          </h3>
          {keys.length === 0 ? (
            <EmptyState
              title="No API keys created yet"
              description="Generate a scoped key above to access /api/v1 endpoints programmatically."
              icon={<KeyRound className="h-5 w-5" aria-hidden="true" />}
            />
          ) : (
            <div className="space-y-3">
              {keys.map((key) => {
                const status = getKeyStatus(key);
                const isRevoked = Boolean(key.revoked_at);
                return (
                  <div
                    key={key.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[var(--ww-text)]">
                          {key.name}
                        </span>
                        <code className="rounded bg-[var(--ww-bg)] px-2 py-0.5 font-mono text-xs text-[var(--ww-text-muted)]">
                          {key.key_prefix}...
                        </code>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {key.scopes.map((scope) => (
                          <Badge key={scope} variant="neutral">
                            {scope}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs text-[var(--ww-text-muted)]">
                        Created {formatDate(key.created_at)} &bull; Expires{" "}
                        {formatDate(key.expires_at)} &bull; Last used{" "}
                        {formatDate(key.last_used_at)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isRevoked}
                      onClick={() => setRevokeTarget(key)}
                      aria-label={`Revoke ${key.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {isRevoked ? "Revoked" : "Revoke"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleConfirmRevoke}
        title="Revoke API key?"
        description={
          revokeTarget
            ? `Requests using "${revokeTarget.name}" (${revokeTarget.key_prefix}...) will immediately fail with 401 Unauthorized.`
            : ""
        }
        confirmLabel="Revoke key"
        destructive
        pending={revoking}
      />
    </Card>
  );
}
