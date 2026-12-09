import styles from "./HoverText.module.scss";

type HoverTextProps = {
  text: string;
  className?: string;
};

/**
 * Renders a sentence where each letter lifts and lights up under the pointer,
 * with its neighbours following a little behind, so sweeping the mouse across
 * the line makes a wave.
 *
 * Screen readers get the plain sentence from the visually hidden copy; the
 * split-letter copy is aria-hidden so it is never read one letter at a time.
 * Words are wrapped as unbreakable units so lines still break between words,
 * never in the middle of one. Pure CSS: no client JavaScript.
 */
export const HoverText = ({ text, className }: HoverTextProps) => {
  const words = text.split(" ");

  return (
    <span className={className}>
      <span className={styles.srOnly}>{text}</span>
      <span aria-hidden="true">
        {words.map((word, w) => (
          <span key={w}>
            <span className={styles.word}>
              {Array.from(word).map((char, c) => (
                <span key={c} className={styles.char}>
                  {char}
                </span>
              ))}
            </span>
            {w < words.length - 1 && " "}
          </span>
        ))}
      </span>
    </span>
  );
};
