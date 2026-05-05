import { useState } from 'react'

const CATEGORIES = ['Crypto', 'Technology', 'Sports', 'Entertainment', 'Politics', 'Science']

interface Props {
  onClose: () => void
  onCreate: (
    title: string, description: string, category: string,
    resolutionTime: number, feePercent: number, initialLiquidity: string
  ) => Promise<void>
}

export default function CreateMarketModal({ onClose, onCreate }: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('Crypto')
  const [days, setDays] = useState('30')
  const [fee, setFee] = useState('200')
  const [liquidity, setLiquidity] = useState('0.1')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function handle() {
    if (!title.trim()) { setMsg('Title is required'); return }
    setBusy(true); setMsg('')
    try {
      const resolutionTime = Math.floor(Date.now() / 1000) + parseInt(days) * 86400
      await onCreate(title, description, category, resolutionTime, parseInt(fee), liquidity)
      setMsg('Market created!')
      setTimeout(onClose, 1200)
    } catch (e: any) {
      const errMsg = e.reason || e.message;
      if (errMsg.toLowerCase().includes('insufficient funds')) {
        setMsg('Error: Insufficient ETH balance. Please get test ETH or switch to the correct network in MetaMask.');
      } else {
        setMsg('Error: ' + errMsg);
      }
    } finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-gray-200">
          <h2 className="text-gray-900 font-bold text-lg">Create Market</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900 text-xl">✕</button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-gray-600 text-xs mb-1 block">Market Question *</label>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Will Bitcoin reach $100k by end of 2026?"
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 placeholder-gray-400 shadow-sm"
            />
          </div>

          <div>
            <label className="text-gray-600 text-xs mb-1 block">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={2}
              placeholder="Additional context..."
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 placeholder-gray-400 resize-none shadow-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-gray-600 text-xs mb-1 block">Category</label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 shadow-sm"
              >
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-gray-600 text-xs mb-1 block">Duration (days)</label>
              <input
                type="number"
                min="1"
                value={days}
                onChange={e => setDays(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 shadow-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-gray-600 text-xs mb-1 block">Fee (basis pts, 200=2%)</label>
              <input
                type="number"
                min="10"
                max="500"
                value={fee}
                onChange={e => setFee(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 shadow-sm"
              />
            </div>
            <div>
              <label className="text-gray-600 text-xs mb-1 block">Initial Liquidity (ETH)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={liquidity}
                onChange={e => setLiquidity(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 shadow-sm"
              />
            </div>
          </div>

          {/* Summary */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs text-gray-500 space-y-1">
            <div className="flex justify-between"><span>Resolution in</span><span className="text-gray-900 font-semibold">{days} days</span></div>
            <div className="flex justify-between"><span>Trading fee</span><span className="text-gray-900 font-semibold">{(parseInt(fee || '0') / 100).toFixed(1)}%</span></div>
            <div className="flex justify-between"><span>Initial liquidity</span><span className="text-gray-900 font-semibold">{liquidity} ETH</span></div>
          </div>

          <button
            onClick={handle}
            disabled={busy}
            className="w-full py-3 rounded-xl bg-red-800 hover:bg-red-900 disabled:opacity-40 text-white font-bold text-sm transition-all shadow-sm"
          >
            {busy ? 'Creating...' : 'Create Market'}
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
