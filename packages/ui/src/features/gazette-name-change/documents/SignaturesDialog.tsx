import { useEffect, useRef, useState } from "react";
import type { SignatureBox } from "@bc/contracts";
import type { DocumentCheck } from "@bc/core";
import { Button } from "../../../components/Button";
import styles from "./SignaturesDialog.module.css";

const TITLE: Record<SignatureBox, string> = { old_name: "Signature in the old name", new_name: "Signature in the new name", guardian: "Guardian's signature" };
const PROBLEM = {
  no_form: "The app couldn't find the form on this scan, so it can't check the signatures itself.",
  wrong_shape: "This scan doesn't match the form's shape (cut off or stretched?), so the app can't check the signatures itself.",
  faint: "This scan is too faint for the app to check the signatures itself.",
} as const;

export interface SignaturesDialogProps {
  boxes: Array<{ box: SignatureBox; check: DocumentCheck }>;
  image: (box: SignatureBox) => Promise<string | undefined>;
  canMark: boolean;
  problem?: keyof typeof PROBLEM | undefined;
  onMark: (box: SignatureBox, signed: boolean) => Promise<void>;
  onClose: () => void;
}

/** Each signature box cropped from the scan, large, with Signed / Not signed for the unclear ones (spec 0004). */
export function SignaturesDialog({ boxes, image, canMark, problem, onMark, onClose }: SignaturesDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [images, setImages] = useState<Partial<Record<SignatureBox, string | null>>>({});

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    }
    let live = true;
    for (const { box } of boxes) void image(box).then((src) => live && setImages((m) => ({ ...m, [box]: src ?? null })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="signatures-title" onClose={onClose} onCancel={onClose}>
      <h2 id="signatures-title" className={styles.title}>
        Signatures on the application form
      </h2>
      {problem && <p className={styles.problem}>{PROBLEM[problem]} Look at each one and mark it.</p>}
      <ul className={styles.boxes}>
        {boxes.map(({ box, check }) => (
          <li key={box} className={styles.box}>
            <h3 className={styles.boxTitle}>
              {TITLE[box]}
              <span className={styles.state} data-status={check.status}>
                {check.status === "ok" ? "Signed" : check.status === "decide" ? "Not sure" : check.status === "problem" ? "Missing" : ""}
              </span>
            </h3>
            {images[box] ? (
              <img className={styles.crop} src={images[box]!} alt={`${TITLE[box]}, cropped from the scan`} />
            ) : (
              <p className={styles.noImage}>{images[box] === null ? "This part of the scan can't be shown." : "Loading…"}</p>
            )}
            {canMark && (check.status === "decide" || check.by) && (
              <div className={styles.buttons}>
                <Button variant="secondary" onClick={() => void onMark(box, true)}>
                  Signed
                </Button>
                <Button variant="quiet" onClick={() => void onMark(box, false)}>
                  Not signed
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className={styles.footer}>
        <Button
          variant="primary"
          onClick={() => {
            ref.current?.close?.();
            onClose();
          }}
        >
          Done
        </Button>
      </div>
    </dialog>
  );
}
