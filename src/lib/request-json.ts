export class RequestJsonError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown> {
  const size = request.headers.get("content-length");
  if (size !== null && Number(size) > maxBytes) {
    throw new RequestJsonError(413, "Solicitud demasiado grande.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RequestJsonError(400, "Solicitud JSON inválida.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new RequestJsonError(413, "Solicitud demasiado grande.");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof RequestJsonError) throw error;
    throw new RequestJsonError(400, "Solicitud JSON inválida.");
  } finally {
    reader.releaseLock();
  }
}

export function validPinInput(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{4,12}$/.test(value);
}
