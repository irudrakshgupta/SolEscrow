use anchor_lang::prelude::*;

declare_id!("Escrow1111111111111111111111111111111111111");

#[program]
pub mod solescrow {
    use super::*;

    pub fn initialize_escrow(
        ctx: Context<InitializeEscrow>,
        amount: u64,
        expected_token_mint: Pubkey,
        expected_amount: u64,
        deadline: i64,
    ) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        let clock = Clock::get()?;

        require!(clock.unix_timestamp < deadline, ErrorCode::InvalidDeadline);

        escrow.seller = ctx.accounts.seller.key();
        escrow.seller_token_mint = ctx.accounts.seller_token_mint.key();
        escrow.amount = amount;
        escrow.expected_token_mint = expected_token_mint;
        escrow.expected_amount = expected_amount;
        escrow.deadline = deadline;
        escrow.status = EscrowStatus::Initialized;

        // Transfer tokens from seller to escrow
        anchor_spl::token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                anchor_spl::token::Transfer {
                    from: ctx.accounts.seller_token_account.to_account_info(),
                    to: ctx.accounts.escrow_token_account.to_account_info(),
                    authority: ctx.accounts.seller.to_account_info(),
                },
            ),
            amount,
        )?;

        Ok(())
    }

    pub fn accept_escrow(ctx: Context<AcceptEscrow>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        let clock = Clock::get()?;

        require!(escrow.status == EscrowStatus::Initialized, ErrorCode::InvalidStatus);
        require!(clock.unix_timestamp < escrow.deadline, ErrorCode::DeadlineExceeded);

        escrow.buyer = ctx.accounts.buyer.key();
        escrow.status = EscrowStatus::Accepted;

        // Transfer expected tokens from buyer to escrow
        anchor_spl::token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                anchor_spl::token::Transfer {
                    from: ctx.accounts.buyer_token_account.to_account_info(),
                    to: ctx.accounts.escrow_expected_token_account.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            escrow.expected_amount,
        )?;

        Ok(())
    }

    pub fn settle_escrow(ctx: Context<SettleEscrow>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        require!(escrow.status == EscrowStatus::Accepted, ErrorCode::InvalidStatus);

        escrow.status = EscrowStatus::Settled;

        // Calculate fees (0.2%)
        let seller_fee = escrow.amount * 2 / 1000; // 0.2%
        let buyer_fee = escrow.expected_amount * 2 / 1000; // 0.2%

        // Transfer seller tokens to buyer (minus fee)
        anchor_spl::token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                anchor_spl::token::Transfer {
                    from: ctx.accounts.escrow_token_account.to_account_info(),
                    to: ctx.accounts.buyer_token_account.to_account_info(),
                    authority: ctx.accounts.escrow.to_account_info(),
                },
                &[&[b"escrow", escrow.seller.as_ref(), &[ctx.bumps.escrow]]],
            ),
            escrow.amount - seller_fee,
        )?;

        // Transfer buyer tokens to seller (minus fee)
        anchor_spl::token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                anchor_spl::token::Transfer {
                    from: ctx.accounts.escrow_expected_token_account.to_account_info(),
                    to: ctx.accounts.seller_expected_token_account.to_account_info(),
                    authority: ctx.accounts.escrow.to_account_info(),
                },
                &[&[b"escrow", escrow.seller.as_ref(), &[ctx.bumps.escrow]]],
            ),
            escrow.expected_amount - buyer_fee,
        )?;

        // Transfer fees to fee vault
        if seller_fee > 0 {
            anchor_spl::token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    anchor_spl::token::Transfer {
                        from: ctx.accounts.escrow_token_account.to_account_info(),
                        to: ctx.accounts.fee_vault_token_account.to_account_info(),
                        authority: ctx.accounts.escrow.to_account_info(),
                    },
                    &[&[b"escrow", escrow.seller.as_ref(), &[ctx.bumps.escrow]]],
                ),
                seller_fee,
            )?;
        }

        if buyer_fee > 0 {
            anchor_spl::token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    anchor_spl::token::Transfer {
                        from: ctx.accounts.escrow_expected_token_account.to_account_info(),
                        to: ctx.accounts.fee_vault_expected_token_account.to_account_info(),
                        authority: ctx.accounts.escrow.to_account_info(),
                    },
                    &[&[b"escrow", escrow.seller.as_ref(), &[ctx.bumps.escrow]]],
                ),
                buyer_fee,
            )?;
        }

        Ok(())
    }

    pub fn cancel_escrow(ctx: Context<CancelEscrow>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        let clock = Clock::get()?;

        require!(
            escrow.status == EscrowStatus::Initialized || escrow.status == EscrowStatus::Accepted,
            ErrorCode::InvalidStatus
        );
        require!(clock.unix_timestamp >= escrow.deadline, ErrorCode::DeadlineNotExceeded);

        // Store the status before changing it
        let was_accepted = escrow.status == EscrowStatus::Accepted;
        
        escrow.status = EscrowStatus::Cancelled;

        // Return tokens to seller
        anchor_spl::token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                anchor_spl::token::Transfer {
                    from: ctx.accounts.escrow_token_account.to_account_info(),
                    to: ctx.accounts.seller_token_account.to_account_info(),
                    authority: ctx.accounts.escrow.to_account_info(),
                },
                &[&[b"escrow", escrow.seller.as_ref(), &[ctx.bumps.escrow]]],
            ),
            escrow.amount,
        )?;

        // If buyer had deposited, return their tokens too
        if was_accepted {
            anchor_spl::token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    anchor_spl::token::Transfer {
                        from: ctx.accounts.escrow_expected_token_account.to_account_info(),
                        to: ctx.accounts.buyer_token_account.to_account_info(),
                        authority: ctx.accounts.escrow.to_account_info(),
                    },
                    &[&[b"escrow", escrow.seller.as_ref(), &[ctx.bumps.escrow]]],
                ),
                escrow.expected_amount,
            )?;
        }

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(amount: u64, expected_token_mint: Pubkey, expected_amount: u64, deadline: i64)]
pub struct InitializeEscrow<'info> {
    #[account(
        init,
        payer = seller,
        space = 8 + Escrow::INIT_SPACE,
        seeds = [b"escrow", seller.key().as_ref()],
        bump
    )]
    pub escrow: Account<'info, Escrow>,

    #[account(mut)]
    pub seller: Signer<'info>,

    #[account(
        init,
        payer = seller,
        token::mint = seller_token_mint,
        token::authority = escrow,
        seeds = [b"escrow_token", escrow.key().as_ref()],
        bump
    )]
    pub escrow_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(
        init,
        payer = seller,
        token::mint = expected_token_mint,
        token::authority = escrow,
        seeds = [b"escrow_expected", escrow.key().as_ref()],
        bump
    )]
    pub escrow_expected_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub seller_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    pub seller_token_mint: Account<'info, anchor_spl::token::Mint>,

    #[account(
        init_if_needed,
        payer = seller,
        space = 8 + FeeVault::INIT_SPACE,
        seeds = [b"fee_vault"],
        bump
    )]
    pub fee_vault: Account<'info, FeeVault>,

    #[account(
        init_if_needed,
        payer = seller,
        token::mint = seller_token_mint,
        token::authority = fee_vault,
        seeds = [b"fee_vault_token", seller_token_mint.key().as_ref()],
        bump
    )]
    pub fee_vault_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(
        init_if_needed,
        payer = seller,
        token::mint = expected_token_mint,
        token::authority = fee_vault,
        seeds = [b"fee_vault_expected", expected_token_mint.as_ref()],
        bump
    )]
    pub fee_vault_expected_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    pub token_program: Program<'info, anchor_spl::token::Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct AcceptEscrow<'info> {
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,

    #[account(mut)]
    pub buyer: Signer<'info>,

    #[account(mut)]
    pub buyer_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub escrow_expected_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    pub token_program: Program<'info, anchor_spl::token::Token>,
}

#[derive(Accounts)]
pub struct SettleEscrow<'info> {
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,

    #[account(mut)]
    pub seller: Signer<'info>,

    #[account(mut)]
    pub buyer: Signer<'info>,

    #[account(mut)]
    pub escrow_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub escrow_expected_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub seller_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub buyer_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub seller_expected_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub fee_vault_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub fee_vault_expected_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    pub token_program: Program<'info, anchor_spl::token::Token>,
}

#[derive(Accounts)]
pub struct CancelEscrow<'info> {
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,

    #[account(mut)]
    pub seller: Signer<'info>,

    #[account(mut)]
    pub escrow_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub escrow_expected_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub seller_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    #[account(mut)]
    pub buyer_token_account: Account<'info, anchor_spl::token::TokenAccount>,

    pub token_program: Program<'info, anchor_spl::token::Token>,
}

#[account]
#[derive(InitSpace)]
pub struct Escrow {
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub seller_token_mint: Pubkey,
    pub amount: u64,
    pub expected_token_mint: Pubkey,
    pub expected_amount: u64,
    pub deadline: i64,
    pub status: EscrowStatus,
}

#[account]
#[derive(InitSpace)]
pub struct FeeVault {
    pub authority: Pubkey,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq)]
pub enum EscrowStatus {
    Initialized,
    Accepted,
    Settled,
    Cancelled,
}

#[error_code]
pub enum ErrorCode {
    #[msg("Invalid deadline")]
    InvalidDeadline,
    #[msg("Deadline exceeded")]
    DeadlineExceeded,
    #[msg("Deadline not exceeded")]
    DeadlineNotExceeded,
    #[msg("Invalid status")]
    InvalidStatus,
}
