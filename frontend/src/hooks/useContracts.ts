import { useState, useEffect, useCallback } from 'react'
import { ethers } from 'ethers'
import MarketFactoryABI from '../abis/MarketFactory.json'
import PredictionMarketABI from '../abis/PredictionMarket.json'

// ── Update this after running: npx hardhat run scripts/deploy.ts ──────────────
export const FACTORY_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3'

export interface MarketData {
  address: string
  id: number
  title: string
  description: string
  category: string
  yesPrice: number   // 0–1
  noPrice: number    // 0–1
  volume: string     // ETH string
  liquidity: string  // ETH string
  daysLeft: number
  resolved: boolean
  outcome: number    // 0=Unresolved 1=Yes 2=No 3=Invalid
  state: number      // 0=Active 1=Paused 2=Resolved
  yesTokenAddress: string
  noTokenAddress: string
  feePercent: number
  resolutionTime: number
}

export function useContracts() {
  const [provider, setProvider] = useState<ethers.BrowserProvider | null>(null)
  const [signer, setSigner] = useState<ethers.JsonRpcSigner | null>(null)
  const [account, setAccount] = useState<string>('')
  const [chainId, setChainId] = useState<number>(0)
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const connect = useCallback(async () => {
    // Prioritize MetaMask (window.ethereum) because OKX Wallet blocks localhost connections
    const providerObj = (window as any).ethereum || (window as any).okxwallet;
    if (!providerObj) {
      setError('No Web3 wallet found. Please install MetaMask.')
      return
    }
    try {
      const prov = new ethers.BrowserProvider(providerObj)
      await prov.send('eth_requestAccounts', [])
      
      const sign = await prov.getSigner()
      const addr = await sign.getAddress()
      const net = await prov.getNetwork()
      setProvider(prov)
      setSigner(sign)
      setAccount(addr)
      setChainId(Number(net.chainId))
    } catch (e: any) {
      if (e.code === 4001 || e.code === 'ACTION_REJECTED' || (e.message && e.message.includes('rejected'))) {
        setError('Connection rejected. Please open your wallet and accept the request. (Raw: ' + e.message + ')')
      } else {
        setError(e.message)
      }
    }
  }, [])

  const getFactory = useCallback((signerOrProvider: ethers.Signer | ethers.Provider) =>
    new ethers.Contract(FACTORY_ADDRESS, MarketFactoryABI.abi, signerOrProvider),
  [])

  const getMarket = useCallback((address: string, signerOrProvider: ethers.Signer | ethers.Provider) =>
    new ethers.Contract(address, PredictionMarketABI.abi, signerOrProvider),
  [])

  const fetchMarkets = useCallback(async (prov: ethers.Provider) => {
    setLoading(true)
    setError('')
    try {
      // Verify contract exists before calling it
      const code = await prov.getCode(FACTORY_ADDRESS)
      if (code === '0x') {
        // Contract not deployed on this network — silently use demo data
        setMarkets([])
        setLoading(false)
        return
      }
      const factory = getFactory(prov)
      const count = Number(await factory.getMarketCount())
      const list: MarketData[] = []

      for (let i = 0; i < count; i++) {
        const addr = await factory.getMarket(i)
        const m = getMarket(addr, prov)

        const [info, state, outcome, yesPrice, noPrice, volume, liquidity,
               yesToken, noToken, feePercent, resolutionTime] = await Promise.all([
          m.info(),
          m.state(),
          m.outcome(),
          m.getYesPrice(),
          m.getNoPrice(),
          m.volumeTotal(),
          m.yesReserve().then((y: bigint) => m.noReserve().then((n: bigint) => y + n)),
          m.yesToken(),
          m.noToken(),
          m.feePercent(),
          m.info().then((i: any) => i.resolutionTime),
        ])

        const now = Math.floor(Date.now() / 1000)
        const rt = Number(resolutionTime || info.resolutionTime)
        const daysLeft = rt > now ? Math.floor((rt - now) / 86400) : 0

        list.push({
          address: addr,
          id: i,
          title: info.title,
          description: info.description,
          category: info.category,
          yesPrice: Number(yesPrice) / 1e18,
          noPrice: Number(noPrice) / 1e18,
          volume: ethers.formatEther(volume),
          liquidity: ethers.formatEther(liquidity),
          daysLeft,
          resolved: Number(state) === 2,
          outcome: Number(outcome),
          state: Number(state),
          yesTokenAddress: yesToken,
          noTokenAddress: noToken,
          feePercent: Number(feePercent),
          resolutionTime: rt,
        })
      }
      setMarkets(list)
    } catch (e: any) {
      // Don't surface contract errors — fall back to demo data silently
      console.warn('Contract fetch failed, using demo data:', e.message)
      setMarkets([])
    } finally {
      setLoading(false)
    }
  }, [getFactory, getMarket])

  useEffect(() => {
    if (provider) fetchMarkets(provider)
  }, [provider, fetchMarkets])

  // ── Actions ────────────────────────────────────────────────────────────────

  const createMarket = useCallback(async (
    title: string, description: string, category: string,
    resolutionTime: number, feePercent: number, initialLiquidity: string
  ) => {
    if (!signer) throw new Error('Not connected')
    const factory = getFactory(signer)
    const tx = await factory.createMarket(
      title, description, category, resolutionTime, feePercent,
      { value: ethers.parseEther(initialLiquidity) }
    )
    await tx.wait()
    if (provider) await fetchMarkets(provider)
  }, [signer, provider, getFactory, fetchMarkets])

  const buyShares = useCallback(async (
    marketAddress: string, isYes: boolean, sharesEth: string, maxCostEth: string
  ) => {
    if (!signer) throw new Error('Not connected')
    const m = getMarket(marketAddress, signer)
    const shares = ethers.parseEther(sharesEth)
    const maxCost = ethers.parseEther(maxCostEth)
    const tx = await m.buyShares(isYes, shares, maxCost, { value: maxCost })
    await tx.wait()
    if (provider) await fetchMarkets(provider)
  }, [signer, provider, getMarket, fetchMarkets])

  const sellShares = useCallback(async (
    marketAddress: string, isYes: boolean, sharesEth: string
  ) => {
    if (!signer) throw new Error('Not connected')
    const m = getMarket(marketAddress, signer)
    const shares = ethers.parseEther(sharesEth)
    const tx = await m.sellShares(isYes, shares, 0)
    await tx.wait()
    if (provider) await fetchMarkets(provider)
  }, [signer, provider, getMarket, fetchMarkets])

  const addLiquidity = useCallback(async (marketAddress: string, amountEth: string) => {
    if (!signer) throw new Error('Not connected')
    const m = getMarket(marketAddress, signer)
    const tx = await m.addLiquidity({ value: ethers.parseEther(amountEth) })
    await tx.wait()
    if (provider) await fetchMarkets(provider)
  }, [signer, provider, getMarket, fetchMarkets])

  const removeLiquidity = useCallback(async (marketAddress: string, lpAmount: string) => {
    if (!signer) throw new Error('Not connected')
    const m = getMarket(marketAddress, signer)
    const tx = await m.removeLiquidity(ethers.parseEther(lpAmount))
    await tx.wait()
    if (provider) await fetchMarkets(provider)
  }, [signer, provider, getMarket, fetchMarkets])

  const claimPayout = useCallback(async (marketAddress: string) => {
    if (!signer) throw new Error('Not connected')
    const m = getMarket(marketAddress, signer)
    const tx = await m.claimPayout()
    await tx.wait()
    if (provider) await fetchMarkets(provider)
  }, [signer, provider, getMarket, fetchMarkets])

  const getUserBalances = useCallback(async (marketAddress: string) => {
    if (!signer || !account) return { yes: '0', no: '0', lp: '0', claimable: '0' }
    const m = getMarket(marketAddress, signer)
    const [yesAddr, noAddr, lp, claimable] = await Promise.all([
      m.yesToken(), m.noToken(),
      m.liquidityShares(account),
      m.getClaimableAmount(account),
    ])
    const yesToken = new ethers.Contract(yesAddr, ['function balanceOf(address) view returns (uint256)'], signer)
    const noToken  = new ethers.Contract(noAddr,  ['function balanceOf(address) view returns (uint256)'], signer)
    const [yesBal, noBal] = await Promise.all([yesToken.balanceOf(account), noToken.balanceOf(account)])
    return {
      yes: ethers.formatEther(yesBal),
      no: ethers.formatEther(noBal),
      lp: ethers.formatEther(lp),
      claimable: ethers.formatEther(claimable),
    }
  }, [signer, account, getMarket])

  const calculateBuyCost = useCallback(async (marketAddress: string, isYes: boolean, sharesEth: string) => {
    if (!provider) return '0'
    try {
      const m = getMarket(marketAddress, provider)
      const [cost] = await m.calculateBuyCost(isYes, ethers.parseEther(sharesEth))
      return ethers.formatEther(cost)
    } catch { return '0' }
  }, [provider, getMarket])

  return {
    account, chainId, markets, loading, error,
    connect, fetchMarkets: () => provider && fetchMarkets(provider),
    createMarket, buyShares, sellShares,
    addLiquidity, removeLiquidity, claimPayout,
    getUserBalances, calculateBuyCost,
    isConnected: !!account,
  }
}
