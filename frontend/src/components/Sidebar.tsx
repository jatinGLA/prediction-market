const categories = ['All', 'Crypto', 'Technology', 'Sports', 'Entertainment', 'Politics', 'Science']

const icons: Record<string, string> = {
  All: '🌐', Crypto: '₿', Technology: '💻', Sports: '⚽',
  Entertainment: '🎬', Politics: '🏛️', Science: '🔬',
}

interface SidebarProps {
  selected: string
  onSelect: (cat: string) => void
  onCreateClick: () => void
  isConnected: boolean
}

export default function Sidebar({ selected, onSelect, onCreateClick, isConnected }: SidebarProps) {
  return (
    <aside className="w-64 border-r border-gray-200 bg-white p-4 hidden lg:block h-[calc(100vh-73px)] sticky top-[73px]">
      <div className="space-y-1 mb-8">
        <button
          onClick={onCreateClick}
          disabled={!isConnected}
          className="w-full py-3 rounded-xl bg-red-800 hover:bg-red-900 disabled:opacity-40 disabled:hover:bg-red-800 text-white text-sm font-bold transition-all shadow-sm"
        >
          + Create Market
        </button>
      </div>

      <p className="text-gray-500 text-xs uppercase tracking-widest mb-3 px-2">Categories</p>
      <nav className="space-y-1">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => onSelect(cat)}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition-all ${
              selected === cat
                ? 'bg-red-50 text-red-800 font-semibold border border-red-200'
                : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 border border-transparent'
            }`}
          >
            <span>{icons[cat]}</span>
            <span>{cat}</span>
          </button>
        ))}
      </nav>
    </aside>
  )
}
