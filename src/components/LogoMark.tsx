/** The app's mark (a curve and today's point), in the current text color. Same drawing as public/icons. */
export default function LogoMark({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="40 40 432 432" fill="none" className={className} aria-hidden="true">
      <path d="M92 350C150 350 160 236 226 236S300 300 336 268S384 180 404 150" stroke="currentColor" strokeWidth="56" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="404" cy="150" r="50" fill="currentColor" />
    </svg>
  );
}
