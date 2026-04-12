import { NextRequest } from "next/server";
import {
  validateApiAuthWithRetry,
  createSuccessResponse,
  handleBackendError,
  makeBackendCallWithRetry,
} from "@/lib/server-auth-utils";
import { serverApi } from "@/lib/server-api-client";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function GET(_req: NextRequest) {
  const authResult = await validateApiAuthWithRetry();
  if (!authResult.success) return authResult.response!;

  try {
    const response = await makeBackendCallWithRetry(
      (token) => serverApi.get("/student-profiles/me", undefined, token),
      authResult
    );
    if (!response.success) {
      throw new Error(response.error ?? "Failed to fetch student profile");
    }
    return createSuccessResponse(response.data, "Student profile retrieved successfully");
  } catch (error) {
    return handleBackendError(error, "fetch student profile");
  }
}
