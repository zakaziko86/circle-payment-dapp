require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const API_KEY = process.env.CIRCLE_API_KEY;
const ENTITY_SECRET = process.env.ENTITY_SECRET;
const WALLET_ID = process.env.WALLET_ID;
const WALLET_ADDRESS = process.env.EVM_WALLET_ADDRESS || process.env.WALLET_ADDRESS;
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
const PORT = process.env.PORT || 3001;
const BASE = 'https://api.circle.com';

const USDC_ADDRESSES = {
  'ETH-SEPOLIA': '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
};

async function circleApi(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(data));
  return data;
}

// Health
app.get('/api/ping', (req, res) => res.json({ ok: true }));

// Wallet info
app.get('/api/wallet', (req, res) => {
  res.json({
    walletId: WALLET_ID,
    address: WALLET_ADDRESS,
    blockchain: process.env.BLOCKCHAIN || 'ETH-SEPOLIA',
    tokenContract: CONTRACT_ADDRESS || null,
  });
});

// Check USDC balance
app.get('/api/balance/usdc', async (req, res) => {
  try {
    const address = req.query.address || WALLET_ADDRESS;
    const blockchain = req.query.blockchain || 'ETH-SEPOLIA';
    const usdcAddress = USDC_ADDRESSES[blockchain];
    if (!usdcAddress) return res.status(400).json({ error: `Unknown blockchain: ${blockchain}` });

    // Try SCP query first, fallback to Etherscan
    try {
      const data = await circleApi('/v1/scp/contract/query', {
        method: 'POST',
        body: JSON.stringify({
          blockchain,
          contractAddress: usdcAddress,
          abiFunctionSignature: 'balanceOf(address)',
          abiParameters: [address],
        }),
      });
      const raw = data.data?.output?.[0] || '0';
      const balance = parseFloat(raw) / 1e6;
      return res.json({ address, blockchain, balance, raw });
    } catch (_) {
      // Fallback: use Etherscan
      const r = await fetch(`https://api-sepolia.etherscan.io/api?module=account&action=tokenbalance&contractaddress=${usdcAddress}&address=${address}&tag=latest`);
      const data = await r.json();
      if (data.status === '1') {
        const balance = parseFloat(data.result) / 1e6;
        return res.json({ address, blockchain, balance, raw: data.result });
      }
      return res.json({ address, blockchain, balance: 0, raw: '0' });
    }
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Check token balance
app.get('/api/balance/token', async (req, res) => {
  try {
    if (!CONTRACT_ADDRESS) return res.status(400).json({ error: 'No token deployed yet' });
    const address = req.query.address || WALLET_ADDRESS;
    const blockchain = req.query.blockchain || 'ETH-SEPOLIA';

    try {
      const data = await circleApi('/v1/scp/contract/query', {
        method: 'POST',
        body: JSON.stringify({
          blockchain,
          contractAddress: CONTRACT_ADDRESS,
          abiFunctionSignature: 'balanceOf(address)',
          abiParameters: [address],
        }),
      });
      const raw = data.data?.output?.[0] || '0';
      const balance = parseFloat(raw) / 1e18;
      return res.json({ address, blockchain, balance, raw, token: process.env.TOKEN_NAME || 'ZakToken' });
    } catch (_) {
      return res.json({ address, blockchain, balance: 0, raw: '0', token: process.env.TOKEN_NAME || 'ZakToken' });
    }
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Send USDC
app.post('/api/transfer/usdc', async (req, res) => {
  try {
    const { toAddress, amount } = req.body;
    if (!toAddress || !amount) return res.status(400).json({ error: 'toAddress and amount required' });
    if (!/^0x[0-9a-fA-F]{40}$/.test(toAddress)) return res.status(400).json({ error: 'Invalid address' });
    if (!WALLET_ID) return res.status(500).json({ error: 'No wallet configured. Run npm run setup' });

    const amountRaw = BigInt(Math.round(parseFloat(amount) * 1e6)).toString();
    const usdcAddress = USDC_ADDRESSES[process.env.BLOCKCHAIN || 'ETH-SEPOLIA'];

    const data = await circleApi('/v1/w3s/developer/transactions/transfer', {
      method: 'POST',
      body: JSON.stringify({
        walletId: WALLET_ID,
        tokenAddress: usdcAddress,
        destinationAddress: toAddress,
        amounts: [amountRaw],
        fee: { type: 'level', config: { feeLevel: 'MEDIUM' } },
        idempotencyKey: uuidv4(),
        entitySecretCipherText: ENTITY_SECRET,
      }),
    });

    res.json({ success: true, transactionId: data.data?.id, state: data.data?.state });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Create payment invoice
const invoices = {};
app.post('/api/invoice', (req, res) => {
  const { amount, description } = req.body;
  if (!amount) return res.status(400).json({ error: 'amount required' });

  const id = uuidv4().split('-')[0];
  invoices[id] = {
    id,
    amount: parseFloat(amount),
    description: description || 'Payment',
    status: 'pending',
    merchantAddress: WALLET_ADDRESS,
    blockchain: process.env.BLOCKCHAIN || 'ETH-SEPOLIA',
    createdAt: new Date().toISOString(),
  };
  res.json(invoices[id]);
});

app.get('/api/invoice/:id', (req, res) => {
  const inv = invoices[req.params.id];
  if (!inv) return res.status(404).json({ error: 'Invoice not found' });
  res.json(inv);
});

// Transactions list
app.get('/api/transactions', async (req, res) => {
  try {
    if (!WALLET_ID) return res.json({ transactions: [] });
    const data = await circleApi(`/v1/w3s/transactions?walletId=${WALLET_ID}&pageSize=10`);
    const txs = (data.data?.transactions || []).map(tx => ({
      id: tx.id,
      state: tx.state,
      type: tx.operation,
      amount: tx.amounts?.[0] ? parseFloat(tx.amounts[0]) / 1e6 : null,
      token: tx.token?.name || 'ETH',
      from: tx.fromAddress,
      to: tx.destinationAddress,
      blockchain: tx.blockchain,
      date: tx.createDate,
    }));
    res.json({ transactions: txs });
  } catch (e) { res.json({ transactions: [] }); }
});

// Create payment session
app.post('/api/payment/session', (req, res) => {
  const { amount, description } = req.body;
  if (!amount) return res.status(400).json({ error: 'amount required' });

  const session = {
    id: uuidv4().split('-')[0],
    amount: parseFloat(amount),
    description: description || 'Payment',
    status: 'pending',
    merchantAddress: WALLET_ADDRESS,
    usdcAddress: USDC_ADDRESSES[process.env.BLOCKCHAIN || 'ETH-SEPOLIA'],
    blockchain: process.env.BLOCKCHAIN || 'ETH-SEPOLIA',
    createdAt: new Date().toISOString(),
  };
  invoices[session.id] = session;
  res.json(session);
});

// Redeem token rewards
// Deploy token from UI
app.post('/api/deploy/token', async (req, res) => {
  try {
    const { name, symbol } = req.body;

    if (!WALLET_ID || !WALLET_ADDRESS) {
      return res.status(400).json({ error: 'No wallet configured. Run npm run setup first' });
    }

    const data = await circleApi('/v1/scp/contract/template/deploy', {
      method: 'POST',
      body: JSON.stringify({
        templateId: 'a1b74add-23e0-4712-88d1-6b3009e85a86',
        blockchain: process.env.BLOCKCHAIN || 'ETH-SEPOLIA',
        name: name || 'ZakToken',
        walletId: WALLET_ID,
        templateParameters: {
          name: name || 'ZakToken',
          symbol: symbol || 'ZKT',
          defaultAdmin: WALLET_ADDRESS,
          primarySaleRecipient: WALLET_ADDRESS,
        },
        fee: { type: 'level', config: { feeLevel: 'MEDIUM' } },
        idempotencyKey: uuidv4(),
        entitySecretCipherText: ENTITY_SECRET,
      }),
    });

    const contractId = data.data?.contractIds?.[0];
    res.json({
      success: !!contractId,
      contractId,
      message: contractId ? 'Deployment initiated' : 'Deployment failed',
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/redeem', async (req, res) => {
  try {
    const { toAddress, amount } = req.body;
    if (!CONTRACT_ADDRESS) return res.status(400).json({ error: 'No token deployed' });
    if (!toAddress || !amount) return res.status(400).json({ error: 'toAddress and amount required' });

    const amountRaw = BigInt(Math.round(parseFloat(amount) * 1e18)).toString();

    const data = await circleApi('/v1/w3s/developer/transactions/contractExecution', {
      method: 'POST',
      body: JSON.stringify({
        walletId: WALLET_ID,
        contractAddress: CONTRACT_ADDRESS,
        abiFunctionSignature: 'mintTo(address,uint256)',
        abiParameters: [toAddress, amountRaw],
        fee: { type: 'level', config: { feeLevel: 'MEDIUM' } },
        idempotencyKey: uuidv4(),
        entitySecretCipherText: ENTITY_SECRET,
      }),
    });

    res.json({ success: true, transactionId: data.data?.id, state: data.data?.state });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.listen(PORT, () => {
  console.log(`\n=== Circle Payment DApp ===`);
  console.log(`Server: http://localhost:${PORT}`);
  console.log(`Wallet: ${WALLET_ADDRESS}`);
  console.log(`Token: ${process.env.TOKEN_NAME || 'ZakToken'} ${CONTRACT_ADDRESS ? `(${CONTRACT_ADDRESS})` : '(not deployed)'}`);
  console.log(`Blockchain: ${process.env.BLOCKCHAIN || 'ETH-SEPOLIA'}\n`);
});
