import { verifyGuest, privateJson } from "@/lib/firebase-server";
import { intakeError, readObject } from "@/lib/intake-server";
import { submitIntake } from "@/lib/intake-revision";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ caseId: string }> },
) {
  try {
    const uid = await verifyGuest(request);
    return privateJson(
      await submitIntake(
        (await context.params).caseId,
        uid,
        await readObject(request),
      ),
    );
  } catch (error) {
    return intakeError(error);
  }
}
