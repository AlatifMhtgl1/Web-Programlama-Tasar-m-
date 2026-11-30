using System.Security.Claims;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize(Roles = "Ogrenci")]
public class EnrollmentsController(EnrollmentService enrollmentService) : ControllerBase
{
    public record EnrollRequest(int CourseId);

    [HttpPost]
    public async Task<IActionResult> Enroll(EnrollRequest request, CancellationToken cancellationToken)
    {
        var studentId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var result = await enrollmentService.EnrollAsync(studentId, request.CourseId, cancellationToken);
        return StatusCode(result.StatusCode, new { message = result.Message });
    }

    [HttpDelete("{courseId:int}")]
    public async Task<IActionResult> Drop(int courseId, CancellationToken cancellationToken)
    {
        var studentId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var result = await enrollmentService.DropAsync(studentId, courseId, cancellationToken);
        return StatusCode(result.StatusCode, new { message = result.Message });
    }
}
