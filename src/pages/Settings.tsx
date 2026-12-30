import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { cloudSession, onCloudAuth } from "../cloud/auth";
import { AccountSection } from "./settings/AccountSection";
import { LegalSection } from "./settings/LegalSection";
import { ProductionHealthSection } from "./settings/ProductionHealthSection";
import { BrowserExtensionSection } from "./settings/BrowserExtensionSection";
import { ApiKeySections } from "./settings/ApiKeySections";
import { SourcesSection } from "./settings/SourcesSection";
import { FeedDiagnosticsSection } from "./settings/FeedDiagnosticsSection";
import { RankingPrefsSection } from "./settings/RankingPrefsSection";
import { CloudSyncSection } from "./settings/CloudSyncSection";
import { PhoneAccessSection } from "./settings/PhoneAccessSection";
import { LearnedPrefsSection } from "./settings/LearnedPrefsSection";
import { GmailSection } from "./settings/GmailSection";
import { DataSection } from "./settings/DataSection";

export default function Settings() {
  // The cloud session is shared by the account, health, cloud sync and data sections.
  const [cloud, setCloud] = useState<Session | null>(null);
  useEffect(() => {
    cloudSession().then(setCloud).catch(() => {});
    return onCloudAuth(setCloud);
  }, []);

  // Shown in the "Your data" card. The account card also reports sign-out errors here.
  const [dataMsg, setDataMsg] = useState("");

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p>Account, integrations, data controls, and application sources.</p>
        </div>
      </div>

      <AccountSection cloud={cloud} onSignedOut={() => setCloud(null)} onError={setDataMsg} />
      <LegalSection />
      <ProductionHealthSection cloud={cloud} />
      <BrowserExtensionSection />
      <ApiKeySections />
      <SourcesSection />
      <FeedDiagnosticsSection />
      <RankingPrefsSection />
      <CloudSyncSection cloud={cloud} />
      <PhoneAccessSection />
      <LearnedPrefsSection />
      <GmailSection />
      <DataSection cloud={cloud} dataMsg={dataMsg} setDataMsg={setDataMsg} />
    </>
  );
}
