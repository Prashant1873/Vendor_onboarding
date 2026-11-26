import { verifyGuest, privateJson } from "@/lib/firebase-server";
import {
  allocateTicket,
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
    switch (request.method) {
      case "GET":
        return privateJson(await readReview(ref, uid));
      case "PUT":
        await uploadLocal(
          request,
          ref,
          uid,
          new URL(request.url).searchParams.get("file"),
        );
        return privateJson({ uploaded: true });
      case "PATCH":
        return privateJson(
          await saveReview(ref, uid, await readObject(request)),
        );
      default: {
        const input = await readObject(request, 1_500_000);
        if (input.action === "finalize")
          return privateJson(await finalizeUpload(ref, uid, input));
        return privateJson(await allocateTicket(ref, uid, input), 201);
      }
    }
  } catch (error) {
    return intakeError(error);
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH };
