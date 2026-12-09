/** Logo Tiendix: isotipo + wordmark en Space Grotesk (texto real, así usa la fuente cargada). */
export function Logo({ dark = false, size = 30 }: { dark?: boolean; size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.3 }}>
      <img src={dark ? '/isotipo-oscuro.svg' : '/isotipo.svg'} alt="" width={size} height={size} />
      <span style={{ fontFamily: 'var(--display)', fontWeight: 700, fontSize: size * 0.8, letterSpacing: '-0.03em', color: dark ? '#fff' : 'var(--ink)' }}>tiendix</span>
    </span>
  );
}
