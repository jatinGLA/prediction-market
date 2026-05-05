import type { MarketData } from '../hooks/useContracts'

const categoryEmoji: Record<string, string> = {
  Crypto: '₿', Technology: '💻', Sports: '⚽',
  Entertainment: '🎬', Politics: '🏛️', Science: '🔬',
}

const outcomeLabel = ['', 'YES ✓', 'NO ✓', 'INVALID']
const outcomeColor = ['', 'text-green-600', 'text-red-600', 'text-yellow-600']

interface Props {
  market: MarketData
  onTrade: (market: MarketData) => void
  onLiquidity: (market: MarketData) => void
  onClaim: (market: MarketData) => void
  isConnected: boolean
}

export default function MarketCard({ market, onTrade, onLiquidity, onClaim, isConnected }: Props) {

  const yesW = `${(market.yesPrice * 100).toFixed(1)}%`
  const noW  = `${(market.noPrice  * 100).toFixed(1)}%`

  const stateLabel = market.state === 1 ? 'PAUSED' : market.resolved ? 'RESOLVED' : 'LIVE'
  const stateColor = market.state === 1 ? 'bg-yellow-100 text-yellow-800' :
                     market.resolved    ? 'bg-gray-200 text-gray-600' :
                                          'bg-green-100 text-green-800'

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden hover:border-red-800 hover:shadow-md transition-all group">
      {/* Top banner */}
      <div className="h-2 bg-gradient-to-r from-red-800 to-red-600" />

      <div className="p-5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{categoryEmoji[market.category] ?? '📊'}</span>
            <div>
              <span className="text-xs text-gray-500 uppercase tracking-wide">{market.category}</span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${stateColor}`}>{stateLabel}</span>
                {!market.resolved && <span className="text-xs text-gray-500">{market.daysLeft}d left</span>}
              </div>
            </div>
          </div>
          {market.resolved && market.outcome > 0 && (
            <span className={`text-sm font-bold ${outcomeColor[market.outcome]}`}>
              {outcomeLabel[market.outcome]}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-gray-900 font-semibold text-sm leading-snug mb-4 line-clamp-2 min-h-[2.5rem]">
          {market.title}
        </h3>

        {/* Probability bar */}
        <div className="mb-4">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-green-600 font-semibold">YES {yesW}</span>
            <span className="text-red-600 font-semibold">NO {noW}</span>
          </div>
          <div className="h-2 rounded-full bg-gray-200 overflow-hidden flex">
            <div
              className="h-full bg-gradient-to-r from-green-500 to-green-400 transition-all duration-500"
              style={{ width: yesW }}
            />
            <div className="h-full flex-1 bg-gradient-to-r from-red-400 to-red-500" />
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2 mb-4 text-center">
          {[
            { label: 'Volume', value: `${parseFloat(market.volume).toFixed(3)} ETH` },
            { label: 'Liquidity', value: `${parseFloat(market.liquidity).toFixed(3)} ETH` },
            { label: 'Fee', value: `${(market.feePercent / 100).toFixed(1)}%` },
          ].map(s => (
            <div key={s.label} className="bg-gray-50 border border-gray-200 rounded-lg p-2">
              <div className="text-gray-500 text-xs">{s.label}</div>
              <div className="text-gray-900 text-xs font-semibold mt-0.5">{s.value}</div>
            </div>
          ))}
        </div>

        {/* Action buttons */}
        {market.resolved ? (
          <button
            onClick={() => onClaim(market)}
            disabled={!isConnected}
            className="w-full py-2 rounded-lg bg-red-800 hover:bg-red-900 disabled:opacity-40 text-white text-sm font-semibold transition-all"
          >
            Claim Payout
          </button>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onTrade(market)}
                disabled={!isConnected || market.state !== 0}
                className="py-2 rounded-lg bg-green-50 hover:bg-green-600 border border-green-200 hover:border-green-500 text-green-700 hover:text-white text-sm font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Buy YES
              </button>
              <button
                onClick={() => onTrade(market)}
                disabled={!isConnected || market.state !== 0}
                className="py-2 rounded-lg bg-red-50 hover:bg-red-600 border border-red-200 hover:border-red-500 text-red-700 hover:text-white text-sm font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Buy NO
              </button>
            </div>
            <button
              onClick={() => onLiquidity(market)}
              disabled={!isConnected || market.state !== 0}
              className="w-full py-2 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-600 hover:text-gray-900 text-sm font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              + Add Liquidity
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
