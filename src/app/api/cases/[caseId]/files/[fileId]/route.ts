import { verifyGuest, getFirebaseServices } from "@/lib/firebase-server";
import { requireOwnedFile, requireRevisionFile } from "@/lib/case-access";
import { createFileGetHandler } from "@/lib/file-delivery";
export const runtime = "nodejs";
export const GET = createFileGetHandler({
  verifyGuest,
  lookup: (uid, caseId, fileId, request) => {
    const params = new URL(request.url).searchParams;
    const { db } = getFirebaseServices();
    return ["run", "revision", "generation", "page"].some((key) => params.has(key))
      ? requireRevisionFile(db, uid, caseId, fileId, params)
      : requireOwnedFile(db, uid, caseId, fileId);
  },
  delivery: () => {
    const { bucket, mode } = getFirebaseServices();
    return {
      mode,
      download: async (path, generation) =>
        (await bucket.file(path, generation ? { generation } : {}).download())[0],
      sign: async (path, options) =>
        (await bucket.file(path).getSignedUrl(options))[0],
    };
  },
});
