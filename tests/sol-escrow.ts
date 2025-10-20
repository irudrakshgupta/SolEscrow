import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, createMint, createAccount, mintTo, getAccount } from "@solana/spl-token";
import { expect } from "chai";
import { SolEscrow } from "../target/types/sol_escrow";

describe("sol-escrow", () => {
  // Configure the client to use the local cluster.
  anchor.setProvider(anchor.AnchorProvider.env());

  const program = anchor.workspace.SolEscrow as Program<SolEscrow>;
  const provider = anchor.getProvider();

  // Test accounts
  let seller: Keypair;
  let buyer: Keypair;
  let sellerTokenMint: PublicKey;
  let expectedTokenMint: PublicKey;
  let sellerTokenAccount: PublicKey;
  let buyerTokenAccount: PublicKey;
  let escrowPda: PublicKey;

  before(async () => {
    // Create test keypairs
    seller = Keypair.generate();
    buyer = Keypair.generate();

    // Airdrop SOL to test accounts
    await provider.connection.requestAirdrop(seller.publicKey, 2 * anchor.web3.LAMPORTS_PER_SOL);
    await provider.connection.requestAirdrop(buyer.publicKey, 2 * anchor.web3.LAMPORTS_PER_SOL);

    // Create token mints
    sellerTokenMint = await createMint(
      provider.connection,
      seller,
      seller.publicKey,
      null,
      6 // 6 decimals
    );

    expectedTokenMint = await createMint(
      provider.connection,
      buyer,
      buyer.publicKey,
      null,
      9 // 9 decimals
    );

    // Create token accounts
    sellerTokenAccount = await createAccount(
      provider.connection,
      seller,
      sellerTokenMint,
      seller.publicKey
    );

    buyerTokenAccount = await createAccount(
      provider.connection,
      buyer,
      expectedTokenMint,
      buyer.publicKey
    );

    // Mint tokens to accounts
    await mintTo(
      provider.connection,
      seller,
      sellerTokenMint,
      sellerTokenAccount,
      seller,
      1000000000 // 1000 tokens
    );

    await mintTo(
      provider.connection,
      buyer,
      expectedTokenMint,
      buyerTokenAccount,
      buyer,
      1000000000 // 1000 tokens
    );

    // Calculate escrow PDA
    [escrowPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow"), seller.publicKey.toBuffer()],
      program.programId
    );
  });

  it("Initializes escrow", async () => {
    const amount = new anchor.BN(100000000); // 100 tokens
    const expectedAmount = new anchor.BN(100000000); // 100 tokens
    const deadline = new anchor.BN(Math.floor(Date.now() / 1000) + 86400); // 24 hours

    const [escrowTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_token"), escrowPda.toBuffer()],
      program.programId
    );

    const [escrowExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_expected"), escrowPda.toBuffer()],
      program.programId
    );

    const [feeVaultPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault")],
      program.programId
    );

    const [feeVaultTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_token"), sellerTokenMint.toBuffer()],
      program.programId
    );

    const [feeVaultExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_expected"), expectedTokenMint.toBuffer()],
      program.programId
    );

    const tx = await program.methods
      .initializeEscrow(amount, expectedTokenMint, expectedAmount, deadline)
      .accounts({
        escrow: escrowPda,
        seller: seller.publicKey,
        escrowTokenAccount: escrowTokenAccount,
        escrowExpectedTokenAccount: escrowExpectedTokenAccount,
        sellerTokenAccount: sellerTokenAccount,
        sellerTokenMint: sellerTokenMint,
        feeVault: feeVaultPda,
        feeVaultTokenAccount: feeVaultTokenAccount,
        feeVaultExpectedTokenAccount: feeVaultExpectedTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: anchor.web3.SYSVAR_RENT_PUBKEY,
      })
      .signers([seller])
      .rpc();

    console.log("Initialize escrow tx:", tx);

    // Verify escrow account
    const escrowAccount = await program.account.escrow.fetch(escrowPda);
    expect(escrowAccount.seller.toString()).to.equal(seller.publicKey.toString());
    expect(escrowAccount.amount.toString()).to.equal(amount.toString());
    expect(escrowAccount.expectedAmount.toString()).to.equal(expectedAmount.toString());
  });

  it("Accepts escrow", async () => {
    const [escrowExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_expected"), escrowPda.toBuffer()],
      program.programId
    );

    const tx = await program.methods
      .acceptEscrow()
      .accounts({
        escrow: escrowPda,
        buyer: buyer.publicKey,
        buyerTokenAccount: buyerTokenAccount,
        escrowExpectedTokenAccount: escrowExpectedTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([buyer])
      .rpc();

    console.log("Accept escrow tx:", tx);

    // Verify escrow status
    const escrowAccount = await program.account.escrow.fetch(escrowPda);
    expect(escrowAccount.buyer.toString()).to.equal(buyer.publicKey.toString());
  });

  it("Settles escrow", async () => {
    const [escrowTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_token"), escrowPda.toBuffer()],
      program.programId
    );

    const [escrowExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("escrow_expected"), escrowPda.toBuffer()],
      program.programId
    );

    const [feeVaultTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_token"), sellerTokenMint.toBuffer()],
      program.programId
    );

    const [feeVaultExpectedTokenAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("fee_vault_expected"), expectedTokenMint.toBuffer()],
      program.programId
    );

    const sellerExpectedTokenAccount = await createAccount(
      provider.connection,
      seller,
      expectedTokenMint,
      seller.publicKey
    );

    const buyerSellerTokenAccount = await createAccount(
      provider.connection,
      buyer,
      sellerTokenMint,
      buyer.publicKey
    );

    const tx = await program.methods
      .settleEscrow()
      .accounts({
        escrow: escrowPda,
        seller: seller.publicKey,
        buyer: buyer.publicKey,
        escrowTokenAccount: escrowTokenAccount,
        escrowExpectedTokenAccount: escrowExpectedTokenAccount,
        sellerTokenAccount: sellerTokenAccount,
        buyerTokenAccount: buyerSellerTokenAccount,
        sellerExpectedTokenAccount: sellerExpectedTokenAccount,
        feeVaultTokenAccount: feeVaultTokenAccount,
        feeVaultExpectedTokenAccount: feeVaultExpectedTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([seller, buyer])
      .rpc();

    console.log("Settle escrow tx:", tx);

    // Verify escrow status
    const escrowAccount = await program.account.escrow.fetch(escrowPda);
    expect(escrowAccount.status).to.have.property("settled");
  });
});
