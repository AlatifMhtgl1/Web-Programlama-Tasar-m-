using System.Security.Claims;
using backend.Data;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize]
public class ChatbotController(AssistantService assistant, AppDbContext db) : ControllerBase
{
    public record AskRequest(string Soru);

    [HttpGet("history")]
    public async Task<IActionResult> History([FromQuery] int limit = 40, CancellationToken cancellationToken = default)
    {
        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var safeLimit = Math.Clamp(limit, 1, 100);
        var entries = await db.ChatLogs.AsNoTracking()
            .Where(x => x.UserId == userId)
            .OrderByDescending(x => x.OlusturulmaTarihiUtc)
            .ThenByDescending(x => x.Id)
            .Take(safeLimit)
            .ToListAsync(cancellationToken);

        return Ok(entries
            .OrderBy(x => x.OlusturulmaTarihiUtc)
            .ThenBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                soru = x.Soru,
                yanit = x.Yanit,
                olusturulmaTarihiUtc = x.OlusturulmaTarihiUtc
            }));
    }

    [HttpPost("ask")]
    public async Task<IActionResult> Ask(AskRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Soru) || request.Soru.Trim().Length > 1000)
            return BadRequest(new { message = "Mesaj 1-1000 karakter arasında olmalıdır." });
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var role = User.FindFirstValue(ClaimTypes.Role) ?? "Ogrenci";
        try
        {
            var reply = await assistant.AskAsync(id, role, request.Soru.Trim(), cancellationToken);
            return Ok(new { yanit = reply.Answer, llmUsed = reply.LlmUsed,
                provider = reply.LlmUsed ? "Groq" : "KampüsAkış", model = reply.Model });
        }
        catch (AssistantUnavailableException ex)
        {
            return StatusCode(503, new { message = ex.Message });
        }
    }
}
