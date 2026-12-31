import { NextResponse } from "next/server";

export const API_VERSION = "1.0.0";

export function apiSuccess<T>(
  data: T,
  status = 200,
  headers?: Record<string, string>
) {
  return NextResponse.json(
    {
      ok: true,
      data,
      meta: {
        version: API_VERSION,
        timestamp: new Date().toISOString(),
      },
    },
    { status, headers }
  );
}

export function apiError(
  code: string,
  message: string,
  status: number,
  details?: unknown,
  headers?: Record<string, string>
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
      meta: {
        version: API_VERSION,
        timestamp: new Date().toISOString(),
      },
    },
    { status, headers }
  );
}
