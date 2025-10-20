#!/bin/bash

# SolEscrow Deployment Script

set -e

echo "🚀 Deploying SolEscrow to Solana..."

# Check if Anchor is installed
if ! command -v anchor &> /dev/null; then
    echo "❌ Anchor CLI not found. Please install Anchor first."
    echo "Visit: https://www.anchor-lang.com/docs/installation"
    exit 1
fi

# Check if Solana CLI is installed
if ! command -v solana &> /dev/null; then
    echo "❌ Solana CLI not found. Please install Solana CLI first."
    echo "Visit: https://docs.solana.com/cli/install-solana-cli-tools"
    exit 1
fi

# Set cluster (default to devnet)
CLUSTER=${1:-devnet}

echo "📡 Target cluster: $CLUSTER"

# Build the program
echo "🔨 Building program..."
anchor build

if [ $? -ne 0 ]; then
    echo "❌ Build failed!"
    exit 1
fi

echo "✅ Build successful!"

# Deploy the program
echo "🚀 Deploying program to $CLUSTER..."
anchor deploy --provider.cluster $CLUSTER

if [ $? -ne 0 ]; then
    echo "❌ Deployment failed!"
    exit 1
fi

echo "✅ Deployment successful!"

# Get program ID
PROGRAM_ID=$(solana address -k target/deploy/sol_escrow-keypair.json)
echo "📋 Program ID: $PROGRAM_ID"

# Update program ID in client files
echo "🔄 Updating program ID in client files..."

# Update the program ID in the Rust program
sed -i.bak "s/Escrow1111111111111111111111111111111111111/$PROGRAM_ID/g" programs/solescrow/src/lib.rs

# Update the program ID in the client
sed -i.bak "s/Escrow1111111111111111111111111111111111111/$PROGRAM_ID/g" src/index.ts

# Update the program ID in examples
sed -i.bak "s/Escrow1111111111111111111111111111111111111/$PROGRAM_ID/g" examples/basic-usage.ts

echo "✅ Program ID updated in all files!"

# Run tests
echo "🧪 Running tests..."
anchor test --provider.cluster $CLUSTER

if [ $? -ne 0 ]; then
    echo "❌ Tests failed!"
    exit 1
fi

echo "✅ All tests passed!"

echo ""
echo "🎉 SolEscrow successfully deployed to $CLUSTER!"
echo "📋 Program ID: $PROGRAM_ID"
echo ""
echo "Next steps:"
echo "1. Update your frontend to use the new program ID: $PROGRAM_ID"
echo "2. Test the deployment with the example scripts"
echo "3. Deploy to mainnet when ready for production"
echo ""
echo "Happy trading! 🔒"
