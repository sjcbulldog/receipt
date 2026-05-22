export function apiResponse(api: string, data: Record<string, unknown>) {
  return { status: 'success', api, data };
}

export function apiError(api: string, message: string) {
  return { status: 'error', api, data: { message } };
}
