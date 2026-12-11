import { useEffect, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import { isPkceValue } from "@bc/core";

/**
 * #/desktop-sign-in?port=…&state=…&challenge=… (spec 0004). Reached from the desktop app, after the
 * person has signed in here: makes a one-time code for the app and hands it to the app's small server
 * on this computer. Only 127.0.0.1 is ever used, so the code can't be sent anywhere else.
 */
export function DesktopSignIn({ api, query }: { api: ApiClient; query: string }) {
  const [problem, setProblem] = useState<string | undefined>();

  useEffect(() => {
    const params = new URLSearchParams(query);
    const port = Number(params.get("port"));
    const state = params.get("state") ?? "";
    const challenge = params.get("challenge") ?? "";
    if (!Number.isInteger(port) || port < 1024 || port > 65535 || !/^[\w-]{8,128}$/.test(state) || !isPkceValue(challenge)) {
      setProblem("This sign-in link isn't complete. Go back to the desktop app and click Sign in again.");
      return;
    }
    api.createDesktopCode(challenge).then(
      (code) => window.location.assign(`http://127.0.0.1:${port}/callback?${new URLSearchParams({ code, state })}`),
      () => setProblem("Couldn't sign in the desktop app. Go back to it and click Sign in again."),
    );
  }, [api, query]);

  return (
    <main style={{ display: "grid", placeContent: "center", minHeight: "90vh", padding: 24, textAlign: "center" }}>
      <h1 style={{ fontSize: "1.4rem", margin: "0 0 8px" }}>{problem ? "That didn't work" : "Signing in to the desktop app…"}</h1>
      <p role={problem ? "alert" : "status"} style={{ margin: 0 }}>
        {problem ?? "One moment. You'll see a page saying you're signed in."}
      </p>
    </main>
  );
}
