import { useState } from 'react'
import type { MarketData } from '../hooks/useContracts'

interface Props {
  market: MarketData
  onClose: () => void
  onAdd: (amount: string) => Promise<void>
  onRemove: (lpAmount: string) => Promise<void>
  userBalances: { yes: string; no: string; lp: string; claimable: string }
}

export default function LiquidityModal({ market, onClose, onAdd, onRemove, userBalances }: Props) {
  const [tab, setTab] = useState<'add' | 'remove'>('add')
  const [amount, setAmount] = useState('0.1')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function handle() {
    setBusy(true); setMsg('')
    try {
      if (tab === 'add') await onAdd(amount)
      else await onRemove(amount)
      setMsg(tab === 'add' ? 'Liquidity added!' : 'Liquidity removed!')
    } catch (e: any) {
      setMsg('Error: ' + (e.reason || e.message))
    } finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-gray-200">
          <h2 className="text-gray-900 font-bold">Liquidity</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900 text-xl">✕</button>
        </div>

        <div className="flex border-b border-gray-200">
          {(['add', 'remove'] as const).map(t => (
            <button
              key={t}
              onClick={() => { setTab(t); setMsg('') }}
              className={`flex-1 py-3 text-sm font-semibold capitalize transition-all ${
                tab === t ? 'text-red-800 border-b-2 border-red-800' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              {t === 'add' ? '+ Add' : '− Remove'}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4">
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Your LP tokens</span>
              <span className="text-gray-900 font-semibold">{parseFloat(userBalances.lp).toFixed(4)}</span>
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-gray-500">Pool liquidity</span>
              <span className="text-gray-900 font-semibold">{parseFloat(market.liquidity).toFixed(4)} ETH</span>
            </div>
          </div>

          <div>
            <label className="text-gray-600 text-xs mb-1 block">
              {tab === 'add' ? 'ETH to add' : 'LP tokens to remove'}
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                className="flex-1 bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 shadow-sm"
              />
              {tab === 'remove' && (
                <button
                  onClick={() => setAmount(userBalances.lp)}
                  className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-gray-600 text-xs hover:border-red-800 hover:text-red-800 transition-all shadow-sm"
                >
                  Max
                </button>
              )}
            </div>
          </div>

          <button
            onClick={handle}
            disabled={busy || !amount || parseFloat(amount) <= 0}
            className="w-full py-3 rounded-xl bg-red-800 hover:bg-red-900 disabled:opacity-40 text-white font-bold text-sm transition-all shadow-sm"
          >
            {busy ? 'Processing...' : tab === 'add' ? 'Add Liquidity' : 'Remove Liquidity'}
          </button>

          {msg && (
            <div className={`text-sm text-center rounded-lg p-2 ${
              msg.startsWith('Error') ? 'bg-red-50 border border-red-200 text-red-800' : 'bg-green-50 border border-green-200 text-green-800'
            }`}>
              {msg}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
