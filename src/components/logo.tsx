/** The Cubik mark: a cube seen corner-on. Same artwork as public/logo.svg. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      <path fill="#ffd11a" d="M32 5 54.5 17.4 32 29.8 9.5 17.4Z" />
      <path fill="#bf1329" d="M57 22.2V46.2L34.4 58.8V34.6Z" />
      <path fill="#1558d6" d="M7 22.2V46.2L29.6 58.8V34.6Z" />
    </svg>
  );
}
