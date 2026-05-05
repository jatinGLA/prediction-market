// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./OutcomeToken.sol";

/**
 * @title PredictionMarket
 * @notice Binary prediction market using a Constant Product AMM (x*y=k).
 *         Supports trading Yes/No shares, liquidity provision, fee collection,
 *         market resolution, and payout claims.
 */
contract PredictionMarket {
    // ─── Enums ───────────────────────────────────────────────────────────────
    enum Outcome { Unresolved, Yes, No, Invalid }
    enum MarketState { Active, Paused, Resolved }

    // ─── State ────────────────────────────────────────────────────────────────
    struct MarketInfo {
        string title;
        string description;
        string category;
        uint256 resolutionTime;
        address creator;
        uint256 createdAt;
    }

    MarketInfo public info;
    MarketState public state;
    Outcome public outcome;

    OutcomeToken public yesToken;
    OutcomeToken public noToken;

    uint256 public yesReserve;
    uint256 public noReserve;

    uint256 public liquidityTotal;
    mapping(address => uint256) public liquidityShares;

    uint256 public feesAccumulated;
    uint256 public feePercent; // basis points, e.g. 200 = 2%
    uint256 public volumeTotal;

    mapping(address => bool) public hasClaimed;

    address public oracle;
    address public admin;

    // ─── Events ───────────────────────────────────────────────────────────────
    event Trade(
        address indexed trader,
        bool indexed isYes,
        bool indexed isBuy,
        uint256 shares,
        uint256 cost,
        uint256 fee,
        uint256 newYesReserve,
        uint256 newNoReserve,
        uint256 newVolume
    );
    event LiquidityAdded(address indexed provider, uint256 amount, uint256 lpMinted, uint256 totalLiquidity);
    event LiquidityRemoved(address indexed provider, uint256 lpBurned, uint256 amountReturned, uint256 totalLiquidity);
    event MarketResolved(Outcome indexed outcome, uint256 timestamp);
    event PayoutClaimed(address indexed user, uint256 amount);
    event MarketPaused();
    event MarketUnpaused();

    // ─── Errors ───────────────────────────────────────────────────────────────
    error NotOracle();
    error NotAdmin();
    error AlreadyResolved();
    error NotResolved();
    error ResolutionTooEarly();
    error MarketNotActive();
    error InsufficientBalance();
    error SlippageExceeded();
    error AlreadyClaimed();
    error ZeroAmount();
    error InvalidOutcome();
    error InvalidCategory();

    // ─── Reentrancy guard ─────────────────────────────────────────────────────
    uint256 private _locked = 1;
    modifier nonReentrant() {
        require(_locked == 1, "Reentrant");
        _locked = 2;
        _;
        _locked = 1;
    }

    modifier onlyOracle() { if (msg.sender != oracle) revert NotOracle(); _; }
    modifier onlyAdmin()  { if (msg.sender != admin)  revert NotAdmin();  _; }
    modifier onlyActive() { if (state != MarketState.Active) revert MarketNotActive(); _; }

    // ─── Valid categories ─────────────────────────────────────────────────────
    function _validCategory(string memory cat) internal pure returns (bool) {
        bytes32 h = keccak256(bytes(cat));
        return h == keccak256("Crypto")        ||
               h == keccak256("Technology")    ||
               h == keccak256("Sports")        ||
               h == keccak256("Entertainment") ||
               h == keccak256("Politics")      ||
               h == keccak256("Science");
    }

    // ─── Constructor ──────────────────────────────────────────────────────────
    constructor(
        string memory _title,
        string memory _description,
        string memory _category,
        uint256 _resolutionTime,
        uint256 _feePercent,
        address _oracle,
        address _admin
    ) payable {
        if (!_validCategory(_category)) revert InvalidCategory();
        require(_resolutionTime > block.timestamp, "Resolution in past");
        require(_feePercent <= 500, "Fee too high"); // max 5%

        info = MarketInfo({
            title: _title,
            description: _description,
            category: _category,
            resolutionTime: _resolutionTime,
            creator: msg.sender,
            createdAt: block.timestamp
        });

        feePercent = _feePercent;
        oracle = _oracle;
        admin = _admin;
        state = MarketState.Active;
        outcome = Outcome.Unresolved;

        yesToken = new OutcomeToken(
            string(abi.encodePacked(_title, " YES")),
            "YES",
            address(this)
        );
        noToken = new OutcomeToken(
            string(abi.encodePacked(_title, " NO")),
            "NO",
            address(this)
        );

        // Seed initial liquidity if provided
        if (msg.value > 0) {
            _seedLiquidity(msg.sender, msg.value);
        }
    }

    // ─── Internal: seed initial liquidity ────────────────────────────────────
    function _seedLiquidity(address provider, uint256 amount) internal {
        // Start with equal reserves
        yesReserve = amount / 2;
        noReserve  = amount / 2;
        uint256 lp = amount;
        liquidityTotal += lp;
        liquidityShares[provider] += lp;
        emit LiquidityAdded(provider, amount, lp, liquidityTotal);
    }

    // ─── AMM helpers ──────────────────────────────────────────────────────────
    function sqrt(uint256 x) internal pure returns (uint256 y) {
        if (x == 0) return 0;
        uint256 z = (x + 1) / 2;
        y = x;
        while (z < y) {
            y = z;
            z = (x / z + z) / 2;
        }
    }

    function _calculateBuyCost(uint256 Y, uint256 N, uint256 S) internal pure returns (uint256 C) {
        uint256 YN = Y + N;
        uint256 bSq;
        uint256 minusB;
        bool bIsNeg = S > YN;
        if (bIsNeg) {
            uint256 bAbs = S - YN;
            bSq = bAbs * bAbs;
            minusB = bAbs;
        } else {
            uint256 bAbs = YN - S;
            bSq = bAbs * bAbs;
        }
        uint256 discriminant = bSq + 4 * S * N;
        uint256 root = sqrt(discriminant);
        if (bIsNeg) {
            C = (minusB + root) / 2 + 1;
        } else {
            uint256 bAbs = YN - S;
            require(root >= bAbs, "Math error");
            C = (root - bAbs) / 2 + 1;
        }
    }

    function _calculateSellPayout(uint256 Y, uint256 N, uint256 S) internal pure returns (uint256 C) {
        uint256 sum = Y + N + S;
        uint256 discriminant = sum * sum - 4 * S * N;
        uint256 root = sqrt(discriminant);
        require(sum >= root, "Math error");
        C = (sum - root) / 2;
    }

    /// @notice Price of Yes shares scaled by 1e18
    function getYesPrice() public view returns (uint256) {
        if (yesReserve == 0 && noReserve == 0) return 0.5e18;
        return (noReserve * 1e18) / (yesReserve + noReserve);
    }

    /// @notice Price of No shares scaled by 1e18
    function getNoPrice() public view returns (uint256) {
        if (yesReserve == 0 && noReserve == 0) return 0.5e18;
        return (yesReserve * 1e18) / (yesReserve + noReserve);
    }

    /**
     * @notice Calculate ETH cost to buy `shares` of the chosen outcome.
     * @param buyYes  true = buy Yes, false = buy No
     * @param shares  number of outcome tokens (18 decimals)
     */
    function calculateBuyCost(bool buyYes, uint256 shares) public view returns (uint256 cost, uint256 fee) {
        require(shares > 0, "Zero shares");
        uint256 Y = buyYes ? yesReserve : noReserve;
        uint256 N = buyYes ? noReserve : yesReserve;
        uint256 rawCost = _calculateBuyCost(Y, N, shares);
        fee = (rawCost * feePercent) / 10000;
        cost = rawCost + fee;
    }

    /**
     * @notice Calculate ETH payout for selling `shares` of the chosen outcome.
     */
    function calculateSellPayout(bool sellYes, uint256 shares) public view returns (uint256 payout, uint256 fee) {
        require(shares > 0, "Zero shares");
        uint256 Y = sellYes ? yesReserve : noReserve;
        uint256 N = sellYes ? noReserve : yesReserve;
        uint256 rawPayout = _calculateSellPayout(Y, N, shares);
        fee = (rawPayout * feePercent) / 10000;
        payout = rawPayout - fee;
    }

    // ─── Trading ──────────────────────────────────────────────────────────────

    /**
     * @notice Buy Yes or No shares.
     * @param buyYes   true = buy Yes shares
     * @param shares   exact number of shares to receive
     * @param maxCost  revert if cost exceeds this (slippage protection)
     */
    function buyShares(bool buyYes, uint256 shares, uint256 maxCost)
        external payable nonReentrant onlyActive returns (uint256 cost)
    {
        if (shares == 0) revert ZeroAmount();
        uint256 fee;
        uint256 rawCost;
        
        uint256 Y = buyYes ? yesReserve : noReserve;
        uint256 N = buyYes ? noReserve : yesReserve;
        rawCost = _calculateBuyCost(Y, N, shares);
        fee = (rawCost * feePercent) / 10000;
        cost = rawCost + fee;

        if (cost > maxCost) revert SlippageExceeded();
        if (msg.value < cost) revert InsufficientBalance();

        uint256 dy = (Y * rawCost) / (N + rawCost);
        
        if (buyYes) {
            yesReserve -= dy;
            noReserve  += rawCost;
        } else {
            noReserve  -= dy;
            yesReserve += rawCost;
        }

        feesAccumulated += fee;
        volumeTotal += cost;

        uint256 sharesToMint = rawCost + dy;
        require(sharesToMint >= shares * 999 / 1000, "Math error");
        
        if (buyYes) yesToken.mint(msg.sender, sharesToMint);
        else        noToken.mint(msg.sender, sharesToMint);

        if (msg.value > cost) {
            (bool ok,) = msg.sender.call{value: msg.value - cost}("");
            require(ok, "Refund failed");
        }

        emit Trade(msg.sender, buyYes, true, sharesToMint, cost, fee, yesReserve, noReserve, volumeTotal);
    }

    /**
     * @notice Sell Yes or No shares.
     * @param sellYes   true = sell Yes shares
     * @param shares    number of shares to sell
     * @param minPayout revert if payout is below this (slippage protection)
     */
    function sellShares(bool sellYes, uint256 shares, uint256 minPayout)
        external nonReentrant onlyActive returns (uint256 payout)
    {
        if (shares == 0) revert ZeroAmount();

        OutcomeToken token = sellYes ? yesToken : noToken;
        if (token.balanceOf(msg.sender) < shares) revert InsufficientBalance();

        uint256 Y = sellYes ? yesReserve : noReserve;
        uint256 N = sellYes ? noReserve : yesReserve;
        uint256 rawPayout = _calculateSellPayout(Y, N, shares);
        uint256 fee = (rawPayout * feePercent) / 10000;
        payout = rawPayout - fee;
        
        if (payout < minPayout) revert SlippageExceeded();

        token.burn(msg.sender, shares);

        uint256 dy = shares - rawPayout;
        if (sellYes) {
            yesReserve += dy;
            noReserve  -= rawPayout;
        } else {
            noReserve  += dy;
            yesReserve -= rawPayout;
        }

        feesAccumulated += fee;
        volumeTotal += payout;

        (bool ok,) = msg.sender.call{value: payout}("");
        require(ok, "Transfer failed");

        emit Trade(msg.sender, sellYes, false, shares, payout, fee, yesReserve, noReserve, volumeTotal);
    }

    // ─── Liquidity ────────────────────────────────────────────────────────────

    /// @notice Add liquidity to the market pool.
    function addLiquidity() external payable nonReentrant onlyActive returns (uint256 lpMinted) {
        if (msg.value == 0) revert ZeroAmount();

        if (liquidityTotal == 0) {
            _seedLiquidity(msg.sender, msg.value);
            return msg.value;
        }

        uint256 totalPool = yesReserve + noReserve + feesAccumulated;
        lpMinted = (msg.value * liquidityTotal) / totalPool;

        // Add proportionally to both reserves
        uint256 yesAdd = (msg.value * yesReserve) / totalPool;
        uint256 noAdd  = msg.value - yesAdd;
        yesReserve += yesAdd;
        noReserve  += noAdd;

        liquidityTotal += lpMinted;
        liquidityShares[msg.sender] += lpMinted;

        emit LiquidityAdded(msg.sender, msg.value, lpMinted, liquidityTotal);
    }

    /// @notice Remove liquidity from the market pool.
    function removeLiquidity(uint256 lpAmount) external nonReentrant returns (uint256 amountReturned) {
        if (lpAmount == 0) revert ZeroAmount();
        if (liquidityShares[msg.sender] < lpAmount) revert InsufficientBalance();

        uint256 totalPool = yesReserve + noReserve + feesAccumulated;
        amountReturned = (lpAmount * totalPool) / liquidityTotal;

        liquidityShares[msg.sender] -= lpAmount;
        liquidityTotal -= lpAmount;

        // Reduce reserves proportionally
        uint256 yesRemove = (lpAmount * yesReserve) / (liquidityTotal + lpAmount);
        uint256 noRemove  = (lpAmount * noReserve)  / (liquidityTotal + lpAmount);
        if (yesReserve >= yesRemove) yesReserve -= yesRemove;
        if (noReserve  >= noRemove)  noReserve  -= noRemove;

        (bool ok,) = msg.sender.call{value: amountReturned}("");
        require(ok, "Transfer failed");

        emit LiquidityRemoved(msg.sender, lpAmount, amountReturned, liquidityTotal);
    }

    /// @notice Get the ETH value of a provider's LP position.
    function getLiquidityValue(address provider) external view returns (uint256) {
        if (liquidityTotal == 0) return 0;
        uint256 totalPool = yesReserve + noReserve + feesAccumulated;
        return (liquidityShares[provider] * totalPool) / liquidityTotal;
    }

    // ─── Resolution ───────────────────────────────────────────────────────────

    /// @notice Oracle resolves the market.
    function resolveMarket(Outcome _outcome) external onlyOracle {
        if (state == MarketState.Resolved) revert AlreadyResolved();
        if (block.timestamp < info.resolutionTime) revert ResolutionTooEarly();
        if (_outcome == Outcome.Unresolved) revert InvalidOutcome();

        state = MarketState.Resolved;
        outcome = _outcome;

        emit MarketResolved(_outcome, block.timestamp);
    }

    /// @notice Claim payout after resolution.
    function claimPayout() external nonReentrant returns (uint256 payout) {
        if (state != MarketState.Resolved) revert NotResolved();
        if (hasClaimed[msg.sender]) revert AlreadyClaimed();

        hasClaimed[msg.sender] = true;

        uint256 yesBalance = yesToken.balanceOf(msg.sender);
        uint256 noBalance  = noToken.balanceOf(msg.sender);

        if (outcome == Outcome.Yes) {
            payout = yesBalance; // 1 ETH per winning token (1e18 scale)
            if (yesBalance > 0) yesToken.burn(msg.sender, yesBalance);
            if (noBalance  > 0) noToken.burn(msg.sender, noBalance);
        } else if (outcome == Outcome.No) {
            payout = noBalance;
            if (yesBalance > 0) yesToken.burn(msg.sender, yesBalance);
            if (noBalance  > 0) noToken.burn(msg.sender, noBalance);
        } else {
            // Invalid: proportional refund
            uint256 totalShares = yesToken.totalSupply() + noToken.totalSupply();
            if (totalShares > 0) {
                uint256 userShares = yesBalance + noBalance;
                uint256 totalPool  = yesReserve + noReserve;
                payout = (userShares * totalPool) / totalShares;
            }
            if (yesBalance > 0) yesToken.burn(msg.sender, yesBalance);
            if (noBalance  > 0) noToken.burn(msg.sender, noBalance);
        }

        if (payout > 0) {
            (bool ok,) = msg.sender.call{value: payout}("");
            require(ok, "Transfer failed");
        }

        emit PayoutClaimed(msg.sender, payout);
    }

    /// @notice Preview claimable amount for a user.
    function getClaimableAmount(address user) external view returns (uint256) {
        if (state != MarketState.Resolved || hasClaimed[user]) return 0;
        uint256 yesBalance = yesToken.balanceOf(user);
        uint256 noBalance  = noToken.balanceOf(user);
        if (outcome == Outcome.Yes) return yesBalance;
        if (outcome == Outcome.No)  return noBalance;
        // Invalid
        uint256 totalShares = yesToken.totalSupply() + noToken.totalSupply();
        if (totalShares == 0) return 0;
        uint256 totalPool = yesReserve + noReserve;
        return ((yesBalance + noBalance) * totalPool) / totalShares;
    }

    // ─── Admin ────────────────────────────────────────────────────────────────

    function pause() external onlyAdmin {
        require(state == MarketState.Active, "Not active");
        state = MarketState.Paused;
        emit MarketPaused();
    }

    function unpause() external onlyAdmin {
        require(state == MarketState.Paused, "Not paused");
        state = MarketState.Active;
        emit MarketUnpaused();
    }

    // ─── View helpers ─────────────────────────────────────────────────────────

    function getDaysLeft() external view returns (uint256) {
        if (block.timestamp >= info.resolutionTime) return 0;
        return (info.resolutionTime - block.timestamp) / 1 days;
    }

    function getMarketData() external view returns (
        string memory title,
        string memory category,
        uint256 yesPrice,
        uint256 noPrice,
        uint256 volume,
        uint256 liquidity,
        uint256 daysLeft,
        bool resolved,
        Outcome currentOutcome
    ) {
        title    = info.title;
        category = info.category;
        yesPrice = getYesPrice();
        noPrice  = getNoPrice();
        volume   = volumeTotal;
        liquidity = yesReserve + noReserve;
        daysLeft = block.timestamp >= info.resolutionTime ? 0 : (info.resolutionTime - block.timestamp) / 1 days;
        resolved = state == MarketState.Resolved;
        currentOutcome = outcome;
    }

    // ─── Struct for batch queries ─────────────────────────────────────────────
    struct MarketData {
        uint256 id;
        string title;
        string category;
        uint256 yesPrice;
        uint256 noPrice;
        uint256 volume;
        uint256 liquidity;
        uint256 resolutionTime;
        bool resolved;
        Outcome currentOutcome;
    }

    function getMarketDataStruct(uint256 id) external view returns (MarketData memory) {
        return MarketData({
            id: id,
            title: info.title,
            category: info.category,
            yesPrice: getYesPrice(),
            noPrice: getNoPrice(),
            volume: volumeTotal,
            liquidity: yesReserve + noReserve,
            resolutionTime: info.resolutionTime,
            resolved: state == MarketState.Resolved,
            currentOutcome: outcome
        });
    }

    receive() external payable {}
}
