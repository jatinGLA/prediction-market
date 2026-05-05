import type { HardhatUserConfig } from "hardhat/config";
import hardhatEthers from "@nomicfoundation/hardhat-ethers";

const mapIterProto = Object.getPrototypeOf((new Map()).values());
const IteratorPrototype = Object.getPrototypeOf(mapIterProto);
if (!IteratorPrototype.flatMap) {
  IteratorPrototype.flatMap = function* (mapper: any) {
    for (const item of this) {
      const mapped = mapper(item);
      if (mapped != null && typeof mapped[Symbol.iterator] === 'function') {
        yield* mapped;
      } else {
        yield mapped;
      }
    }
  };
}
if (!IteratorPrototype.toArray) {
  IteratorPrototype.toArray = function() {
    return Array.from(this as any);
  };
}
if (!Array.prototype.flatMap) {
  Array.prototype.flatMap = function(mapper) {
    return this.map(mapper).flat();
  }
}

const config: HardhatUserConfig = {
  plugins: [hardhatEthers],
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
};

export default config;
