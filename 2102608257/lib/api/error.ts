import { NextResponse } from "next/server";

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export function apiErrorResponse(
  code: string,
  message: string,
  status: number,
  options?: {
    details?: ApiErrorDetail[];
    headers?: HeadersInit;
  },
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options?.details && options.details.length > 0
          ? { details: options.details }
          : {}),
      },
    },
    {
      status,
      headers: options?.headers,
    },
  );
}
