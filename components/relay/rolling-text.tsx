import styles from "./relay.module.css";

/**
 * Text whose characters roll in when they change (tabular digits), with plain
 * CSS: each slot re-keys on its character. Read as one piece by assistive
 * tech; the glyphs are decoration. Reduced motion shows the characters at once.
 */
export function RollingText({ text, className }: { text: string; className?: string }) {
  const chars = [...text];
  return (
    <span role="img" aria-label={text} className={`${styles.rolling} ${className ?? ""}`}>
      {chars.map((char, index) => (
        // Slots are keyed from the right so the seconds digit keeps its slot as the length changes.
        <span key={chars.length - index} aria-hidden="true" className={styles.rollSlot}>
          <span key={char} className={styles.rollChar}>
            {char}
          </span>
        </span>
      ))}
    </span>
  );
}
