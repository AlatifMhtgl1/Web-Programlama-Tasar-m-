using System.Security.Claims;
using backend.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize(Roles = "Ogrenci")]
public class ExamsController(AppDbContext db) : ControllerBase
{
    [HttpGet("my")]
    public async Task<IActionResult> GetMyExams(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var enrolledCourseIds = await db.Enrollments.AsNoTracking().Where(x => x.StudentId == id)
            .Select(x => x.CourseId).ToListAsync(cancellationToken);
        var exams = await db.ExamSessions.AsNoTracking().Where(x => x.Durum == "Yayında" && enrolledCourseIds.Contains(x.CourseId))
            .Include(x => x.Course).Include(x => x.Koltuklar).ThenInclude(x => x.Room)
            .OrderBy(x => x.Baslangic).ToListAsync(cancellationToken);
        return Ok(exams.Select(exam =>
        {
            var seat = exam.Koltuklar.FirstOrDefault(x => x.StudentId == id);
            var startLocal = backend.Services.CampusClock.FromUtc(exam.Baslangic);
            var endLocal = backend.Services.CampusClock.FromUtc(exam.Bitis);
            return new
            {
                id = exam.Id, dersKod = exam.Course!.Kod, dersAd = exam.Course.Ad,
                tarih = startLocal.ToString("dd.MM.yyyy"),
                saat = $"{startLocal:HH:mm} - {endLocal:HH:mm}",
                baslangicUtc = DateTime.SpecifyKind(exam.Baslangic, DateTimeKind.Utc),
                bitisUtc = DateTime.SpecifyKind(exam.Bitis, DateTimeKind.Utc),
                suresiDakika = (int)(exam.Bitis - exam.Baslangic).TotalMinutes,
                salon = seat?.Room?.Ad ?? "Salon ve sıra ataması bekleniyor",
                salonlar = seat?.Room?.Ad ?? "Atama bekleniyor", siraNo = seat?.SiraNo
            };
        }));
    }
}
