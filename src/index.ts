import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey, Keypair } from "@solana/web3.js";
import { SolEscrowClient } from "./SolEscrowClient";
import { PhantomWallet } from "./PhantomWallet";

// Program ID - replace with your deployed program ID
const PROGRAM_ID = new PublicKey("Escrow1111111111111111111111111111111111111");

export class SolEscrowApp {
  private client: SolEscrowClient;
  private phantomWallet: PhantomWallet;
  private connection: Connection;

  constructor(
    connection: Connection,
    wallet?: anchor.Wallet
  ) {
    this.connection = connection;
    
    // Create provider with wallet or Phantom
    const provider = new anchor.AnchorProvider(
      connection,
      wallet || ({} as anchor.Wallet),
      anchor.AnchorProvider.defaultOptions()
    );

    this.client = new SolEscrowClient(PROGRAM_ID, provider);
    this.phantomWallet = new PhantomWallet(connection);
  }

  /**
   * Connect to Phantom wallet
   */
  async connectPhantom(): Promise<PublicKey> {
    return await this.phantomWallet.connect();
  }

  /**
   * Disconnect from Phantom wallet
   */
  async disconnectPhantom(): Promise<void> {
    return await this.phantomWallet.disconnect();
  }

  /**
   * Check if Phantom is installed
   */
  isPhantomInstalled(): boolean {
    return this.phantomWallet.isInstalled();
  }

  /**
   * Get current Phantom public key
   */
  getPhantomPublicKey(): PublicKey | null {
    return this.phantomWallet.getPublicKey();
  }

  /**
   * Check if Phantom is connected
   */
  isPhantomConnected(): boolean {
    return this.phantomWallet.isConnected();
  }

  /**
   * Initialize a new escrow
   */
  async initializeEscrow(
    sellerTokenMint: PublicKey,
    amount: number,
    expectedTokenMint: PublicKey,
    expectedAmount: number,
    deadlineHours: number = 24
  ): Promise<{ tx: string; escrowPda: PublicKey }> {
    const seller = this.getPhantomPublicKey();
    if (!seller) {
      throw new Error("Please connect your Phantom wallet first");
    }

    const deadline = Math.floor(Date.now() / 1000) + (deadlineHours * 3600);

    return await this.client.initializeEscrow(
      seller,
      sellerTokenMint,
      amount,
      expectedTokenMint,
      expectedAmount,
      deadline
    );
  }

  /**
   * Accept an escrow
   */
  async acceptEscrow(escrowPda: PublicKey): Promise<string> {
    const buyer = this.getPhantomPublicKey();
    if (!buyer) {
      throw new Error("Please connect your Phantom wallet first");
    }

    // Get seller from escrow data
    const escrowData = await this.client.getEscrow(escrowPda);
    const seller = escrowData.seller;

    return await this.client.acceptEscrow(buyer, escrowPda, seller);
  }

  /**
   * Settle an escrow
   */
  async settleEscrow(escrowPda: PublicKey): Promise<string> {
    const seller = this.getPhantomPublicKey();
    if (!seller) {
      throw new Error("Please connect your Phantom wallet first");
    }

    // Get buyer from escrow data
    const escrowData = await this.client.getEscrow(escrowPda);
    const buyer = escrowData.buyer;

    return await this.client.settleEscrow(seller, buyer, escrowPda);
  }

  /**
   * Cancel an escrow
   */
  async cancelEscrow(escrowPda: PublicKey): Promise<string> {
    const seller = this.getPhantomPublicKey();
    if (!seller) {
      throw new Error("Please connect your Phantom wallet first");
    }

    return await this.client.cancelEscrow(seller, escrowPda);
  }

  /**
   * Get escrow data
   */
  async getEscrow(escrowPda: PublicKey) {
    return await this.client.getEscrow(escrowPda);
  }

  /**
   * Get all escrows for current user as seller
   */
  async getMyEscrowsAsSeller() {
    const seller = this.getPhantomPublicKey();
    if (!seller) {
      throw new Error("Please connect your Phantom wallet first");
    }

    return await this.client.getSellerEscrows(seller);
  }

  /**
   * Get all escrows for current user as buyer
   */
  async getMyEscrowsAsBuyer() {
    const buyer = this.getPhantomPublicKey();
    if (!buyer) {
      throw new Error("Please connect your Phantom wallet first");
    }

    return await this.client.getBuyerEscrows(buyer);
  }

  /**
   * Listen for Phantom account changes
   */
  onAccountChange(callback: (publicKey: PublicKey | null) => void): () => void {
    return this.phantomWallet.onAccountChange(callback);
  }

  /**
   * Listen for Phantom connection changes
   */
  onConnect(callback: () => void): () => void {
    return this.phantomWallet.onConnect(callback);
  }

  /**
   * Listen for Phantom disconnection
   */
  onDisconnect(callback: () => void): () => void {
    return this.phantomWallet.onDisconnect(callback);
  }
}

// Export for use in browser
if (typeof window !== "undefined") {
  (window as any).SolEscrowApp = SolEscrowApp;
}
