# SolEscrow 🔒

**A decentralized escrow protocol for Solana that enables secure, trustless token swaps between any parties.**

## 🎯 What is SolEscrow?

SolEscrow is a Solana-based smart contract protocol that allows two parties to securely exchange tokens without requiring trust between them. It uses Program Derived Addresses (PDAs) to safely hold tokens until both parties fulfill their obligations, ensuring atomic swaps where either both parties succeed or neither does.

## ✨ Key Features

- **🔐 Trustless Trading**: Secure atomic swaps between any SPL tokens or SOL
- **⏰ Deadline Protection**: Automatic cancellation if buyer doesn't deposit before deadline
- **💰 Fee System**: 0.2% fee deducted from both parties, sent to FeeVault PDA
- **👻 Phantom Integration**: Easy-to-use web interface with Phantom wallet support
- **🛡️ PDA Security**: Uses Program Derived Addresses to safely hold tokens
- **📱 Web Interface**: Complete HTML demo for testing and interaction
- **🔧 TypeScript Client**: Full-featured client library for developers

---

## Installation

### Prerequisites

- [Rust](https://rustup.rs/) (latest stable)
- [Solana CLI](https://docs.solana.com/cli/install-solana-cli-tools) (v1.16+)
- [Anchor Framework](https://www.anchor-lang.com/docs/installation)
- [Node.js](https://nodejs.org/) (v16+)
- [Phantom Wallet](https://phantom.app/) (browser extension)

### Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd SolEscrow
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Build the program**
   ```bash
   anchor build
   ```

4. **Deploy to devnet**
   ```bash
   anchor deploy --provider.cluster devnet
   ```

## Usage

### Basic Program Usage

```typescript
import { Connection, PublicKey } from "@solana/web3.js";
import { SolEscrowApp } from "./src/index";

// Connect to Solana
const connection = new Connection("https://api.devnet.solana.com", "confirmed");
const app = new SolEscrowApp(connection);

// Connect Phantom wallet
await app.connectPhantom();

// Initialize escrow (sell 100 USDC for 0.1 SOL)
const { tx, escrowPda } = await app.initializeEscrow(
  new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), // USDC
  100000000, // 100 USDC (6 decimals)
  new PublicKey("So11111111111111111111111111111111111111112"), // SOL
  100000000, // 0.1 SOL (9 decimals)
  24 // 24 hours deadline
);

// Accept escrow (as buyer)
await app.acceptEscrow(escrowPda);

// Settle escrow
await app.settleEscrow(escrowPda);
```

### Web Interface

Open `examples/web-demo.html` in your browser to use the web interface:

1. Connect your Phantom wallet
2. Fill in escrow details
3. Initialize, accept, or settle escrows
4. View your escrow history

## Program Instructions

### Initialize Escrow

Creates a new escrow with specified terms.

**Parameters:**
- `amount`: Amount of tokens to sell
- `expected_token_mint`: Token mint expected in return
- `expected_amount`: Amount of expected tokens
- `deadline`: Unix timestamp deadline

**Accounts:**
- Escrow PDA
- Seller token account
- Escrow token accounts
- Fee vault accounts

### Accept Escrow

Buyer deposits expected tokens to accept the trade.

**Accounts:**
- Escrow account
- Buyer token account
- Escrow expected token account

### Settle Escrow

Performs atomic swap and deducts 0.2% fees.

**Accounts:**
- All token accounts
- Fee vault accounts
- Both parties' accounts

### Cancel Escrow

Returns tokens to seller if deadline exceeded.

**Accounts:**
- Escrow account
- Token accounts
- Seller account

## Fee Structure

- **Trading Fee**: 0.2% deducted from both parties
- **Fee Destination**: Sent to FeeVault PDA
- **Fee Calculation**: `amount * 2 / 1000`

## Security Features

- **PDA Protection**: All tokens held in Program Derived Addresses
- **Deadline Enforcement**: Automatic cancellation after deadline
- **Atomic Swaps**: Either both parties get their tokens or neither
- **Fee Deduction**: Transparent fee structure with vault collection

## Development

### Running Tests

```bash
anchor test
```

### Building Client

```bash
npm run build
```

### Local Development

```bash
# Start local validator
solana-test-validator

# Deploy to localnet
anchor deploy --provider.cluster localnet
```

## Examples

### Basic Usage

See `examples/basic-usage.ts` for comprehensive examples of all operations.

### Web Demo

Open `examples/web-demo.html` for an interactive web interface.

## Token Support

SolEscrow supports:
- Any SPL tokens
- Wrapped SOL (WSOL)
- Custom token mints

## Network Support

- **Localnet**: For development
- **Devnet**: For testing
- **Mainnet**: For production (update program ID)

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For questions and support:
- Create an issue on GitHub
- Check the documentation

---

**⚠️ Disclaimer**: This software is provided as-is. Use at your own risk. Always test thoroughly before using with real funds.
