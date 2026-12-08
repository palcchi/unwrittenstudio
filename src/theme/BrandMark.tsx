export function BrandMark({ size = 32, inverse = false }: { size?: number; inverse?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" fill="none" role="img" aria-label="Unwritten Studio">
    <path d="M10 11v16.5C10 35.5 15.6 41 24 41c8.4 0 14-5.5 14-13.5V11" stroke={inverse ? '#FFFFFF' : '#23232A'} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M38 11v13" stroke={inverse ? '#ACA2FF' : '#7666F8'} strokeWidth="8" strokeLinecap="round"/>
  </svg>;
}
