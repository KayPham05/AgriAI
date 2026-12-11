using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriVision.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AccountDeletionReceipts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_user_action_tokens_purpose",
                table: "user_action_tokens");

            migrationBuilder.CreateTable(
                name: "account_deletion_receipts",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    challenge_id = table.Column<Guid>(type: "uuid", nullable: false),
                    secret_hash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    state = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    expires_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    completed_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_account_deletion_receipts", x => x.id);
                    table.CheckConstraint("ck_deletion_receipt_completed", "state <> 'completed' OR (user_id IS NULL AND completed_at IS NOT NULL)");
                    table.CheckConstraint("ck_deletion_receipt_expiry", "expires_at > created_at");
                    table.CheckConstraint("ck_deletion_receipt_hash", "secret_hash ~ '^[0-9a-f]{64}$'");
                    table.CheckConstraint("ck_deletion_receipt_state", "state IN ('pending','failed','completed')");
                    table.ForeignKey(
                        name: "FK_account_deletion_receipts_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.AddCheckConstraint(
                name: "ck_user_action_tokens_purpose",
                table: "user_action_tokens",
                sql: "purpose IN ('EmailVerification', 'PasswordReset', 'TwoFactorSetup', 'TwoFactorDisable', 'TwoFactorLogin', 'PasswordChange', 'AccountDeletion')");

            migrationBuilder.CreateIndex(
                name: "IX_account_deletion_receipts_expires_at",
                table: "account_deletion_receipts",
                column: "expires_at");

            migrationBuilder.CreateIndex(
                name: "IX_account_deletion_receipts_user_id",
                table: "account_deletion_receipts",
                column: "user_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "account_deletion_receipts");

            migrationBuilder.DropCheckConstraint(
                name: "ck_user_action_tokens_purpose",
                table: "user_action_tokens");

            migrationBuilder.AddCheckConstraint(
                name: "ck_user_action_tokens_purpose",
                table: "user_action_tokens",
                sql: "purpose IN ('EmailVerification', 'PasswordReset', 'TwoFactorSetup', 'TwoFactorDisable', 'TwoFactorLogin', 'PasswordChange')");
        }
    }
}
