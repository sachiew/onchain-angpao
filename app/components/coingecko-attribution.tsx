/** Text attribution for price data (Coingecko API terms ask for "Powered by Coingecko API"). */
export function CoingeckoAttribution({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noopener noreferrer"
      className={`text-[11px] text-muted underline-offset-2 hover:underline ${className}`}
    >
      Powered by Coingecko API
    </a>
  );
}
