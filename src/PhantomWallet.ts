import { PublicKey, Connection } from "@solana/web3.js";

export interface PhantomProvider {
  isPhantom?: boolean;
  publicKey?: PublicKey;
  isConnected: boolean;
  signTransaction: (transaction: any) => Promise<any>;
  signAllTransactions: (transactions: any[]) => Promise<any[]>;
  connect: () => Promise<{ publicKey: PublicKey }>;
  disconnect: () => Promise<void>;
  request: (method: string, params: any) => Promise<any>;
}

declare global {
  interface Window {
    solana?: PhantomProvider;
  }
}

export class PhantomWallet {
  private provider: PhantomProvider | null = null;
  private connection: Connection;

  constructor(connection: Connection) {
    this.connection = connection;
    this.provider = window.solana;
  }

  /**
   * Check if Phantom is installed
   */
  isInstalled(): boolean {
    return !!this.provider?.isPhantom;
  }

  /**
   * Connect to Phantom wallet
   */
  async connect(): Promise<PublicKey> {
    if (!this.isInstalled()) {
      throw new Error("Phantom wallet is not installed");
    }

    try {
      const response = await this.provider!.connect();
      return response.publicKey;
    } catch (error) {
      throw new Error(`Failed to connect to Phantom: ${error}`);
    }
  }

  /**
   * Disconnect from Phantom wallet
   */
  async disconnect(): Promise<void> {
    if (this.provider?.isConnected) {
      await this.provider.disconnect();
    }
  }

  /**
   * Get current public key
   */
  getPublicKey(): PublicKey | null {
    return this.provider?.publicKey || null;
  }

  /**
   * Check if wallet is connected
   */
  isConnected(): boolean {
    return this.provider?.isConnected || false;
  }

  /**
   * Sign a transaction
   */
  async signTransaction(transaction: any): Promise<any> {
    if (!this.provider?.isConnected) {
      throw new Error("Wallet not connected");
    }

    return await this.provider.signTransaction(transaction);
  }

  /**
   * Sign multiple transactions
   */
  async signAllTransactions(transactions: any[]): Promise<any[]> {
    if (!this.provider?.isConnected) {
      throw new Error("Wallet not connected");
    }

    return await this.provider.signAllTransactions(transactions);
  }

  /**
   * Listen for account changes
   */
  onAccountChange(callback: (publicKey: PublicKey | null) => void): () => void {
    if (!this.provider) {
      return () => {};
    }

    const handleAccountChange = (publicKey: PublicKey | null) => {
      callback(publicKey);
    };

    this.provider.on?.("accountChanged", handleAccountChange);

    return () => {
      this.provider?.off?.("accountChanged", handleAccountChange);
    };
  }

  /**
   * Listen for connection changes
   */
  onConnect(callback: () => void): () => void {
    if (!this.provider) {
      return () => {};
    }

    this.provider.on?.("connect", callback);

    return () => {
      this.provider?.off?.("connect", callback);
    };
  }

  /**
   * Listen for disconnection
   */
  onDisconnect(callback: () => void): () => void {
    if (!this.provider) {
      return () => {};
    }

    this.provider.on?.("disconnect", callback);

    return () => {
      this.provider?.off?.("disconnect", callback);
    };
  }
}
