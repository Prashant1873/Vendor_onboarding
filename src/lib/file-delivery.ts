import { privateError, privateHeaders, privateJson } from "./firebase-server";

type OwnedFile = { objectPath: string; contentType: string; filename: string; generation?: string; preview?: boolean };
export type FileDeliveryOptions = {
  version: "v4";
  action: "read";
  expires: number;
  responseDisposition: string;
  responseType: string;
  queryParams?: { generation: string };
};
type Delivery = {
  mode: "local" | "cloud";
  download(path: string, generation?: string): Promise<Uint8Array>;
  sign(path: string, options: FileDeliveryOptions): Promise<string>;
};
export async function deliverOwnedFile(file: OwnedFile, delivery: Delivery) {
  const disposition = `${file.preview ? "inline" : "attachment"}; filename="${file.filename}"`;
  if (delivery.mode === "cloud") {
    const expires = Date.now() + 300000;
    const url = await delivery.sign(file.objectPath, {
      version: "v4",
      action: "read",
      expires,
      responseDisposition: disposition,
      responseType: file.contentType,
      ...(file.generation ? { queryParams: { generation: file.generation } } : {}),
    });
    return privateJson({ url, expiresAt: new Date(expires).toISOString() });
  }
  return new Response(
    new Uint8Array(await (file.generation ? delivery.download(file.objectPath, file.generation) : delivery.download(file.objectPath))),
    {
      headers: {
        ...privateHeaders,
        "Content-Disposition": disposition,
        "Content-Type": file.contentType,
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
export function createFileGetHandler(deps: {
  verifyGuest(request: Request): Promise<string>;
  lookup(uid: string, caseId: string, fileId: string, request: Request): Promise<OwnedFile>;
  delivery(): Delivery;
}) {
  return async (
    request: Request,
    context: { params: Promise<{ caseId: string; fileId: string }> },
  ) => {
    try {
      const uid = await deps.verifyGuest(request);
      const { caseId, fileId } = await context.params;
      const file = await deps.lookup(uid, caseId, fileId, request);
      return await deliverOwnedFile(file, deps.delivery());
    } catch (error) {
      return privateError(error);
    }
  };
}
