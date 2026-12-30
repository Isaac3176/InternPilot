import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { isTauri } from "../../lib/env";

export function PhoneAccessSection() {
  const [phone, setPhone] = useState<{ url: string; token: string }>({ url: "", token: "" });
  useEffect(() => {
    if (!isTauri()) return;
    import("../../mobile/sync").then(({ getPhoneAccess }) => getPhoneAccess()).then(setPhone).catch(() => {});
  }, []);

  return (
    <div className="card">
      <h2>Phone access</h2>
      <p className="hint mb-md">
        Use InternPilot on your phone over the same Wi-Fi — browse and queue roles to finish here with autofill.
        Keep this desktop app open. On your phone, open the address below in Safari, then <strong>Share → Add to Home Screen</strong>.
      </p>
      {phone.url ? (
        <>
          <div className="phone-connect">
            <div className="qr">
              <QRCodeSVG value={phone.url} size={168} marginSize={2} />
            </div>
            <div className="phone-connect-txt">
              <p className="hint" style={{ marginTop: 0 }}>Point your iPhone camera at this code, then tap the banner. Or copy the link.</p>
              <div className="field">
                <label htmlFor="phone-url">Or open this on your phone</label>
                <input id="phone-url" readOnly value={phone.url} onFocus={(e) => e.currentTarget.select()} />
              </div>
              <button type="button" onClick={() => navigator.clipboard?.writeText(phone.url).catch(() => {})}>Copy link</button>
            </div>
          </div>
          <p className="hint">The link includes your access token — treat it like a password (anyone on your Wi-Fi with it can see your search snapshot; your full profile stays on this computer). If the address doesn't load on your phone (e.g. you're on a VPN), use this PC's Wi-Fi IPv4 address instead of the one shown.</p>
        </>
      ) : (
        <p className="hint">Determining your local network address… (the bridge server must be running).</p>
      )}
    </div>
  );
}
