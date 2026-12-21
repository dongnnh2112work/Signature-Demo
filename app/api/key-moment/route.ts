import { cookies } from "next/headers";
import { ADMIN_COOKIE, isAdminTokenValid } from "@/lib/admin";
import { allowAdminAction } from "@/lib/demo";
import { parseEventFlag } from "@/lib/key-moment/flags";
import { readKeyMoment, writeKeyMoment } from "@/lib/key-moment/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const flag = parseEventFlag(new URL(request.url).searchParams.get("flag"));
  if (!flag) {
    return Response.json({ active: false }, { status: 400 });
  }
  try {
    return Response.json({ active: await readKeyMoment(flag) });
  } catch {
    return Response.json({ active: false }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const jar = await cookies();
  const tokenValid = isAdminTokenValid(jar.get(ADMIN_COOKIE)?.value);
  if (!allowAdminAction("key-moment", { tokenValid })) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const body = (await request.json()) as { active?: unknown; flag?: unknown };
  const flag = parseEventFlag(body.flag);
  if (!flag) {
    return Response.json({ ok: false, error: "unknown flag" }, { status: 400 });
  }
  const result = await writeKeyMoment(Boolean(body.active), flag);
  if ("error" in result) {
    return Response.json({ ok: false, error: result.error }, { status: result.status });
  }
  return Response.json({ active: result.active });
}
