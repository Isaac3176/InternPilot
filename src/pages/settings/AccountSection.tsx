import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getAccountEmail, logout } from "../../auth";
import { cloudSignOut } from "../../cloud/auth";

type Props = {
  cloud: Session | null;
  onSignedOut: () => void;
  onError: (message: string) => void;
};

export function AccountSection({ cloud, onSignedOut, onError }: Props) {
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  useEffect(() => {
    getAccountEmail().then(setAccountEmail).catch(console.error);
  }, []);

  async function signOut() {
    if (cloud) {
      await cloudSignOut();
      onSignedOut();
      return;
    }
    logout();
    window.location.reload();
  }

  return (
    <div className="card">
      <h2>Account</h2>
      <p className="hint mb-md">
        {cloud
          ? <>Signed in as <strong>{cloud.user.email}</strong>. Your tracker data syncs through your InternPilot cloud account.</>
          : <>Using the desktop-only local account{accountEmail ? ` for ${accountEmail}` : ""}. Cloud sync is off.</>}
      </p>
      <button type="button" className="secondary" onClick={() => signOut().catch((e) => onError(e instanceof Error ? e.message : String(e)))}>Log out</button>
    </div>
  );
}
