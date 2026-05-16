require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { v4: uuidv4 } = require('uuid');

const API_KEY = process.env.CIRCLE_API_KEY;
const ENTITY_SECRET = process.env.ENTITY_SECRET;
const WALLET_ID = process.env.WALLET_ID;
const WALLET_ADDRESS = process.env.EVM_WALLET_ADDRESS;
const TOKEN_NAME = process.env.TOKEN_NAME || 'ZakToken';
const TOKEN_SYMBOL = process.env.TOKEN_SYMBOL || 'ZKT';
const BLOCKCHAIN = process.env.BLOCKCHAIN || 'ETH-SEPOLIA';
const BASE = 'https://api.circle.com';

const ERC20_TEMPLATE_ID = 'a1b74add-23e0-4712-88d1-6b3009e85a86';

if (!WALLET_ID || !WALLET_ADDRESS) {
  console.error('ERROR: WALLET_ID and EVM_WALLET_ADDRESS required in .env');
  console.error('Run: npm run setup');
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
  console.log('\n=== Deploy ERC-20 Token ===\n');
  console.log(`Token: ${TOKEN_NAME} (${TOKEN_SYMBOL})`);
  console.log(`Blockchain: ${BLOCKCHAIN}`);
  console.log(`Wallet: ${WALLET_ID}`);
  console.log(`Admin: ${WALLET_ADDRESS}\n`);

  // Step 1: Deploy from template
  const deployRes = await api('/v1/scp/contract/template/deploy', {
    method: 'POST',
    body: JSON.stringify({
      templateId: ERC20_TEMPLATE_ID,
      blockchain: BLOCKCHAIN,
      name: TOKEN_NAME,
      walletId: WALLET_ID,
      templateParameters: {
        name: TOKEN_NAME,
        symbol: TOKEN_SYMBOL,
        defaultAdmin: WALLET_ADDRESS,
        primarySaleRecipient: WALLET_ADDRESS,
      },
      fee: {
        type: 'level',
        config: { feeLevel: 'MEDIUM' },
      },
      idempotencyKey: uuidv4(),
      entitySecretCipherText: ENTITY_SECRET,
    }),
  });

  const contractId = deployRes.data?.contractIds?.[0];
  const txId = deployRes.data?.transactionId;

  if (!contractId) {
    const msg = deployRes.data?.message || JSON.stringify(deployRes.data);
    throw new Error(`Deploy initiation failed: ${msg}`);
  }

  console.log(`Deployment initiated!`);
  console.log(`Contract ID: ${contractId}`);
  console.log(`Transaction ID: ${txId}`);
  console.log(`\nCheck status with: npm run check-deployment ${contractId}`);
  console.log(`\nSave CONTRACT_ID=${contractId} to .env after deployment completes`);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
