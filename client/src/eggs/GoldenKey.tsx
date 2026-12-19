/** The key that Goth's skeleton hands over. */
export function GoldenKey() {
  return (
    <svg className="key" viewBox="0 0 60 24" aria-hidden="true">
      <defs>
        <linearGradient id="key-gold" x2="0" y2="1">
          <stop stopColor="#fff0a8" /><stop offset="0.45" stopColor="#f2bd3a" /><stop offset="1" stopColor="#a8660f" />
        </linearGradient>
      </defs>
      <g fill="url(#key-gold)" stroke="#5c3506" strokeWidth="1.200" strokeLinejoin="round">
        <path fillRule="evenodd" d="M11 1.500c2.400 0 4.200 1.300 4.900 3.200 2 .2 3.600 1.600 3.900 3.600 1.500.7 2.400 2.100 2.400 3.700s-.9 3-2.400 3.700c-.3 2-1.900 3.400-3.900 3.600-.7 1.900-2.500 3.200-4.900 3.200s-4.200-1.300-4.900-3.200c-2-.2-3.600-1.600-3.900-3.600C.9 15 .5 13.600.5 12s.4-3 1.700-3.700c.3-2 1.900-3.400 3.900-3.600.7-1.900 2.500-3.200 4.900-3.200Zm0 6a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Z" />
        <path d="M22 10h32.500c2 0 3.500.9 3.500 2s-1.500 2-3.500 2H54v6h-3.500v-2.500h-2.800V20H44v-6H22Z" />
        <path d="M24.500 8h3v8h-3z" />
      </g>
    </svg>
  );
}
