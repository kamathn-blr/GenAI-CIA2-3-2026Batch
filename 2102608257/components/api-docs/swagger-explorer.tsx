"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Home, LayoutDashboard, Play, Shield, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/form-field";

interface OpenApiParam {
  name: string;
  in: string;
  required?: boolean;
  schema?: { type?: string; enum?: string[]; default?: unknown };
}

interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  security?: Array<Record<string, string[]>>;
  parameters?: OpenApiParam[];
  requestBody?: {
    content?: {
      "application/json"?: {
        example?: Record<string, unknown>;
      };
    };
  };
  responses?: Record<string, { description?: string }>;
}

interface SwaggerExplorerProps {
  spec: {
    info: { title: string; version: string; description: string };
    paths: Record<string, Record<string, OpenApiOperation>>;
    "x-api-key-scopes"?: Record<string, string>;
  };
}

const METHOD_BADGE: Record<string, "info" | "success" | "warning" | "critical"> = {
  GET: "info",
  POST: "success",
  PATCH: "warning",
  DELETE: "critical",
};

export function SwaggerExplorer({ spec }: SwaggerExplorerProps) {
  const [bearerToken, setBearerToken] = React.useState("");
  const [selectedEndpoint, setSelectedEndpoint] = React.useState<{
    method: string;
    path: string;
    op: OpenApiOperation;
  } | null>(null);
  const [pathInput, setPathInput] = React.useState("/api/v1/bills");
  const [bodyInput, setBodyInput] = React.useState("");
  const [trying, setTrying] = React.useState(false);
  const [tryResult, setTryResult] = React.useState<{
    status: number;
    contentType: string;
    body: string;
  } | null>(null);

  const operations = React.useMemo(() => {
    const list: Array<{
      method: string;
      path: string;
      op: OpenApiOperation;
    }> = [];

    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(methods)) {
        list.push({ method: method.toUpperCase(), path, op });
      }
    }
    return list;
  }, [spec.paths]);

  function handleSelect(item: {
    method: string;
    path: string;
    op: OpenApiOperation;
  }) {
    setSelectedEndpoint(item);
    setPathInput(item.path);
    const example =
      item.op.requestBody?.content?.["application/json"]?.example ?? null;
    setBodyInput(example ? JSON.stringify(example, null, 2) : "");
    setTryResult(null);
  }

  async function handleTryRequest() {
    if (!selectedEndpoint) return;
    setTrying(true);
    setTryResult(null);
    try {
      const headers: Record<string, string> = {};
      if (bearerToken.trim()) {
        headers.Authorization = `Bearer ${bearerToken.trim()}`;
      }
      const hasBody =
        selectedEndpoint.method === "POST" ||
        selectedEndpoint.method === "PATCH";
      if (hasBody && bodyInput.trim()) {
        headers["Content-Type"] = "application/json";
      }

      const res = await fetch(pathInput, {
        method: selectedEndpoint.method,
        headers,
        body: hasBody && bodyInput.trim() ? bodyInput : undefined,
      });

      const contentType = res.headers.get("content-type") ?? "";
      const text = contentType.includes("application/pdf")
        ? `<Binary PDF response: ${res.headers.get("content-length") ?? "streamed"} bytes>`
        : await res.text();

      setTryResult({
        status: res.status,
        contentType,
        body: text,
      });
    } catch (err) {
      setTryResult({
        status: 0,
        contentType: "text/plain",
        body: err instanceof Error ? err.message : "Network error",
      });
    } finally {
      setTrying(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pt-8 pb-28 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[var(--ww-accent)]" aria-hidden="true" />
            <h1 className="text-2xl font-semibold text-[var(--ww-text)]">
              {spec.info.title}
            </h1>
            <Badge variant="info">v{spec.info.version}</Badge>
          </div>
          <p className="max-w-3xl text-sm text-[var(--ww-text-muted)]">
            {spec.info.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--ww-lime-hover)]"
          >
            <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)]"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            Main website
          </Link>
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)]"
          >
            Download OpenAPI JSON
          </a>
          <Link
            href="/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Manage API Keys
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-4 w-4 text-[var(--ww-accent)]" aria-hidden="true" />
            Bearer Authorization (In-Memory Only)
          </CardTitle>
          <CardDescription>
            Optional for live testing below. Tokens are kept strictly in React state for this page session and sent via <code>Authorization: Bearer</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="max-w-xl space-y-1.5">
            <label
              htmlFor="swagger-bearer-token"
              className="block text-xs font-medium text-[var(--ww-text-muted)]"
            >
              Bearer API Key (<code>ww_live_...</code>)
            </label>
            <Input
              id="swagger-bearer-token"
              type="password"
              placeholder="ww_live_..."
              value={bearerToken}
              onChange={(e) => setBearerToken(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {operations.map((item) => {
            const key = `${item.method} ${item.path}`;
            const active =
              selectedEndpoint?.method === item.method &&
              selectedEndpoint?.path === item.path;
            const bearerReq = item.op.security?.find((s) => "BearerAuth" in s);
            const scopeLabel = bearerReq?.BearerAuth?.[0];
            return (
              <Card
                key={key}
                className={
                  active
                    ? "border-[var(--ww-accent)]"
                    : "hover:border-[var(--ww-accent)]/50"
                }
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={METHOD_BADGE[item.method] ?? "neutral"}>
                        {item.method}
                      </Badge>
                      <code className="font-mono text-sm font-medium text-[var(--ww-text)]">
                        {item.path}
                      </code>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleSelect(item)}
                    >
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                      Try endpoint
                    </Button>
                  </div>

                  <p className="text-sm text-[var(--ww-text-muted)]">
                    {item.op.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {scopeLabel ? (
                      <Badge variant="info">Scope: {scopeLabel}</Badge>
                    ) : (
                      <Badge variant="warning">Web Session Only</Badge>
                    )}
                    {item.op.parameters?.map((param) => (
                      <span
                        key={param.name}
                        className="rounded border border-[var(--border)] bg-[var(--ww-bg)] px-2 py-0.5 font-mono text-[var(--ww-text-muted)]"
                      >
                        {param.in}:{param.name}
                      </span>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="lg:col-span-5">
          <Card className="sticky top-6">
            <CardHeader>
              <CardTitle className="text-base">Interactive Request Runner</CardTitle>
              <CardDescription>
                Select any endpoint on the left to inspect or execute a live HTTP request.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedEndpoint ? (
                <>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        METHOD_BADGE[selectedEndpoint.method] ?? "neutral"
                      }
                    >
                      {selectedEndpoint.method}
                    </Badge>
                    <Input
                      aria-label="Request path"
                      value={pathInput}
                      onChange={(e) => setPathInput(e.target.value)}
                    />
                  </div>

                  {selectedEndpoint.method === "POST" ||
                  selectedEndpoint.method === "PATCH" ? (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="swagger-body"
                        className="block text-xs font-medium text-[var(--ww-text-muted)]"
                      >
                        JSON Request Body
                      </label>
                      <Textarea
                        id="swagger-body"
                        rows={7}
                        value={bodyInput}
                        onChange={(e) => setBodyInput(e.target.value)}
                        className="font-mono text-xs"
                      />
                    </div>
                  ) : null}

                  <Button
                    type="button"
                    onClick={handleTryRequest}
                    disabled={trying}
                    className="w-full"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    {trying ? "Sending request..." : "Send Request"}
                  </Button>

                  {tryResult ? (
                    <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--ww-text)]">
                          HTTP {tryResult.status}
                        </span>
                        <span className="text-[var(--ww-text-muted)]">
                          {tryResult.contentType}
                        </span>
                      </div>
                      <pre className="max-h-72 overflow-auto font-mono text-xs text-[var(--ww-text-muted)]">
                        {tryResult.body}
                      </pre>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-[var(--ww-text-muted)]">
                  Click &ldquo;Try endpoint&rdquo; on any operation to compose parameters, attach a Bearer token, and inspect live responses.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
