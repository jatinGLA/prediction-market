import { useState, useEffect } from 'react'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import MarketCard from './components/MarketCard'
import TradeModal from './components/TradeModal'
import LiquidityModal from './components/LiquidityModal'
import CreateMarketModal from './components/CreateMarketModal'
import { useContracts } from './hooks/useContracts'
import { DEMO_MARKETS } from './data/demoMarkets'
import type { MarketData } from './hooks/useContracts'

const SORT_OPTIONS = ['Trending', 'Volume', 'Liquidity', 'Closing Soon', 'Newest']

export default function App() {
  const {
    account, chainId, markets: liveMarkets, loading, error,
    connect, fetchMarkets,
    createMarket, buyShares, sellShares,
    addLiquidity, removeLiquidity, claimPayout,
    getUserBalances, calculateBuyCost,
    isConnected,
  } = useContracts()

  // Show live markets when connected, demo markets otherwise
  const markets: MarketData[] = isConnected && liveMarkets.length > 0 ? liveMarkets : DEMO_MARKETS

  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('Trending')
  const [search, setSearch] = useState('')
  const [tradeMarket, setTradeMarket] = useState<MarketData | null>(null)
  const [liquidityMarket, setLiquidityMarket] = useState<MarketData | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [userBals, setUserBals] = useState({ yes: '0', no: '0', lp: '0', claimable: '0' })

  useEffect(() => {
    const m = tradeMarket || liquidityMarket
    if (!m || !isConnected) return
    getUserBalances(m.address).then(setUserBals)
  }, [tradeMarket, liquidityMarket, isConnected, getUserBalances])

  const filtered = markets
    .filter(m => category === 'All' || m.category === category)
    .filter(m => !search || m.title.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'Volume')       return parseFloat(b.volume) - parseFloat(a.volume)
      if (sort === 'Liquidity')    return parseFloat(b.liquidity) - parseFloat(a.liquidity)
      if (sort === 'Closing Soon') return a.daysLeft - b.daysLeft
      if (sort === 'Newest')       return b.id - a.id
      return b.id - a.id
    })

  const stats = {
    total: markets.length,
    active: markets.filter(m => m.state === 0).length,
    volume: markets.reduce((s, m) => s + parseFloat(m.volume), 0).toFixed(2),
  }

  return (
    <div className="min-h-screen bg-slate-50 text-gray-900">
      <Header account={account} chainId={chainId} onConnect={connect} />

      <div className="flex">
        <Sidebar
          selected={category}
          onSelect={setCategory}
          onCreateClick={() => setShowCreate(true)}
          isConnected={isConnected}
        />

        <main className="flex-1 p-6 min-w-0">

          {/* Demo mode banner */}
          {!isConnected && (
            <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-6 text-sm">
              <div className="flex items-center gap-2 text-red-800">
                <span>👁️</span>
                <span>Viewing demo data — connect MetaMask to trade with real contracts</span>
              </div>
              <button
                onClick={connect}
                className="px-3 py-1.5 bg-red-800 hover:bg-red-900 text-white text-xs font-semibold rounded-lg transition-all shrink-0"
              >
                Connect
              </button>
            </div>
          )}

          {/* Wrong Network banner */}
          {isConnected && chainId !== 31337 && chainId !== 0 && (
            <div className="flex items-center justify-between bg-red-100 border border-red-400 rounded-xl px-4 py-3 mb-6 text-sm shadow-sm">
              <div className="flex items-center gap-2 text-red-900 font-bold">
                <span className="text-xl">⚠️</span>
                <span>Wrong Network! Your OKX Wallet is NOT connected to the local node. Please open your wallet, go to Networks &gt; Add Custom Network, and set RPC URL to http://127.0.0.1:8545 and Chain ID to 31337.</span>
              </div>
            </div>
          )}

          {/* Stats bar */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            {[
              { label: 'Total Markets', value: stats.total },
              { label: 'Active Markets', value: stats.active },
              { label: 'Total Volume', value: `${stats.volume} ETH` },
            ].map(s => (
              <div key={s.label} className="bg-white border border-gray-200 shadow-sm rounded-xl p-4">
                <div className="text-gray-500 text-xs">{s.label}</div>
                <div className="text-gray-900 text-xl font-bold mt-1">{s.value}</div>
              </div>
            ))}
          </div>

          {/* Search + Sort */}
          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search markets..."
              className="flex-1 bg-white border border-gray-200 shadow-sm rounded-xl px-4 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 placeholder-gray-400"
            />
            <div className="flex gap-2 flex-wrap">
              {SORT_OPTIONS.map(s => (
                <button
                  key={s}
                  onClick={() => setSort(s)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold shadow-sm transition-all ${
                    sort === s
                      ? 'bg-red-800 text-white'
                      : 'bg-white border border-gray-200 text-gray-600 hover:border-red-800 hover:text-red-800'
                  }`}
                >
                  {s}
                </button>
              ))}
              {isConnected && (
                <button
                  onClick={() => fetchMarkets?.()}
                  className="px-3 py-2 rounded-lg text-xs font-semibold shadow-sm bg-white border border-gray-200 text-gray-600 hover:border-red-800 hover:text-red-800 transition-all"
                >
                  ↻ Refresh
                </button>
              )}
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 text-red-800 text-sm">
              {error}
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-red-800 border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {/* Category heading */}
          {!loading && (
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-gray-900 font-semibold text-lg">
                {category === 'All' ? 'All Markets' : category}
                <span className="text-gray-500 text-sm font-normal ml-2">({filtered.length})</span>
              </h2>
            </div>
          )}

          {/* Market grid */}
          {!loading && filtered.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filtered.map(m => (
                <MarketCard
                  key={m.address}
                  market={m}
                  onTrade={setTradeMarket}
                  onLiquidity={setLiquidityMarket}
                  onClaim={setTradeMarket}
                  isConnected={isConnected}
                />
              ))}
            </div>
          )}

          {/* Empty filtered state */}
          {!loading && filtered.length === 0 && (
            <div className="bg-white border border-gray-200 shadow-sm rounded-2xl p-12 text-center">
              <div className="text-4xl mb-3">📭</div>
              <p className="text-gray-500 text-sm">No markets match your filter.</p>
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      {tradeMarket && (
        <TradeModal
          market={tradeMarket}
          onClose={() => setTradeMarket(null)}
          userBalances={userBals}
          onBuy={(isYes, shares, maxCost) => buyShares(tradeMarket.address, isYes, shares, maxCost)}
          onSell={(isYes, shares) => sellShares(tradeMarket.address, isYes, shares)}
          onClaim={() => claimPayout(tradeMarket.address)}
          calcCost={(isYes, shares) => calculateBuyCost(tradeMarket.address, isYes, shares)}
        />
      )}

      {liquidityMarket && (
        <LiquidityModal
          market={liquidityMarket}
          onClose={() => setLiquidityMarket(null)}
          userBalances={userBals}
          onAdd={amount => addLiquidity(liquidityMarket.address, amount)}
          onRemove={lp => removeLiquidity(liquidityMarket.address, lp)}
        />
      )}

      {showCreate && (
        <CreateMarketModal
          onClose={() => setShowCreate(false)}
          onCreate={createMarket}
        />
      )}
    </div>
  )
}
