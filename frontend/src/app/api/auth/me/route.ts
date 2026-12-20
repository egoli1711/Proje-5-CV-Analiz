import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDataMode, isLocalDemoSeedEnabled } from "@/lib/db";
import { getLatestConsents } from "@/lib/kvkk";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  const dataMode = getDataMode();
  const localSeedEnabled = isLocalDemoSeedEnabled();

  if (!user) {
    return NextResponse.json({
      user: null,
      data_mode: dataMode,
      local_seed_enabled: localSeedEnabled,
      consents: null,
    });
  }

  return NextResponse.json({
    user,
    data_mode: dataMode,
    local_seed_enabled: localSeedEnabled,
    consents: getLatestConsents(user.id),
  });
}
