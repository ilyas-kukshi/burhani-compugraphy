import { Button } from "../../../components/Button";
import styles from "./ReadyToPay.module.css";

interface Props {
  count: number;
  totalInr: number;
  desktop: boolean;
  onPayAll: () => void;
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function ReadyToPay({ count, totalInr, desktop, onPayAll }: Props) {
  return (
    <section aria-labelledby="ready-to-pay-title" className={styles.panel}>
      <h2 id="ready-to-pay-title" className={styles.title}>
        Ready to pay
      </h2>
      {count === 0 ? (
        <p className={styles.empty}>Nothing approved yet. Approve submitted applications to pay them here.</p>
      ) : (
        <>
          <p className={styles.total}>{inr.format(totalInr)}</p>
          <p className={styles.count}>
            {count} approved {count === 1 ? "application" : "applications"}
          </p>
          {desktop ? (
            <Button variant="primary" onClick={onPayAll} className={styles.pay}>
              Pay all approved
            </Button>
          ) : (
            <p className={styles.note}>Payment runs in the desktop app.</p>
          )}
        </>
      )}
    </section>
  );
}
