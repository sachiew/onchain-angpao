"use client";

import { use, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { address, isAddress, type Address } from "@solana/kit";
import {
  ANGPAO_ERROR__ALREADY_CLAIMED,
  ANGPAO_ERROR__EXPIRED,
  ANGPAO_ERROR__SOLD_OUT,
  GateKind,
  SplitMode,
} from "../../generated/angpao";
import { useAngpao } from "../../lib/hooks/use-angpao";
import { useClaim, useClaimer } from "../../lib/hooks/use-claim";
import { useFiat, usePrices } from "../../lib/hooks/use-prices";
import { useNow } from "../../lib/hooks/use-now";
import { useWallet } from "../../lib/wallet/context";
import { useInstantWallet } from "../../lib/wallet/instant";
import { useCluster } from "../../components/cluster-context";
import { OpenEnvelope } from "../../components/open-envelope";
import { Envelope } from "../../components/envelope";
import { Reveal } from "../../components/reveal";
import { ClaimFeed } from "../../components/claim-feed";
import { CurrencySelect } from "../../components/currency-select";
import { BurnerPanel } from "../../components/burner-panel";
import { CoinGeckoAttribution } from "../../components/coingecko-attribution";
import { VideoEmbed } from "../../components/video-embed";
import { splitMessage } from "../../lib/video";
import { getTheme } from "../../lib/themes";
import { angpaoStatus } from "../../lib/angpao";
import { buildFeed, claimOf } from "../../lib/feed";
import { countdownT, useLang, useT, type Dict } from "../../lib/i18n";
import { formatSol, lamportsToSol } from "../../lib/split";
import { fiatCodeFromBytes, formatFiat, fromMinor } from "../../lib/fiat";
import { angpaoErrorCode, parseTransactionError } from "../../lib/errors";
import { ellipsify } from "../../lib/explorer";
import { GaslessError, type ClaimSigner } from "../../lib/gasless";

export default function AngpaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const pda: Address | null = isAddress(id) ? address(id) : null;
  const t = useT();
  if (!pda) return <Centered>{t.claim.badLink}</Centered>;
  return <ClaimView pda={pda} />;
}

function ClaimView({ pda }: { pda: Address }) {
  const { data, isLoading, error, mutate } = useAngpao(pda);
  const { connectors, connect, status, signer } = useWallet();
  const instant = useInstantWallet();
  const { active } = useClaimer();
  const { claim, isClaiming, gasless } = useClaim(pda);
  const { getExplorerUrl } = useCluster();
  const { prices } = usePrices();
  const [fiat] = useFiat();
  const now = useNow();
  const [opened, setOpened] = useState(false);
  const [justClaimed, setJustClaimed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const t = useT();
  const [lang] = useLang();

  // `undefined` = not loaded yet (or the RPC failed); `null` = the account really doesn't exist.
  if (data === undefined)
    return (
      <Centered>
        {error && !isLoading ? t.claim.offline : t.claim.loading}
      </Centered>
    );
  if (data === null)
    return (
      <Centered>
        <p className="text-lg font-semibold text-foreground">{t.claim.goneTitle}</p>
        <p className="mt-1">{t.claim.goneBody}</p>
      </Centered>
    );

  const theme = getTheme(data.theme);
  const { greeting, video } = splitMessage(data.message);
  const me = active?.address;
  const { left, expired, soldOut } = angpaoStatus(data, now);
  const feed = buildFeed(data);
  const mine = claimOf(data, me);
  const solPrice = prices?.solana?.[fiat];
  const toFiat = (l: bigint) => (solPrice ? formatFiat(lamportsToSol(l) * solPrice, fiat) : null);

  const createdFiat = fiatCodeFromBytes(data.fiatCode);
  const createdValue =
    createdFiat && data.fiatTotalMinor > 0n ? formatFiat(fromMinor(data.fiatTotalMinor, createdFiat), createdFiat) : null;
  const headline = createdValue ?? `${formatSol(data.totalLamports)} SOL`;
  const modeLabel = data.mode === SplitMode.Lucky ? t.common.lucky : t.common.equal;
  const claimable = !mine && !soldOut && !expired;
  const showOpen = opened || !!mine;
  const needsPassphrase = data.gateKind === GateKind.Passphrase;
  const inviteOnly = data.gateKind === GateKind.Allowlist;

  /** Wait until the live account shows our claim (the subscription usually beats this). */
  async function awaitClaim(who: Address) {
    for (let i = 0; i < 30; i++) {
      const fresh = await mutate();
      if (fresh && fresh.claims.some((c) => c.claimer === who)) return true;
      await new Promise((r) => setTimeout(r, 1500));
    }
    return false;
  }

  async function onClaim(claimer: ClaimSigner) {
    if (needsPassphrase && !passphrase.trim()) return toast.error(t.claim.enterPassFirst);
    try {
      await claim(claimer, needsPassphrase ? passphrase : undefined);
      setJustClaimed(true);
      if (!(await awaitClaim(claimer.address))) toast(t.claim.slowConfirm);
    } catch (e) {
      const code = angpaoErrorCode(e);
      const gcode = e instanceof GaslessError ? e.code : undefined;
      if (code === ANGPAO_ERROR__ALREADY_CLAIMED || gcode === "AlreadyClaimed") {
        await mutate();
        toast(t.claim.alreadyClaimed);
      } else if (code === ANGPAO_ERROR__SOLD_OUT || gcode === "SoldOut") {
        await mutate();
        toast.error(t.claim.soClose);
      } else if (code === ANGPAO_ERROR__EXPIRED || gcode === "Expired") {
        toast.error(t.claim.justExpired);
      } else {
        toast.error(e instanceof GaslessError ? e.message : parseTransactionError(e));
      }
    }
  }

  async function onCreateInstant() {
    setCreating(true);
    try {
      const s = await instant.create();
      await onClaim(s);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t.claim.walletFailed);
    } finally {
      setCreating(false);
    }
  }

  const primaryBtn =
    "w-full rounded-xl bg-white py-3.5 text-base font-extrabold text-black shadow-lg transition active:scale-[0.98] disabled:opacity-70";

  return (
    <div className="mx-auto max-w-md space-y-8 pt-8">
      {/* Status strip */}
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">
          {soldOut ? t.claim.soldOut : expired ? t.common.expired : t.claim.left(left, data.numPackets)}
        </span>
        <span className="flex items-center gap-2 text-muted">
          {!soldOut && !expired && <span className="tabular-nums">⏳ {countdownT(t, Number(data.expiryTs) - now, lang)}</span>}
          <CurrencySelect />
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-accent">
        <div
          className="h-full rounded-full bg-[#c8102e] transition-all duration-700"
          style={{ width: `${(data.claimedCount / data.numPackets) * 100}%` }}
        />
      </div>

      {/* Envelope */}
      {claimable || mine ? (
        <OpenEnvelope
          theme={theme}
          open={showOpen}
          onOpen={() => setOpened(true)}
          closedLabel={headline}
          subLabel={`${t.common.packets(data.numPackets)} · ${modeLabel}`}
          message={greeting}
          canOpen={claimable}
        >
          {mine ? (
            <Reveal
              theme={theme}
              primary={toFiat(mine.amount) ?? `${formatSol(mine.amount, 6)} SOL`}
              secondary={toFiat(mine.amount) ? `${formatSol(mine.amount, 6)} SOL · ${t.claim.inYourWallet}` : t.claim.inYourWallet}
              celebrate={justClaimed}
              luckiest={mine.luckiest}
            />
          ) : (
            <div className="space-y-4 py-2 text-center">
              <p className="text-lg font-bold leading-snug">{greeting}</p>
              {inviteOnly && <p className="text-xs opacity-85">{t.claim.inviteOnly}</p>}
              {needsPassphrase && (
                <input
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder={t.claim.passPlaceholder}
                  className="w-full rounded-xl bg-white/90 px-4 py-3 text-center text-sm font-semibold text-black outline-none placeholder:text-black/40"
                />
              )}
              {active ? (
                <div className="space-y-2">
                  <button onClick={() => onClaim(active)} disabled={isClaiming} className={primaryBtn}>
                    {isClaiming ? t.claim.claiming : t.claim.claimMine}
                  </button>
                  <p className="text-[11px] opacity-80">
                    {t.claim.into(active.kind === "wallet" ? active.label : t.claim.instantLabel, ellipsify(active.address, 4))}
                    {gasless !== false ? t.claim.noGas : ""}
                  </p>
                </div>
              ) : (
                <WalletChoice
                  connectors={connectors}
                  connect={connect}
                  connecting={status === "connecting"}
                  onInstant={onCreateInstant}
                  instantBusy={creating || isClaiming}
                  instantLabel={instant.provider === "privy" ? t.claim.instantSocial : t.claim.instantBurner}
                  t={t}
                />
              )}
            </div>
          )}
        </OpenEnvelope>
      ) : (
        <div className="space-y-4 text-center">
          <div className="mx-auto w-56 opacity-80 grayscale-[35%]">
            <Envelope theme={theme} amountLabel={headline} subLabel={`${t.common.packets(data.numPackets)} · ${modeLabel}`} float={false} />
          </div>
          <p className="text-lg font-bold">
            {soldOut ? t.claim.allClaimed : t.claim.hasExpired}
          </p>
        </div>
      )}

      {/* The sender's video: autoplays right after the claim tap, otherwise tap to play. */}
      {mine && video && (
        <div className="space-y-2">
          <p className="text-center text-xs font-semibold uppercase tracking-wider text-muted">{t.claim.videoFromSender}</p>
          <VideoEmbed videoId={video.id} start={video.start} autoplay={justClaimed} title={t.claim.videoFromSender} />
        </div>
      )}

      {mine && active?.kind === "burner" && <BurnerPanel address={active.address} />}

      {/* Value: at creation vs now */}
      <div className="space-y-1 text-center text-xs text-muted">
        <p>
          {t.claim.solTotal(formatSol(data.totalLamports))}
          {createdValue ? t.claim.atCreation(createdValue) : ""}
          {toFiat(data.totalLamports) ? t.claim.now(toFiat(data.totalLamports)!) : ""}
        </p>
        <CoinGeckoAttribution />
      </div>

      {/* Live feed */}
      <section className="rounded-2xl border border-border bg-card">
        <header className="flex items-center justify-between border-b border-border-low px-4 py-3">
          <h2 className="text-sm font-bold">{t.claim.liveClaims}</h2>
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" /> {t.claim.live}
          </span>
        </header>
        <div className="px-2">
          <ClaimFeed entries={feed} me={me} now={now} fiat={fiat} solPrice={solPrice} />
        </div>
      </section>

      {signer?.address === data.creator && (
        <Link
          href="/dashboard"
          className="block rounded-xl border border-border bg-card px-4 py-3 text-center text-sm font-semibold hover:bg-accent"
        >
          {t.claim.youSent}
          {soldOut || expired ? t.claim.refundOnDash : t.claim.manageOnDash}
        </Link>
      )}

      <p className="text-center text-xs">
        <a className="text-muted underline" target="_blank" rel="noopener noreferrer" href={getExplorerUrl(`/address/${pda}`)}>
          {t.common.viewOnchain}
        </a>
      </p>
    </div>
  );
}

function WalletChoice({
  connectors,
  connect,
  connecting,
  onInstant,
  instantBusy,
  instantLabel,
  t,
}: {
  connectors: { id: string; name: string; icon?: string }[];
  connect: (id: string) => Promise<void>;
  connecting: boolean;
  onInstant: () => void;
  instantBusy: boolean;
  instantLabel: string;
  t: Dict;
}) {
  const here = typeof window !== "undefined" ? window.location.href : "";
  const enc = encodeURIComponent(here);
  const walletBtn =
    "flex w-full items-center gap-3 rounded-xl bg-white/95 px-4 py-3 text-sm font-bold text-black transition active:scale-[0.98] disabled:opacity-60";
  return (
    <div className="space-y-3 text-left">
      <button
        onClick={onInstant}
        disabled={instantBusy}
        className="w-full rounded-xl bg-white py-3.5 text-center text-base font-extrabold text-black shadow-lg transition active:scale-[0.98] disabled:opacity-70"
      >
        {instantBusy ? t.claim.instantBusy : t.claim.instantCta}
        <span className="block text-[11px] font-semibold opacity-60">{instantLabel}</span>
      </button>

      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider opacity-70">
        <span className="h-px flex-1 bg-current opacity-30" /> {t.claim.orWallet} <span className="h-px flex-1 bg-current opacity-30" />
      </div>

      {connectors.length > 0 ? (
        connectors.map((c) => (
          <button key={c.id} disabled={connecting} onClick={() => connect(c.id).catch(() => {})} className={walletBtn}>
            {/* eslint-disable-next-line @next/next/no-img-element -- wallet-standard data: URI icon */}
            {c.icon && <img src={c.icon} alt="" className="h-6 w-6 rounded" />}
            {c.name}
          </button>
        ))
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <a className={`${walletBtn} justify-center`} href={`https://phantom.app/ul/browse/${enc}?ref=${enc}`}>
            Phantom
          </a>
          <a className={`${walletBtn} justify-center`} href={`https://solflare.com/ul/v1/browse/${enc}?ref=${enc}`}>
            Solflare
          </a>
        </div>
      )}
      <p className="text-center text-[11px] opacity-75">{t.claim.weCoverFees}</p>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="pt-24 text-center text-muted">{children}</div>;
}
