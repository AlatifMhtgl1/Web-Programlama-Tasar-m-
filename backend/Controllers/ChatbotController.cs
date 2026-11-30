using System.Security.Claims;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize]
public class ChatbotController(AssistantService assistant) : ControllerBase
{
    public record AskRequest(string Soru);

    [HttpPost("ask")]
    public async Task<IActionResult> Ask(AskRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Soru) || request.Soru.Trim().Length > 1000)
            return BadRequest(new { message = "Mesaj 1-1000 karakter arasında olmalıdır." });
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var role = User.FindFirstValue(ClaimTypes.Role) ?? "Ogrenci";
        var reply = await assistant.AskAsync(id, role, request.Soru.Trim(), cancellationToken);
        return Ok(new { yanit = reply.Answer, llmUsed = reply.UsedLlm });
    }
}
