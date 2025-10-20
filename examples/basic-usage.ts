import { Connection, PublicKey } from "@solana/web3.js";
import { SolEscrowApp } from "./src/index";

// Example usage of SolEscrow
async function example() {
  // Connect to Solana network (replace with your preferred RPC endpoint)
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  
  // Initialize the SolEscrow app
  const app = new SolEscrowApp(connection);

  try {
    // Check if Phantom is installed
    if (!app.isPhantomInstalled()) {
      console.log("Please install Phantom wallet first!");
      return;
    }

    // Connect to Phantom wallet
    console.log("Connecting to Phantom wallet...");
    const publicKey = await app.connectPhantom();
    console.log("Connected to:", publicKey.toString());

    // Example token mints (replace with actual token mints)
    const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"); // USDC on devnet
    const SOL_MINT = new PublicKey("So11111111111111111111111111111111111111112"); // Wrapped SOL

    // Example 1: Initialize an escrow (sell 100 USDC for 0.1 SOL)
    console.log("\n=== Initializing Escrow ===");
    const { tx: initTx, escrowPda } = await app.initializeEscrow(
      USDC_MINT,      // Token to sell
      100000000,      // Amount (100 USDC with 6 decimals)
      SOL_MINT,       // Token expected
      100000000,      // Amount expected (0.1 SOL with 9 decimals)
      24              // Deadline in 24 hours
    );
    console.log("Escrow initialized!");
    console.log("Transaction:", initTx);
    console.log("Escrow PDA:", escrowPda.toString());

    // Example 2: Get escrow data
    console.log("\n=== Getting Escrow Data ===");
    const escrowData = await app.getEscrow(escrowPda);
    console.log("Escrow data:", {
      seller: escrowData.seller.toString(),
      buyer: escrowData.buyer.toString(),
      amount: escrowData.amount.toString(),
      expectedAmount: escrowData.expectedAmount.toString(),
      deadline: new Date(escrowData.deadline.toNumber() * 1000).toISOString(),
      status: escrowData.status
    });

    // Example 3: Accept escrow (as buyer)
    console.log("\n=== Accepting Escrow ===");
    const acceptTx = await app.acceptEscrow(escrowPda);
    console.log("Escrow accepted!");
    console.log("Transaction:", acceptTx);

    // Example 4: Settle escrow
    console.log("\n=== Settling Escrow ===");
    const settleTx = await app.settleEscrow(escrowPda);
    console.log("Escrow settled!");
    console.log("Transaction:", settleTx);

    // Example 5: Get user's escrows
    console.log("\n=== Getting User Escrows ===");
    const sellerEscrows = await app.getMyEscrowsAsSeller();
    const buyerEscrows = await app.getMyEscrowsAsBuyer();
    console.log("Escrows as seller:", sellerEscrows.length);
    console.log("Escrows as buyer:", buyerEscrows.length);

  } catch (error) {
    console.error("Error:", error);
  }
}

// Example of canceling an escrow
async function cancelExample() {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const app = new SolEscrowApp(connection);

  try {
    await app.connectPhantom();
    
    // Assuming you have an escrow PDA
    const escrowPda = new PublicKey("YOUR_ESCROW_PDA_HERE");
    
    // Cancel the escrow
    const cancelTx = await app.cancelEscrow(escrowPda);
    console.log("Escrow cancelled!");
    console.log("Transaction:", cancelTx);
    
  } catch (error) {
    console.error("Error canceling escrow:", error);
  }
}

// Run examples if this file is executed directly
if (require.main === module) {
  example().catch(console.error);
}

export { example, cancelExample };
