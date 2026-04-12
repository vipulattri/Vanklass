// Server-side auth utilities for API routes.
// API routes proxy requests to the user-profile backend with Clerk token.

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

export interface AuthValidationResult {
  success: boolean;
  userId?: string;
  token?: string | null;
  response?: NextResponse;
  getToken?: () => Promise<string | null>;
}

export function createErrorResponse(
  error: string,
  message: string,
  status: number = 500
): NextResponse {
  return NextResponse.json({ error, message }, { status });
}

export function createSuccessResponse<T>(
  data: T,
  message?: string
): NextResponse {
  return NextResponse.json({
    success: true,
    data,
    ...(message && { message }),
  });
}

export function handleBackendError(
  error: unknown,
  operation: string
): NextResponse {
  console.error(`❌ ${operation} error:`, error);

  if (error instanceof Error) {
    if (error.message.includes("404")) {
      return createErrorResponse("Not found", "Requested resource not found", 404);
    }
    if (error.message.includes("401") || error.message.includes("403")) {
      return createErrorResponse(
        "Backend authentication error",
        "Authentication failed with backend service",
        401
      );
    }
    if (error.message.includes("HTTP")) {
      const statusMatch = error.message.match(/HTTP (\d+)/);
      const status = statusMatch ? parseInt(statusMatch[1]) : 500;
      return createErrorResponse(
        "Backend API error",
        `Backend returned error: ${error.message}`,
        status
      );
    }
  }

  return createErrorResponse(
    "Internal server error",
    `Failed to ${operation}`,
    500
  );
}

/** Validate Clerk auth and return getToken for use right before backend calls. */
export async function validateApiAuthWithRetry(): Promise<AuthValidationResult> {
  try {
    if (typeof window !== "undefined") {
      throw new Error("validateApiAuthWithRetry can only be used server-side");
    }

    const { userId, getToken } = await auth();

    if (!userId) {
      return {
        success: false,
        response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      };
    }

    return {
      success: true,
      userId,
      token: undefined,
      getToken: async () => {
        try {
          return await getToken();
        } catch (err) {
          console.error("❌ Error getting token:", err);
          return null;
        }
      },
    };
  } catch (error) {
    console.error("❌ Authentication validation error:", error);
    return {
      success: false,
      response: NextResponse.json(
        { error: "Authentication error", message: "Failed to validate authentication" },
        { status: 500 }
      ),
    };
  }
}

export async function makeBackendCallWithRetry<T>(
  apiCall: (token: string | null) => Promise<T>,
  authResult: AuthValidationResult
): Promise<T> {
  if (!authResult.getToken) {
    throw new Error(
      "getToken not available. Use validateApiAuthWithRetry()."
    );
  }

  try {
    const freshToken = await authResult.getToken();
    return await apiCall(freshToken);
  } catch (error) {
    if (is401Error(error)) {
      try {
        const retryToken = await authResult.getToken();
        return await apiCall(retryToken);
      } catch (tokenError) {
        console.error("❌ Retry after 401 failed:", tokenError);
        throw tokenError;
      }
    }
    throw error;
  }
}

function is401Error(error: unknown): boolean {
  if (error instanceof Error) {
    return error.message.includes("401") || error.message.includes("HTTP 401");
  }
  return false;
}
