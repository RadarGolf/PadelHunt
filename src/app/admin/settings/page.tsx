import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SettingRow } from "./setting-row";

async function SettingsList() {
  const { roles } = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("key, value, description").order("key");
  const canEdit = roles.includes("admin");
  return (
    <div>
      {!canEdit && <p className="mb-4 text-sm text-white/60">Only admins can change settings.</p>}
      {(data ?? []).map((s) => (
        <SettingRow
          key={s.key}
          settingKey={s.key}
          value={JSON.stringify(s.value)}
          description={s.description}
          canEdit={canEdit}
        />
      ))}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <section>
      <h1 className="mb-2 text-2xl font-bold">Settings</h1>
      <p className="mb-6 text-white/60">Rules the site follows. Every change is recorded in the audit log.</p>
      <Suspense fallback={<p className="text-white/60">Loading settings…</p>}>
        <SettingsList />
      </Suspense>
    </section>
  );
}
