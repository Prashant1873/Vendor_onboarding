import { verifyGuest, privateJson } from "@/lib/firebase-server";
import {
  allocateTicket,
  beginCorrection,
  caseRef,
  finalizeUpload,
  intakeError,
  readObject,
  readReview,
  saveReview,
  uploadLocal,
} from "@/lib/intake-server";

export const runtime = "nodejs";
type Context = { params: Promise<{ caseId: string }> };

async function handle(request: Request, context: Context) {
  try {
    const uid = await verifyGuest(request);
    const ref = caseRef((await context.params).caseId);
    const params = new URL(request.url).searchParams;
    const correctionId = params.get("correction") ?? undefined;
    switch (request.method) {
      case "GET":
        return privateJson(await readReview(ref, uid, correctionId));
      case "PUT":
        await uploadLocal(
          request,
          ref,
          uid,
          params.get("file"),
        );
        return privateJson({ uploaded: true });
      case "PATCH":
        return privateJson(
          await saveReview(ref, uid, await readObject(request), correctionId),
        );
      default: {
        const input = await readObject(request, 1_500_000);
        if (input.action === "correct")
          return privateJson(await beginCorrection(ref, uid, input.runId));
        if (input.action === "finalize")
          return privateJson(await finalizeUpload(ref, uid, input));
        return privateJson(await allocateTicket(ref, uid, input, correctionId), 201);
      }
    }
  } catch (error) {
    return intakeError(error);
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH };
