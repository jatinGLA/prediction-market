const fs = require('fs');
const file = 'frontend/src/data/demoMarkets.ts';
let code = fs.readFileSync(file, 'utf8');
code = code.replace(/address: '0x([0-9a-f]+)'/g, (match, hex) => {
  return "address: '0x" + hex.padStart(40, '0') + "'";
});
fs.writeFileSync(file, code);
