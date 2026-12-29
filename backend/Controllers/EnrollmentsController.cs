using System.Security.Claims;
using backend.Data;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize(Roles = "Ogrenci")]
public class EnrollmentsController(EnrollmentService enrollmentService, AppDbContext db) : ControllerBase
{
    public record EnrollRequest(int CourseId);

    [HttpPost]
    public async Task<IActionResult> Enroll(EnrollRequest request, CancellationToken cancellationToken)
    {
        var studentId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (!await db.Users.AsNoTracking().AnyAsync(x => x.Id == studentId && x.Aktif && x.Rol == "Ogrenci", cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Hesap etkin değil; ders kaydı yapılamaz." });
        var result = await enrollmentService.EnrollAsync(studentId, request.CourseId, cancellationToken);
        return StatusCode(result.StatusCode, new { message = result.Message });
    }

    [HttpDelete("{courseId:int}")]
    public async Task<IActionResult> Drop(int courseId, CancellationToken cancellationToken)
    {
        var studentId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (!await db.Users.AsNoTracking().AnyAsync(x => x.Id == studentId && x.Aktif && x.Rol == "Ogrenci", cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Hesap etkin değil; ders kaydı değiştirilemez." });
        var result = await enrollmentService.DropAsync(studentId, courseId, cancellationToken);
        return StatusCode(result.StatusCode, new { message = result.Message });
    }
}
