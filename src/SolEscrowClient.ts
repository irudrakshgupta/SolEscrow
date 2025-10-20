import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey, Keypair, SystemProgram, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddress, createAssociatedTokenAccountInstruction } from "@solana/spl-token";
import { SolEscrow } from "../target/types/sol_escrow";

export class SolEscrowClient {
  private program: Program<SolEscrow>;
  private provider: anchor.AnchorProvider;

  constructor(programId: PublicKey, provider: anchor.AnchorProvider) {
    this.provider = provider;
    this.program = new Program<SolEscrow>(
      require("../target/idl/sol_escrow.json"),
      programId,
      provider
    );
  }

  /**
   * Initialize a new escrow
   */
  async initializeEscrow(
    seller: PublicKey,
    sellerTokenMint: PublicKey,
    amount: number,
    expectedTokenMint: PublicKey,
    expectedAmount: number,
    deadline: number
  ) {
    const [escrowPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow"), seller.toBuffer()],
      this.program.programId
    );

    const [escrowTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_token"), escrowPda.toBuffer()],
      this.program.programId
    );

    const [escrowExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_expected"), escrowPda.toBuffer()],
      this.program.programId
    );

    const [feeVaultPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault")],
      this.program.programId
    );

    const [feeVaultTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_token"), sellerTokenMint.toBuffer()],
      this.program.programId
    );

    const [feeVaultExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_expected"), expectedTokenMint.toBuffer()],
      this.program.programId
    );

    const sellerTokenAccount = await getAssociatedTokenAddress(
      sellerTokenMint,
      seller
    );

    const tx = await this.program.methods
      .initializeEscrow(
        new anchor.BN(amount),
        expectedTokenMint,
        new anchor.BN(expectedAmount),
        new anchor.BN(deadline)
      )
      .accounts({
        escrow: escrowPda,
        seller: seller,
        escrowTokenAccount: escrowTokenAccount,
        escrowExpectedTokenAccount: escrowExpectedTokenAccount,
        sellerTokenAccount: sellerTokenAccount,
        sellerTokenMint: sellerTokenMint,
        feeVault: feeVaultPda,
        feeVaultTokenAccount: feeVaultTokenAccount,
        feeVaultExpectedTokenAccount: feeVaultExpectedTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .rpc();

    return { tx, escrowPda };
  }

  /**
   * Accept an escrow (buyer deposits their tokens)
   */
  async acceptEscrow(
    buyer: PublicKey,
    escrowPda: PublicKey,
    seller: PublicKey
  ) {
    const [escrowTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_token"), escrowPda.toBuffer()],
      this.program.programId
    );

    const [escrowExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_expected"), escrowPda.toBuffer()],
      this.program.programId
    );

    // Get escrow data to find expected token mint
    const escrowAccount = await this.program.account.escrow.fetch(escrowPda);
    const expectedTokenMint = escrowAccount.expectedTokenMint;

    const buyerTokenAccount = await getAssociatedTokenAddress(
      expectedTokenMint,
      buyer
    );

    const tx = await this.program.methods
      .acceptEscrow()
      .accounts({
        escrow: escrowPda,
        buyer: buyer,
        buyerTokenAccount: buyerTokenAccount,
        escrowExpectedTokenAccount: escrowExpectedTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    return tx;
  }

  /**
   * Settle an escrow (perform the atomic swap)
   */
  async settleEscrow(
    seller: PublicKey,
    buyer: PublicKey,
    escrowPda: PublicKey
  ) {
    // Get escrow data first
    const escrowAccount = await this.program.account.escrow.fetch(escrowPda);

    const [escrowTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_token"), escrowPda.toBuffer()],
      this.program.programId
    );

    const [escrowExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_expected"), escrowPda.toBuffer()],
      this.program.programId
    );

    const [feeVaultTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_token"), escrowAccount.sellerTokenMint.toBuffer()],
      this.program.programId
    );

    const [feeVaultExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_expected"), escrowAccount.expectedTokenMint.toBuffer()],
      this.program.programId
    );

    const sellerTokenAccount = await getAssociatedTokenAddress(
      escrowAccount.sellerTokenMint,
      seller
    );

    const buyerTokenAccount = await getAssociatedTokenAddress(
      escrowAccount.sellerTokenMint,
      buyer
    );

    const sellerExpectedTokenAccount = await getAssociatedTokenAddress(
      escrowAccount.expectedTokenMint,
      seller
    );

    const tx = await this.program.methods
      .settleEscrow()
      .accounts({
        escrow: escrowPda,
        seller: seller,
        buyer: buyer,
        escrowTokenAccount: escrowTokenAccount,
        escrowExpectedTokenAccount: escrowExpectedTokenAccount,
        sellerTokenAccount: sellerTokenAccount,
        buyerTokenAccount: buyerTokenAccount,
        sellerExpectedTokenAccount: sellerExpectedTokenAccount,
        feeVaultTokenAccount: feeVaultTokenAccount,
        feeVaultExpectedTokenAccount: feeVaultExpectedTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    return tx;
  }

  /**
   * Cancel an escrow (return tokens to seller)
   */
  async cancelEscrow(
    seller: PublicKey,
    escrowPda: PublicKey
  ) {
    const [escrowTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_token"), escrowPda.toBuffer()],
      this.program.programId
    );

    const [escrowExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_expected"), escrowPda.toBuffer()],
      this.program.programId
    );

    // Get escrow data
    const escrowAccount = await this.program.account.escrow.fetch(escrowPda);

    const sellerTokenAccount = await getAssociatedTokenAddress(
      escrowAccount.sellerTokenMint,
      seller
    );

    const buyerTokenAccount = await getAssociatedTokenAddress(
      escrowAccount.expectedTokenMint,
      escrowAccount.buyer
    );

    const tx = await this.program.methods
      .cancelEscrow()
      .accounts({
        escrow: escrowPda,
        seller: seller,
        escrowTokenAccount: escrowTokenAccount,
        escrowExpectedTokenAccount: escrowExpectedTokenAccount,
        sellerTokenAccount: sellerTokenAccount,
        buyerTokenAccount: buyerTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    return tx;
  }

  /**
   * Get escrow account data
   */
  async getEscrow(escrowPda: PublicKey) {
    return await this.program.account.escrow.fetch(escrowPda);
  }

  /**
   * Get all escrows for a seller
   */
  async getSellerEscrows(seller: PublicKey) {
    return await this.program.account.escrow.all([
      {
        memcmp: {
          offset: 8, // Discriminator
          bytes: seller.toBase58(),
        },
      },
    ]);
  }

  /**
   * Get all escrows for a buyer
   */
  async getBuyerEscrows(buyer: PublicKey) {
    return await this.program.account.escrow.all([
      {
        memcmp: {
          offset: 40, // Discriminator + seller pubkey
          bytes: buyer.toBase58(),
        },
      },
    ]);
  }
}
