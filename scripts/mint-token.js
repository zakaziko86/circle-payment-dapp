require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { v4: uuidv4 } = require('uuid');

const API_KEY = process.env.CIRCLE_API_KEY;
const ENTITY_SECRET = process.env.ENTITY_SECRET;
const WALLET_ID = process.env.WALLET_ID;
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
const WALLET_ADDRESS = process.env.EVM_WALLET_ADDRESS;
const BASE = 'https://api.circle.com';

const TO = process.argv[2] || WALLET_ADDRESS;
const AMOUNT = process.argv[3] || '1000000000000000000000'; // 1000 tokens (18 decimals)

if (!CONTRACT_ADDRESS || !WALLET_ID) {
  console.error('ERROR: CONTRACT_ADDRESS and WALLET_ID required in .env');
  console.error('Deploy token first: npm run deploy-token');
  process.exit(1);
}

async function api(path, options = {}) {
  const url = `${BASE}${path}`;
  const headers = {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    ...options.headers,
  };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(`API ${path}: ${JSON.stringify(data)}`);
  return data;
}

async function main() {
  console.log(`\n=== Mint Tokens ===\n`);
  console.log(`Contract: ${CONTRACT_ADDRESS}`);
  console.log(`To: ${TO}`);
  console.log(`Amount: ${AMOUNT} (${parseInt(AMOUNT) / 1e18} tokens)\n`);

  const res = await api('/v1/w3s/developer/transactions/contractExecution', {
    method: 'POST',
    body: JSON.stringify({
      walletId: WALLET_ID,
      contractAddress: CONTRACT_ADDRESS,
      abiFunctionSignature: 'mintTo(address,uint256)',
      abiParameters: [TO, AMOUNT],
      fee: {
        type: 'level',
        config: { feeLevel: 'MEDIUM' },
      },
      idempotencyKey: uuidv4(),
      entitySecretCipherText: ENTITY_SECRET,
    }),
  });

  const tx = res.data;
  if (tx?.id) {
    console.log(`Mint transaction submitted!`);
    console.log(`Transaction ID: ${tx.id}`);
    console.log(`State: ${tx.state}`);
    console.log(`\nCheck status at Circle Console or use the API.`);
  } else {
    console.log('Response:', JSON.stringify(res.data, null, 2));
  }
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
