import type { UpdatesView } from "./useUpdates";
import { Button } from "../../components/Button";

const describe = (view: UpdatesView): string => {
  const s = view.state;
  switch (s.status) {
    case "checking":
      return "Checking for updates…";
    case "latest":
      return "You have the latest version.";
    case "downloading":
      return `Downloading ${s.version}${s.percent !== undefined ? ` (${s.percent}%)` : ""}…`;
    case "ready":
      return view.waiting ? `Update ${s.version} ready. Restarts after the submission finishes.` : `Update ${s.version} ready.`;
    case "error":
      return s.reason;
    default:
      return "";
  }
};

/** Settings → About this app (spec 0007). */
export function AboutApp({ view, classes }: { view: UpdatesView; classes: { section: string; heading: string; intro: string; inline: string; muted: string } }) {
  const busy = view.state.status === "checking" || view.state.status === "downloading";
  return (
    <section className={classes.section} aria-labelledby="about-app">
      <h2 id="about-app" className={classes.heading}>
        About this app
      </h2>
      <p className={classes.intro}>Version {view.version ?? "…"}. The app checks for updates when it opens and every 2 hours.</p>
      <div className={classes.inline}>
        {view.state.status === "ready" && !view.waiting ? (
          <Button variant="primary" onClick={view.restart}>
            Restart to update
          </Button>
        ) : (
          <Button disabled={busy} onClick={view.check}>
            Check for updates
          </Button>
        )}
        <span role="status" className={classes.muted}>
          {describe(view)}
        </span>
      </div>
    </section>
  );
}
