import { Suspense } from "react";
import LoginDemo from "./login/LoginPage";
import { createSupabaseServerClient } from "@/lib/supabase/server-client";

async function LoginContent() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <LoginDemo user={user} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginDemo user={null} />}>
      <LoginContent />
    </Suspense>
  );
}
