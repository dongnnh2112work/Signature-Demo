/** A glint that crosses a star now and then, clipped to the star's own shape. */
export function LedStarGlint({
  src,
  delay = 0,
  hidden = false,
}: {
  src: string;
  delay?: number;
  hidden?: boolean;
}) {
  return (
    <div
      className="led-glint pointer-events-none absolute inset-0"
      aria-hidden
      style={{
        WebkitMaskImage: `url(${src})`,
        maskImage: `url(${src})`,
        opacity: hidden ? 0.001 : 1,
      }}
    >
      <div className="led-glint-band" style={{ animationDelay: `${delay}s` }} />
    </div>
  );
}
