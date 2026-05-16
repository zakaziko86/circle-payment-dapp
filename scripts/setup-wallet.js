require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { v4: uuidv4 } = require('uuid');

const API_KEY = process.env.CIRCLE_API_KEY;
const ENTITY_SECRET = process.env.ENTITY_SECRET;
const BASE = 'https://api.circle.com';

async function api(path, options = {}) {
  const url = `${BASE}${path}`;
  const headers = {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    ...options.headers,
  };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(data));
  return data;
}

async function main() {
  console.log('\n=== Circle Wallet Setup ===\n');

  // 1. Check existing wallets
  const walletsRes = await api('/v1/w3s/wallets');
  const wallets = walletsRes.data?.wallets || [];

  if (wallets.length > 0) {
    const wallet = wallets[0];
    console.log(`Wallet found: ${wallet.id}`);
    console.log(`Address: ${wallet.address}`);
    console.log(`Blockchain: ${wallet.blockchain}`);
    console.log(`\nAdd to .env:`);
    console.log(`WALLET_ID=${wallet.id}`);
    return wallet.id;
  }

  // 2. Check wallet sets
  const setsRes = await api('/v1/w3s/walletSets');
  let sets = setsRes.data?.walletSets || [];

  let setId;
  if (sets.length === 0) {
    console.log('Creating wallet set...');
    const setRes = await api('/v1/w3s/walletSets', {
      method: 'POST',
      body: JSON.stringify({
        idempotencyKey: uuidv4(),
        entitySecretCipherText: ENTITY_SECRET,
        name: 'ZakPaymentSet',
      }),
    });
    setId = setRes.data?.walletSet?.id;
    console.log(`Wallet set created: ${setId}`);
  } else {
    setId = sets[0].id;
    console.log(`Using wallet set: ${setId}`);
  }

  // 3. Create a developer-controlled wallet
  console.log('Creating wallet...');
  const walletRes = await api('/v1/w3s/wallets', {
    method: 'POST',
    body: JSON.stringify({
      idempotencyKey: uuidv4(),
      entitySecretCipherText: ENTITY_SECRET,
      walletSetId: setId,
      blockchains: ['ETH-SEPOLIA'],
      count: 1,
    }),
  });

  const wallet = walletRes.data?.wallets?.[0];
  if (!wallet) throw new Error('Failed to create wallet');

  console.log(`\n=== Wallet Ready ===`);
  console.log(`Wallet ID: ${wallet.id}`);
  console.log(`Address: ${wallet.address}`);
  console.log(`Blockchain: ${wallet.blockchain}`);
  console.log(`\nAdd these to your .env:`);
  console.log(`WALLET_ID=${wallet.id}`);
  console.log(`EVM_WALLET_ADDRESS=${wallet.address}`);

  return wallet.id;
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
