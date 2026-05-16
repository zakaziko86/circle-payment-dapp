# Circle Payment DApp - ZakPayment

Full-stack **USDC Payment System** + **ERC-20 Token Deployment** built on Circle's platform.

## Features

- **ERC-20 Token Deployment** via Circle Smart Contract Platform (SCP template)
- **USDC Payments** - Send/receive testnet USDC on ETH-SEPOLIA
- **Invoicing System** - Create payment links and invoices
- **Token Rewards** - Mint ERC-20 tokens as purchase rewards
- **Transaction History** - Track all wallet activity
- **Dashboard UI** - Clean dark-themed interface

## Quick Start

```bash
# Install dependencies
npm install

# Setup wallet (creates one if needed)
npm run setup

# Start the server
npm start

# Open http://localhost:3001
```

## Deploy Token

```bash
npm run deploy-token
# Check status:
npm run check-deployment <contractId>
# Then add CONTRACT_ADDRESS to .env
# Mint tokens:
npm run mint
```

## Project Structure

```
├── server.js              # Express API (USDC, token, invoices)
├── public/index.html      # Dashboard UI
├── scripts/
│   ├── setup-wallet.js    # Create Circle wallet
│   ├── deploy-token.js    # Deploy ERC-20 via SCP
│   ├── check-deployment.js# Poll deployment status
│   └── mint-token.js      # Mint tokens to address
├── .env                   # Circle API keys & config
└── package.json
```

## API Endpoints

| Method | Endpoint              | Description              |
|--------|-----------------------|--------------------------|
| GET    | /api/wallet           | Wallet info              |
| GET    | /api/balance/usdc     | USDC balance             |
| GET    | /api/balance/token    | Token balance            |
| POST   | /api/transfer/usdc    | Send USDC                |
| POST   | /api/invoice          | Create invoice           |
| POST   | /api/deploy/token     | Deploy ERC-20 token      |
| POST   | /api/redeem           | Mint token rewards       |
| GET    | /api/transactions     | Transaction history      |

## Tech Stack

- **Circle APIs** - W3S Wallet, SCP (Smart Contract Platform)
- **Blockchain** - Ethereum Sepolia (testnet)
- **Backend** - Node.js + Express
- **Frontend** - Vanilla HTML/CSS/JS

Built by [@zakweb3](https://github.com/zakaziko86)
