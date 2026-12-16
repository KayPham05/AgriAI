using System.Security.Claims;
using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Application.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Logging;

namespace AgriVision.API.Controllers;

[ApiController]
[Route("api/users/account-deletion")]
[Authorize(Roles = "User")]
[EnableRateLimiting("account-challenges")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AccountDeletionController(
    IAccountDeletionService deletion,
    ILogger<AccountDeletionController> logger) : ControllerBase
{
    [HttpGet]
    public IActionResult Capability() => Ok(new { available = deletion.Enabled, retentionPolicy = "anonymized-history", reauthentication = "email-otp" });

    [HttpPost("code")]
    public Task<IActionResult> Issue(CancellationToken ct) => Challenge(async () => Ok(await deletion.IssueAsync(UserId(), ct)), ct);

    [HttpPost("code/resend")]
    public Task<IActionResult> Resend(ResendAccountDeletion request, CancellationToken ct) => Challenge(async () => {
        var challenge = await deletion.ResendAsync(UserId(), request, ct);
        return challenge is null ? BadRequest(new { message = "Mã xác minh không hợp lệ hoặc đã hết hạn." }) : Ok(new { challengeId = challenge });
    }, ct);

    [HttpPost]
    public async Task<IActionResult> Confirm(ConfirmAccountDeletion request, CancellationToken ct)
    {
        if (!deletion.Enabled) return Unavailable();
        var state = await deletion.ConfirmAsync(UserId(), request, ct);
        return state switch {
            "completed" => NoContent(),
            "missing" => NotFound(),
            "rejected" => BadRequest(new { message = "Cần xác nhận tác động và nhập đúng mã xóa tài khoản còn hiệu lực." }),
            "busy" => Conflict(new { message = "Còn ảnh đang tải lên hoặc chờ xử lý. Hãy hoàn tất xử lý ảnh rồi thử lại." }),
            "metadata-conflict" => Conflict(new { message = "Dữ liệu ảnh cần được đối soát trước khi xóa tài khoản." }),
            _ => StatusCode(503, new { state, message = "Chưa xác nhận xóa hoàn tất. Hãy kiểm tra biên nhận; một số ảnh có thể đã được gỡ." })
        };
    }

    [AllowAnonymous]
    [HttpGet("{requestId:guid}")]
    public async Task<IActionResult> Status(Guid requestId, [FromHeader(Name = "X-Deletion-Receipt")] string? receipt, CancellationToken ct)
    {
        var status = await deletion.ReadStatusAsync(requestId, receipt, ct);
        return status is null ? NotFound() : Ok(status);
    }

    private async Task<IActionResult> Challenge(Func<Task<IActionResult>> operation, CancellationToken ct)
    {
        if (!deletion.Enabled) return Unavailable();
        try { return await operation(); }
        catch (ChallengeCooldownException)
        { return StatusCode(429, new { message = "Vui lòng đợi trước khi yêu cầu mã mới." }); }
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            logger.LogError(error, "Account deletion challenge request failed ({ErrorType}).", error.GetType().Name);
            return StatusCode(503, new { message = "Chưa thể gửi mã xóa tài khoản. Vui lòng thử lại." });
        }
    }
    private IActionResult Unavailable() => StatusCode(503, new { message = "Chức năng xóa tài khoản chưa khả dụng." });
    private Guid UserId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub")!);
}
