using System.Security.Claims;
using backend.Data;
using backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize(Roles = "Akademisyen")]
public class LecturerController(AppDbContext db) : ControllerBase
{
    public record PreferenceRequest(int CourseId, string Preference);

    [HttpGet("courses")]
    public async Task<IActionResult> GetCourses(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var courses = await db.Courses.AsNoTracking().Where(x => x.AkademisyenId == id)
            .Include(x => x.Kayitlar).ThenInclude(x => x.Student).OrderBy(x => x.Kod).ToListAsync(cancellationToken);
        return Ok(courses.Select(x => new
        {
            x.Id, x.Kod, x.Ad, x.Kontenjan,
            ogrenciler = x.Kayitlar.Where(e => e.Student != null).Select(e => new { e.Student!.Id, e.Student.AdSoyad, e.Student.OgrenciNo })
        }));
    }

    [HttpGet("exams")]
    public async Task<IActionResult> GetExams(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var exams = await db.ExamSessions.AsNoTracking().Where(x => x.Durum == "Yayında" &&
                (x.Course!.AkademisyenId == id || x.GozetmenId == id))
            .Include(x => x.Course).Include(x => x.Gozetmen).Include(x => x.Koltuklar).ThenInclude(x => x.Room)
            .OrderBy(x => x.Baslangic).ToListAsync(cancellationToken);
        return Ok(exams.Select(x => new
        {
            x.Id, dersKod = x.Course!.Kod, dersAd = x.Course.Ad,
            tarih = backend.Services.CampusClock.FromUtc(x.Baslangic).ToString("dd.MM.yyyy"),
            saat = $"{backend.Services.CampusClock.FromUtc(x.Baslangic):HH:mm} - {backend.Services.CampusClock.FromUtc(x.Bitis):HH:mm}",
            salonlar = string.Join(", ", x.Koltuklar.Select(s => s.Room!.Ad).Distinct()), gozetmenMi = x.GozetmenId == id
        }));
    }

    [HttpPost("exam-preference")]
    public async Task<IActionResult> SavePreference(PreferenceRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Preference) || request.Preference.Trim().Length > 250)
            return BadRequest(new { message = "Tercih 1-250 karakter olmalıdır." });
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var course = await db.Courses.FirstOrDefaultAsync(x => x.Id == request.CourseId && x.AkademisyenId == id, cancellationToken);
        if (course is null) return NotFound(new { message = "Bu ders size ait değil veya bulunamadı." });
        var preference = await db.ExamPreferences.FirstOrDefaultAsync(x => x.CourseId == course.Id && x.LecturerId == id, cancellationToken);
        if (preference is null) db.ExamPreferences.Add(new ExamPreference { CourseId = course.Id, LecturerId = id, TercihMetni = request.Preference.Trim() });
        else { preference.TercihMetni = request.Preference.Trim(); preference.GuncellenmeTarihiUtc = DateTime.UtcNow; }
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { message = "Sınav tercihiniz kaydedildi." });
    }
}
